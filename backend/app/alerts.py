"""
What the site tells people when something happens to them. Each function here is called by a route just before it commits,
and puts one notice under each person's bell (with an email, by their settings; see app.notices).

Grouped by who hears: students about their passes and events, visiting colleges about the competition, committee members
about their work, directors about their fest's review, and everyone about their own account.
"""

from datetime import datetime
from typing import Dict, Iterable, List, Optional

from sqlalchemy.orm import Session

from app import models, notices
from app.competition import label as contingent_label

# ─── students: passes, registrations, events ────────────────────────────────


def _event_when(event: models.Event) -> str:
    day = event.date.strftime("%a %d %b").replace(" 0", " ") if event.date else "date to be confirmed"
    return f"{day}{', ' + event.time if event.time else ''}{' at ' + event.location if event.location else ''}"


def pass_issued(db: Session, fest_pass: models.FestPass) -> None:
    fest = fest_pass.fest or db.get(models.Fest, fest_pass.fest_id)
    if not fest:
        return
    notices.notify(
        db, fest_pass.user_id, "pass", f"Your entry pass for {fest.name}",
        f"You hold a free entry pass for {fest.name}. Show its QR code at the gate. You can now register for its events.",
        link="/my-passes", action="Show my pass",
    )


def registration_made(db: Session, reg: models.EventRegistration) -> None:
    """Right after someone registers. One waiting for online payment hears nothing yet: the payment confirms it."""
    event, uid = reg.event, notices.registration_user_id(reg)
    if not event or not uid or reg.awaiting_payment:
        return
    if reg.approval_status == models.RegApprovalStatusEnum.approved:
        title, body = f"You are registered: {event.title}", f"{event.title}, {_event_when(event)}. Your entry pass QR works for it at the venue."
    elif reg.approval_status == models.RegApprovalStatusEnum.pending:
        title, body = f"Registration received: {event.title}", f"The committee approves registrations for {event.title} by hand. We will tell you as soon as they decide."
    else:
        return
    notices.notify(db, uid, "registration", title, body, link="/my-passes", action="See my registrations")
    if reg.approval_status == models.RegApprovalStatusEnum.pending:
        approval_needed(db, event)


def approval_needed(db: Session, event: models.Event) -> None:
    """Tell the fest's director and core team that a registration is waiting for them. One unread notice per event at a
    time: while it sits unread it says how many are waiting, instead of a new notice for every registration."""
    if event.event_type != models.EventTypeEnum.fest or not event.fest_id:
        return
    fest = db.query(models.Fest).filter(models.Fest.id == event.fest_id).first()
    if not fest:
        return
    waiting = db.query(models.EventRegistration).filter(
        models.EventRegistration.event_id == event.id,
        models.EventRegistration.approval_status == models.RegApprovalStatusEnum.pending,
    ).count()
    link = f"/dashboard/fests/{fest.slug}#registrations"
    title = f"{waiting} waiting for approval: {event.title}" if waiting > 1 else f"A registration needs approval: {event.title}"
    body = f"{event.title} at {fest.name} takes registrations by approval. Approve or turn them down so people know where they stand."
    staff = [m.user_id for m in db.query(models.FestMember).filter(
        models.FestMember.fest_id == fest.id,
        models.FestMember.role.in_([models.FestMemberRoleEnum.owner, models.FestMemberRoleEnum.core]),
    ).all()]
    for uid in staff:
        open_notice = db.query(models.AccountNotice).filter(
            models.AccountNotice.user_id == uid, models.AccountNotice.kind == "approval",
            models.AccountNotice.link == link, models.AccountNotice.read_at.is_(None),
            models.AccountNotice.body == body,
        ).first()
        if open_notice:
            open_notice.title = title[:120]   # update the count quietly; no second email
            continue
        notices.notify(db, uid, "approval", title, body, link=link, action="Review registrations")


def registration_decided(db: Session, reg: models.EventRegistration, approved: bool) -> None:
    event, uid = reg.event, notices.registration_user_id(reg)
    if not event or not uid:
        return
    if approved:
        notices.notify(db, uid, "registration", f"Approved: {event.title}",
                       f"Your registration for {event.title} was approved. {_event_when(event)}.", link="/my-passes", action="See my registrations")
    else:
        notices.notify(db, uid, "registration", f"Not approved: {event.title}",
                       f"The committee did not approve your registration for {event.title}. If you paid, the money is refunded in full.", link=f"/events/{event.id}")


def team_decided(db: Session, team: models.Team, approved: bool) -> None:
    for r in team.registrations:
        registration_decided(db, r, approved)


def team_joined(db: Session, team: models.Team, joiner: models.User) -> None:
    event = db.get(models.Event, team.event_id)
    if event and team.leader_user_id and team.leader_user_id != joiner.id:
        notices.notify(db, team.leader_user_id, "registration", f"{joiner.name} joined {team.name}",
                       f"{joiner.name} joined your team for {event.title}.", link="/my-passes")


def _registrant_ids(db: Session, event: models.Event) -> List[int]:
    rows = (
        db.query(models.FestPass.user_id)
        .join(models.EventRegistration, models.EventRegistration.fest_pass_id == models.FestPass.id)
        .filter(models.EventRegistration.event_id == event.id,
                models.EventRegistration.approval_status.in_([models.RegApprovalStatusEnum.approved, models.RegApprovalStatusEnum.pending]))
        .all()
    )
    return [uid for (uid,) in rows]


CHANGE_WORDS = {"date": "date", "time": "start time", "end_time": "end time", "location": "venue", "span_days": "number of days"}


def event_change_text(event: models.Event, before: Dict[str, object]) -> Optional[tuple]:
    """(title, body) telling people registered that the date, time or venue of an event moved, or None if none did."""
    if event.event_type != models.EventTypeEnum.fest or event.cancelled or event.status != models.StatusEnum.approved:
        return None
    changed = [CHANGE_WORDS[k] for k, old in before.items() if k in CHANGE_WORDS and getattr(event, k) != old]
    if not changed:
        return None
    what = ", ".join(changed[:-1]) + (" and " if len(changed) > 1 else "") + changed[-1]
    return f"Changed: {event.title}", f"The {what} of {event.title} changed. It is now {_event_when(event)}."


def event_reminder(db: Session, event: models.Event) -> int:
    """The day-before reminder, to everyone whose registration stands (not to people who never finished paying)."""
    rows = (
        db.query(models.FestPass.user_id, models.EventRegistration)
        .join(models.EventRegistration, models.EventRegistration.fest_pass_id == models.FestPass.id)
        .filter(models.EventRegistration.event_id == event.id,
                models.EventRegistration.approval_status.in_([models.RegApprovalStatusEnum.approved, models.RegApprovalStatusEnum.pending]))
        .all()
    )
    ids = [uid for uid, reg in rows if not reg.awaiting_payment]
    return notices.notify_many(db, ids, "reminder", f"Tomorrow: {event.title}",
                               f"A reminder that {event.title} is {_event_when(event)}. Bring your entry pass QR (it is in My passes).",
                               link="/my-passes", action="Show my pass")


# ─── visiting colleges: the competition ─────────────────────────────────────

def _points(n: int) -> str:
    return f"{'+' if n > 0 else ''}{n} point{'s' if abs(n) != 1 else ''}"


def points_by_contingent(db: Session, fest_id: int, **match) -> Dict[int, int]:
    """Points from the entries that match, per contingent: taken before and after a change, so only real changes are told."""
    q = db.query(models.PointsEntry).filter(models.PointsEntry.fest_id == fest_id)
    for k, v in match.items():
        q = q.filter(getattr(models.PointsEntry, k) == v)
    out: Dict[int, int] = {}
    for e in q.all():
        out[e.contingent_id] = out.get(e.contingent_id, 0) + e.points
    return out


def points_changed(db: Session, fest: models.Fest, before: Dict[int, int], after: Dict[int, int], what: str) -> int:
    """Tell each contingent whose points from `what` moved: by how much, and their balance now."""
    from app.competition import balance_of
    told = 0
    for cid in set(before) | set(after):
        delta = after.get(cid, 0) - before.get(cid, 0)
        if not delta:
            continue
        c = db.get(models.Contingent, cid)
        if not c:
            continue
        db.flush()
        balance = balance_of(db, fest, cid)
        notices.notify_many(db, notices.contingent_people(c), "competition", f"{_points(delta)}: {what}"[:120],
                            f"{contingent_label(c)} {'gained' if delta > 0 else 'lost'} {abs(delta)} point{'s' if abs(delta) != 1 else ''} at {fest.name} ({what}). Balance now: {balance}.",
                            link=notices.contingent_link(fest), action="See your points")
        told += 1
    return told


def points_adjusted(db: Session, fest: models.Fest, c: models.Contingent, points: int, reason: str) -> None:
    points_changed(db, fest, {}, {c.id: points}, f"correction by the committee: {reason}")


def penalty_applied(db: Session, fest: models.Fest, c: models.Contingent, p: models.ContingentPenalty, event: Optional[models.Event]) -> None:
    where = f" in {event.title}" if event else ""
    parts = []
    if p.points:
        parts.append(f"{p.points} point{'s' if p.points != 1 else ''} taken off")
    if p.disqualified:
        parts.append(f"disqualified{where or ' from the whole competition'}")
    notices.notify_many(db, notices.contingent_people(c), "competition", f"Penalty{where}: {p.reason}"[:120],
                        f"{contingent_label(c)} received a penalty at {fest.name}{where}: {' and '.join(parts)}. Reason: {p.reason}. "
                        "If you think this is wrong, speak to the committee: a penalty can be lifted on appeal.",
                        link=notices.contingent_link(fest), action="See your points")


def penalty_lifted(db: Session, fest: models.Fest, c: models.Contingent, p: models.ContingentPenalty) -> None:
    notices.notify_many(db, notices.contingent_people(c), "competition", f"Penalty lifted: {p.reason}"[:120],
                        f"The committee lifted the penalty on {contingent_label(c)} ({p.reason}). Any points it took and any results it removed count again.",
                        link=notices.contingent_link(fest), action="See your points")


def auction_won(db: Session, fest: models.Fest, c: models.Contingent, name: str, amount: int, auction_title: str) -> None:
    notices.notify_many(db, notices.contingent_people(c), "competition", f"You won the name “{name}”"[:120],
                        f"{c.college_name} won the name “{name}” in {auction_title} for {amount} points. Those points were taken from your balance.",
                        link=notices.contingent_link(fest), action="See your points")


# ─── committee members ──────────────────────────────────────────────────────

def task_assigned(db: Session, fest: models.Fest, task: models.FestTask, by: models.User) -> None:
    member = task.assignee or (db.get(models.FestMember, task.assignee_member_id) if task.assignee_member_id else None)
    if not member or member.user_id == by.id:
        return
    due = f" Due {task.due_date.strftime('%d %b').lstrip('0')}." if task.due_date else ""
    notices.notify(db, member.user_id, "task", f"New task: {task.title}"[:120], f"{by.name} gave you a task for {fest.name}.{due}",
                   link=notices.manage_link(fest, "tasks"), action="Open my tasks")


def task_done(db: Session, fest: models.Fest, task: models.FestTask, by: models.User) -> None:
    if task.created_by_id and task.created_by_id != by.id:
        notices.notify(db, task.created_by_id, "task", f"Done: {task.title}"[:120], f"{by.name} finished “{task.title}” ({fest.name}).",
                       link=notices.manage_link(fest, "tasks"), email=False)


def transfer_offered(db: Session, fest: models.Fest, to_user_id: int, by: models.User) -> None:
    notices.notify(db, to_user_id, "transfer", f"{by.name} wants to hand you {fest.name}",
                   f"{by.name} offered to make you the festival director of {fest.name}. Accept or decline it on your dashboard.",
                   link="/dashboard", action="Answer the offer")


def transfer_answered(db: Session, fest: models.Fest, offered_by_id: Optional[int], who: models.User, accepted: bool) -> None:
    if offered_by_id:
        notices.notify(db, offered_by_id, "transfer", f"{who.name} {'accepted' if accepted else 'declined'} {fest.name}",
                       f"{who.name} {'is now the festival director of' if accepted else 'declined to take over'} {fest.name}.",
                       link=notices.manage_link(fest, "team") if not accepted else "/dashboard")


def made_director(db: Session, fest: models.Fest, user_id: int) -> None:
    notices.notify(db, user_id, "transfer", f"You are now the director of {fest.name}",
                   f"HiveOut made you the festival director of {fest.name}. You can manage everything about it from your dashboard.",
                   link=notices.manage_link(fest), action="Open the fest")


# ─── fest review ────────────────────────────────────────────────────────────

REVIEW_WORDS = {
    "approved": ("approved", "HiveOut approved {name}. You can make it live whenever you are ready."),
    "changes_requested": ("needs changes", "HiveOut looked at {name} and asks for a few changes before it can be approved."),
    "rejected": ("was not approved", "HiveOut did not approve {name}. You can fix what is noted and submit it again."),
    "unpublished": ("was taken offline", "HiveOut took {name} offline and sent it back to you. Fix what is noted and submit it again."),
}


def fest_reviewed(db: Session, fest: models.Fest, outcome: str, note: Optional[str]) -> None:
    head, body = REVIEW_WORDS[outcome]
    text = body.format(name=fest.name) + (f" Note from the reviewer: {note}" if note else "")
    notices.notify_many(db, notices.fest_director_ids(db, fest.id), "fest_review", f"{fest.name} {head}", text,
                        link=notices.manage_link(fest), action="Open the fest")


def fest_submitted(db: Session, fest: models.Fest, by: models.User) -> None:
    notices.notify_many(db, notices.admin_ids(db), "fest_submitted", f"Fest to review: {fest.name}",
                        f"{by.name} submitted {fest.name} for review.", link=f"/admin/fests/{fest.slug}", action="Review it")


# ─── the account itself ─────────────────────────────────────────────────────

def student_decided(db: Session, user_id: int, approved: bool, reason: Optional[str] = None, until: Optional[datetime] = None) -> None:
    if approved:
        valid = f" It is valid until {until.strftime('%d %b %Y').lstrip('0')}." if until else ""
        notices.notify(db, user_id, "student", "You are a verified student",
                       f"Your student status is verified.{valid} You can now join fest teams and book student prices.", link="/profile#student")
    else:
        notices.notify(db, user_id, "student", "Your student check was not approved",
                       "We could not verify your student status from the document you sent." + (f" Reason: {reason}." if reason else "") + " You can try again from your profile.",
                       link="/profile#student", action="Try again")


def role_changed(db: Session, user: models.User, new_role: str, old_role: str) -> None:
    if new_role == old_role:
        return
    if new_role == "organizer":
        notices.notify(db, user.id, "account", "You are now a HiveOut organiser",
                       "An admin gave you organiser access. Open your dashboard to create and run your fest.", link="/dashboard", action="Open the dashboard")
    elif new_role == "admin":
        notices.notify(db, user.id, "account", "You are now a HiveOut admin", "An admin gave you admin access. Use the admin sign-in page from now on.", link="/admin/login")
    elif old_role in ("organizer", "admin"):
        notices.notify(db, user.id, "account", "Your organiser access has ended",
                       "An admin returned your account to a normal member. Your passes and registrations are as they were.", link="/")


def account_suspended(db: Session, user: models.User, active: bool) -> None:
    if active:
        notices.notify(db, user.id, "account", "Your account is active again", "An admin restored your HiveOut account. You can sign in again.", link="/login")
    else:
        notices.notify(db, user.id, "account", "Your account has been suspended",
                       "An admin suspended your HiveOut account, so you cannot sign in for now. Reply to this email if you think this is a mistake.")


def direct_message(db: Session, user_ids: Iterable[int], title: str, body: str, link: Optional[str], email: bool) -> int:
    """A message from HiveOut itself, sent by an admin."""
    return notices.notify_many(db, user_ids, "platform", title, body, link=link or None, email=None if email else False)
