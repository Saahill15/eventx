"""
Gate work on the day of the fest, by scanning a pass QR code.

  GET  /api/fests/{slug}/gate/lookup?code=...   show who a pass belongs to (any committee member)
  POST /api/fests/{slug}/gate/check-in          let someone in (any committee member, volunteers included)
  POST /api/fests/{slug}/gate/undo              reverse a wrong scan (owner / core / admin)
  GET  /api/fests/{slug}/gate/roster            the list a phone saves so the gate works without internet (any committee member)
  POST /api/fests/{slug}/gate/sync              send in the entries made without internet (any committee member)
"""

import hashlib
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload, selectinload

from app.auth.dependencies import get_current_user
from app.database import get_db
from app import models, schemas
from app.permissions import is_fest_member, is_fest_staff
from app.routes.fest_events import mark_attended

router = APIRouter()


def _fest_for_gate(db: Session, slug: str, user: models.User, staff_only: bool = False) -> models.Fest:
    fest = db.query(models.Fest).filter(models.Fest.slug == slug).first()
    if not fest:
        raise HTTPException(status_code=404, detail="Fest not found")
    allowed = is_fest_staff(db, fest.id, user) if staff_only else is_fest_member(db, fest.id, user)
    if not allowed:
        raise HTTPException(status_code=403, detail="Only this fest's committee can do gate work")
    return fest


def _pass_by_code(db: Session, fest: models.Fest, code: str) -> models.FestPass:
    fp = db.query(models.FestPass).filter(models.FestPass.qr_code == code, models.FestPass.fest_id == fest.id).first()
    if not fp:
        raise HTTPException(status_code=404, detail="No pass with that code for this fest")
    return fp


def _member_by_code(db: Session, fest: models.Fest, code: str) -> Optional[models.ContingentMember]:
    return (db.query(models.ContingentMember).join(models.Contingent, models.Contingent.id == models.ContingentMember.contingent_id)
            .filter(models.ContingentMember.pass_code == code, models.Contingent.fest_id == fest.id).first())


def linked_fest_pass(db: Session, fest_id: int, member: models.ContingentMember) -> Optional[models.FestPass]:
    """A person has one pass per fest. If a delegate also has a HiveOut account (found by email) with a fest pass, that pass is theirs."""
    if not member.email:
        return None
    user = db.query(models.User).filter(func.lower(models.User.email) == member.email.lower()).first()
    if not user:
        return None
    return db.query(models.FestPass).filter(models.FestPass.user_id == user.id, models.FestPass.fest_id == fest_id).first()


def _find(db: Session, fest: models.Fest, code: str):
    """The pass behind a scanned code: a student's fest pass, or a visiting college delegate's (which becomes the student's own pass if they have one)."""
    fp = db.query(models.FestPass).filter(models.FestPass.qr_code == code, models.FestPass.fest_id == fest.id).first()
    if fp:
        return fp
    m = _member_by_code(db, fest, code)
    if m:
        return linked_fest_pass(db, fest.id, m) or m
    raise HTTPException(status_code=404, detail="No pass with that code for this fest")


def _member_summary(db: Session, m: models.ContingentMember) -> schemas.GatePassOut:
    c = db.get(models.Contingent, m.contingent_id)
    entries = (db.query(models.ContingentEntry).join(models.ContingentEntryMember, models.ContingentEntryMember.entry_id == models.ContingentEntry.id)
               .filter(models.ContingentEntryMember.member_id == m.id, models.ContingentEntry.status == "confirmed").all())
    return schemas.GatePassOut(
        pass_id=m.id, user_name=m.name, user_email=m.email, status="approved" if c.status == "approved" else "blocked",
        checked_in=bool(m.checked_in), checked_in_at=m.checked_in_at, kind="visiting", college_name=c.name or c.college_name,
        registrations=[schemas.GateRegistration(event_id=e.event_id, title=e.event.title, approval_status="approved", attended=False) for e in entries if not e.event.cancelled],
    )


def _any_summary(db: Session, found) -> schemas.GatePassOut:
    return _member_summary(db, found) if isinstance(found, models.ContingentMember) else _summary(found, db)


def _college_entries(db: Session, fp: models.FestPass) -> list:
    """Events this pass's owner is entered in through a visiting college (the delegate on its roster has the same email)."""
    email = (fp.user.email if fp.user else "") or ""
    if not email:
        return []
    return (db.query(models.ContingentEntry).join(models.ContingentEntryMember, models.ContingentEntryMember.entry_id == models.ContingentEntry.id)
            .join(models.ContingentMember, models.ContingentMember.id == models.ContingentEntryMember.member_id)
            .join(models.Contingent, models.Contingent.id == models.ContingentEntry.contingent_id)
            .filter(func.lower(models.ContingentMember.email) == email.lower(), models.Contingent.fest_id == fp.fest_id,
                    models.Contingent.status == "approved", models.ContingentEntry.status == "confirmed").all())


def _summary(fp: models.FestPass, db: Optional[Session] = None) -> schemas.GatePassOut:
    out = _summary_base(fp)
    if db is not None:
        seen = {r.event_id for r in out.registrations}
        for e in _college_entries(db, fp):
            if e.event_id not in seen and not e.event.cancelled:
                seen.add(e.event_id)
                out.registrations.append(schemas.GateRegistration(event_id=e.event_id, title=e.event.title, approval_status="approved", attended=False))
    return out


def _summary_base(fp: models.FestPass) -> schemas.GatePassOut:
    return schemas.GatePassOut(
        pass_id=fp.id,
        user_name=fp.user.name if fp.user else None,
        user_email=fp.user.email if fp.user else None,
        status=fp.status.value,
        checked_in=bool(fp.checked_in),
        checked_in_at=fp.checked_in_at,
        registrations=[
            schemas.GateRegistration(event_id=r.event_id, title=r.event.title, approval_status=r.approval_status.value, attended=bool(r.attended))
            for r in fp.registrations
        ],
    )


@router.get("/{slug}/gate/lookup", response_model=schemas.GatePassOut)
def lookup(slug: str, code: str = Query(min_length=8, max_length=100), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    fest = _fest_for_gate(db, slug, current_user)
    return _any_summary(db, _find(db, fest, code))


def admit(db: Session, found, user: models.User, at: datetime) -> None:
    """The entrance rules, for a live scan and for one synced later."""
    if isinstance(found, models.ContingentMember):
        allowed = db.get(models.Contingent, found.contingent_id).status == "approved"
    else:
        allowed = found.status == models.FestPassStatusEnum.approved
    if not allowed:
        raise HTTPException(status_code=400, detail="Pass is blocked: entry denied")
    if found.checked_in:
        when = found.checked_in_at.strftime("%H:%M") if found.checked_in_at else "earlier"
        raise HTTPException(status_code=400, detail=f"Pass already used at {when}: entry denied")
    found.checked_in, found.checked_in_at, found.checked_in_by = True, at, user.id


@router.post("/{slug}/gate/check-in", response_model=schemas.GatePassOut)
def check_in(slug: str, data: schemas.QrCodeIn, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    fest = _fest_for_gate(db, slug, current_user)
    found = _find(db, fest, data.qr_code)
    admit(db, found, current_user, datetime.utcnow())
    db.commit()
    db.refresh(found)
    return _any_summary(db, found)


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


@router.get("/{slug}/gate/roster", response_model=schemas.GateRosterOut)
def roster(slug: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """Everyone who could turn up at this fest's gate, for a phone to keep while it has no internet."""
    fest = _fest_for_gate(db, slug, current_user)
    events = [e for e in db.query(models.Event).filter(models.Event.fest_id == fest.id, models.Event.event_type == models.EventTypeEnum.fest)
              .order_by(models.Event.date).all() if not e.cancelled]
    open_ids = {e.id for e in events}

    passes = {}
    by_email = {}
    rows = (db.query(models.FestPass).options(joinedload(models.FestPass.user), selectinload(models.FestPass.registrations))
            .filter(models.FestPass.fest_id == fest.id).all())
    for fp in rows:
        entries = []
        for r in fp.registrations:
            if r.event_id not in open_ids or r.approval_status == models.RegApprovalStatusEnum.rejected:
                continue
            state = "pending" if r.approval_status != models.RegApprovalStatusEnum.approved else "unpaid" if r.awaiting_payment else "ok"
            entries.append(schemas.GateRosterEvent(event_id=r.event_id, state=state, attended=bool(r.attended)))
        passes[fp.id] = schemas.GateRosterPass(
            code_hashes=[_hash(fp.qr_code)], event_code_hash=_hash(fp.qr_code), name=fp.user.name if fp.user else None, kind="student",
            blocked=fp.status != models.FestPassStatusEnum.approved, checked_in_at=(fp.checked_in_at or fp.created_at) if fp.checked_in else None,
            events=entries,
        )
        if fp.user and fp.user.email:
            by_email[fp.user.email.lower()] = fp.id

    visiting = []
    members = (db.query(models.ContingentMember, models.Contingent)
               .join(models.Contingent, models.Contingent.id == models.ContingentMember.contingent_id)
               .filter(models.Contingent.fest_id == fest.id, models.ContingentMember.pass_code.isnot(None)).all())
    for m, c in members:
        own = by_email.get((m.email or "").lower()) if m.email else None
        if own:   # one person, one pass: their delegate code opens their own pass
            passes[own].code_hashes.append(_hash(m.pass_code))
            continue
        visiting.append(schemas.GateRosterPass(
            code_hashes=[_hash(m.pass_code)], name=m.name, kind="visiting", college_name=c.name or c.college_name,
            blocked=c.status != "approved", checked_in_at=(m.checked_in_at or m.created_at) if m.checked_in else None,
        ))

    return schemas.GateRosterOut(
        fest_slug=fest.slug, fest_name=fest.name, generated_at=datetime.utcnow(), can_undo=is_fest_staff(db, fest.id, current_user),
        events=[schemas.GateRosterEventInfo(id=e.id, title=e.title, requires_registration=bool(e.requires_registration)) for e in events],
        passes=[*passes.values(), *visiting],
    )


def _utc(at: datetime) -> datetime:
    """The database keeps UTC without a timezone."""
    return at.astimezone(timezone.utc).replace(tzinfo=None) if at.tzinfo else at


def _same_scan(stored_at: Optional[datetime], stored_by: Optional[int], at: datetime, user: models.User) -> bool:
    return stored_by == user.id and stored_at is not None and abs((_utc(stored_at) - at).total_seconds()) < 1


def _sync_one(db: Session, fest: models.Fest, entry: schemas.GateSyncEntry, user: models.User) -> schemas.GateSyncResult:
    at = _utc(entry.at)
    name = None
    try:
        if entry.event_id is None:
            found = _find(db, fest, entry.qr_code)
            name = found.name if isinstance(found, models.ContingentMember) else (found.user.name if found.user else None)
            if found.checked_in:
                # The phone may be sending again because it never heard back the first time
                if _same_scan(found.checked_in_at, found.checked_in_by, at, user):
                    return schemas.GateSyncResult(id=entry.id, outcome="saved", name=name)
                when = found.checked_in_at.isoformat() + "Z" if found.checked_in_at else None
                return schemas.GateSyncResult(id=entry.id, outcome="duplicate", name=name, message=when)
            admit(db, found, user, at)
        else:
            event = db.get(models.Event, entry.event_id)
            if not event or event.fest_id != fest.id:
                raise HTTPException(status_code=404, detail="That event is not part of this fest")
            fp = db.query(models.FestPass).filter(models.FestPass.qr_code == entry.qr_code, models.FestPass.fest_id == fest.id).first()
            name = fp.user.name if fp and fp.user else None
            reg = (db.query(models.EventRegistration).filter(models.EventRegistration.fest_pass_id == fp.id, models.EventRegistration.event_id == event.id).first()
                   if fp else None)
            if reg and reg.attended:
                if _same_scan(reg.attended_at, reg.attended_by, at, user):
                    return schemas.GateSyncResult(id=entry.id, outcome="saved", name=name)
                when = reg.attended_at.isoformat() + "Z" if reg.attended_at else None
                return schemas.GateSyncResult(id=entry.id, outcome="duplicate", name=name, message=when)
            mark_attended(db, event, entry.qr_code, user, at)
        db.commit()
        return schemas.GateSyncResult(id=entry.id, outcome="saved", name=name)
    except HTTPException as e:
        db.rollback()
        return schemas.GateSyncResult(id=entry.id, outcome="rejected", name=name, message=str(e.detail))


@router.post("/{slug}/gate/sync", response_model=schemas.GateSyncOut)
def sync(slug: str, data: schemas.GateSyncIn, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """Entries made without internet. Each is judged by the same rules as a live scan; the earliest one to arrive wins a clash."""
    fest = _fest_for_gate(db, slug, current_user)
    ordered = sorted(data.entries, key=lambda e: _utc(e.at))
    return schemas.GateSyncOut(results=[_sync_one(db, fest, e, current_user) for e in ordered])


@router.post("/{slug}/gate/undo", response_model=schemas.GatePassOut)
def undo_check_in(slug: str, data: schemas.QrCodeIn, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    fest = _fest_for_gate(db, slug, current_user, staff_only=True)
    fp = _find(db, fest, data.qr_code)
    if not fp.checked_in:
        raise HTTPException(status_code=400, detail="This pass has not been checked in")
    fp.checked_in = False
    fp.checked_in_at = None
    fp.checked_in_by = None
    db.commit()
    db.refresh(fp)
    return _any_summary(db, fp)
