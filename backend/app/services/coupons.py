from __future__ import annotations

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Coupon, Order, OrderStatus, User


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def get_coupon(db: Session, code: str) -> Coupon | None:
    return db.scalar(select(Coupon).where(func.upper(Coupon.code) == code.strip().upper()))


def validate_coupon(
    db: Session,
    code: str | None,
    subtotal_paise: int,
    user: User | None,
) -> tuple[Coupon | None, int, str]:
    """Return (coupon, discount_paise, message). Invalid coupons return discount 0."""
    if not code:
        return None, 0, ""
    coupon = get_coupon(db, code)
    if coupon is None or not coupon.is_active:
        return None, 0, "This coupon is not valid"
    now = datetime.now(timezone.utc)
    valid_from = _aware(coupon.valid_from)
    valid_until = _aware(coupon.valid_until)
    if valid_from and now < valid_from:
        return None, 0, "This coupon is not active yet"
    if valid_until and now > valid_until:
        return None, 0, "This coupon has expired"
    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        return None, 0, "This coupon has reached its usage limit"
    if subtotal_paise < coupon.min_order_paise:
        shortfall = coupon.min_order_paise - subtotal_paise
        return None, 0, f"Add ₹{shortfall / 100:.0f} more to use this coupon"
    if coupon.first_order_only:
        if user is None:
            return None, 0, "Sign in to use this first-order coupon"
        order_count = db.scalar(
            select(func.count(Order.id)).where(
                Order.user_id == user.id, Order.status != OrderStatus.CANCELLED.value
            )
        )
        if order_count:
            return None, 0, "This coupon is only valid on your first order"

    if coupon.discount_type == "percent":
        discount = subtotal_paise * coupon.value // 100
        if coupon.max_discount_paise:
            discount = min(discount, coupon.max_discount_paise)
    else:
        discount = coupon.value
    discount = max(0, min(discount, subtotal_paise))
    return coupon, discount, f"Coupon applied — you saved ₹{discount / 100:.0f}"


def validate_or_raise(
    db: Session, code: str | None, subtotal_paise: int, user: User | None
) -> tuple[Coupon | None, int]:
    if not code:
        return None, 0
    coupon, discount, message = validate_coupon(db, code, subtotal_paise, user)
    if coupon is None:
        raise HTTPException(status_code=400, detail=message, headers={"X-Error-Code": "invalid_coupon"})
    return coupon, discount
