"""
Account notices (the bell icon), and the email that may go with each one.

Every notice is shown under the bell. Most also come by email, unless the person switched that kind of email off in their
profile. Emails are queued on the database session and sent only once that session commits, from a small pool of threads, so a
request that fails sends nothing and a slow mail service never holds up a page.

Kinds and the email setting that covers them are listed in KINDS. A kind in the "account" group always emails: those are about
the person's own account (a student check decided, organiser access given) and cannot be switched off.
"""

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from typing import Dict, Iterable, List, Optional

from sqlalchemy import event
from sqlalchemy.orm import Session

from app import mailer, models, schemas

log = logging.getLogger("hiveout.notices")

ROLE_NAMES = {"core": "core team", "volunteer": "volunteer", "owner": "festival director"}

# ─── what each kind is, and which email setting covers it ────────────────────

# The email settings a person can switch, in the order the profile shows them
EMAIL_GROUPS: Dict[str, str] = {
    "events": "Your passes, registrations and events: confirmations, approvals, changes, reminders, payments and certificates",
    "announcements": "Announcements from fests you hold a pass for",
    "competition": "Your visiting college: approvals, points and penalties in the competition",
    "committee": "Committee work: invitations, tasks, meetings, duties, spend requests and fest reviews",
}
ACCOUNT = "account"   # always emailed

KINDS: Dict[str, str] = {
    # a student's own passes and events
    "registration": "events", "pass": "events", "waitlist": "events", "payment": "events",
    "certificate": "events", "event_update": "events", "reminder": "events",
    "announcement": "announcements",
    # a visiting college's leader
    "contingent": "competition", "competition": "competition",
    # committee members
    "fest_invite": "committee", "fest_invite_answer": "committee", "task": "committee", "meeting": "committee",
    "shift": "committee", "finance": "committee", "transfer": "committee", "fest_review": "committee",
    "fest_submitted": "committee", "approval": "committee",
    # the account itself
    "student": ACCOUNT, "account": ACCOUNT,
    # a message from HiveOut itself, sent by an admin
    "platform": "announcements",
}


def group_of(kind: str) -> str:
    return KINDS.get(kind, "events")


def email_prefs(user: models.User) -> Dict[str, bool]:
    """Every switchable group with the person's choice. Anything never set is on."""
    saved = user.email_prefs if isinstance(user.email_prefs, dict) else {}
    return {g: bool(saved.get(g, True)) for g in EMAIL_GROUPS}


def wants_email(user: models.User, kind: str) -> bool:
    if not user or not user.email or user.is_active is False:
        return False
    group = group_of(kind)
    return group == ACCOUNT or email_prefs(user).get(group, True)


def first_name(user: Optional[models.User]) -> Optional[str]:
    if not user:
        return None
    if user.first_name:
        return user.first_name
    return (user.name or "").split(" ")[0] or None


# ─── emails wait for the commit ──────────────────────────────────────────────

_PENDING = "hiveout_pending_emails"
_pool: Optional[ThreadPoolExecutor] = None


@dataclass
class Outgoing:
    to: str
    subject: str
    text: str
    html: Optional[str] = None


def _send_one(m: Outgoing) -> bool:
    try:
        mailer.send_email(m.to, m.subject, m.text, m.html)
        return True
    except (mailer.MailFailed, mailer.MailNotConfigured) as exc:
        log.warning("Email not sent (%s): %s", exc.__class__.__name__, m.subject)
    except Exception:  # never let a mail problem take anything else down
        log.exception("Email not sent: %s", m.subject)
    return False


def deliver(messages: Iterable[Outgoing]) -> None:
    """Send now (MAIL_SYNC=1, used by the tests) or on the mail threads."""
    batch = list(messages)
    if not batch:
        return
    if os.getenv("MAIL_SYNC") == "1":
        for m in batch:
            _send_one(m)
        return
    global _pool
    if _pool is None:
        _pool = ThreadPoolExecutor(max_workers=int(os.getenv("MAIL_THREADS", "2")), thread_name_prefix="hiveout-mail")
    for m in batch:
        _pool.submit(_send_one, m)


def queue_email(db: Session, to: str, subject: str, text: str, html: Optional[str] = None) -> None:
    """Send this email once the session commits. Nothing is sent if it rolls back."""
    db.info.setdefault(_PENDING, []).append(Outgoing(to=to, subject=subject[:200], text=text, html=html))


@event.listens_for(Session, "after_commit")
def _send_after_commit(session: Session) -> None:
    pending: List[Outgoing] = session.info.pop(_PENDING, None) or []
    deliver(pending)


@event.listens_for(Session, "after_rollback")
def _drop_after_rollback(session: Session) -> None:
    session.info.pop(_PENDING, None)


# ─── the one way to tell someone something ───────────────────────────────────

def notify(db: Session, user_id: Optional[int], kind: str, title: str, body: str, invite_id: Optional[int] = None,
           link: Optional[str] = None, email: Optional[bool] = None, action: Optional[str] = None) -> None:
    """
    Put a notice under the person's bell and, unless they switched that kind off (or email=False), email it to them after the
    commit. The caller commits. `link` is a page on the site, such as /my-passes; the email's button opens it.
    """
    if not user_id:
        return
    db.add(models.AccountNotice(
        user_id=user_id, kind=kind, title=title[:120], body=body[:500], invite_id=invite_id, link=(link or None) and link[:300],
        created_at=datetime.utcnow(),
    ))
    if email is False:
        return
    user = db.get(models.User, user_id)
    if not wants_email(user, kind):
        return
    footer = (
        "You get this email because of your HiveOut account."
        if group_of(kind) == ACCOUNT else
        f"Choose which emails you get: {mailer.site_url()}/notifications#settings"
    )
    text, html = mailer.render(first_name(user), title, body, link, action or "Open HiveOut", footer)
    queue_email(db, user.email, title, text, html)


def notify_many(db: Session, user_ids: Iterable[Optional[int]], kind: str, title: str, body: str, link: Optional[str] = None,
                email: Optional[bool] = None, skip: Optional[int] = None, action: Optional[str] = None) -> int:
    """The same notice to several people, once each. Leaves out `skip` (usually whoever did the thing). Returns how many."""
    seen = set()
    for uid in user_ids:
        if uid and uid not in seen and uid != skip:
            seen.add(uid)
            notify(db, uid, kind, title, body, link=link, email=email, action=action)
    return len(seen)


# ─── who should hear about things ────────────────────────────────────────────

def fest_staff_ids(db: Session, fest_id: int) -> List[int]:
    """The director and the core team of a fest."""
    rows = db.query(models.FestMember.user_id).filter(
        models.FestMember.fest_id == fest_id,
        models.FestMember.role.in_([models.FestMemberRoleEnum.owner, models.FestMemberRoleEnum.core]),
    ).all()
    return [uid for (uid,) in rows]


def fest_director_ids(db: Session, fest_id: int) -> List[int]:
    rows = db.query(models.FestMember.user_id).filter(models.FestMember.fest_id == fest_id, models.FestMember.role == models.FestMemberRoleEnum.owner).all()
    return [uid for (uid,) in rows]


def admin_ids(db: Session) -> List[int]:
    rows = db.query(models.User.id).filter(models.User.role == models.RoleEnum.admin, models.User.is_active.isnot(False)).all()
    return [uid for (uid,) in rows]


def contingent_people(c: Optional[models.Contingent]) -> List[int]:
    """A visiting college's leader and the people helping them run it."""
    if c is None:
        return []
    return [c.leader_user_id] + [a.user_id for a in (c.assistants or [])]


def registration_user_id(reg: models.EventRegistration) -> Optional[int]:
    return reg.fest_pass.user_id if reg.fest_pass else None


def manage_link(fest: Optional[models.Fest], tab: str = "overview") -> Optional[str]:
    return f"/dashboard/fests/{fest.slug}#{tab}" if fest else None


def contingent_link(fest: Optional[models.Fest]) -> Optional[str]:
    """A visiting college's own page at a fest."""
    return f"/fests/{fest.slug}/contingent" if fest else None


# ─── invitations ─────────────────────────────────────────────────────────────

def position_phrase(team_name, team_role, title=None) -> str:
    """", Vice Chairperson, head of Sponsorship" for an invitation that names a title, a team and a position."""
    parts = [title] if title else []
    if team_name:
        parts.append({"head": f"head of {team_name}", "co_head": f"co-head of {team_name}"}.get(team_role or "", f"in the {team_name} team"))
    return "".join(f", {p}" for p in parts)


def invite_out(inv: models.FestInvite) -> "schemas.FestInviteOut":
    return schemas.FestInviteOut(
        id=inv.id, fest_id=inv.fest_id, fest_slug=inv.fest.slug if inv.fest else None, fest_name=inv.fest.name if inv.fest else None,
        user_id=inv.user_id, user_name=inv.user.name if inv.user else None, user_email=inv.user.email if inv.user else None,
        role=inv.role, committee_team_id=inv.committee_team_id, team_name=inv.committee_team.name if inv.committee_team else None, team_role=inv.team_role or "member", title=inv.title,
        status=inv.status, invited_by_name=inv.inviter.name if inv.inviter else None,
        created_at=inv.created_at, decided_at=inv.decided_at,
    )
