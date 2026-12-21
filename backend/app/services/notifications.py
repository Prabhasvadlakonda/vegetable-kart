from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Notification, User, UserRole


def notify(
    db: Session,
    *,
    user_id: str,
    title: str,
    message: str,
    type: str = "order",
    order_id: str | None = None,
) -> Notification:
    notification = Notification(
        user_id=user_id, title=title, message=message, type=type, order_id=order_id
    )
    db.add(notification)
    return notification


def notify_admins(
    db: Session, *, title: str, message: str, type: str = "system", order_id: str | None = None
) -> list[Notification]:
    admins = db.scalars(select(User).where(User.role == UserRole.ADMIN.value, User.is_active.is_(True))).all()
    return [
        notify(db, user_id=admin.id, title=title, message=message, type=type, order_id=order_id)
        for admin in admins
    ]
