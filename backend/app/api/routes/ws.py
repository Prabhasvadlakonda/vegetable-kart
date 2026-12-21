from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.core.security import COOKIE_NAME, decode_access_token
from app.db.models import DeliveryPartner, Notification, Order, User, UserRole
from app.db.session import SessionLocal
from app.services.realtime import manager

router = APIRouter()


def _auth_ws(db, token: str | None, cookie_token: str | None) -> User | None:
    payload = decode_access_token(token or cookie_token or "")
    if not payload:
        return None
    user = db.get(User, payload["sub"])
    if user is None or not user.is_active:
        return None
    return user


@router.websocket("/ws/orders/{order_id}")
async def order_socket(websocket: WebSocket, order_id: str, token: str | None = None):
    db = SessionLocal()
    try:
        user = _auth_ws(db, token, websocket.cookies.get(COOKIE_NAME))
        if user is None:
            await websocket.close(code=4401)
            return
        order = db.get(Order, order_id)
        if order is None:
            await websocket.close(code=4404)
            return
        allowed = user.role == UserRole.ADMIN.value or order.user_id == user.id
        if not allowed and user.role == UserRole.DELIVERY_PARTNER.value:
            profile = db.scalar(select(DeliveryPartner).where(DeliveryPartner.user_id == user.id))
            allowed = bool(profile and order.delivery_partner_id == profile.id)
        if not allowed:
            await websocket.close(code=4403)
            return
        status = order.status
        order_number = order.order_number
    finally:
        db.close()

    await manager.connect_order(order_id, websocket)
    try:
        await websocket.send_json(
            {"type": "connected", "order_id": order_id, "status": status, "order_number": order_number}
        )
        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await manager.disconnect(websocket, order_id=order_id)
    except Exception:
        await manager.disconnect(websocket, order_id=order_id)


@router.websocket("/ws/notifications")
async def notification_socket(websocket: WebSocket, token: str | None = None):
    db = SessionLocal()
    try:
        user = _auth_ws(db, token, websocket.cookies.get(COOKIE_NAME))
        if user is None:
            await websocket.close(code=4401)
            return
        unread = len(
            db.scalars(
                select(Notification).where(
                    Notification.user_id == user.id, Notification.is_read.is_(False)
                )
            ).all()
        )
        user_id = user.id
    finally:
        db.close()

    await manager.connect_user(user_id, websocket)
    try:
        await websocket.send_json({"type": "connected", "unread": unread})
        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await manager.disconnect(websocket, user_id=user_id)
    except Exception:
        await manager.disconnect(websocket, user_id=user_id)
