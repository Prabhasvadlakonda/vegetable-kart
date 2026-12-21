from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_customer
from app.db.models import Cart, CartItem, Coupon, User
from app.db.session import get_db
from app.schemas.commerce import (
    CartItemAddIn,
    CartItemUpdateIn,
    CartMergeIn,
    CartOut,
    CouponValidateIn,
    CouponValidationOut,
    PublicCouponOut,
)
from app.services import cart as cart_service
from app.services import coupons as coupon_service

router = APIRouter(tags=["cart"])


def _fresh_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(
        select(Cart)
        .where(Cart.user_id == user.id)
        .options(selectinload(Cart.items).selectinload(CartItem.product))
    )
    if cart is None:
        cart = cart_service.get_or_create_cart(db, user)
        db.commit()
        cart = db.scalar(
            select(Cart)
            .where(Cart.user_id == user.id)
            .options(selectinload(Cart.items).selectinload(CartItem.product))
        )
    assert cart is not None
    return cart


@router.get("/cart", response_model=CartOut)
def get_cart(user: User = Depends(get_current_customer), db: Session = Depends(get_db)) -> CartOut:
    cart = _fresh_cart(db, user)
    return cart_service.serialize_cart(cart)


@router.post("/cart/items", response_model=CartOut)
def add_to_cart(
    payload: CartItemAddIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _fresh_cart(db, user)
    cart_service.add_item(db, cart, payload.product_id, payload.quantity)
    db.commit()
    return cart_service.serialize_cart(_fresh_cart(db, user))


@router.patch("/cart/items/{item_id}", response_model=CartOut)
def update_cart_item(
    item_id: str,
    payload: CartItemUpdateIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _fresh_cart(db, user)
    cart_service.update_item(db, cart, item_id, payload.quantity)
    db.commit()
    return cart_service.serialize_cart(_fresh_cart(db, user))


@router.delete("/cart/items/{item_id}", response_model=CartOut)
def delete_cart_item(
    item_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _fresh_cart(db, user)
    cart_service.remove_item(db, cart, item_id)
    db.commit()
    return cart_service.serialize_cart(_fresh_cart(db, user))


@router.delete("/cart", response_model=CartOut)
def clear_cart(
    user: User = Depends(get_current_customer), db: Session = Depends(get_db)
) -> CartOut:
    cart = _fresh_cart(db, user)
    cart_service.clear_cart(db, cart)
    db.commit()
    return cart_service.serialize_cart(_fresh_cart(db, user))


@router.post("/cart/merge", response_model=CartOut)
def merge_cart(
    payload: CartMergeIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _fresh_cart(db, user)
    cart_service.merge_items(db, cart, [(i.product_id, i.quantity) for i in payload.items])
    db.commit()
    return cart_service.serialize_cart(_fresh_cart(db, user))


@router.post("/coupons/validate", response_model=CouponValidationOut)
def validate_coupon(
    payload: CouponValidateIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> CouponValidationOut:
    cart = _fresh_cart(db, user)
    subtotal = cart.subtotal_paise
    coupon, discount, message = coupon_service.validate_coupon(
        db, payload.code, subtotal, user
    )
    return CouponValidationOut(
        valid=coupon is not None,
        code=coupon.code if coupon else payload.code,
        description=coupon.description if coupon else None,
        discount_paise=discount,
        message=message,
    )


@router.get("/coupons/public", response_model=list[PublicCouponOut])
def public_coupons(db: Session = Depends(get_db)) -> list[PublicCouponOut]:
    now = datetime.now(timezone.utc)
    coupons = db.scalars(
        select(Coupon).where(Coupon.is_active.is_(True)).order_by(Coupon.min_order_paise)
    ).all()
    result = []
    for coupon in coupons:
        if coupon.valid_until:
            until = coupon.valid_until if coupon.valid_until.tzinfo else coupon.valid_until.replace(tzinfo=timezone.utc)
            if until < now:
                continue
        if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
            continue
        result.append(
            PublicCouponOut(
                code=coupon.code,
                description=coupon.description,
                min_order_paise=coupon.min_order_paise,
                discount_type=coupon.discount_type,
                value=coupon.value,
            )
        )
    return result[:6]
