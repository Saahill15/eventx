"""
The admin console's control API: one place to see and act on everything on HiveOut.

Everything here needs an admin. Every change is written to the admin log (app.admin_log) in the same commit, so the log shows
exactly what happened. Fest details are edited in the fest's own workspace (/dashboard/fests/{slug}), which admins can open with
full rights; this module covers what cuts across fests: people, passes, registrations, money, announcements, site switches.

Lists take page (from 1) and per_page (at most 100) and answer {"items": [...], "total": n}.
"""

import os
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session
from typing_extensions import Annotated

from app import admin_log, alerts, cashfree, models, notices, payments, reminders, schemas, site
from app.auth.dependencies import require_admin
from app.auth.sessions import revoke_user_sessions
from app.database import get_db
from app.money import rupees, to_paise
from app.notify import send_password_reset, site_url
from app.routes.student import verify_user

router = APIRouter()

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


# ─── small helpers ───────────────────────────────────────────────────────────

def iso(value) -> Optional[str]:
    """Times as ISO text with their zone. Stored times without one are UTC."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()
    return value.isoformat() if isinstance(value, date) else str(value)


def naive_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


def page_of(q, page: int, per_page: int, order) -> tuple:
    total = q.order_by(None).count()
    rows = q.order_by(*order).offset((page - 1) * per_page).limit(per_page).all()
    return rows, total


def like(term: str) -> str:
    return f"%{term.strip().lower()}%"


def get_or_404(db: Session, model, pk, what: str):
    row = db.get(model, pk)
    if row is None:
        raise HTTPException(status_code=404, detail=f"{what} not found")
    return row


def fest_by_slug(db: Session, slug: str) -> models.Fest:
    fest = db.query(models.Fest).filter(models.Fest.slug == slug).first()
    if not fest:
        raise HTTPException(status_code=404, detail="Fest not found")
    return fest


def count_by(db: Session, column, *conds) -> Dict[Any, int]:
    return {k: n for k, n in db.query(column, func.count()).filter(*conds).group_by(column).all()}


def revenue_by_fest(db: Session, fest_ids: Optional[Iterable[int]] = None) -> Dict[int, int]:
    """Money kept per fest, in paise: payments that went through, less refunds sent or on their way."""
    q = db.query(models.Payment.fest_id, func.sum(models.Payment.amount_paise)).filter(models.Payment.status == "paid")
    r = db.query(models.Payment.fest_id, func.sum(models.Refund.amount_paise)).join(models.Refund, models.Refund.payment_id == models.Payment.id) \
        .filter(models.Refund.status.in_(["pending", "done"]))
    if fest_ids is not None:
        ids = list(fest_ids)
        q, r = q.filter(models.Payment.fest_id.in_(ids)), r.filter(models.Payment.fest_id.in_(ids))
    paid = {k: int(v or 0) for k, v in q.group_by(models.Payment.fest_id).all()}
    back = {k: int(v or 0) for k, v in r.group_by(models.Payment.fest_id).all()}
    return {k: paid.get(k, 0) - back.get(k, 0) for k in set(paid) | set(back)}


def user_brief(u: Optional[models.User]) -> Optional[dict]:
    if u is None:
        return None
    return {"id": u.id, "name": u.name, "email": u.email}


# ─── the dashboard ───────────────────────────────────────────────────────────

@router.get("/stats")
def stats(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Everything the dashboard shows: totals, the last fortnight day by day, what is waiting, the busiest fests and recent admin work."""
    now = datetime.utcnow()
    U, F, E, P, R, Pay = models.User, models.Fest, models.Event, models.FestPass, models.EventRegistration, models.Payment

    def n(model, *conds):
        return db.query(func.count()).select_from(model).filter(*conds).scalar() or 0

    paid_total = db.query(func.coalesce(func.sum(Pay.amount_paise), 0)).filter(Pay.status == "paid").scalar() or 0
    refunded_total = db.query(func.coalesce(func.sum(models.Refund.amount_paise), 0)).filter(models.Refund.status.in_(["pending", "done"])).scalar() or 0

    # Day by day for the last 14 days (India time, the fests' own clock)
    days = [reminders.india_today(now) - timedelta(days=i) for i in range(13, -1, -1)]
    since = datetime.combine(days[0], datetime.min.time()) - reminders.INDIA

    def per_day(rows) -> Dict[date, int]:
        out: Dict[date, int] = {}
        for (at,) in rows:
            if at is None:
                continue
            d = (naive_utc(at) + reminders.INDIA).date()
            out[d] = out.get(d, 0) + 1
        return out

    signups = per_day(db.query(U.created_at).filter(U.created_at >= since).all())
    passes = per_day(db.query(P.created_at).filter(P.created_at >= since).all())
    regs = per_day(db.query(R.created_at).filter(R.created_at >= since).all())
    money: Dict[date, int] = {}
    for at, amount in db.query(Pay.paid_at, Pay.amount_paise).filter(Pay.status == "paid", Pay.paid_at >= since).all():
        d = (naive_utc(at) + reminders.INDIA).date()
        money[d] = money.get(d, 0) + amount
    series = [{"day": d.isoformat(), "signups": signups.get(d, 0), "passes": passes.get(d, 0), "registrations": regs.get(d, 0),
               "revenue": rupees(money.get(d, 0))} for d in days]
    week = series[-7:]

    # The busiest fests by passes
    top = db.query(P.fest_id, func.count()).group_by(P.fest_id).order_by(func.count().desc()).limit(6).all()
    fests = {f.id: f for f in db.query(F).filter(F.id.in_([fid for fid, _ in top] or [0])).all()}
    reg_counts = count_by(db, E.fest_id, E.fest_id.in_(list(fests) or [0])) if fests else {}
    reg_by_fest = {fid: c for fid, c in db.query(E.fest_id, func.count(R.id)).join(R, R.event_id == E.id).filter(E.fest_id.in_(list(fests) or [0])).group_by(E.fest_id).all()}
    rev = revenue_by_fest(db, list(fests))
    top_fests = [{"slug": fests[fid].slug, "name": fests[fid].name, "status": fests[fid].status.value, "passes": c,
                  "events": reg_counts.get(fid, 0), "registrations": reg_by_fest.get(fid, 0), "revenue": rupees(rev.get(fid, 0))}
                 for fid, c in top if fid in fests]

    recent = db.query(models.AdminAction).order_by(models.AdminAction.created_at.desc(), models.AdminAction.id.desc()).limit(8).all()
    return {
        "totals": {
            "users": n(U), "members": n(U, U.role == models.RoleEnum.user), "organizers": n(U, U.role == models.RoleEnum.organizer),
            "admins": n(U, U.role == models.RoleEnum.admin), "suspended": n(U, U.is_active == False),  # noqa: E712
            "verified_students": n(U, U.student_verified_until > now),
            "fests": n(F), "fests_live": n(F, F.status == models.FestStatusEnum.live),
            "events": n(E), "events_upcoming": n(E, E.date >= now, E.cancelled_at.is_(None)),
            "passes": n(P), "checked_in": n(P, P.checked_in == True),  # noqa: E712
            "registrations": n(R), "contingents": n(models.Contingent),
            "revenue": rupees(paid_total - refunded_total), "refunded": rupees(refunded_total), "payments": n(Pay, Pay.status == "paid"),
        },
        "week": {k: sum(d[k] for d in week) for k in ("signups", "passes", "registrations", "revenue")},
        "series": series,
        "queues": {
            "fests_in_review": n(F, F.review_status == "in_review"),
            "proofs": n(models.StudentVerification, models.StudentVerification.method == models.VerificationMethodEnum.proof,
                        models.StudentVerification.status == models.VerificationStatusEnum.pending),
            "city_events": n(E, E.event_type == models.EventTypeEnum.city, E.status == models.StatusEnum.pending),
            "refunds_failed": n(models.Refund, models.Refund.status == "failed"),
            "refunds_pending": n(models.Refund, models.Refund.status == "pending"),
            "payments_open": n(Pay, Pay.status == "created", Pay.created_at < now - timedelta(hours=1)),
        },
        "top_fests": top_fests,
        "recent_actions": [action_out(a) for a in recent],
        "settings": site.all_settings(db),
    }


# ─── fests ───────────────────────────────────────────────────────────────────

@router.get("/fests-all")
def all_fests(
    q: str = Query(default="", max_length=100),
    status: Optional[Literal["live", "draft"]] = None,
    review: Optional[Literal["draft", "in_review", "changes_requested", "approved", "rejected"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    """Every fest, with how big it is: events, passes, registrations, people at the gate, money and who runs it."""
    query = db.query(models.Fest)
    if q.strip():
        query = query.outerjoin(models.College, models.College.id == models.Fest.college_id).filter(or_(
            func.lower(models.Fest.name).like(like(q)), func.lower(models.Fest.slug).like(like(q)), func.lower(models.College.name).like(like(q))))
    if status:
        query = query.filter(models.Fest.status == status)
    if review:
        query = query.filter(models.Fest.review_status == review)
    rows, total = page_of(query, page, per_page, [models.Fest.created_at.desc(), models.Fest.id.desc()])
    ids = [f.id for f in rows] or [0]
    events = count_by(db, models.Event.fest_id, models.Event.fest_id.in_(ids))
    passes = count_by(db, models.FestPass.fest_id, models.FestPass.fest_id.in_(ids))
    inside = count_by(db, models.FestPass.fest_id, models.FestPass.fest_id.in_(ids), models.FestPass.checked_in == True)  # noqa: E712
    regs = {fid: c for fid, c in db.query(models.Event.fest_id, func.count(models.EventRegistration.id))
            .join(models.EventRegistration, models.EventRegistration.event_id == models.Event.id).filter(models.Event.fest_id.in_(ids)).group_by(models.Event.fest_id).all()}
    rev = revenue_by_fest(db, ids)
    owners: Dict[int, List[str]] = {}
    for m in db.query(models.FestMember).filter(models.FestMember.fest_id.in_(ids), models.FestMember.role == models.FestMemberRoleEnum.owner).all():
        owners.setdefault(m.fest_id, []).append(m.user.name if m.user else "?")
    return {"total": total, "items": [{
        "id": f.id, "slug": f.slug, "name": f.name, "college": f.college.name if f.college else None, "status": f.status.value,
        "review_status": f.review_status, "start_date": iso(f.start_date), "end_date": iso(f.end_date), "dates_tba": bool(f.dates_tba),
        "created_at": iso(f.created_at), "submitted_at": iso(f.submitted_at), "owners": owners.get(f.id, []),
        "events": events.get(f.id, 0), "passes": passes.get(f.id, 0), "checked_in": inside.get(f.id, 0),
        "registrations": regs.get(f.id, 0), "revenue": rupees(rev.get(f.id, 0)),
    } for f in rows]}


@router.get("/fests/{slug}/summary")
def fest_summary(slug: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    """One fest in full for the admin: its state, contacts, team, events with their numbers, and its money."""
    f = fest_by_slug(db, slug)
    events = db.query(models.Event).filter(models.Event.fest_id == f.id).order_by(models.Event.date).all()
    regs = count_by(db, models.EventRegistration.event_id, models.EventRegistration.event_id.in_([e.id for e in events] or [0]))
    members = db.query(models.FestMember).filter(models.FestMember.fest_id == f.id).order_by(models.FestMember.role, models.FestMember.id).all()
    pay = db.query(models.Payment).filter(models.Payment.fest_id == f.id)
    paid = pay.filter(models.Payment.status == "paid").all()
    link = db.query(models.ShortLink).filter(models.ShortLink.target_type == "fest", models.ShortLink.target_id == f.id).first()
    return {
        "id": f.id, "slug": f.slug, "name": f.name, "tagline": f.tagline, "status": f.status.value, "review_status": f.review_status,
        "review_note": f.review_note, "college": f.college.name if f.college else None, "start_date": iso(f.start_date), "end_date": iso(f.end_date),
        "dates_tba": bool(f.dates_tba), "created_at": iso(f.created_at), "submitted_at": iso(f.submitted_at), "reviewed_at": iso(f.reviewed_at),
        "banner_url": f.banner_url, "logo_url": f.logo_url, "short_link": link.name if link else None,
        "contacts": {"name": f.contact_name, "email": f.contact_email, "phone": f.contact_phone,
                     "faculty_name": f.faculty_name, "faculty_email": f.faculty_email, "faculty_phone": f.faculty_phone},
        "counts": {
            "passes": db.query(models.FestPass).filter(models.FestPass.fest_id == f.id).count(),
            "checked_in": db.query(models.FestPass).filter(models.FestPass.fest_id == f.id, models.FestPass.checked_in == True).count(),  # noqa: E712
            "blocked": db.query(models.FestPass).filter(models.FestPass.fest_id == f.id, models.FestPass.status == models.FestPassStatusEnum.blocked).count(),
            "registrations": sum(regs.values()), "contingents": db.query(models.Contingent).filter(models.Contingent.fest_id == f.id).count(),
            "announcements": db.query(models.Announcement).filter(models.Announcement.fest_id == f.id).count(),
            "members": len(members),
        },
        "money": {"collected": rupees(sum(p.amount_paise - p.refunded_paise for p in paid)), "refunded": rupees(sum(p.refunded_paise for p in paid)),
                  "payments": len(paid), "failed_refunds": db.query(models.Refund).join(models.Payment).filter(models.Payment.fest_id == f.id, models.Refund.status == "failed").count()},
        "members": [{"user_id": m.user_id, "name": m.user.name if m.user else None, "email": m.user.email if m.user else None,
                     "role": m.role.value, "title": m.title} for m in members],
        "events": [{"id": e.id, "title": e.title, "date": iso(e.date), "time": e.time, "location": e.location, "status": e.status.value if e.status else None,
                    "cancelled": e.cancelled_at is not None, "requires_registration": bool(e.requires_registration), "is_paid": bool(e.is_paid),
                    "registrations": regs.get(e.id, 0), "limit": e.registration_limit} for e in events],
    }


class FestStatusIn(BaseModel):
    status: Literal["live", "draft"]
    note: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]] = None


@router.post("/fests/{slug}/force-status")
def force_fest_status(slug: str, data: FestStatusIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Put a fest live straight away (approving it if it was not), or take it offline without sending it back for changes."""
    f = fest_by_slug(db, slug)
    if f.status.value == data.status:
        raise HTTPException(status_code=400, detail=f"The fest is already {'live' if data.status == 'live' else 'offline'}")
    if data.status == "live":
        f.status = models.FestStatusEnum.live
        if f.review_status != "approved":
            f.review_status, f.reviewed_by, f.reviewed_at = "approved", admin.id, datetime.utcnow()
        f.review_note = data.note or f.review_note
        notices.notify_many(db, notices.fest_director_ids(db, f.id), "fest_review", f"{f.name} is live",
                            f"HiveOut put {f.name} live. Students can now find it, get passes and register." + (f" Note: {data.note}" if data.note else ""),
                            link=f"/fests/{f.slug}", action="See the fest page")
    else:
        f.status = models.FestStatusEnum.draft
        notices.notify_many(db, notices.fest_director_ids(db, f.id), "fest_review", f"{f.name} is offline for now",
                            f"HiveOut took {f.name} offline for now. Passes and registrations stay as they are." + (f" Note: {data.note}" if data.note else ""),
                            link=notices.manage_link(f), action="Open the fest")
    admin_log.record(db, admin, "fest.force_live" if data.status == "live" else "fest.force_offline", "fest", f.slug,
                     f"{'Put' if data.status == 'live' else 'Took'} {f.name} {'live' if data.status == 'live' else 'offline'}", {"note": data.note})
    db.commit()
    return fest_summary(slug, db, admin)


# ─── events ──────────────────────────────────────────────────────────────────

@router.get("/events-all")
def all_events(
    q: str = Query(default="", max_length=100),
    type: Optional[Literal["fest", "city"]] = None,
    state: Optional[Literal["upcoming", "past", "cancelled", "pending", "rejected"]] = None,
    fest: Optional[str] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    E = models.Event
    query = db.query(E).outerjoin(models.Fest, models.Fest.id == E.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(E.title).like(like(q)), func.lower(models.Fest.name).like(like(q)), func.lower(E.location).like(like(q))))
    if type:
        query = query.filter(E.event_type == type)
    if fest:
        query = query.filter(models.Fest.slug == fest)
    now = datetime.utcnow()
    if state == "upcoming":
        query = query.filter(E.date >= now - timedelta(days=1), E.cancelled_at.is_(None))
    elif state == "past":
        query = query.filter(E.date < now - timedelta(days=1))
    elif state == "cancelled":
        query = query.filter(E.cancelled_at.isnot(None))
    elif state in ("pending", "rejected"):
        query = query.filter(E.status == state)
    order = [E.date.asc()] if state == "upcoming" else [E.date.desc()]
    rows, total = page_of(query, page, per_page, order + [E.id.desc()])
    regs = count_by(db, models.EventRegistration.event_id, models.EventRegistration.event_id.in_([e.id for e in rows] or [0]))
    return {"total": total, "items": [{
        "id": e.id, "title": e.title, "type": e.event_type.value, "fest_slug": e.fest.slug if e.fest else None, "fest_name": e.fest.name if e.fest else None,
        "organizer": user_brief(e.organizer), "date": iso(e.date), "time": e.time, "location": e.location, "category": e.category,
        "status": e.status.value if e.status else None, "cancelled": e.cancelled_at is not None, "cancel_reason": e.cancel_reason,
        "reject_reason": e.reject_reason, "requires_registration": bool(e.requires_registration), "is_paid": bool(e.is_paid),
        "price": e.price or 0, "limit": e.registration_limit, "registrations": regs.get(e.id, 0),
    } for e in rows]}


class ReasonIn(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]


@router.post("/events/{event_id}/cancel")
def admin_cancel_event(event_id: int, data: ReasonIn, background: BackgroundTasks, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Cancel any event: everyone registered is told and refunded in full, as when its organisers cancel it."""
    from app.routes import events as event_routes
    event = get_or_404(db, models.Event, event_id, "Event")
    admin_log.record(db, admin, "event.cancel", "event", event.id, f"Cancelled the event {event.title}", {"reason": data.reason})
    return event_routes.cancel_event(event_id, schemas.CancelEvent(reason=data.reason), background, db, admin)


@router.post("/events/{event_id}/restore")
def admin_restore_event(event_id: int, background: BackgroundTasks, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    from app.routes import events as event_routes
    event = get_or_404(db, models.Event, event_id, "Event")
    admin_log.record(db, admin, "event.restore", "event", event.id, f"Brought back the event {event.title}")
    return event_routes.restore_event(event_id, background, db, admin)


@router.delete("/events/{event_id}", status_code=204)
def admin_delete_event(event_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Remove an event nobody registered for."""
    from app.routes import events as event_routes
    event = get_or_404(db, models.Event, event_id, "Event")
    admin_log.record(db, admin, "event.delete", "event", event.id, f"Deleted the event {event.title}")
    event_routes.delete_event(event_id, db, admin)


# ─── people ──────────────────────────────────────────────────────────────────

@router.get("/users-list")
def users_list(
    q: str = Query(default="", max_length=100),
    role: Optional[Literal["user", "organizer", "admin"]] = None,
    state: Optional[Literal["active", "suspended"]] = None,
    student: Optional[Literal["yes", "no"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    U = models.User
    query = db.query(U)
    if q.strip():
        query = query.filter(or_(func.lower(U.email).like(like(q)), func.lower(U.name).like(like(q)), U.phone.like(like(q))))
    if role:
        query = query.filter(U.role == role)
    if state == "active":
        query = query.filter(U.is_active.isnot(False))
    elif state == "suspended":
        query = query.filter(U.is_active == False)  # noqa: E712
    now = datetime.utcnow()
    if student == "yes":
        query = query.filter(U.student_verified_until > now)
    elif student == "no":
        query = query.filter(or_(U.student_verified_until.is_(None), U.student_verified_until <= now))
    rows, total = page_of(query, page, per_page, [U.created_at.desc(), U.id.desc()])
    passes = count_by(db, models.FestPass.user_id, models.FestPass.user_id.in_([u.id for u in rows] or [0]))
    return {"total": total, "items": [{
        "id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role.value, "is_active": u.is_active is not False,
        "student_verified": u.is_student_verified, "created_at": iso(u.created_at), "google_linked": u.google_linked,
        "can_host_fests": bool(u.can_host_fests), "can_host_city_events": bool(u.can_host_city_events), "college_ids": u.college_ids,
        "passes": passes.get(u.id, 0),
    } for u in rows]}


@router.get("/users/{user_id}/activity")
def user_activity(user_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    """What a person has done on HiveOut: passes, registrations, payments, visiting colleges they lead, and their latest notices."""
    u = get_or_404(db, models.User, user_id, "User")
    passes = db.query(models.FestPass).filter(models.FestPass.user_id == u.id).order_by(models.FestPass.created_at.desc()).all()
    regs = (db.query(models.EventRegistration).join(models.FestPass).filter(models.FestPass.user_id == u.id)
            .order_by(models.EventRegistration.created_at.desc()).limit(100).all())
    pays = db.query(models.Payment).filter(models.Payment.user_id == u.id).order_by(models.Payment.id.desc()).limit(50).all()
    led = db.query(models.Contingent).filter(models.Contingent.leader_user_id == u.id).all()
    led_fests = {f.id: f for f in db.query(models.Fest).filter(models.Fest.id.in_({c.fest_id for c in led} or {0})).all()}
    notes = db.query(models.AccountNotice).filter(models.AccountNotice.user_id == u.id).order_by(models.AccountNotice.created_at.desc()).limit(30).all()
    actions = db.query(models.AdminAction).filter(models.AdminAction.target_type == "user", models.AdminAction.target_id == str(u.id)) \
        .order_by(models.AdminAction.created_at.desc()).limit(30).all()
    return {
        "passes": [pass_out(p) for p in passes],
        "registrations": [registration_out(r) for r in regs],
        "payments": [payment_out(p) for p in pays],
        "contingents": [{"id": c.id, "fest_slug": led_fests[c.fest_id].slug if c.fest_id in led_fests else None,
                         "fest_name": led_fests[c.fest_id].name if c.fest_id in led_fests else None, "college_name": c.college_name, "name": c.name, "status": c.status}
                        for c in led],
        "notices": [{"id": n.id, "kind": n.kind, "title": n.title, "created_at": iso(n.created_at), "read": n.read_at is not None} for n in notes],
        "admin_actions": [action_out(a) for a in actions],
    }


class StudentIn(BaseModel):
    verified: bool
    note: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]] = None


@router.post("/users/{user_id}/student")
def set_student(user_id: int, data: StudentIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Make someone a verified student for a year, or take that away (for example after a fake ID)."""
    u = get_or_404(db, models.User, user_id, "User")
    if data.verified:
        verify_user(db, u, u.college_id)
        alerts.student_decided(db, u.id, True, until=u.student_verified_until)
    else:
        if not u.is_student_verified:
            raise HTTPException(status_code=400, detail="This person is not a verified student")
        u.student_verified_until = None
        notices.notify(db, u.id, "student", "Your student status was removed",
                       "HiveOut removed the verified student status from your account." + (f" Reason: {data.note}" if data.note else "")
                       + " You can verify again from your profile.", link="/profile#student", action="Verify again")
    admin_log.record(db, admin, "student.grant" if data.verified else "student.revoke", "user", u.id,
                     f"{'Made' if data.verified else 'Removed'} {u.name} {'a verified student' if data.verified else 'as a verified student'}", {"note": data.note})
    db.commit()
    return {"verified": u.is_student_verified, "verified_until": iso(u.student_verified_until)}


@router.post("/users/{user_id}/reset-link")
def send_reset_link(user_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Email a person a link to choose a new password. The link goes only to their inbox, never to the admin."""
    from app.routes.auth import RESET_LINK_MINUTES, _token_hash
    u = get_or_404(db, models.User, user_id, "User")
    if not u.email:
        raise HTTPException(status_code=400, detail="This account has no email address")
    if u.is_active is False:
        raise HTTPException(status_code=400, detail="Switch the account back on first")
    now = datetime.utcnow()
    db.query(models.PasswordReset).filter(models.PasswordReset.user_id == u.id, models.PasswordReset.used_at.is_(None)).update({"used_at": now})
    token = secrets.token_urlsafe(32)
    db.add(models.PasswordReset(user_id=u.id, token_hash=_token_hash(token), created_at=now, expires_at=now + timedelta(minutes=RESET_LINK_MINUTES), ip="admin"))
    admin_log.record(db, admin, "user.reset_link", "user", u.id, f"Sent {u.name} a link to choose a new password")
    db.commit()
    send_password_reset(u.email, f"{site_url()}/reset-password?token={token}")
    return {"sent_to": u.email, "minutes": RESET_LINK_MINUTES}


class MessageIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]
    link: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]] = None
    email: bool = True


def _clean_link(link: Optional[str]) -> Optional[str]:
    if not link:
        return None
    if not (link.startswith("/") or link.startswith("https://")) or link.startswith("//"):
        raise HTTPException(status_code=400, detail="A link must be a page on the site (starting with /) or an https:// address")
    return link


@router.post("/users/{user_id}/message")
def message_user(user_id: int, data: MessageIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Send one person a message from HiveOut: under their bell, and by email unless switched off here."""
    u = get_or_404(db, models.User, user_id, "User")
    alerts.direct_message(db, [u.id], data.title, data.body, _clean_link(data.link), data.email)
    admin_log.record(db, admin, "user.message", "user", u.id, f"Sent {u.name} a message: {data.title}", {"body": data.body, "email": data.email})
    db.commit()
    return {"sent": 1}


class AdminRoleIn(BaseModel):
    admin: bool


@router.post("/users/{user_id}/admin")
def set_admin(user_id: int, data: AdminRoleIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Give someone admin access, or take it away. There is always at least one admin, and nobody changes their own access."""
    u = get_or_404(db, models.User, user_id, "User")
    if u.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot change your own admin access")
    if data.admin:
        if u.role == models.RoleEnum.admin:
            raise HTTPException(status_code=400, detail="This person is already an admin")
        if u.is_active is False:
            raise HTTPException(status_code=400, detail="Switch the account back on first")
        if db.query(models.FestMember).filter(models.FestMember.user_id == u.id).first():
            raise HTTPException(status_code=400, detail="This person is on a fest team. Admin accounts cannot be, so remove them from their teams first.")
        before = u.role.value
        u.role = models.RoleEnum.admin
    else:
        if u.role != models.RoleEnum.admin:
            raise HTTPException(status_code=400, detail="This person is not an admin")
        others = db.query(models.User).filter(models.User.role == models.RoleEnum.admin, models.User.is_active.isnot(False), models.User.id != u.id).count()
        if others < 1:
            raise HTTPException(status_code=400, detail="HiveOut needs at least one admin")
        before = "admin"
        u.role = models.RoleEnum.user
    revoke_user_sessions(db, u.id)   # they sign in again with their new access
    notices.notify(db, u.id, "account", "You are now a HiveOut admin" if data.admin else "Your admin access was removed",
                   "You can now open the admin console at /admin. Sign in again to start." if data.admin else
                   "Your HiveOut account no longer has admin access. You can keep using HiveOut as a member.",
                   link="/admin/login" if data.admin else "/", action="Open the admin console" if data.admin else "Open HiveOut")
    admin_log.record(db, admin, "user.admin_grant" if data.admin else "user.admin_revoke", "user", u.id,
                     f"{'Gave' if data.admin else 'Took'} admin access {'to' if data.admin else 'from'} {u.name}", {"from": before, "to": u.role.value})
    db.commit()
    return {"role": u.role.value}


class AnonymiseIn(BaseModel):
    confirm: Text   # the account's email, typed out


@router.post("/users/{user_id}/anonymise")
def anonymise(user_id: int, data: AnonymiseIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """
    Delete a person's personal data at their request: name, email, phone, birthday, sign-in methods and notices go; the account is
    switched off. Their passes, registrations and payments stay on the fests' records under "Deleted user", so totals still add up.
    """
    u = get_or_404(db, models.User, user_id, "User")
    if u.role == models.RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Take admin access away first")
    if (u.email or "").lower() != data.confirm.strip().lower():
        raise HTTPException(status_code=400, detail="Type the account's email address exactly to confirm")
    if db.query(models.FestMember).filter(models.FestMember.user_id == u.id, models.FestMember.role == models.FestMemberRoleEnum.owner).first():
        raise HTTPException(status_code=400, detail="This person directs a fest. Make someone else its director first.")
    revoke_user_sessions(db, u.id)
    db.query(models.AccountNotice).filter(models.AccountNotice.user_id == u.id).delete(synchronize_session=False)
    db.query(models.PasswordReset).filter(models.PasswordReset.user_id == u.id).delete(synchronize_session=False)
    for v in db.query(models.StudentVerification).filter(models.StudentVerification.user_id == u.id).all():
        v.document_data = None
    old = u.name
    u.name, u.first_name, u.last_name = "Deleted user", "Deleted", None
    u.email = u.phone = u.hashed_password = u.google_sub = None
    u.date_of_birth = None
    u.email_prefs = None
    u.is_active = False
    admin_log.record(db, admin, "user.anonymise", "user", u.id, f"Deleted the personal data of {old}")
    db.commit()
    return {"message": "Personal data deleted"}


# ─── passes and registrations ────────────────────────────────────────────────

def pass_out(p: models.FestPass) -> dict:
    return {"id": p.id, "user": user_brief(p.user), "fest_slug": p.fest.slug if p.fest else None, "fest_name": p.fest.name if p.fest else None,
            "status": p.status.value if p.status else "approved", "checked_in": bool(p.checked_in), "checked_in_at": iso(p.checked_in_at),
            "created_at": iso(p.created_at), "registrations": len(p.registrations or [])}


@router.get("/passes")
def list_passes(
    q: str = Query(default="", max_length=100), fest: Optional[str] = None,
    state: Optional[Literal["checked_in", "not_checked_in", "blocked"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    P = models.FestPass
    query = db.query(P).join(models.User, models.User.id == P.user_id).join(models.Fest, models.Fest.id == P.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(models.User.name).like(like(q)), func.lower(models.User.email).like(like(q)), P.qr_code == q.strip()))
    if fest:
        query = query.filter(models.Fest.slug == fest)
    if state == "checked_in":
        query = query.filter(P.checked_in == True)  # noqa: E712
    elif state == "not_checked_in":
        query = query.filter(P.checked_in.isnot(True))
    elif state == "blocked":
        query = query.filter(P.status == models.FestPassStatusEnum.blocked)
    rows, total = page_of(query, page, per_page, [P.created_at.desc(), P.id.desc()])
    return {"total": total, "items": [pass_out(p) for p in rows]}


class BlockIn(BaseModel):
    blocked: bool
    reason: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]] = None


@router.post("/passes/{pass_id}/block")
def block_pass(pass_id: int, data: BlockIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Stop a pass working at the gate (a shared or misused QR), or let it work again."""
    p = get_or_404(db, models.FestPass, pass_id, "Pass")
    p.status = models.FestPassStatusEnum.blocked if data.blocked else models.FestPassStatusEnum.approved
    fest = p.fest
    if data.blocked:
        notices.notify(db, p.user_id, "pass", f"Your pass for {fest.name if fest else 'a fest'} was blocked",
                       "Your entry pass no longer works at the gate." + (f" Reason: {data.reason}" if data.reason else "") + " Contact the fest's team if you think this is a mistake.",
                       link="/my-passes")
    else:
        notices.notify(db, p.user_id, "pass", f"Your pass for {fest.name if fest else 'a fest'} works again", "Your entry pass works at the gate again.", link="/my-passes", action="Show my pass")
    admin_log.record(db, admin, "pass.block" if data.blocked else "pass.unblock", "pass", p.id,
                     f"{'Blocked' if data.blocked else 'Unblocked'} the pass of {p.user.name if p.user else '?'} for {fest.name if fest else '?'}", {"reason": data.reason})
    db.commit()
    return pass_out(p)


@router.post("/passes/{pass_id}/undo-check-in")
def undo_check_in(pass_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Clear a gate scan made by mistake, so the pass can be scanned in again."""
    p = get_or_404(db, models.FestPass, pass_id, "Pass")
    if not p.checked_in:
        raise HTTPException(status_code=400, detail="This pass has not been scanned in")
    p.checked_in, p.checked_in_at, p.checked_in_by = False, None, None
    admin_log.record(db, admin, "pass.undo_check_in", "pass", p.id, f"Cleared the gate scan of {p.user.name if p.user else '?'} at {p.fest.name if p.fest else '?'}")
    db.commit()
    return pass_out(p)


def registration_out(r: models.EventRegistration) -> dict:
    e = r.event
    return {"id": r.id, "user": user_brief(r.fest_pass.user if r.fest_pass else None), "event_id": r.event_id, "event_title": e.title if e else None,
            "fest_slug": e.fest.slug if e and e.fest else None, "fest_name": e.fest.name if e and e.fest else None,
            "approval_status": r.approval_status.value, "payment_status": r.payment_status.value, "awaiting_payment": r.awaiting_payment,
            "amount_due": r.amount_due or 0, "team": r.team_name, "attended": bool(r.attended), "created_at": iso(r.created_at)}


@router.get("/registrations")
def list_registrations(
    q: str = Query(default="", max_length=100), fest: Optional[str] = None, event_id: Optional[int] = None,
    state: Optional[Literal["pending", "approved", "rejected", "awaiting_payment", "paid"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    R = models.EventRegistration
    query = db.query(R).join(models.FestPass, models.FestPass.id == R.fest_pass_id).join(models.User, models.User.id == models.FestPass.user_id) \
        .join(models.Event, models.Event.id == R.event_id).outerjoin(models.Fest, models.Fest.id == models.Event.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(models.User.name).like(like(q)), func.lower(models.User.email).like(like(q)), func.lower(models.Event.title).like(like(q))))
    if fest:
        query = query.filter(models.Fest.slug == fest)
    if event_id:
        query = query.filter(R.event_id == event_id)
    if state in ("pending", "approved", "rejected"):
        query = query.filter(R.approval_status == state)
    elif state == "awaiting_payment":
        query = query.filter(R.payment_status == models.RegPaymentStatusEnum.unpaid, R.amount_due > 0)
    elif state == "paid":
        query = query.filter(R.payment_status == models.RegPaymentStatusEnum.paid)
    rows, total = page_of(query, page, per_page, [R.created_at.desc(), R.id.desc()])
    return {"total": total, "items": [registration_out(r) for r in rows]}


class DecideIn(BaseModel):
    approve: bool


@router.post("/registrations/{reg_id}/decide")
def decide_registration(reg_id: int, data: DecideIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    r = get_or_404(db, models.EventRegistration, reg_id, "Registration")
    new = models.RegApprovalStatusEnum.approved if data.approve else models.RegApprovalStatusEnum.rejected
    if r.approval_status == new:
        raise HTTPException(status_code=400, detail=f"This registration is already {new.value}")
    r.approval_status = new
    alerts.registration_decided(db, r, data.approve)
    admin_log.record(db, admin, "registration.approve" if data.approve else "registration.reject", "registration", r.id,
                     f"{'Approved' if data.approve else 'Turned down'} {r.user_name or '?'} for {r.event.title if r.event else '?'}")
    db.commit()
    return registration_out(r)


@router.post("/registrations/{reg_id}/mark-paid")
def mark_registration_paid(reg_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Record a payment made outside HiveOut (cash at the desk, a bank transfer) so the seat is confirmed."""
    r = get_or_404(db, models.EventRegistration, reg_id, "Registration")
    if r.payment_status == models.RegPaymentStatusEnum.paid:
        raise HTTPException(status_code=400, detail="This registration is already paid")
    r.payment_status, r.hold_expires_at = models.RegPaymentStatusEnum.paid, None
    notices.notify(db, notices.registration_user_id(r), "payment", f"Payment recorded: {r.event.title if r.event else 'your event'}",
                   "Your payment was recorded and your seat is confirmed.", link="/my-passes", action="See my registrations")
    admin_log.record(db, admin, "registration.mark_paid", "registration", r.id, f"Marked {r.user_name or '?'} as paid for {r.event.title if r.event else '?'}")
    db.commit()
    return registration_out(r)


class RemoveRegIn(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=200)]
    refund: bool = True


@router.post("/registrations/{reg_id}/remove")
def remove_registration(reg_id: int, data: RemoveRegIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Take someone off an event, refunding what they paid online unless told not to. The next person waiting gets the seat."""
    r = get_or_404(db, models.EventRegistration, reg_id, "Registration")
    who, title, uid = r.user_name, r.event.title if r.event else "the event", notices.registration_user_id(r)
    payments.remove_registration(db, r, data.reason, refund=data.refund, by_user_id=admin.id)
    notices.notify(db, uid, "registration", f"Removed from {title}", f"You were taken off {title}. Reason: {data.reason}."
                   + (" Anything you paid online is being refunded." if data.refund else ""), link="/my-passes")
    admin_log.record(db, admin, "registration.remove", "registration", reg_id, f"Took {who or '?'} off {title}", {"reason": data.reason, "refund": data.refund})
    db.commit()
    return {"message": "Removed"}


# ─── money ───────────────────────────────────────────────────────────────────

def payment_out(p: models.Payment) -> dict:
    fest = getattr(p, "_fest", None)
    return {"id": p.id, "order_id": p.order_id, "purpose": p.purpose, "description": p.description, "user": user_brief(p.user),
            "fest_id": p.fest_id, "fest_slug": fest.slug if fest else None, "fest_name": fest.name if fest else None,
            "event_id": p.event_id, "event_title": p.event_title, "amount": rupees(p.amount_paise), "status": p.status, "method": p.method,
            "paid_at": iso(p.paid_at), "created_at": iso(p.created_at), "refunded": rupees(p.refunded_paise),
            "refundable": rupees(payments.refundable_paise(p)) if p.status == "paid" else 0,
            "refunds": [{"id": r.id, "amount": rupees(r.amount_paise), "status": r.status, "reason": r.reason, "note": r.note, "created_at": iso(r.created_at)} for r in p.refunds]}


def _with_fests(db: Session, rows: List[models.Payment]) -> List[models.Payment]:
    fests = {f.id: f for f in db.query(models.Fest).filter(models.Fest.id.in_({p.fest_id for p in rows} or {0})).all()}
    for p in rows:
        p._fest = fests.get(p.fest_id)
    return rows


@router.get("/payments")
def list_payments(
    q: str = Query(default="", max_length=100), fest: Optional[str] = None,
    status: Optional[Literal["paid", "created", "failed", "expired", "refunded", "refund_failed"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    Pay = models.Payment
    query = db.query(Pay).join(models.User, models.User.id == Pay.user_id).join(models.Fest, models.Fest.id == Pay.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(models.User.name).like(like(q)), func.lower(models.User.email).like(like(q)), Pay.order_id == q.strip(),
                                 func.lower(Pay.description).like(like(q))))
    if fest:
        query = query.filter(models.Fest.slug == fest)
    if status == "refunded":
        query = query.filter(Pay.id.in_(db.query(models.Refund.payment_id).filter(models.Refund.status.in_(["pending", "done"]))))
    elif status == "refund_failed":
        query = query.filter(Pay.id.in_(db.query(models.Refund.payment_id).filter(models.Refund.status == "failed")))
    elif status:
        query = query.filter(Pay.status == status)
    rows, total = page_of(query, page, per_page, [Pay.id.desc()])
    paid = db.query(func.coalesce(func.sum(Pay.amount_paise), 0)).filter(Pay.status == "paid").scalar() or 0
    back = db.query(func.coalesce(func.sum(models.Refund.amount_paise), 0)).filter(models.Refund.status.in_(["pending", "done"])).scalar() or 0
    return {"total": total, "items": [payment_out(p) for p in _with_fests(db, rows)],
            "summary": {"collected": rupees(paid - back), "refunded": rupees(back),
                        "failed_refunds": db.query(models.Refund).filter(models.Refund.status == "failed").count(), "gateway": payments.enabled()}}


class RefundIn(BaseModel):
    amount: Optional[float] = Field(default=None, gt=0)
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=200)]


@router.post("/payments/{payment_id}/refund")
def refund_payment(payment_id: int, data: RefundIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    p = get_or_404(db, models.Payment, payment_id, "Payment")
    if p.status != "paid":
        raise HTTPException(status_code=400, detail="Only a payment that went through can be refunded")
    left = payments.refundable_paise(p)
    amount = to_paise(data.amount) if data.amount else left
    if left < 100:
        raise HTTPException(status_code=400, detail="Everything has already been refunded")
    if amount < 100 or amount > left:
        raise HTTPException(status_code=400, detail=f"You can refund between ₹1 and ₹{left / 100:,.2f}")
    r = payments.refund_payment(db, p, amount, data.reason, admin.id)
    admin_log.record(db, admin, "payment.refund", "payment", p.id, f"Refunded ₹{amount / 100:,.2f} of order {p.order_id}", {"reason": data.reason, "status": r.status})
    db.commit()
    if r.status == "failed":
        raise HTTPException(status_code=502, detail=r.note or "The payment service could not send the refund")
    db.refresh(p)
    return payment_out(_with_fests(db, [p])[0])


@router.post("/payments/{payment_id}/refresh")
def refresh_payment(payment_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Ask the payment service again where this payment and its refunds stand."""
    p = get_or_404(db, models.Payment, payment_id, "Payment")
    try:
        payments.sync(db, p)
        payments.check_refunds(db, p)
    except cashfree.GatewayError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    db.commit()
    db.refresh(p)
    return payment_out(_with_fests(db, [p])[0])


# ─── visiting colleges ───────────────────────────────────────────────────────

@router.get("/contingents")
def list_contingents(
    q: str = Query(default="", max_length=100), fest: Optional[str] = None,
    status: Optional[Literal["pending", "approved", "rejected", "withdrawn"]] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    C = models.Contingent
    query = db.query(C).join(models.Fest, models.Fest.id == C.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(C.college_name).like(like(q)), func.lower(C.name).like(like(q)), func.lower(C.code).like(like(q))))
    if fest:
        query = query.filter(models.Fest.slug == fest)
    if status:
        query = query.filter(C.status == status)
    rows, total = page_of(query, page, per_page, [C.created_at.desc(), C.id.desc()])
    fests = {f.id: f for f in db.query(models.Fest).filter(models.Fest.id.in_({c.fest_id for c in rows} or {0})).all()}
    return {"total": total, "items": [{
        "id": c.id, "fest_slug": fests[c.fest_id].slug if c.fest_id in fests else None, "fest_name": fests[c.fest_id].name if c.fest_id in fests else None,
        "college_name": c.college_name, "name": c.name, "code": c.code, "status": c.status, "leader": user_brief(c.leader),
        "members": len(c.members or []), "created_at": iso(c.created_at),
    } for c in rows]}


# ─── announcements and messages from HiveOut ─────────────────────────────────

@router.get("/announcements")
def list_announcements(
    q: str = Query(default="", max_length=100), fest: Optional[str] = None,
    page: int = Query(default=1, ge=1), per_page: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    A = models.Announcement
    query = db.query(A).join(models.Fest, models.Fest.id == A.fest_id)
    if q.strip():
        query = query.filter(or_(func.lower(A.title).like(like(q)), func.lower(A.body).like(like(q)), func.lower(models.Fest.name).like(like(q))))
    if fest:
        query = query.filter(models.Fest.slug == fest)
    rows, total = page_of(query, page, per_page, [A.created_at.desc(), A.id.desc()])
    authors = {u.id: u for u in db.query(models.User).filter(models.User.id.in_({a.author_id for a in rows} or {0})).all()}
    return {"total": total, "items": [{
        "id": a.id, "fest_slug": a.fest.slug if a.fest else None, "fest_name": a.fest.name if a.fest else None, "event_title": a.event.title if a.event else None,
        "title": a.title, "body": a.body, "author": user_brief(authors.get(a.author_id)), "emailed": a.email_requested,
        "emails_sent": a.emails_sent, "emails_failed": a.emails_failed, "created_at": iso(a.created_at),
    } for a in rows]}


@router.delete("/announcements/{announcement_id}", status_code=204)
def delete_announcement(announcement_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Take down an announcement that should not be there. Emails already sent cannot be called back."""
    a = get_or_404(db, models.Announcement, announcement_id, "Announcement")
    admin_log.record(db, admin, "announcement.delete", "fest", a.fest.slug if a.fest else a.fest_id, f"Took down the announcement \"{a.title}\"", {"body": a.body})
    db.delete(a)
    db.commit()


AUDIENCES = Literal["everyone", "students", "organizers", "members", "fest_passes", "fest_team"]


def _audience(db: Session, audience: str, fest_slug: Optional[str]):
    U = models.User
    q = db.query(U.id).filter(U.is_active.isnot(False), U.role != models.RoleEnum.admin)
    if audience == "students":
        q = q.filter(U.student_verified_until > datetime.utcnow())
    elif audience == "organizers":
        q = q.filter(U.role == models.RoleEnum.organizer)
    elif audience == "members":
        q = q.filter(U.role == models.RoleEnum.user)
    elif audience in ("fest_passes", "fest_team"):
        if not fest_slug:
            raise HTTPException(status_code=400, detail="Pick a fest")
        fest = fest_by_slug(db, fest_slug)
        if audience == "fest_passes":
            q = q.filter(U.id.in_(db.query(models.FestPass.user_id).filter(models.FestPass.fest_id == fest.id, models.FestPass.status == models.FestPassStatusEnum.approved)))
        else:
            q = q.filter(U.id.in_(db.query(models.FestMember.user_id).filter(models.FestMember.fest_id == fest.id)))
    return q


@router.get("/broadcast/audience")
def broadcast_audience(audience: AUDIENCES, fest: Optional[str] = None, db: Session = Depends(get_db), _=Depends(require_admin)):
    return {"count": _audience(db, audience, fest).count()}


class BroadcastIn(MessageIn):
    audience: AUDIENCES
    fest: Optional[str] = None
    email: bool = False


MAX_BROADCAST = int(os.getenv("MAX_BROADCAST", "20000"))


@router.post("/broadcast")
def broadcast(data: BroadcastIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """A message from HiveOut to many people at once, under their bell and, if chosen, by email (only to those who allow announcements)."""
    ids = [uid for (uid,) in _audience(db, data.audience, data.fest).all()]
    if not ids:
        raise HTTPException(status_code=400, detail="Nobody is in that audience")
    if len(ids) > MAX_BROADCAST:
        raise HTTPException(status_code=400, detail=f"That is {len(ids):,} people. Narrow the audience to at most {MAX_BROADCAST:,}.")
    sent = alerts.direct_message(db, ids, data.title, data.body, _clean_link(data.link), data.email)
    admin_log.record(db, admin, "broadcast", "audience", data.audience if not data.fest else f"{data.audience}:{data.fest}",
                     f"Sent \"{data.title}\" to {sent} people", {"body": data.body, "email": data.email, "link": data.link})
    db.commit()
    return {"sent": sent}


# ─── short links ─────────────────────────────────────────────────────────────

@router.get("/short-links")
def list_short_links(q: str = Query(default="", max_length=60), db: Session = Depends(get_db), _=Depends(require_admin)):
    query = db.query(models.ShortLink)
    if q.strip():
        query = query.filter(models.ShortLink.name.like(like(q)))
    rows = query.order_by(models.ShortLink.created_at.desc()).limit(300).all()
    fests = {f.id: f for f in db.query(models.Fest).filter(models.Fest.id.in_({r.target_id for r in rows if r.target_type == "fest"} or {0})).all()}
    events = {e.id: e for e in db.query(models.Event).filter(models.Event.id.in_({r.target_id for r in rows if r.target_type == "event"} or {0})).all()}
    people = {u.id: u for u in db.query(models.User).filter(models.User.id.in_({r.created_by for r in rows if r.created_by} or {0})).all()}

    def target(r):
        t = fests.get(r.target_id) if r.target_type == "fest" else events.get(r.target_id)
        if t is None:
            return None, None
        return (t.name, f"/fests/{t.slug}") if r.target_type == "fest" else (t.title, f"/events/{t.id}")

    out = []
    for r in rows:
        name, path = target(r)
        out.append({"name": r.name, "target_type": r.target_type, "target_id": r.target_id, "target_name": name, "target_path": path,
                    "created_by": user_brief(people.get(r.created_by)), "created_at": iso(r.created_at)})
    return {"total": len(out), "items": out}


# ─── site switches ───────────────────────────────────────────────────────────

class BannerIn(BaseModel):
    on: bool = False
    text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    link: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    tone: Literal["info", "warn", "ok"] = "info"


class SettingsIn(BaseModel):
    banner: Optional[BannerIn] = None
    signups_open: Optional[bool] = None
    fest_submissions_open: Optional[bool] = None
    payments_open: Optional[bool] = None


@router.get("/settings")
def get_settings(db: Session = Depends(get_db), _=Depends(require_admin)):
    return site.all_settings(db)


@router.put("/settings")
def put_settings(data: SettingsIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    changes = data.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Nothing to change")
    if "banner" in changes:
        b = changes["banner"]
        if b["on"] and not b["text"]:
            raise HTTPException(status_code=400, detail="Write the banner's text first")
        if b["link"]:
            _clean_link(b["link"])
    for key, value in changes.items():
        site.put(db, key, value, admin.id)
    words = {"signups_open": ("Opened", "Paused", "new accounts"), "fest_submissions_open": ("Opened", "Paused", "fest submissions"),
             "payments_open": ("Opened", "Paused", "online payments")}
    summary = "; ".join(
        (f"{'Showed' if v['on'] else 'Hid'} the site banner" if k == "banner" else f"{words[k][0] if v else words[k][1]} {words[k][2]}")
        for k, v in changes.items())
    admin_log.record(db, admin, "site.settings", "site", None, summary, changes)
    db.commit()
    return site.all_settings(db)


# ─── the system ──────────────────────────────────────────────────────────────

@router.get("/system")
def system(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Is everything connected: email, payments, reminders, the database and its schema version."""
    from app.database import engine
    try:
        revision = db.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except Exception:
        db.rollback()
        revision = None
    gateway = cashfree.client()
    return {
        "mail": {"configured": bool(os.getenv("BREVO_API_KEY") and os.getenv("MAIL_FROM_EMAIL")), "from": os.getenv("MAIL_FROM_EMAIL") or None},
        "payments": {"configured": payments.enabled(), "mode": gateway.env if gateway else None},
        "google_sign_in": bool(os.getenv("GOOGLE_CLIENT_ID")),
        "reminders": {"running": reminders._stop is not None, "every_minutes": float(os.getenv("REMINDER_MINUTES", "15"))},
        "database": {"engine": engine.dialect.name, "revision": revision},
        "environment": os.getenv("APP_ENV", "development"),
        "site_url": site_url(),
        "notices": {"total": db.query(models.AccountNotice).count(),
                    "last_day": db.query(models.AccountNotice).filter(models.AccountNotice.created_at > datetime.utcnow() - timedelta(days=1)).count()},
    }


@router.post("/system/test-email")
def test_email(db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Send a test email to the signed-in admin, straight away, and say whether it went."""
    from app import mailer
    if not admin.email:
        raise HTTPException(status_code=400, detail="Your account has no email address")
    if not (os.getenv("BREVO_API_KEY") and os.getenv("MAIL_FROM_EMAIL")):
        raise HTTPException(status_code=400, detail="Email is not set up: add BREVO_API_KEY and MAIL_FROM_EMAIL to the server's settings")
    body_text, html = mailer.render(notices.first_name(admin), "HiveOut test email",
                               "This is a test from the admin console. If you are reading it, email from HiveOut works.", "/admin/system", "Open the console")
    try:
        mailer.send_email(admin.email, "HiveOut test email", body_text, html)
    except mailer.MailNotConfigured:
        raise HTTPException(status_code=400, detail="Email is not set up: add BREVO_API_KEY and MAIL_FROM_EMAIL to the server's settings")
    except mailer.MailFailed as exc:
        raise HTTPException(status_code=502, detail=f"The email service refused it: {exc}")
    return {"sent_to": admin.email}


@router.post("/system/run-reminders")
def run_reminders(db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Send any day-before reminders that are due now, without waiting for the next scheduled run."""
    result = reminders.run_once(db)
    admin_log.record(db, admin, "system.reminders", "site", None, f"Ran reminders by hand: {result['events']} event(s), {result['people']} people")
    db.commit()
    return result


# ─── the logs ────────────────────────────────────────────────────────────────

def action_out(a: models.AdminAction) -> dict:
    return {"id": a.id, "admin": user_brief(a.admin), "action": a.action, "target_type": a.target_type, "target_id": a.target_id,
            "summary": a.summary, "detail": a.detail, "created_at": iso(a.created_at)}


@router.get("/audit")
def audit_log(
    q: str = Query(default="", max_length=100), action: Optional[str] = Query(default=None, max_length=60),
    target_type: Optional[str] = Query(default=None, max_length=30), target_id: Optional[str] = Query(default=None, max_length=60),
    page: int = Query(default=1, ge=1), per_page: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    A = models.AdminAction
    query = db.query(A)
    if q.strip():
        query = query.filter(func.lower(A.summary).like(like(q)))
    if action:
        query = query.filter(A.action.like(f"{action}%"))
    if target_type:
        query = query.filter(A.target_type == target_type)
    if target_id:
        query = query.filter(A.target_id == target_id)
    rows, total = page_of(query, page, per_page, [A.created_at.desc(), A.id.desc()])
    return {"total": total, "items": [action_out(a) for a in rows]}


@router.get("/notices")
def notices_log(
    q: str = Query(default="", max_length=100), kind: Optional[str] = Query(default=None, max_length=30),
    page: int = Query(default=1, ge=1), per_page: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db), _=Depends(require_admin),
):
    """Every notice HiveOut sent, newest first: to check that someone was told."""
    N = models.AccountNotice
    query = db.query(N).join(models.User, models.User.id == N.user_id)
    if q.strip():
        query = query.filter(or_(func.lower(models.User.email).like(like(q)), func.lower(models.User.name).like(like(q)), func.lower(N.title).like(like(q))))
    if kind:
        query = query.filter(N.kind == kind)
    rows, total = page_of(query, page, per_page, [N.created_at.desc(), N.id.desc()])
    people = {u.id: u for u in db.query(models.User).filter(models.User.id.in_({n.user_id for n in rows} or {0})).all()}
    return {"total": total, "items": [{"id": n.id, "user": user_brief(people.get(n.user_id)), "kind": n.kind, "group": notices.group_of(n.kind),
                                       "title": n.title, "body": n.body, "link": n.link, "created_at": iso(n.created_at), "read": n.read_at is not None} for n in rows]}


# ─── public: what every page needs to know ───────────────────────────────────

public_router = APIRouter()


@public_router.get("/site")
def public_site(db: Session = Depends(get_db)):
    """The banner to show over every page, and whether signing up is open. Nothing private."""
    settings = site.all_settings(db)
    banner = settings["banner"]
    return {"banner": banner if banner.get("on") and banner.get("text") else None, "signups_open": bool(settings["signups_open"])}
