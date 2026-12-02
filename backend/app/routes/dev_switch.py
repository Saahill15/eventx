"""
Developer role switcher: sign in as an admin, organiser, student, ordinary member or contingent leader in one click.

This is a local development tool and is OFF unless every one of these holds:
  - APP_ENV is not "production"
  - DEV_ROLE_SWITCHER=1 is set
  - the request comes from this machine (127.0.0.1 or ::1)

The demo accounts have no password, so this endpoint is the only way into them. Wherever the switcher is off, the
authentication layer refuses these accounts (see app/auth/dependencies.py), so a database copied from a laptop into
production cannot be used to sign in.

The organiser, committee and visiting-college accounts all belong to one demo fest, "Dev Demo Fest" (slug dev-demo-fest), made the first time one of
them is used: a live fest taking visiting colleges, with the organiser and a director (both owners), a core member and a volunteer on its
committee, and an approved contingent led by the Contingent Leader and helped by the Assistant Leader.

Each demo account is given its starting role and permissions ONCE, when it is first created. (The one exception is its place in the demo
fest, which is put back on every sign-in so the switcher always works.) After that the switcher only
signs in: whatever you change in the admin panel (remove the organiser role, change permissions or colleges, suspend the
account) stays exactly as you left it.
"""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app import models, schemas
from app.auth.dependencies import get_optional_user
from app.auth.sessions import start_session
from app.database import get_db
from app.dev_mode import DEV_DOMAIN, enabled

LOOPBACK = {"127.0.0.1", "::1", "localhost"}

# key -> (label, what it is, account name)
PERSONAS = {
    "admin": ("Admin", "Full access to the admin console", "Dev Admin"),
    "organizer": ("Organiser", "Can host fests and city events; owns the Dev Demo Fest", "Dev Organiser"),
    "student": ("Student", "Verified student at IIT Bombay", "Dev Student"),
    "user": ("User", "Ordinary member, not a verified student", "Dev User"),
    "director": ("Fest Director", "Owner of the Dev Demo Fest committee", "Dev Director"),
    "core": ("Core Member", "Core committee of the Dev Demo Fest", "Dev Core"),
    "volunteer": ("Volunteer", "Volunteer on the Dev Demo Fest committee: gate and duties only", "Dev Volunteer"),
    "leader": ("Contingent Leader", "Leads the demo contingent (IIT Bombay-style visiting college) at the Dev Demo Fest", "Dev Leader"),
    "acl": ("Assistant Leader", "Helps the demo contingent's leader: can manage the roster", "Dev Assistant"),
}
GROUPS = {"admin": "site", "student": "site", "user": "site",
          "organizer": "committee", "director": "committee", "core": "committee", "volunteer": "committee", "leader": "visiting", "acl": "visiting"}
FEST_ROLES = {"organizer": models.FestMemberRoleEnum.owner, "director": models.FestMemberRoleEnum.owner, "core": models.FestMemberRoleEnum.core, "volunteer": models.FestMemberRoleEnum.volunteer}
DEMO_SLUG = "dev-demo-fest"


def _guard(request: Request) -> None:
    host = request.client.host if request.client else ""
    if not enabled() or host not in LOOPBACK:
        # Same answer as for a route that does not exist
        raise HTTPException(status_code=404, detail="Not Found")


# The guard runs before anything else on every route here, so a refused caller gets a plain 404 and not even a validation error
router = APIRouter(dependencies=[Depends(_guard)])


def _email(key: str) -> str:
    return f"{key}@{DEV_DOMAIN}"


def _create_persona(db: Session, key: str) -> models.User:
    """Make the demo account with its starting state. Only ever called when it does not exist yet."""
    _, _, name = PERSONAS[key]
    now = datetime.utcnow()
    first_college = db.query(models.College).order_by(models.College.id).first()
    user = models.User(
        name=name, first_name=name.split()[0], last_name=" ".join(name.split()[1:]), email=_email(key), hashed_password=None,
        auth_provider=models.AuthProviderEnum.email, is_active=True,
        # Everything the site would otherwise ask for on first sign-in, so no pop-ups get in the way
        date_of_birth=datetime(2002, 1, 1).date(), terms_accepted_at=now, interests_set=True, organizer_welcome_pending=False,
        role={"admin": models.RoleEnum.admin, "organizer": models.RoleEnum.organizer}.get(key, models.RoleEnum.user),
        can_host_fests=key == "organizer", can_host_city_events=key == "organizer",
    )
    if key == "student":
        user.college_id = first_college.id if first_college else None
        user.study_year = 3
        user.student_verified_until = now + timedelta(days=365)
    db.add(user)
    db.flush()
    if key == "organizer":
        # Partner colleges only: the admin panel refuses to link an organiser to any other
        for college in db.query(models.College).filter(models.College.partner_status == "partner").all():
            db.add(models.OrganizerCollege(user_id=user.id, college_id=college.id))
    db.commit()
    db.refresh(user)
    return user


def _demo_fest(db: Session):
    """The demo fest the committee and visiting-college accounts belong to. Returns it and whether it was just made."""
    fest = db.query(models.Fest).filter(models.Fest.slug == DEMO_SLUG).first()
    if fest:
        return fest, False
    college = db.query(models.College).order_by(models.College.id).first()
    fest = models.Fest(slug=DEMO_SLUG, name="Dev Demo Fest", tagline="A fest for trying every role", college_id=college.id if college else None,
                       status=models.FestStatusEnum.live, review_status="approved", description="Made by the developer role switcher so each committee and visiting-college account has something to work on.",
                       start_date=date.today() + timedelta(days=10), end_date=date.today() + timedelta(days=12))
    db.add(fest)
    db.flush()
    db.add(models.ContingentSettings(fest_id=fest.id, enabled=True, allow_multiple_per_college=True))
    db.commit()
    db.refresh(fest)
    # Demo accounts made before the fest existed join it now
    for key in list(FEST_ROLES) + ["leader", "acl"]:
        existing = db.query(models.User).filter(models.User.email == _email(key)).first()
        if existing:
            _attach(db, key, existing, fest)
    return fest, True


def _persona_user(db: Session, key: str):
    user = db.query(models.User).filter(models.User.email == _email(key)).first()
    return (user, False) if user else (_create_persona(db, key), True)


def _demo_contingent(db: Session, fest: models.Fest) -> models.Contingent:
    leader, _ = _persona_user(db, "leader")
    c = db.query(models.Contingent).filter(models.Contingent.fest_id == fest.id, models.Contingent.leader_user_id == leader.id).first()
    if not c:
        c = models.Contingent(fest_id=fest.id, college_name="Dev Demo College", status="approved", leader_user_id=leader.id, decided_at=datetime.utcnow())
        c.members = [models.ContingentMember(name="Demo Delegate One"), models.ContingentMember(name="Demo Delegate Two")]
        db.add(c)
        db.commit()
        db.refresh(c)
    return c


def _attach(db: Session, key: str, user: models.User, fest: models.Fest) -> None:
    """Put a demo account where it belongs in the demo fest. Safe to repeat."""
    if key in FEST_ROLES:
        if not db.query(models.FestMember).filter(models.FestMember.fest_id == fest.id, models.FestMember.user_id == user.id).first():
            db.add(models.FestMember(fest_id=fest.id, user_id=user.id, role=FEST_ROLES[key]))
            db.commit()
    elif key in ("leader", "acl"):
        c = _demo_contingent(db, fest)
        if key == "acl" and not db.query(models.ContingentAssistant).filter(models.ContingentAssistant.contingent_id == c.id, models.ContingentAssistant.user_id == user.id).first():
            db.add(models.ContingentAssistant(contingent_id=c.id, user_id=user.id))
            db.commit()


class SwitchIn(BaseModel):
    persona: str


@router.get("/status")
def status():
    return {"enabled": True, "personas": [{"key": k, "label": v[0], "about": v[1], "group": GROUPS[k]} for k, v in PERSONAS.items()]}


@router.post("/switch", response_model=schemas.Token)
def switch(data: SwitchIn, request: Request, db: Session = Depends(get_db), current=Depends(get_optional_user)):
    if data.persona not in PERSONAS:
        raise HTTPException(status_code=400, detail="Unknown persona")
    user, created = _persona_user(db, data.persona)
    if not created and user.is_active is False:
        # Suspended in the admin panel: leave it that way, so that can be tested too
        raise HTTPException(status_code=403, detail=f"The {PERSONAS[data.persona][0]} demo account is suspended in the admin panel.")
    if data.persona in FEST_ROLES or data.persona in ("leader", "acl"):
        fest, _ = _demo_fest(db)
        # Every time, so each account is always where its name says in the demo fest, whatever order the roles were first used in
        _attach(db, data.persona, user, fest)

    if current is not None and getattr(current, "current_sid", None):
        # Leaving the previous sign-in behind: end it on the server so its token stops working
        db.query(models.AuthSession).filter(models.AuthSession.id == current.current_sid).update({"revoked_at": datetime.utcnow()})
        db.commit()
    try:
        db.add(models.AuthEvent(at=datetime.utcnow(), portal="dev", email=user.email, user_id=user.id,
                                ip=request.client.host if request.client else None, success=True, reason="dev_switch"))
        db.commit()
    except Exception:
        db.rollback()
    return start_session(db, user, request)
