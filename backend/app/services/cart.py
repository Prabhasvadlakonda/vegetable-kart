from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Cart, CartItem, Product, User
from app.schemas.catalog import ProductOut
from app.schemas.commerce import CartItemOut, CartOut
from app.services.pricing import LinePricing, compute_breakdown


def get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def get_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def serialize_cart(cart: Cart) -> CartOut:
    items: list[CartItemOut] = []
    lines: list[LinePricing] = []
    for item in cart.items:
        product = item.product
        items.append(
            CartItemOut(
                id=item.id,
                product_id=item.product_id,
                quantity=item.quantity,
                unit_price_paise=item.unit_price_paise,
                line_total_paise=item.line_total_paise,
                product=ProductOut.model_validate(product),
            )
        )
        lines.append(
            LinePricing(
                price_paise=item.unit_price_paise,
                mrp_paise=product.mrp_paise,
                quantity=item.quantity,
                tax_rate_bps=product.tax_rate_bps,
            )
        )
    breakdown = compute_breakdown(lines)
    return CartOut(
        items=items,
        item_count=cart.item_count,
        subtotal_paise=breakdown.subtotal_paise,
        mrp_total_paise=breakdown.mrp_total_paise,
        savings_paise=breakdown.savings_paise,
        delivery_fee_paise=breakdown.delivery_fee_paise,
        packaging_fee_paise=breakdown.packaging_fee_paise,
        gst_paise=breakdown.gst_paise,
        total_paise=breakdown.total_paise,
        free_delivery_threshold_paise=settings.free_delivery_threshold_paise,
        free_delivery_remaining_paise=breakdown.free_delivery_remaining_paise,
    )


def refresh_prices(cart: Cart) -> None:
    for item in cart.items:
        if item.product and item.product.is_active:
            item.unit_price_paise = item.product.price_paise


def add_item(db: Session, cart: Cart, product_id: str, quantity: int) -> CartItem:
    product = db.get(Product, product_id)
    if product is None or not product.is_active:
        raise HTTPException(status_code=404, detail="Product not found")
    if not product.in_stock:
        raise HTTPException(status_code=409, detail="This product is currently out of stock")
    if quantity > product.available_quantity:
        raise HTTPException(
            status_code=409,
            detail=f"Only {product.available_quantity} {product.unit} available right now",
        )
    existing = next((i for i in cart.items if i.product_id == product_id), None)
    if existing:
        new_quantity = min(20, existing.quantity + quantity)
        if new_quantity > product.available_quantity:
            raise HTTPException(
                status_code=409,
                detail=f"Only {product.available_quantity} {product.unit} available right now",
            )
        existing.quantity = new_quantity
        existing.unit_price_paise = product.price_paise
        return existing
    item = CartItem(
        cart_id=cart.id,
        product_id=product_id,
        quantity=min(quantity, 20),
        unit_price_paise=product.price_paise,
    )
    db.add(item)
    db.flush()
    cart.items.append(item)
    return item


def update_item(db: Session, cart: Cart, item_id: str, quantity: int) -> CartItem | None:
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Cart item not found")
    if quantity == 0:
        cart.items.remove(item)
        db.delete(item)
        return None
    if quantity > item.product.available_quantity:
        raise HTTPException(
            status_code=409,
            detail=f"Only {item.product.available_quantity} {item.product.unit} available right now",
        )
    item.quantity = quantity
    item.unit_price_paise = item.product.price_paise
    return item


def remove_item(db: Session, cart: Cart, item_id: str) -> None:
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Cart item not found")
    cart.items.remove(item)
    db.delete(item)


def clear_cart(db: Session, cart: Cart) -> None:
    for item in list(cart.items):
        db.delete(item)
    cart.items.clear()


def merge_items(db: Session, cart: Cart, items: list[tuple[str, int]]) -> Cart:
    for product_id, quantity in items[:50]:
        try:
            add_item(db, cart, product_id, quantity)
        except HTTPException:
            continue
    return cart
