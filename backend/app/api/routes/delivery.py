from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_partner
from app.db.models import Delivery, Order, OrderEvent, OrderStatus, User
from app.db.session import get_db
from app.schemas.admin import AvailabilityIn, DeliveryEarningsOut, DeliveryStatusIn
from app.services import orders as order_service
from app.services.notifications import notify_admins
from app.services.realtime_events import publish_order_update

router = APIRouter(prefix="/delivery", tags=["delivery"])

ACTIVE = {
    OrderStatus.CONFIRMED.value,
    OrderStatus.PACKING.value,
    OrderStatus.READY_FOR_PICKUP.value,
    OrderStatus.OUT_FOR_DELIVERY.value,
}


def _partner_order(db: Session, user: User, order_id: str) -> tuple[Order, Delivery]:
    partner = order_service.delivery_partner_for_user(db, user)
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.delivery is None or order.delivery.partner_id != partner.id:
        raise HTTPException(status_code=403, detail="This delivery is not assigned to you")
    return order, order.delivery


@router.get("/profile")
def profile(user: User = Depends(get_current_partner), db: Session = Depends(get_db)):
    partner = order_service.delivery_partner_for_user(db, user)
    return {
        "id": partner.id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "vehicle_type": partner.vehicle_type,
        "vehicle_number": partner.vehicle_number,
        "rating": partner.rating,
        "total_deliveries": partner.total_deliveries,
        "earnings_paise": partner.earnings_paise,
        "is_available": partner.is_available,
    }


@router.patch("/availability")
def availability(
    payload: AvailabilityIn,
    user: User = Depends(get_current_partner),
    db: Session = Depends(get_db),
):
    partner = order_service.delivery_partner_for_user(db, user)
    partner.is_available = payload.is_available
    db.commit()
    return {"is_available": partner.is_available}


@router.get("/orders")
def my_orders(
    scope: str = Query(default="active", pattern="^(active|history)$"),
    user: User = Depends(get_current_partner),
    db: Session = Depends(get_db),
):
    partner = order_service.delivery_partner_for_user(db, user)
    query = (
        select(Order)
        .join(Delivery, Delivery.order_id == Order.id)
        .where(Delivery.partner_id == partner.id)
    )
    if scope == "active":
        query = query.where(Order.status.in_(ACTIVE))
    else:
        query = query.where(Order.status == OrderStatus.DELIVERED.value)
    orders = db.scalars(query.order_by(Order.created_at.desc()).limit(60)).all()
    return [order_service.order_payload(o, include_otp=False, include_customer=True) for o in orders]


@router.get("/orders/{order_id}")
def order_detail(
    order_id: str,
    user: User = Depends(get_current_partner),
    db: Session = Depends(get_db),
):
    order, _ = _partner_order(db, user, order_id)
    return order_service.order_payload(order, include_otp=False, include_customer=True)


@router.post("/orders/{order_id}/status")
async def update_delivery_status(
    order_id: str,
    payload: DeliveryStatusIn,
    user: User = Depends(get_current_partner),
    db: Session = Depends(get_db),
):
    order, delivery = _partner_order(db, user, order_id)
    now = datetime.now(timezone.utc)
    if payload.status == "OUT_FOR_DELIVERY":
        if order.status != OrderStatus.READY_FOR_PICKUP.value:
            raise HTTPException(
                status_code=409,
                detail="Order must be packed and ready for pickup before you start delivery",
            )
        delivery.status = "PICKED_UP"
        delivery.picked_up_at = now
        order_service.transition_order(
            db,
            order,
            OrderStatus.OUT_FOR_DELIVERY.value,
            actor_id=user.id,
            note="Rider picked up the order",
        )
    elif payload.status == "DELIVERED":
        if order.status != OrderStatus.OUT_FOR_DELIVERY.value:
            raise HTTPException(status_code=409, detail="Start delivery before completing it")
        if not payload.otp or payload.otp != delivery.otp:
            raise HTTPException(status_code=400, detail="Incorrect handover OTP")
        order_service.transition_order(
            db,
            order,
            OrderStatus.DELIVERED.value,
            actor_id=user.id,
            note=payload.note or "Delivered and OTP verified",
        )
    else:
        if order.status != OrderStatus.READY_FOR_PICKUP.value:
            raise HTTPException(
                status_code=409,
                detail="Contact support to report a failed delivery after pickup",
            )
        delivery.status = "FAILED"
        order.delivery_partner_id = None
        order.events.append(
            OrderEvent(
                status=order.status,
                note=f"Delivery failed: {payload.note or 'partner reported an issue'}",
                actor_id=user.id,
            )
        )
        notify_admins(
            db,
            title="Delivery failed",
            message=f"{order.order_number}: {payload.note or 'partner reported an issue'}",
            order_id=order.id,
        )
    db.commit()
    db.refresh(order)
    await publish_order_update(order, note=payload.note)
    return order_service.order_payload(order, include_otp=False, include_customer=True)


@router.get("/earnings", response_model=DeliveryEarningsOut)
def earnings(user: User = Depends(get_current_partner), db: Session = Depends(get_db)):
    partner = order_service.delivery_partner_for_user(db, user)
    now = datetime.now(timezone.utc)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week = today - timedelta(days=6)
    deliveries = db.scalars(
        select(Delivery)
        .where(Delivery.partner_id == partner.id, Delivery.status == "DELIVERED")
        .order_by(Delivery.delivered_at.desc())
        .limit(100)
    ).all()
    total = sum(d.fee_paise for d in deliveries)
    today_total = sum(
        d.fee_paise
        for d in deliveries
        if d.delivered_at and (d.delivered_at if d.delivered_at.tzinfo else d.delivered_at.replace(tzinfo=timezone.utc)) >= today
    )
    week_total = sum(
        d.fee_paise
        for d in deliveries
        if d.delivered_at and (d.delivered_at if d.delivered_at.tzinfo else d.delivered_at.replace(tzinfo=timezone.utc)) >= week
    )
    active = db.scalar(
        select(func.count(Delivery.id))
        .join(Order, Delivery.order_id == Order.id)
        .where(Delivery.partner_id == partner.id, Order.status.in_(ACTIVE))
    ) or 0
    return DeliveryEarningsOut(
        total_paise=total,
        today_paise=today_total,
        week_paise=week_total,
        completed_deliveries=len(deliveries),
        active_deliveries=int(active),
        deliveries=[
            {
                "delivery_id": d.id,
                "order_id": d.order_id,
                "order_number": d.order.order_number,
                "fee_paise": d.fee_paise,
                "distance_km": d.distance_km,
                "delivered_at": d.delivered_at.isoformat() if d.delivered_at else None,
                "area": f"{d.order.line1}, {d.order.pincode}",
            }
            for d in deliveries[:30]
        ],
    )
