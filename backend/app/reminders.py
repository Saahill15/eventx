"""
Day-before reminders: everyone registered for a fest event hears about it the day before.

A small background thread looks every REMINDER_MINUTES (15 by default) for events of live fests happening tomorrow, India time,
that have not had their reminder yet, and sends it. Each event is claimed with one UPDATE before anything is sent, so two
servers, or a run started by hand from the admin console, never send the same reminder twice.

Set REMINDERS=off to switch the thread off (the tests do).
"""

import logging
import os
import threading
from datetime import date, datetime, timedelta
from typing import Optional

from sqlalchemy.orm import Session

from app import alerts, models, notices

log = logging.getLogger("hiveout.reminders")

INDIA = timedelta(hours=5, minutes=30)   # fests run in India; event dates are kept as the local day


def india_today(now: Optional[datetime] = None) -> date:
    return ((now or datetime.utcnow()) + INDIA).date()


def due_events(db: Session, now: Optional[datetime] = None):
    """Events of live fests on tomorrow's date, not cancelled, not reminded yet, with someone registered."""
    tomorrow = india_today(now) + timedelta(days=1)
    start = datetime.combine(tomorrow, datetime.min.time())
    return (
        db.query(models.Event)
        .join(models.Fest, models.Fest.id == models.Event.fest_id)
        .filter(
            models.Event.event_type == models.EventTypeEnum.fest,
            models.Event.date >= start, models.Event.date < start + timedelta(days=1),
            models.Event.cancelled_at.is_(None), models.Event.reminder_sent_at.is_(None),
            models.Fest.status == models.FestStatusEnum.live,
        )
        .all()
    )


def _claim(db: Session, event: models.Event, now: datetime) -> bool:
    won = db.query(models.Event).filter(models.Event.id == event.id, models.Event.reminder_sent_at.is_(None)) \
        .update({"reminder_sent_at": now}, synchronize_session=False)
    return bool(won)


def run_once(db: Session, now: Optional[datetime] = None) -> dict:
    """Send every reminder that is due. Returns how many events were reminded and how many people heard."""
    now = now or datetime.utcnow()
    events = people = 0
    for event in due_events(db, now):
        if not _claim(db, event, now):
            continue
        told = alerts.event_reminder(db, event)
        db.commit()
        events += 1
        people += told
    return {"events": events, "people": people}


def _loop(stop: threading.Event, minutes: float) -> None:
    from app import database
    while not stop.is_set():
        db = database.SessionLocal()
        try:
            result = run_once(db)
            if result["events"]:
                log.info("Reminders sent for %s event(s) to %s people", result["events"], result["people"])
        except Exception:
            db.rollback()
            log.exception("Reminder run failed")
        finally:
            db.close()
        stop.wait(minutes * 60)


_stop: Optional[threading.Event] = None


def start() -> bool:
    """Start the reminder thread once, unless REMINDERS=off."""
    global _stop
    if os.getenv("REMINDERS", "on").lower() in ("off", "0", "false", "no") or _stop is not None:
        return False
    _stop = threading.Event()
    minutes = float(os.getenv("REMINDER_MINUTES", "15"))
    threading.Thread(target=_loop, args=(_stop, minutes), name="hiveout-reminders", daemon=True).start()
    return True


def stop() -> None:
    global _stop
    if _stop is not None:
        _stop.set()
        _stop = None
