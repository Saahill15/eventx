"""A record of what admins do in the console: who did what, to which account, fest, event or payment, and when."""

from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from app import models


def record(db: Session, admin: Optional[models.User], action: str, target_type: Optional[str], target_id: Any, summary: str,
           detail: Optional[dict] = None) -> None:
    """Add an entry. The caller commits, so a change that fails leaves no entry behind."""
    db.add(models.AdminAction(
        admin_id=admin.id if admin else None, action=action[:60], target_type=target_type,
        target_id=None if target_id is None else str(target_id)[:60], summary=summary[:300], detail=detail, created_at=datetime.utcnow(),
    ))
