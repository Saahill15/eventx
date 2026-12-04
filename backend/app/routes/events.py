from datetime import date, datetime, timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.fest_review import events_blocked_reason
from app.database import get_db
from app import alerts, models, payments, schemas, waitlist
from app.money import to_paise
from app.auth.dependencies import get_current_user, get_optional_user, require_organizer
from app.permissions import can_host_city_events, can_view_event, fest_hosting_switched_off, is_fest_staff
from app.routes.announcements import announce_cancellation, announce_event

router = APIRouter()

@router.get("/", response_model=List[schemas.EventOut])
def get_events(db: Session = Depends(get_db)):
    """Return all approved events across both branches (used by homepage feed)."""
    return (
        db.query(models.Event)
        .filter(models.Event.status == models.StatusEnum.approved)
        .order_by(models.Event.date.desc())
        .all()
    )

@router.get("/city", response_model=List[schemas.EventOut])
def get_city_events(db: Session = Depends(get_db)):
    """Return only standalone City Events (event_type='city', approved)."""
    return (
        db.query(models.Event)
        .filter(
            models.Event.event_type == models.EventTypeEnum.city,
            models.Event.status == models.StatusEnum.approved,
        )
        .order_by(models.Event.date.desc())
        .all()
    )

@router.get("/mine", response_model=List[schemas.EventOut])
def get_my_events(db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Return city events owned by the current organizer.
    Fest events are managed via /fests/:slug, not here.
    """
    if not can_host_city_events(current_user):
        return []
    return (
        db.query(models.Event)
        .filter(
            models.Event.event_type == models.EventTypeEnum.city,
            models.Event.organizer_id == current_user.id,
        )
        .order_by(models.Event.date.desc())
        .all()
    )

@router.get("/feed", response_model=List[schemas.EventOut])
def get_feed(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    interest_names = {
        name for (name,) in (
            db.query(models.Interest.name)
            .join(models.UserInterest, models.UserInterest.interest_id == models.Interest.id)
            .filter(models.UserInterest.user_id == current_user.id)
            .all()
        )
    }
    all_events = (
        db.query(models.Event)
        .filter(models.Event.status == models.StatusEnum.approved)
        .order_by(models.Event.date.desc())
        .all()
    )
    priority = [e for e in all_events if e.category in interest_names]
    others   = [e for e in all_events if e.category not in interest_names]
    return priority + others

@router.get("/{event_id}", response_model=schemas.EventOut)
def get_event(event_id: int, db: Session = Depends(get_db), current_user=Depends(get_optional_user)):
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    # Pending/rejected events look like they do not exist to anyone who may not see them
    if not event or not can_view_event(db, event, current_user):
        raise HTTPException(status_code=404, detail="Event not found")
    return event

@router.post("/", response_model=schemas.EventOut)
def create_event(data: schemas.EventCreate, db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Create an event.
    - event_type="city":  organizer_id is set to current_user; fest_id must be null (enforced by schema).
    - event_type="fest":  fest_id required (enforced by schema); organizer_id stays NULL.
    """
    event_data = data.model_dump()
    event_data["entry_fee_paise"] = to_paise(event_data.pop("entry_fee", 0))

    if data.event_type == "city" and not can_host_city_events(current_user):
        raise HTTPException(status_code=403, detail="City events are not switched on for your account. Ask HiveOut to enable them.")
    if data.event_type == "fest":
        _assert_fest_editable(db, data.fest_id, current_user)

    if data.college_id is not None and not db.query(models.College).filter(models.College.id == data.college_id).first():
        raise HTTPException(status_code=400, detail="College not found")

    if data.event_type == "fest":
        fest = db.query(models.Fest).filter(models.Fest.id == data.fest_id).first()
        if not fest:
            raise HTTPException(status_code=400, detail="Fest not found")
        if not is_fest_staff(db, fest.id, current_user):
            raise HTTPException(status_code=403, detail="Only the fest's owner or core team can add events to it")
        blocked = events_blocked_reason(fest)
        if blocked:
            raise HTTPException(status_code=400, detail=blocked)

    if data.event_type == "city":
        event_data["organizer_id"] = current_user.id
    # fest events: organizer_id intentionally NULL; committee managed via FestMember

    # Fest staff publish their own fest's events directly; city events wait for an admin
    initial_status = models.StatusEnum.approved if data.event_type == "fest" else models.StatusEnum.pending
    event = models.Event(**event_data, status=initial_status)
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.patch("/{event_id}", response_model=schemas.EventOut)
def update_event(
    event_id: int,
    data: schemas.EventUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user=Depends(require_organizer),
):
    """
    Partial update of an event.

    Protected fields (rejected if any EventRegistrations exist):
      - requires_registration
      - is_paid
      - price (decrease only — increasing or keeping same is fine)
      - registration_limit (cannot decrease below current active registration count)

    Always allowed:
      - title, description, location, date, time, image_url, category
      - increasing registration_limit
      - approval_mode
    """
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    # Ownership check: city event organizer or fest owner/core or admin
    if current_user.role != models.RoleEnum.admin:
        if event.event_type == models.EventTypeEnum.city:
            if event.organizer_id != current_user.id or not can_host_city_events(current_user):
                raise HTTPException(status_code=403, detail="Not your event")
        else:
            is_member = (
                db.query(models.FestMember)
                .filter(
                    models.FestMember.fest_id == event.fest_id,
                    models.FestMember.user_id == current_user.id,
                    models.FestMember.role.in_([
                        models.FestMemberRoleEnum.owner,
                        models.FestMemberRoleEnum.core,
                    ]),
                )
                .first()
            )
            if not is_member or fest_hosting_switched_off(current_user):
                raise HTTPException(status_code=403, detail="Forbidden")

    # Count active registrations for this event
    active_reg_count = (
        db.query(models.EventRegistration)
        .filter(
            models.EventRegistration.event_id == event_id,
            models.EventRegistration.approval_status.in_([
                models.RegApprovalStatusEnum.approved,
                models.RegApprovalStatusEnum.pending,
            ]),
        )
        .count()
    ) if event.event_type == models.EventTypeEnum.fest else 0

    has_registrations = active_reg_count > 0

    updates = data.model_dump(exclude_unset=True)
    for non_nullable in ("title", "date", "price", "requires_registration", "is_paid", "approval_mode", "students_only", "is_team_event",
                         "contingent_entries", "entries_per_contingent", "entry_fee_per", "entry_fee", "waitlist_enabled"):
        if updates.get(non_nullable) is None:
            updates.pop(non_nullable, None)
    if "entry_fee" in updates:
        updates["entry_fee_paise"] = to_paise(updates.pop("entry_fee"))

    # Student price must stay below the normal price
    new_price = updates.get("price", event.price)
    if updates.get("student_price") is not None and updates["student_price"] >= (new_price or 0):
        raise HTTPException(status_code=400, detail="The student price must be lower than the normal price")

    # Guard locked fields if registrations exist
    if has_registrations:
        locked = []
        if updates.get("students_only") is True and not event.students_only:
            locked.append("students_only (cannot be turned on)")
        if "student_price" in updates:
            locked.append("student_price")
        if "is_team_event" in updates and updates["is_team_event"] != event.is_team_event:
            locked.append("is_team_event")
        if updates.get("team_min") is not None and updates["team_min"] > (event.team_min or 0):
            locked.append("team_min (cannot be raised)")
        if updates.get("team_max") is not None and updates["team_max"] < (event.team_max or 0):
            locked.append("team_max (cannot be lowered)")
        if "requires_registration" in updates:
            locked.append("requires_registration")
        if "is_paid" in updates:
            locked.append("is_paid")
        if "price" in updates and updates["price"] < (event.price or 0):
            locked.append("price (cannot decrease)")
        if "registration_limit" in updates:
            new_limit = updates["registration_limit"]
            if new_limit is not None and new_limit < active_reg_count:
                locked.append(
                    f"registration_limit (cannot set below current count of {active_reg_count})"
                )
        if locked:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot change locked fields while registrations exist: {', '.join(locked)}",
            )

    if event.event_type == models.EventTypeEnum.fest:
        _assert_fest_editable(db, event.fest_id, current_user)

    before = {k: getattr(event, k) for k in alerts.CHANGE_WORDS}
    for field, value in updates.items():
        setattr(event, field, value)

    # A city event an organiser changes is reviewed again, so an approved listing cannot be swapped for something else
    if event.event_type == models.EventTypeEnum.city and updates and current_user.role != models.RoleEnum.admin:
        event.status = models.StatusEnum.pending
        event.reject_reason = None

    if event.is_team_event:
        try:
            schemas.check_team_settings(True, event.team_min, event.team_max, event.event_type == models.EventTypeEnum.fest, bool(event.requires_registration))
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(exc).capitalize())
    else:
        event.team_min = event.team_max = None

    last_day = event.date.date() + timedelta(days=(event.span_days or 1) - 1)
    if event.registration_deadline and event.registration_deadline > last_day:
        db.rollback()
        raise HTTPException(status_code=400, detail="Registration must close by the event's last day")
    if event.entry_deadline and event.entry_deadline > last_day:
        db.rollback()
        raise HTTPException(status_code=400, detail="Entries must close by the event's last day")
    if event.registration_mode != "scheduled":
        event.registration_opens_on = None
    problem = schemas.check_registration_window(event.registration_mode, event.registration_opens_on, event.registration_deadline, last_day)
    if problem:
        db.rollback()
        raise HTTPException(status_code=400, detail=problem.capitalize())

    if event.event_type == models.EventTypeEnum.fest:
        gaps = [label for label, value in (("venue", event.location), ("start time", event.time), ("end time", event.end_time), ("description", event.description)) if not (value or "").strip()]
        if gaps:
            db.rollback()
            raise HTTPException(status_code=400, detail="A fest event needs: " + ", ".join(gaps))
        if event.time and event.end_time and event.end_time <= event.time:
            db.rollback()
            raise HTTPException(status_code=400, detail="The end time must be after the start time")

    if "registration_limit" in updates:
        db.flush()
        waitlist.promote(db, event)   # a bigger limit opens seats for the queue
    db.commit()
    db.refresh(event)
    moved = alerts.event_change_text(event, before)
    if moved and has_registrations:
        announce_event(db, event, current_user, moved[0], moved[1], background_tasks)   # everyone registered is told
    return event


@router.post("/{event_id}/registration", response_model=schemas.EventOut)
def control_registration(event_id: int, data: schemas.RegistrationControl, db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Open registration right now, or close it, whatever dates were planned."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event or event.event_type != models.EventTypeEnum.fest:
        raise HTTPException(status_code=404, detail="Event not found")
    _require_event_manager(db, event, current_user)
    _assert_fest_editable(db, event.fest_id, current_user)
    if not event.requires_registration:
        raise HTTPException(status_code=400, detail="This event does not take registrations")
    if data.action == "open":
        if event.registration_deadline and date.today() > event.registration_deadline:
            raise HTTPException(status_code=400, detail="The closing date has passed. Change it to a later day first.")
        event.registration_mode, event.registration_opens_on = "open_now", None
    else:
        event.registration_mode, event.registration_opens_on = "closed", None
    db.commit()
    db.refresh(event)
    return event


def _assert_fest_editable(db: Session, fest_id, user):
    """A fest that is waiting for review is frozen so the admin reviews what the organiser submitted."""
    fest = db.query(models.Fest).filter(models.Fest.id == fest_id).first()
    if fest and fest.review_status == "in_review" and user.role != models.RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Your fest is waiting for review. Withdraw it first if you need to change events.")


def _require_event_manager(db: Session, event: models.Event, user):
    if user.role == models.RoleEnum.admin:
        return
    if event.event_type == models.EventTypeEnum.city:
        allowed = event.organizer_id == user.id and can_host_city_events(user)
    else:
        allowed = is_fest_staff(db, event.fest_id, user)
    if not allowed:
        raise HTTPException(status_code=403, detail="Not allowed to manage this event")


@router.post("/{event_id}/cancel", response_model=schemas.EventOut)
def cancel_event(event_id: int, data: schemas.CancelEvent, background_tasks: BackgroundTasks, db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Cancel an event. It stays listed, marked as cancelled, and nobody can register for it any more."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    _require_event_manager(db, event, current_user)
    if event.cancelled:
        raise HTTPException(status_code=400, detail="Event is already cancelled")
    event.cancelled_at = datetime.utcnow()
    event.cancel_reason = data.reason
    if event.event_type == models.EventTypeEnum.fest:
        # Everyone who paid online is refunded in full; a failed refund stays on record for the committee to retry
        for reg in db.query(models.EventRegistration).filter(models.EventRegistration.event_id == event.id).all():
            refund = payments.refund_for_registration(db, reg, "The event was cancelled", current_user.id)
            if refund is not None and refund.status != "failed":
                # The money went back, so the seat is no longer paid for: if the event comes back, they pay again to keep it
                reg.payment_status = models.RegPaymentStatusEnum.unpaid
    db.commit()
    db.refresh(event)
    if event.event_type == models.EventTypeEnum.fest:
        # Everyone registered is told
        announce_cancellation(db, event, current_user, background_tasks)
    return event


@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Remove an event nobody has registered for. If people have registered, cancel it instead so they are told."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    _require_event_manager(db, event, current_user)
    if event.event_type == models.EventTypeEnum.fest:
        _assert_fest_editable(db, event.fest_id, current_user)
    if db.query(models.EventRegistration).filter(models.EventRegistration.event_id == event_id).count() > 0 or \
       db.query(models.Pass).filter(models.Pass.event_id == event_id).count() > 0:
        raise HTTPException(status_code=409, detail="People have registered for this event. Cancel it instead so they are told.")
    db.query(models.Announcement).filter(models.Announcement.event_id == event_id).update({"event_id": None})
    _clear_event_links(db, event_id)
    db.delete(event)
    db.commit()


def _clear_event_links(db: Session, event_id: int) -> None:
    """Everything that points at an event, tidied away before the event itself goes (it had no registrations, so nothing is lost)."""
    db.query(models.TicketTier).filter(models.TicketTier.event_id == event_id).delete(synchronize_session=False)
    db.query(models.WaitlistEntry).filter(models.WaitlistEntry.event_id == event_id).delete(synchronize_session=False)
    db.query(models.Shift).filter(models.Shift.event_id == event_id).update({"event_id": None}, synchronize_session=False)
    for entry in db.query(models.ContingentEntry).filter(models.ContingentEntry.event_id == event_id).all():
        db.delete(entry)
    db.query(models.PointsEntry).filter(models.PointsEntry.event_id == event_id).delete(synchronize_session=False)
    db.query(models.EventResult).filter(models.EventResult.event_id == event_id).delete(synchronize_session=False)
    db.query(models.Award).filter(models.Award.event_id == event_id).delete(synchronize_session=False)
    penalty_ids = [p.id for p in db.query(models.ContingentPenalty).filter(models.ContingentPenalty.event_id == event_id).all()]
    if penalty_ids:
        db.query(models.PointsEntry).filter(models.PointsEntry.penalty_id.in_(penalty_ids)).delete(synchronize_session=False)
        db.query(models.ContingentPenalty).filter(models.ContingentPenalty.id.in_(penalty_ids)).delete(synchronize_session=False)
    db.query(models.CompetitionRule).filter(models.CompetitionRule.event_id == event_id).update({"event_id": None}, synchronize_session=False)
    db.query(models.CertificateTemplate).filter(models.CertificateTemplate.event_id == event_id).update({"event_id": None}, synchronize_session=False)
    db.query(models.Certificate).filter(models.Certificate.event_id == event_id).update({"event_id": None}, synchronize_session=False)


@router.post("/{event_id}/restore", response_model=schemas.EventOut)
def restore_event(event_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db), current_user=Depends(require_organizer)):
    """Undo a cancellation."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    _require_event_manager(db, event, current_user)
    if not event.cancelled:
        raise HTTPException(status_code=400, detail="Event is not cancelled")
    event.cancelled_at = None
    event.cancel_reason = None
    db.commit()
    db.refresh(event)
    if event.event_type == models.EventTypeEnum.fest:
        announce_event(db, event, current_user, f"Back on: {event.title}",
                       f"{event.title} is no longer cancelled and your registration still stands. If you had paid online you were refunded, so pay again from My passes to keep your seat.",
                       background_tasks)
    return event
