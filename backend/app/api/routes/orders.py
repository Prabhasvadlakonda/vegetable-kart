from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_customer
from app.db.models import Cart, CartItem, Order, User
from app.db.session import get_db
from app.schemas.commerce import (
    CancelOrderIn,
    CartOut,
    CheckoutPreviewIn,
    CheckoutPreviewOut,
    OrderCreateIn,
    OrderListOut,
    OrderOut,
)
from app.services import cart as cart_service
from app.services import orders as order_service
from app.services.realtime_events import publish_order_update

router = APIRouter(tags=["orders"])


@router.post("/checkout/preview", response_model=CheckoutPreviewOut)
def checkout_preview(
    payload: CheckoutPreviewIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CheckoutPreviewOut:
    quote = order_service.build_quote(
        db,
        user,
        address_id=payload.address_id,
        coupon_code=payload.coupon_code,
        payment_method=payload.payment_method,
    )
    db.commit()
    return order_service.quote_to_schema(quote)


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def place_order(
    payload: OrderCreateIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> OrderOut:
    try:
        order = order_service.place_order(
            db,
            user,
            address_id=payload.address_id,
            payment_method=payload.payment_method,
            coupon_code=payload.coupon_code,
            delivery_instructions=payload.delivery_instructions,
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    db.refresh(order)
    await publish_order_update(order, note="Order placed")
    return order_service.order_payload(order, include_otp=True)


@router.get("/orders", response_model=OrderListOut)
def list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> OrderListOut:
    query = select(Order).where(Order.user_id == user.id)
    count_query = select(func.count(Order.id)).where(Order.user_id == user.id)
    if status_filter:
        query = query.where(Order.status == status_filter)
        count_query = count_query.where(Order.status == status_filter)
    total = db.scalar(count_query) or 0
    orders = db.scalars(
        query.order_by(Order.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return OrderListOut(
        items=[order_service.order_payload(o, include_otp=True) for o in orders],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order(
    order_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> OrderOut:
    order = order_service.get_owned_order(db, user, order_id)
    return order_service.order_payload(order, include_otp=True)


@router.get("/orders/{order_id}/tracking")
def track_order(
    order_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> dict:
    order = order_service.get_owned_order(db, user, order_id)
    flow = ["PENDING", "CONFIRMED", "PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"]
    return {
        "order": order_service.order_payload(order, include_otp=True).model_dump(mode="json"),
        "flow": flow,
        "current_status": order.status,
        "cancelled": order.status == "CANCELLED",
        "eta_minutes": order.estimated_minutes,
    }


@router.post("/orders/{order_id}/cancel", response_model=OrderOut)
async def cancel_order(
    order_id: str,
    payload: CancelOrderIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> OrderOut:
    order = order_service.get_owned_order(db, user, order_id)
    try:
        order_service.cancel_order(db, order, user, payload.reason)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    db.refresh(order)
    await publish_order_update(order, note="Cancelled by customer")
    return order_service.order_payload(order, include_otp=True)


@router.post("/orders/{order_id}/reorder", response_model=CartOut)
def reorder(
    order_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CartOut:
    order = order_service.get_owned_order(db, user, order_id)
    order_service.reorder(db, user, order)
    db.commit()
    cart = db.scalar(
        select(Cart)
        .where(Cart.user_id == user.id)
        .options(selectinload(Cart.items).selectinload(CartItem.product))
    )
    assert cart is not None
    return cart_service.serialize_cart(cart)
