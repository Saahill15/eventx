from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from datetime import datetime
from app.database import get_db
from app import admin_log, alerts, models, schemas
from app.auth.dependencies import require_admin
from app.auth.sessions import revoke_user_sessions
from app.routes.student import verify_user
from app.fest_review import fest_missing

router = APIRouter()

@router.get("/overview", response_model=schemas.AdminOverview)
def overview(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Headline numbers for the admin dashboard."""
    def count(model, *conds):
        return db.query(func.count(model.id)).filter(*conds).scalar() or 0
    U, F, C, E = models.User, models.Fest, models.College, models.Event
    return schemas.AdminOverview(
        members=count(U, U.role == models.RoleEnum.user),
        organizers=count(U, U.role == models.RoleEnum.organizer),
        admins=count(U, U.role == models.RoleEnum.admin),
        suspended=count(U, U.is_active == False),  # noqa: E712
        partner_colleges=count(C, C.partner_status == "partner"),
        prospect_colleges=count(C, C.partner_status != "partner"),
        fests_live=count(F, F.status == models.FestStatusEnum.live),
        fests_in_review=count(F, F.review_status == "in_review"),
        fests_changes_requested=count(F, F.review_status == "changes_requested"),
        fests_draft=count(F, F.review_status == "draft"),
        events_total=count(E),
        city_events_pending=count(E, E.event_type == models.EventTypeEnum.city, E.status == models.StatusEnum.pending),
        registrations=count(models.EventRegistration),
        fest_passes=count(models.FestPass),
        verifications_pending=count(
            models.StudentVerification,
            models.StudentVerification.method == models.VerificationMethodEnum.proof,
            models.StudentVerification.status == models.VerificationStatusEnum.pending,
        ),
        verified_students=count(U, U.student_verified_until > datetime.utcnow()),
    )


@router.get("/security-log", response_model=List[schemas.AuthEventOut])
def security_log(
    limit: int = Query(default=100, ge=1, le=500),
    failed_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Recent sign-in attempts (newest first): who tried, from where, and what happened."""
    q = db.query(models.AuthEvent)
    if failed_only:
        q = q.filter(models.AuthEvent.success == False)  # noqa: E712
    return q.order_by(models.AuthEvent.at.desc(), models.AuthEvent.id.desc()).limit(limit).all()


@router.get("/users/{user_id}", response_model=schemas.AdminUserDetail)
def user_detail(user_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Everything an admin needs about one account: profile, sign-ins, sessions, student status, organiser access and fest teams."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    now = datetime.utcnow()

    sessions = (
        db.query(models.AuthSession)
        .filter(models.AuthSession.user_id == user.id, models.AuthSession.revoked_at.is_(None), models.AuthSession.expires_at > now)
        .order_by(models.AuthSession.last_seen_at.desc())
        .all()
    )
    sign_ins = (
        db.query(models.AuthEvent)
        .filter(models.AuthEvent.user_id == user.id)
        .order_by(models.AuthEvent.at.desc(), models.AuthEvent.id.desc())
        .limit(10)
        .all()
    )
    latest = (
        db.query(models.StudentVerification)
        .filter(models.StudentVerification.user_id == user.id)
        .order_by(models.StudentVerification.created_at.desc())
        .first()
    )
    memberships = (
        db.query(models.FestMember)
        .filter(models.FestMember.user_id == user.id)
        .order_by(models.FestMember.created_at.desc())
        .all()
    )
    home_college = db.query(models.College).filter(models.College.id == user.college_id).first() if user.college_id else None
    college_names = [c.name for c in db.query(models.College).filter(models.College.id.in_(user.college_ids or [0])).order_by(models.College.name).all()]

    return schemas.AdminUserDetail(
        id=user.id, name=user.name, first_name=user.first_name, last_name=user.last_name, email=user.email, phone=user.phone,
        date_of_birth=user.date_of_birth, role=user.role.value, is_active=user.is_active is not False, created_at=user.created_at,
        terms_accepted_at=user.terms_accepted_at, interests_set=bool(user.interests_set), study_year=user.study_year,
        home_college=home_college.name if home_college else None, has_password=user.has_password, google_linked=user.google_linked,
        can_host_fests=bool(user.can_host_fests), can_host_city_events=bool(user.can_host_city_events),
        colleges=college_names,
        student=schemas.AdminStudentInfo(
            verified=user.is_student_verified, verified_until=user.student_verified_until,
            latest_method=latest.method.value if latest else None, latest_status=latest.status.value if latest else None,
            latest_at=latest.created_at if latest else None,
            latest_college=(latest.college.name if latest and latest.college else None),
            latest_reject_reason=latest.reject_reason if latest else None,
        ),
        active_sessions=[schemas.AdminSession(created_at=s.created_at, last_seen_at=s.last_seen_at, expires_at=s.expires_at, ip=s.ip, user_agent=s.user_agent) for s in sessions],
        last_seen_at=sessions[0].last_seen_at if sessions else None,
        recent_sign_ins=[schemas.AdminSignIn(at=e.at, portal=e.portal, success=e.success, reason=e.reason, ip=e.ip) for e in sign_ins],
        fests=[schemas.AdminUserFest(slug=m.fest.slug, name=m.fest.name, my_role=m.role.value, status=m.fest.status.value, review_status=m.fest.review_status) for m in memberships if m.fest],
    )


@router.patch("/users/{user_id}/profile", response_model=schemas.AdminUserDetail)
def update_user_profile(user_id: int, data: schemas.AdminProfileUpdate, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Correct a person's name, phone, date of birth, study year or home college. Email, password and roles stay out of reach."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    updates = data.model_dump(exclude_unset=True)
    if updates.get("college_id") is not None and not db.query(models.College).filter(models.College.id == updates["college_id"]).first():
        raise HTTPException(status_code=400, detail="College not found")
    if updates.get("phone"):
        taken = db.query(models.User).filter(models.User.phone == updates["phone"], models.User.id != user.id).first()
        if taken:
            raise HTTPException(status_code=400, detail="That phone number is already in use")
    if "first_name" in updates or "last_name" in updates:
        first = updates.get("first_name", user.first_name) or ""
        last = updates.get("last_name", user.last_name) or ""
        user.name = f"{first} {last}".strip() or user.name
    for field, value in updates.items():
        if field in ("first_name", "last_name") and value is None:
            continue
        if field == "college_id":
            user.college_id = value
        else:
            setattr(user, field, value)
    admin_log.record(db, admin, "user.edit_profile", "user", user.id, f"Edited the profile of {user.name}", {"fields": sorted(updates)})
    db.commit()
    return user_detail(user.id, db, admin)


@router.get("/users", response_model=List[schemas.AdminUserOut])
def search_users(
    q: str = Query(default="", max_length=100),
    role: Optional[str] = Query(default=None, pattern="^(user|organizer|admin)$"),
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Find accounts by name or email so an admin can promote them. Shows at most 50."""
    query = db.query(models.User)
    term = q.strip().lower()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(func.lower(models.User.email).like(like), func.lower(models.User.name).like(like)))
    if role:
        query = query.filter(models.User.role == role)
    return query.order_by(models.User.created_at.desc()).limit(50).all()


@router.post("/users/{user_id}/active", response_model=schemas.AdminUserOut)
def set_user_active(
    user_id: int,
    data: schemas.ActiveChange,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_admin),
):
    """Suspend an account (it can no longer sign in or use the API) or switch it back on."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot suspend your own account")
    if user.role == models.RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Admin accounts cannot be suspended here")
    changed = bool(user.is_active is not False) != bool(data.is_active)
    if changed and not data.is_active:
        alerts.account_suspended(db, user, False)   # told while the account can still receive email
    user.is_active = data.is_active
    if changed and data.is_active:
        alerts.account_suspended(db, user, True)
    if not data.is_active:
        revoke_user_sessions(db, user.id)
    if changed:
        admin_log.record(db, admin, "user.reactivate" if data.is_active else "user.suspend", "user", user.id,
                         f"{'Switched back on' if data.is_active else 'Suspended'} {user.name}")
    db.commit()
    db.refresh(user)
    return user


def _valid_partner_colleges(db: Session, ids: List[int]) -> List[models.College]:
    colleges = db.query(models.College).filter(models.College.id.in_(ids)).all() if ids else []
    if not ids or len(colleges) != len(set(ids)):
        raise HTTPException(status_code=400, detail="Pick at least one existing college")
    not_partner = [c.name for c in colleges if c.partner_status != "partner"]
    if not_partner:
        raise HTTPException(status_code=400, detail="Not a partner college yet: " + ", ".join(not_partner))
    return colleges


@router.post("/users/{user_id}/role", response_model=schemas.AdminUserOut)
def set_user_role(
    user_id: int,
    data: schemas.RoleChange,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_admin),
):
    """
    Make an account an organiser for one or more partner colleges, or return it to a normal member.
    Admins are not managed here.
    """
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")
    if user.role == models.RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Admin accounts cannot be changed here")
    new_role = models.RoleEnum(data.role)
    if new_role == models.RoleEnum.user:
        owns_fest = (
            db.query(models.FestMember)
            .filter(models.FestMember.user_id == user.id, models.FestMember.role == models.FestMemberRoleEnum.owner)
            .first()
        )
        if owns_fest:
            raise HTTPException(status_code=400, detail="This person owns a fest. Transfer the fest to someone else before removing organiser access.")
        user.organizer_colleges.clear()
        user.can_host_fests = False
        user.can_host_city_events = False
    else:
        # Colleges only matter for fests. A city-events-only organiser needs none
        colleges = _valid_partner_colleges(db, data.college_ids) if data.can_host_fests else []
        user.organizer_colleges.clear()
        db.flush()
        for c in colleges:
            user.organizer_colleges.append(models.OrganizerCollege(college_id=c.id))
        user.can_host_fests = data.can_host_fests
        user.can_host_city_events = data.can_host_city_events
    if new_role == models.RoleEnum.organizer and user.role != models.RoleEnum.organizer:
        user.organizer_welcome_pending = True  # shown once, the next time they open the site
    alerts.role_changed(db, user, new_role.value, user.role.value if user.role else "user")
    admin_log.record(db, admin, "user.role", "user", user.id, f"Set {user.name} to {new_role.value}",
                     {"from": user.role.value if user.role else None, "to": new_role.value, "can_host_fests": data.can_host_fests,
                      "can_host_city_events": data.can_host_city_events, "college_ids": data.college_ids})
    user.role = new_role
    if new_role == models.RoleEnum.user:
        revoke_user_sessions(db, user.id)  # losing access takes effect at once. Gaining it needs no new sign-in: the role is read on every request
    db.commit()
    db.refresh(user)
    return user


@router.post("/users/{user_id}/sign-out")
def sign_out_user(user_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """End every session of an account (for example after a lost phone)."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role == models.RoleEnum.admin and user.id != admin.id:
        raise HTTPException(status_code=400, detail="Admin accounts cannot be managed here")
    ended = revoke_user_sessions(db, user.id)
    admin_log.record(db, admin, "user.sign_out", "user", user.id, f"Signed {user.name} out everywhere ({ended} session{'s' if ended != 1 else ''})")
    db.commit()
    return {"message": "Signed out", "sessions_ended": ended}


@router.put("/users/{user_id}/permissions", response_model=schemas.AdminUserOut)
def set_organizer_permissions(
    user_id: int,
    data: schemas.PermissionChange,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_admin),
):
    """Switch fest hosting and city events on or off for one organiser. Each one is independent."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user or user.role != models.RoleEnum.organizer:
        raise HTTPException(status_code=404, detail="Organiser not found")
    user.can_host_fests = data.can_host_fests
    user.can_host_city_events = data.can_host_city_events
    admin_log.record(db, admin, "user.permissions", "user", user.id, f"Changed what {user.name} may host",
                     {"can_host_fests": data.can_host_fests, "can_host_city_events": data.can_host_city_events})
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}/colleges", response_model=schemas.AdminUserOut)
def set_organizer_colleges(user_id: int, data: schemas.CollegeAssignment, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Change which colleges an existing organiser may list fests for."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user or user.role != models.RoleEnum.organizer:
        raise HTTPException(status_code=404, detail="Organiser not found")
    colleges = _valid_partner_colleges(db, data.college_ids)
    user.organizer_colleges.clear()
    db.flush()
    for c in colleges:
        user.organizer_colleges.append(models.OrganizerCollege(college_id=c.id))
    admin_log.record(db, admin, "user.colleges", "user", user.id, f"Changed the colleges {user.name} can list fests for", {"college_ids": data.college_ids})
    db.commit()
    db.refresh(user)
    return user


# ─── Colleges (partnership details) ──────────────────────────────────────────

@router.get("/colleges", response_model=List[schemas.CollegeAdminOut])
def list_colleges_admin(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Every college with its private partnership details."""
    return db.query(models.College).order_by(models.College.name).all()


# ─── Fest review ─────────────────────────────────────────────────────────────

def _review_view(db: Session, fest: models.Fest) -> schemas.FestReviewOut:
    events = db.query(models.Event).filter(models.Event.fest_id == fest.id).order_by(models.Event.date).all()
    owners = (
        db.query(models.FestMember)
        .filter(models.FestMember.fest_id == fest.id, models.FestMember.role == models.FestMemberRoleEnum.owner)
        .all()
    )
    return schemas.FestReviewOut(
        fest=schemas.FestManageOut.model_validate(fest),
        college=schemas.ReviewCollege.model_validate(fest.college, from_attributes=True) if fest.college else None,
        events=[schemas.ReviewEvent.model_validate(e, from_attributes=True) for e in events],
        missing=fest_missing(fest, events),
        owners=[f"{m.user_name} <{m.user_email}>" for m in owners],
        short_link=(lambda r: r.name if r else None)(db.query(models.ShortLink).filter(models.ShortLink.target_type == "fest", models.ShortLink.target_id == fest.id).first()),
    )


@router.get("/fests", response_model=List[schemas.FestReviewOut])
def list_fests_for_review(
    review_status: str = Query(default="in_review", pattern="^(draft|in_review|changes_requested|approved|rejected)$"),
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    fests = db.query(models.Fest).filter(models.Fest.review_status == review_status).order_by(models.Fest.submitted_at).limit(100).all()
    return [_review_view(db, f) for f in fests]


@router.get("/fests/{slug}", response_model=schemas.FestReviewOut)
def get_fest_for_review(slug: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    fest = db.query(models.Fest).filter(models.Fest.slug == slug).first()
    if not fest:
        raise HTTPException(status_code=404, detail="Fest not found")
    return _review_view(db, fest)


def _decide_fest(db: Session, slug: str, admin: models.User, outcome: str, note: Optional[str], fields=None) -> models.Fest:
    fest = db.query(models.Fest).filter(models.Fest.slug == slug).first()
    if not fest:
        raise HTTPException(status_code=404, detail="Fest not found")
    if fest.review_status != "in_review":
        raise HTTPException(status_code=400, detail="This fest is not waiting for review")
    fest.review_status = outcome
    fest.review_note = note
    fest.review_fields = [f.model_dump() for f in fields] if fields else None
    fest.reviewed_by = admin.id
    fest.reviewed_at = datetime.utcnow()
    return fest


@router.post("/fests/{slug}/approve", response_model=schemas.FestReviewOut)
def approve_fest(slug: str, data: Optional[schemas.ReviewNote] = None, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Approve the fest. The organiser can now make it live. A note is optional."""
    fest = _decide_fest(db, slug, admin, "approved", data.note if data else None)
    events = db.query(models.Event).filter(models.Event.fest_id == fest.id).all()
    missing = fest_missing(fest, events)
    if missing:
        raise HTTPException(status_code=400, detail={"message": "The fest is incomplete", "missing": missing})
    alerts.fest_reviewed(db, fest, "approved", fest.review_note)
    admin_log.record(db, admin, "fest.approve", "fest", fest.slug, f"Approved {fest.name}")
    db.commit()
    db.refresh(fest)
    return _review_view(db, fest)


@router.post("/fests/{slug}/request-changes", response_model=schemas.FestReviewOut)
def request_fest_changes(slug: str, data: schemas.ReviewDecision, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Send it back to the organiser: a note saying what to fix, and/or notes on the specific fields that need changing."""
    fest = _decide_fest(db, slug, admin, "changes_requested", data.note, data.fields)
    alerts.fest_reviewed(db, fest, "changes_requested", data.note)
    admin_log.record(db, admin, "fest.request_changes", "fest", fest.slug, f"Asked {fest.name} for changes", {"note": data.note})
    db.commit()
    db.refresh(fest)
    return _review_view(db, fest)


@router.post("/fests/{slug}/reject", response_model=schemas.FestReviewOut)
def reject_fest(slug: str, data: schemas.ReviewDecision, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Decline the fest. The organiser sees the reason (and any flagged fields) and may fix things and submit again."""
    fest = _decide_fest(db, slug, admin, "rejected", data.note, data.fields)
    alerts.fest_reviewed(db, fest, "rejected", data.note)
    admin_log.record(db, admin, "fest.reject", "fest", fest.slug, f"Turned down {fest.name}", {"note": data.note})
    db.commit()
    db.refresh(fest)
    return _review_view(db, fest)


@router.post("/fests/{slug}/unpublish", response_model=schemas.FestReviewOut)
def unpublish_fest(slug: str, data: schemas.ReviewDecision, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Take an approved fest offline and send it back to its organiser with a note. They can fix it and submit again."""
    fest = db.query(models.Fest).filter(models.Fest.slug == slug).first()
    if not fest:
        raise HTTPException(status_code=404, detail="Fest not found")
    if fest.review_status != "approved":
        raise HTTPException(status_code=400, detail="Only an approved fest can be taken offline")
    fest.status = models.FestStatusEnum.draft
    fest.review_status = "changes_requested"
    fest.review_note = data.note
    fest.review_fields = [f.model_dump() for f in data.fields] if data.fields else None
    fest.reviewed_by = admin.id
    fest.reviewed_at = datetime.utcnow()
    alerts.fest_reviewed(db, fest, "unpublished", data.note)
    admin_log.record(db, admin, "fest.unpublish", "fest", fest.slug, f"Took {fest.name} offline", {"note": data.note})
    db.commit()
    db.refresh(fest)
    return _review_view(db, fest)


@router.delete("/short-links/{name}")
def release_short_link(name: str, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    """Take a short name away from whoever holds it, for example one that turns out to be misleading."""
    n = db.query(models.ShortLink).filter(models.ShortLink.name == name.strip().lower()).delete()
    if not n:
        raise HTTPException(status_code=404, detail="No one holds that name")
    admin_log.record(db, admin, "short_link.release", "short_link", name.strip().lower(), f"Released the short name {name.strip().lower()}")
    db.commit()
    return {"message": "Released"}


@router.get("/events/pending")
def get_pending_events(db: Session = Depends(get_db), _=Depends(require_admin)):
    return db.query(models.Event).filter(models.Event.status == "pending").all()

@router.post("/events/{event_id}/approve")
def approve_event(event_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    event.status = models.StatusEnum.approved
    event.reject_reason = None
    admin_log.record(db, admin, "event.approve", "event", event.id, f"Approved the event {event.title}")
    db.commit()
    return {"message": "Event approved"}

@router.post("/events/{event_id}/reject")
def reject_event(event_id: int, data: Optional[schemas.EventRejection] = None, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    event.status = models.StatusEnum.rejected
    event.reject_reason = data.reason if data else None
    admin_log.record(db, admin, "event.reject", "event", event.id, f"Turned down the event {event.title}", {"reason": event.reject_reason})
    db.commit()
    return {"message": "Event rejected"}

# ─── Student verification review ─────────────────────────────────────────────

def _review_row(v: models.StudentVerification) -> schemas.VerificationReview:
    return schemas.VerificationReview(
        id=v.id, user_id=v.user_id, user_name=v.user.name if v.user else None, user_email=v.user.email if v.user else None,
        method=v.method.value, status=v.status.value, college_id=v.college_id, college_name=v.college.name if v.college else None,
        document_type=v.document_type, document_name=v.document_name, has_file=v.document_data is not None, created_at=v.created_at,
    )


@router.get("/student-verifications", response_model=List[schemas.VerificationReview])
def list_verifications(
    status: str = Query(default="pending", pattern="^(pending|approved|rejected)$"),
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    rows = (
        db.query(models.StudentVerification)
        .filter(models.StudentVerification.method == models.VerificationMethodEnum.proof, models.StudentVerification.status == status)
        .order_by(models.StudentVerification.created_at)
        .limit(100)
        .all()
    )
    return [_review_row(v) for v in rows]


@router.get("/student-verifications/{verification_id}/file")
def verification_file(verification_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    v = db.query(models.StudentVerification).filter(models.StudentVerification.id == verification_id).first()
    if not v or v.document_data is None:
        raise HTTPException(status_code=404, detail="No document on file")
    return Response(
        content=v.document_data,
        media_type=v.document_mime or "application/octet-stream",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox"},
    )


def _decide(db: Session, verification_id: int, admin: models.User) -> models.StudentVerification:
    v = db.query(models.StudentVerification).filter(models.StudentVerification.id == verification_id).first()
    if not v or v.method != models.VerificationMethodEnum.proof:
        raise HTTPException(status_code=404, detail="Verification not found")
    if v.status != models.VerificationStatusEnum.pending:
        raise HTTPException(status_code=400, detail="This one was already reviewed")
    v.reviewed_by = admin.id
    v.reviewed_at = datetime.utcnow()
    v.document_data = None  # the photo is deleted as soon as a decision is made
    return v


@router.post("/student-verifications/{verification_id}/approve", response_model=schemas.VerificationReview)
def approve_verification(verification_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    v = _decide(db, verification_id, admin)
    v.status = models.VerificationStatusEnum.approved
    verify_user(db, v.user, v.college_id)
    alerts.student_decided(db, v.user_id, True, until=v.user.student_verified_until)
    admin_log.record(db, admin, "student.approve", "user", v.user_id, f"Approved the student proof of {v.user.name if v.user else 'a user'}")
    db.commit()
    db.refresh(v)
    return _review_row(v)


@router.post("/student-verifications/{verification_id}/reject", response_model=schemas.VerificationReview)
def reject_verification(verification_id: int, data: schemas.RejectVerification, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    v = _decide(db, verification_id, admin)
    v.status = models.VerificationStatusEnum.rejected
    v.reject_reason = data.reason
    alerts.student_decided(db, v.user_id, False, reason=data.reason)
    admin_log.record(db, admin, "student.reject", "user", v.user_id, f"Rejected the student proof of {v.user.name if v.user else 'a user'}", {"reason": data.reason})
    db.commit()
    db.refresh(v)
    return _review_row(v)
