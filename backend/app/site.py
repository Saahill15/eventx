"""
Site-wide switches an admin sets from the console, kept in the site_settings table.

  banner                  a line shown over every page: {"on": bool, "text": str, "link": str, "tone": "info" | "warn" | "ok"}
  signups_open            new accounts can be created
  fest_submissions_open   organisers can send fests for review
  payments_open           new online payments can start (payments already under way still finish)

Anything never set takes its default, so a fresh database behaves as before.
"""

from datetime import datetime
from typing import Any, Dict, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app import models

DEFAULTS: Dict[str, Any] = {
    "banner": {"on": False, "text": "", "link": "", "tone": "info"},
    "signups_open": True,
    "fest_submissions_open": True,
    "payments_open": True,
}

PAUSED = {
    "signups_open": "New accounts are paused for a short while. Please try again later.",
    "fest_submissions_open": "Fest submissions are paused for a short while. Your fest is saved; send it for review a little later.",
    "payments_open": "Online payments are paused for a short while. Your seat is not taken yet; please try again later.",
}


def get(db: Session, key: str) -> Any:
    row = db.get(models.SiteSetting, key)
    if row is None or row.value is None:
        return DEFAULTS[key]
    if isinstance(DEFAULTS[key], dict):
        return {**DEFAULTS[key], **(row.value if isinstance(row.value, dict) else {})}
    return row.value


def all_settings(db: Session) -> Dict[str, Any]:
    return {k: get(db, k) for k in DEFAULTS}


def put(db: Session, key: str, value: Any, by_user_id: Optional[int]) -> None:
    """Save one setting. The caller commits."""
    row = db.get(models.SiteSetting, key)
    if row is None:
        row = models.SiteSetting(key=key)
        db.add(row)
    row.value, row.updated_at, row.updated_by = value, datetime.utcnow(), by_user_id


def require_open(db: Session, key: str) -> None:
    """Stop the request with a friendly message while an admin has paused this."""
    if not get(db, key):
        raise HTTPException(status_code=503, detail=PAUSED[key])
