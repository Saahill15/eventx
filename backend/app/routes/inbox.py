"""
The notification centre: one feed of everything for the signed-in person, and their email choices.

  GET    /api/users/me/inbox?filter=&before=&limit=   notices and fest announcements, newest first
  GET    /api/users/me/inbox/unread-count
  POST   /api/users/me/inbox/read-all                 everything read
  POST   /api/users/me/inbox/{item_id}/read           one read (item ids look like n12 for a notice, a5 for an announcement)
  POST   /api/users/me/inbox/{item_id}/unread         one notice back to unread
  DELETE /api/users/me/inbox/{item_id}                remove one notice
  DELETE /api/users/me/inbox/read                     remove every notice already read
  GET    /api/users/me/email-prefs                    which kinds of notice also come by email
  PUT    /api/users/me/email-prefs

Notices are kept per person. Announcements are kept once per fest and shown to everyone holding its pass (event ones only to
people registered for the event), so a fest with thousands of students does not write thousands of rows: whether one is read is
worked out from when the person last read everything.
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, field_serializer
from sqlalchemy.orm import Session

from app import models, notices
from app.auth.dependencies import get_current_user
from app.database import get_db

router = APIRouter()

ANNOUNCEMENT_DAYS = 60     # announcements older than this are not shown
FRESH_DAYS = 14            # for someone who never opened the feed, announcements older than this count as read
FILTERS = {"all", "unread", "invites", "events", "announcements", "competition", "committee", "account"}
ACTION_KINDS = {"fest_invite", "transfer"}


class InboxItem(BaseModel):
    id: str
    source: str                       # notice | announcement
    kind: str
    group: str                        # events | announcements | competition | committee | account
    title: str
    body: str
    link: Optional[str] = None
    created_at: datetime
    read: bool
    fest_slug: Optional[str] = None
    fest_name: Optional[str] = None
    event_title: Optional[str] = None
    invite_id: Optional[int] = None
    invite_status: Optional[str] = None
    role: Optional[str] = None

    @field_serializer("created_at")
    def _utc(self, value: datetime) -> str:
        # Times are kept as UTC without a zone; say so, so the browser shows them in the reader's own time
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()


class InboxPage(BaseModel):
    items: List[InboxItem]
    unread: int
    has_more: bool


class UnreadCount(BaseModel):
    count: int
    notices: int
    announcements: int


class EmailGroup(BaseModel):
    id: str
    label: str
    on: bool


class EmailPrefs(BaseModel):
    email: Optional[str] = None
    mail_ready: bool                   # is an email service connected at all
    groups: List[EmailGroup]


class EmailPrefsIn(BaseModel):
    prefs: Dict[str, bool]


# ─── helpers ──────────────────────────────────────────────────────────────────

def _seen_since(user: models.User) -> datetime:
    return user.announcements_seen_at or (datetime.utcnow() - timedelta(days=FRESH_DAYS))


def _notice_item(n: models.AccountNotice) -> InboxItem:
    inv = n.invite
    return InboxItem(
        id=f"n{n.id}", source="notice", kind=n.kind, group=notices.group_of(n.kind), title=n.title, body=n.body, link=n.link,
        created_at=n.created_at, read=n.read_at is not None,
        fest_slug=inv.fest.slug if inv and inv.fest else None, fest_name=inv.fest.name if inv and inv.fest else None,
        invite_id=n.invite_id, invite_status=inv.status if inv else None, role=inv.role if inv else None,
    )


def _announcement_item(a: models.Announcement, seen: datetime) -> InboxItem:
    fest = a.fest
    link = f"/events/{a.event_id}" if a.event_id else (f"/fests/{fest.slug}" if fest else None)
    return InboxItem(
        id=f"a{a.id}", source="announcement", kind="announcement", group="announcements", title=a.title, body=a.body, link=link,
        created_at=a.created_at, read=a.created_at <= seen, fest_slug=fest.slug if fest else None, fest_name=fest.name if fest else None,
        event_title=a.event.title if a.event else None,
    )


def _announcements_query(db: Session, user: models.User):
    """Announcements this person should see: fest-wide ones from fests they hold a pass for, event ones for events they registered for."""
    passes = db.query(models.FestPass.id, models.FestPass.fest_id).filter(
        models.FestPass.user_id == user.id, models.FestPass.status == models.FestPassStatusEnum.approved).all()
    fest_ids = [f for (_, f) in passes]
    if not fest_ids:
        return None
    my_events = [e for (e,) in db.query(models.EventRegistration.event_id).filter(
        models.EventRegistration.fest_pass_id.in_([p for (p, _) in passes]),
        models.EventRegistration.approval_status != models.RegApprovalStatusEnum.rejected).all()]
    q = db.query(models.Announcement).filter(
        models.Announcement.fest_id.in_(fest_ids),
        models.Announcement.created_at > datetime.utcnow() - timedelta(days=ANNOUNCEMENT_DAYS),
    )
    if my_events:
        q = q.filter((models.Announcement.event_id.is_(None)) | (models.Announcement.event_id.in_(my_events)))
    else:
        q = q.filter(models.Announcement.event_id.is_(None))
    return q


def _counts(db: Session, user: models.User) -> Tuple[int, int]:
    n = db.query(models.AccountNotice).filter(models.AccountNotice.user_id == user.id, models.AccountNotice.read_at.is_(None)).count()
    aq = _announcements_query(db, user)
    a = aq.filter(models.Announcement.created_at > _seen_since(user)).count() if aq is not None else 0
    return n, a


def _parse(item_id: str) -> Tuple[str, int]:
    if len(item_id) < 2 or item_id[0] not in "na" or not item_id[1:].isdigit():
        raise HTTPException(status_code=404, detail="Notification not found")
    return item_id[0], int(item_id[1:])


def _my_notice(db: Session, user: models.User, notice_id: int) -> models.AccountNotice:
    n = db.query(models.AccountNotice).filter(models.AccountNotice.id == notice_id, models.AccountNotice.user_id == user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    return n


# ─── the feed ─────────────────────────────────────────────────────────────────

@router.get("/inbox", response_model=InboxPage)
def inbox(
    filter: str = Query(default="all"),
    before: Optional[datetime] = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    if filter not in FILTERS:
        raise HTTPException(status_code=400, detail="Unknown filter")
    seen = _seen_since(user)
    if before is not None and before.tzinfo is not None:
        before = before.astimezone(timezone.utc).replace(tzinfo=None)
    items: List[InboxItem] = []

    if filter != "announcements":
        q = db.query(models.AccountNotice).filter(models.AccountNotice.user_id == user.id)
        if filter == "unread":
            q = q.filter(models.AccountNotice.read_at.is_(None))
        elif filter == "invites":
            q = q.filter(models.AccountNotice.kind.in_(ACTION_KINDS))
        elif filter != "all":
            q = q.filter(models.AccountNotice.kind.in_([k for k, g in notices.KINDS.items() if g == filter]))
        if before is not None:
            q = q.filter(models.AccountNotice.created_at < before)
        items += [_notice_item(n) for n in q.order_by(models.AccountNotice.created_at.desc(), models.AccountNotice.id.desc()).limit(limit + 1).all()]

    if filter in ("all", "unread", "announcements"):
        aq = _announcements_query(db, user)
        if aq is not None:
            if filter == "unread":
                aq = aq.filter(models.Announcement.created_at > seen)
            if before is not None:
                aq = aq.filter(models.Announcement.created_at < before)
            items += [_announcement_item(a, seen) for a in aq.order_by(models.Announcement.created_at.desc()).limit(limit + 1).all()]

    items.sort(key=lambda i: i.created_at, reverse=True)
    n, a = _counts(db, user)
    return InboxPage(items=items[:limit], unread=n + a, has_more=len(items) > limit)


@router.get("/inbox/unread-count", response_model=UnreadCount)
def unread_count(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    n, a = _counts(db, user)
    return UnreadCount(count=n + a, notices=n, announcements=a)


@router.post("/inbox/read-all", response_model=UnreadCount)
def read_all(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    now = datetime.utcnow()
    db.query(models.AccountNotice).filter(models.AccountNotice.user_id == user.id, models.AccountNotice.read_at.is_(None)).update({"read_at": now}, synchronize_session=False)
    user.announcements_seen_at = now
    db.commit()
    return UnreadCount(count=0, notices=0, announcements=0)


@router.delete("/inbox/read")
def clear_read(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Remove every notice already read. Open invitations stay, whatever their state, until they are answered."""
    q = db.query(models.AccountNotice).filter(models.AccountNotice.user_id == user.id, models.AccountNotice.read_at.isnot(None))
    removed = 0
    for n in q.all():
        if n.kind == "fest_invite" and n.invite and n.invite.status == "pending":
            continue
        db.delete(n)
        removed += 1
    db.commit()
    return {"removed": removed}


@router.post("/inbox/{item_id}/read", response_model=InboxItem)
def read_one(item_id: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    source, pk = _parse(item_id)
    if source == "a":
        a = db.get(models.Announcement, pk)
        aq = _announcements_query(db, user)
        if not a or aq is None or not aq.filter(models.Announcement.id == pk).first():
            raise HTTPException(status_code=404, detail="Notification not found")
        return _announcement_item(a, _seen_since(user)).model_copy(update={"read": True})
    n = _my_notice(db, user, pk)
    if n.read_at is None:
        n.read_at = datetime.utcnow()
        db.commit()
        db.refresh(n)
    return _notice_item(n)


@router.post("/inbox/{item_id}/unread", response_model=InboxItem)
def unread_one(item_id: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    source, pk = _parse(item_id)
    if source == "a":
        raise HTTPException(status_code=400, detail="Announcements cannot be marked unread")
    n = _my_notice(db, user, pk)
    n.read_at = None
    db.commit()
    db.refresh(n)
    return _notice_item(n)


@router.delete("/inbox/{item_id}", status_code=204)
def delete_one(item_id: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    source, pk = _parse(item_id)
    if source == "a":
        raise HTTPException(status_code=400, detail="Announcements stay on the fest page and cannot be removed here")
    n = _my_notice(db, user, pk)
    if n.kind == "fest_invite" and n.invite and n.invite.status == "pending":
        raise HTTPException(status_code=400, detail="Accept or decline the invitation first")
    db.delete(n)
    db.commit()


# ─── email choices ────────────────────────────────────────────────────────────

def _prefs_out(user: models.User) -> EmailPrefs:
    current = notices.email_prefs(user)
    ready = bool(os.getenv("BREVO_API_KEY") and os.getenv("MAIL_FROM_EMAIL"))
    return EmailPrefs(email=user.email, mail_ready=ready, groups=[EmailGroup(id=g, label=label, on=current[g]) for g, label in notices.EMAIL_GROUPS.items()])


@router.get("/email-prefs", response_model=EmailPrefs)
def get_email_prefs(user: models.User = Depends(get_current_user)):
    return _prefs_out(user)


@router.put("/email-prefs", response_model=EmailPrefs)
def set_email_prefs(data: EmailPrefsIn, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    unknown = set(data.prefs) - set(notices.EMAIL_GROUPS)
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown email setting: {', '.join(sorted(unknown))}")
    merged = {**notices.email_prefs(user), **{k: bool(v) for k, v in data.prefs.items()}}
    user.email_prefs = merged
    db.commit()
    db.refresh(user)
    return _prefs_out(user)
