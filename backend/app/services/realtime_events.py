from __future__ import annotations

from typing import Any

from app.services.realtime import manager


async def publish_order_update(order, *, note: str | None = None) -> None:
    """Broadcast after the database transaction has committed."""
    from app.services.orders import order_payload

    payload = order_payload(order, include_otp=False).model_dump(mode="json")
    event: dict[str, Any] = {
        "type": "order.updated",
        "order_id": order.id,
        "status": order.status,
        "note": note,
        "order": payload,
    }
    await manager.broadcast_order(order.id, event)
    await manager.broadcast_user(order.user_id, event)


async def publish_notification(user_id: str, title: str, message: str, order_id: str | None = None) -> None:
    await manager.broadcast_user(
        user_id,
        {"type": "notification", "title": title, "message": message, "order_id": order_id},
    )
