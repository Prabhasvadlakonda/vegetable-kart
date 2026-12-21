from __future__ import annotations

import secrets
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import (
    Address,
    Cart,
    Coupon,
    Delivery,
    DeliveryPartner,
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    PaymentStatus,
    Product,
    RefundStatus,
    User,
    UserRole,
    Warehouse,
)
from app.schemas.commerce import (
    CheckoutLineOut,
    CheckoutPreviewOut,
    DeliveryTrackingOut,
    OrderOut,
)
from app.services import coupons as coupon_service
from app.services import inventory as inventory_service
from app.services.notifications import notify, notify_admins
from app.services.pricing import LinePricing, compute_breakdown

ACTIVE_STATUSES = {
    OrderStatus.PENDING.value,
    OrderStatus.CONFIRMED.value,
    OrderStatus.PACKING.value,
    OrderStatus.READY_FOR_PICKUP.value,
    OrderStatus.OUT_FOR_DELIVERY.value,
}
CANCELLABLE_STATUSES = {
    OrderStatus.PENDING.value,
    OrderStatus.CONFIRMED.value,
    OrderStatus.PACKING.value,
    OrderStatus.READY_FOR_PICKUP.value,
}
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    OrderStatus.PENDING.value: {OrderStatus.CONFIRMED.value, OrderStatus.CANCELLED.value},
    OrderStatus.CONFIRMED.value: {OrderStatus.PACKING.value, OrderStatus.CANCELLED.value},
    OrderStatus.PACKING.value: {OrderStatus.READY_FOR_PICKUP.value, OrderStatus.CANCELLED.value},
    OrderStatus.READY_FOR_PICKUP.value: {
        OrderStatus.OUT_FOR_DELIVERY.value,
        OrderStatus.CANCELLED.value,
    },
    OrderStatus.OUT_FOR_DELIVERY.value: {OrderStatus.DELIVERED.value},
    OrderStatus.DELIVERED.value: set(),
    OrderStatus.CANCELLED.value: set(),
}


@dataclass
class Quote:
    serviceable: bool
    message: str
    warehouse: Warehouse | None = None
    eta_minutes: int | None = None
    cart: Cart | None = None
    lines: list[CheckoutLineOut] = field(default_factory=list)
    unavailable: list[str] = field(default_factory=list)
    item_count: int = 0
    subtotal_paise: int = 0
    mrp_total_paise: int = 0
    savings_paise: int = 0
    discount_paise: int = 0
    coupon: Coupon | None = None
    coupon_message: str | None = None
    delivery_fee_paise: int = 0
    packaging_fee_paise: int = 0
    gst_paise: int = 0
    total_paise: int = 0
    payment_method: str = "COD"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_owned_address(db: Session, user: User, address_id: str) -> Address:
    address = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if address is None:
        raise HTTPException(status_code=404, detail="Address not found")
    return address


def get_owned_order(db: Session, user: User, order_id: str) -> Order:
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def build_quote(
    db: Session,
    user: User,
    *,
    address_id: str,
    coupon_code: str | None,
    payment_method: str,
) -> Quote:
    address = get_owned_address(db, user, address_id)
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None or not cart.items:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    for item in cart.items:
        if item.product and item.product.is_active:
            item.unit_price_paise = item.product.price_paise

    warehouse = inventory_service.warehouse_for_pincode(db, address.pincode)
    if warehouse is None:
        return Quote(
            serviceable=False,
            message="We do not deliver to this pincode yet. Try a Hyderabad 500xxx pincode.",
            cart=cart,
            payment_method=payment_method,
        )

    lines: list[CheckoutLineOut] = []
    pricing_lines: list[LinePricing] = []
    unavailable: list[str] = []
    for item in cart.items:
        product = item.product
        available = inventory_service.available_for(db, product.id, warehouse.id)
        is_available = product.is_active and available >= item.quantity
        if not is_available:
            unavailable.append(product.name)
        lines.append(
            CheckoutLineOut(
                product_id=product.id,
                name=product.name,
                unit=product.unit,
                quantity=item.quantity,
                unit_price_paise=item.unit_price_paise,
                line_total_paise=item.unit_price_paise * item.quantity,
                available=is_available,
            )
        )
        pricing_lines.append(
            LinePricing(
                price_paise=item.unit_price_paise,
                mrp_paise=product.mrp_paise,
                quantity=item.quantity,
                tax_rate_bps=product.tax_rate_bps,
            )
        )

    subtotal = sum(line.price_paise * line.quantity for line in pricing_lines)
    coupon: Coupon | None = None
    discount = 0
    coupon_message: str | None = None
    if coupon_code:
        coupon, discount, coupon_message = coupon_service.validate_coupon(
            db, coupon_code, subtotal, user
        )

    breakdown = compute_breakdown(pricing_lines, discount_paise=discount)
    eta = inventory_service.eta_for_warehouse(warehouse)
    message = "Deliverable"
    if unavailable:
        message = "Some items are no longer available at this dark store."
    return Quote(
        serviceable=True,
        message=message,
        warehouse=warehouse,
        eta_minutes=eta,
        cart=cart,
        lines=lines,
        unavailable=unavailable,
        item_count=cart.item_count,
        subtotal_paise=breakdown.subtotal_paise,
        mrp_total_paise=breakdown.mrp_total_paise,
        savings_paise=breakdown.savings_paise,
        discount_paise=breakdown.discount_paise,
        coupon=coupon,
        coupon_message=coupon_message,
        delivery_fee_paise=breakdown.delivery_fee_paise,
        packaging_fee_paise=breakdown.packaging_fee_paise,
        gst_paise=breakdown.gst_paise,
        total_paise=breakdown.total_paise,
        payment_method=payment_method,
    )


def quote_to_schema(quote: Quote) -> CheckoutPreviewOut:
    return CheckoutPreviewOut(
        serviceable=quote.serviceable,
        message=quote.message,
        warehouse_id=quote.warehouse.id if quote.warehouse else None,
        warehouse_name=quote.warehouse.name if quote.warehouse else None,
        eta_minutes=quote.eta_minutes,
        lines=quote.lines,
        item_count=quote.item_count,
        subtotal_paise=quote.subtotal_paise,
        mrp_total_paise=quote.mrp_total_paise,
        savings_paise=quote.savings_paise,
        discount_paise=quote.discount_paise,
        coupon_code=quote.coupon.code if quote.coupon else None,
        coupon_message=quote.coupon_message,
        delivery_fee_paise=quote.delivery_fee_paise,
        packaging_fee_paise=quote.packaging_fee_paise,
        gst_paise=quote.gst_paise,
        total_paise=quote.total_paise,
        payment_method=quote.payment_method,
        free_delivery_threshold_paise=settings.free_delivery_threshold_paise,
    )


def _new_order_number(db: Session) -> str:
    for _ in range(6):
        candidate = f"VK{_now():%y%m%d}{secrets.randbelow(1_000_000):06d}"
        if db.scalar(select(Order.id).where(Order.order_number == candidate)) is None:
            return candidate
    raise HTTPException(status_code=500, detail="Could not allocate an order number")


def place_order(
    db: Session,
    user: User,
    *,
    address_id: str,
    payment_method: str,
    coupon_code: str | None,
    delivery_instructions: str | None,
) -> Order:
    quote = build_quote(
        db, user, address_id=address_id, coupon_code=coupon_code, payment_method=payment_method
    )
    if not quote.serviceable:
        raise HTTPException(status_code=422, detail=quote.message)
    if quote.unavailable:
        raise HTTPException(
            status_code=409,
            detail=f"Unavailable: {', '.join(quote.unavailable)}. Please update your cart.",
        )
    if coupon_code and quote.coupon is None:
        raise HTTPException(status_code=400, detail=quote.coupon_message or "Invalid coupon")

    address = get_owned_address(db, user, address_id)
    cart = quote.cart
    assert cart is not None and quote.warehouse is not None
    now = _now()
    order = Order(
        order_number=_new_order_number(db),
        user=user,
        user_id=user.id,
        warehouse_id=quote.warehouse.id,
        status=OrderStatus.PENDING.value,
        payment_method=payment_method,
        payment_status=PaymentStatus.PENDING.value,
        subtotal_paise=quote.subtotal_paise,
        discount_paise=quote.discount_paise,
        delivery_fee_paise=quote.delivery_fee_paise,
        packaging_fee_paise=quote.packaging_fee_paise,
        gst_paise=quote.gst_paise,
        total_paise=quote.total_paise,
        coupon_id=quote.coupon.id if quote.coupon else None,
        coupon_code=quote.coupon.code if quote.coupon else None,
        recipient_name=address.recipient_name,
        phone=address.phone,
        line1=address.line1,
        line2=address.line2,
        landmark=address.landmark,
        city=address.city,
        state=address.state,
        pincode=address.pincode,
        latitude=address.latitude,
        longitude=address.longitude,
        delivery_instructions=delivery_instructions,
        estimated_minutes=quote.eta_minutes or 15,
        estimated_delivery_at=now + timedelta(minutes=quote.eta_minutes or 15),
    )
    db.add(order)

    for item in cart.items:
        product = item.product
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                product_slug=product.slug,
                image_url=product.image_url,
                unit=product.unit,
                quantity=item.quantity,
                unit_price_paise=item.unit_price_paise,
                mrp_paise=product.mrp_paise,
                line_total_paise=item.unit_price_paise * item.quantity,
                tax_rate_bps=product.tax_rate_bps,
            )
        )

    order.events.append(
        OrderEvent(status=OrderStatus.PENDING.value, note="Order placed", actor_id=user.id)
    )
    db.flush()

    # Reserve first; the transaction is rolled back by the route on failure.
    inventory_service.reserve_order_stock(db, order)

    if quote.coupon:
        quote.coupon.used_count += 1

    if payment_method == "COD":
        order.status = OrderStatus.CONFIRMED.value
        order.confirmed_at = now
        inventory_service.deduct_order_stock(db, order)
        order.events.append(
            OrderEvent(
                status=OrderStatus.CONFIRMED.value,
                note="Order confirmed — cash on delivery",
                actor_id=user.id,
            )
        )
        notify(
            db,
            user_id=user.id,
            title="Order confirmed",
            message=f"Your order {order.order_number} is confirmed and will arrive in about {order.estimated_minutes} minutes.",
            order_id=order.id,
        )
        notify_admins(
            db,
            title="New COD order",
            message=f"{order.order_number} • ₹{order.total_paise / 100:.0f} • {order.pincode}",
            order_id=order.id,
        )
    else:
        notify(
            db,
            user_id=user.id,
            title="Order created",
            message=f"Complete payment for {order.order_number} to confirm your delivery.",
            order_id=order.id,
        )
        notify_admins(
            db,
            title="New online order",
            message=f"{order.order_number} awaiting payment • ₹{order.total_paise / 100:.0f}",
            order_id=order.id,
        )

    from app.services.cart import clear_cart

    clear_cart(db, cart)
    db.flush()
    db.refresh(order)
    return order


def transition_order(
    db: Session,
    order: Order,
    new_status: str,
    *,
    actor_id: str | None = None,
    note: str | None = None,
    cancellation_reason: str | None = None,
) -> Order:
    current = order.status
    if new_status == current:
        return order
    if new_status not in ALLOWED_TRANSITIONS.get(current, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot move an order from {current} to {new_status}",
        )

    now = _now()
    if new_status == OrderStatus.CONFIRMED.value:
        inventory_service.deduct_order_stock(db, order)
        order.confirmed_at = now
    elif new_status == OrderStatus.DELIVERED.value:
        order.delivered_at = now
        if order.payment_method == "COD":
            order.payment_status = PaymentStatus.PAID.value
        delivery = order.delivery
        if delivery:
            if delivery.status != "DELIVERED":
                delivery.status = "DELIVERED"
                delivery.delivered_at = now
                partner = delivery.partner
                if partner:
                    partner.total_deliveries += 1
                    partner.earnings_paise += delivery.fee_paise
            order.delivery_partner_id = delivery.partner_id
    elif new_status == OrderStatus.CANCELLED.value:
        inventory_service.release_order_stock(db, order)
        order.cancellation_reason = cancellation_reason or note or "Cancelled"
        if order.payment_status == PaymentStatus.PAID.value:
            order.refund_status = RefundStatus.REQUESTED.value
        notify_admins(
            db,
            title="Order cancelled",
            message=f"{order.order_number} was cancelled. Refund status: {order.refund_status}.",
            order_id=order.id,
        )

    order.status = new_status
    order.events.append(
        OrderEvent(status=new_status, note=note or _status_note(new_status), actor_id=actor_id)
    )
    notify(
        db,
        user_id=order.user_id,
        title=_status_title(new_status),
        message=_status_message(order, new_status),
        order_id=order.id,
    )
    db.flush()
    return order


def _status_title(status: str) -> str:
    return {
        "CONFIRMED": "Order confirmed",
        "PACKING": "Your order is being packed",
        "READY_FOR_PICKUP": "Order ready for pickup",
        "OUT_FOR_DELIVERY": "Out for delivery",
        "DELIVERED": "Delivered — enjoy!",
        "CANCELLED": "Order cancelled",
    }.get(status, "Order updated")


def _status_note(status: str) -> str:
    return {
        "CONFIRMED": "Order confirmed",
        "PACKING": "Fresh items being packed",
        "READY_FOR_PICKUP": "Packed and waiting for the rider",
        "OUT_FOR_DELIVERY": "Rider picked up your order",
        "DELIVERED": "Handed over to customer",
        "CANCELLED": "Order cancelled",
    }.get(status, status.title())


def _status_message(order: Order, status: str) -> str:
    if status == "OUT_FOR_DELIVERY":
        return f"{order.order_number} is on the way. Share OTP with your rider at handover."
    if status == "DELIVERED":
        return f"{order.order_number} delivered. Thank you for shopping with Vegetable Kart!"
    if status == "CANCELLED":
        return f"{order.order_number} was cancelled. Any eligible refund will be processed to the original payment method."
    return f"{order.order_number}: {_status_note(status)}."


def cancel_order(db: Session, order: Order, user: User, reason: str) -> Order:
    if order.status not in CANCELLABLE_STATUSES:
        raise HTTPException(
            status_code=409,
            detail="This order can no longer be cancelled. Please contact support.",
        )
    return transition_order(
        db,
        order,
        OrderStatus.CANCELLED.value,
        actor_id=user.id,
        note=f"Cancelled by customer: {reason}",
        cancellation_reason=reason,
    )


def reorder(db: Session, user: User, order: Order) -> Cart:
    from app.services.cart import add_item, get_or_create_cart

    cart = get_or_create_cart(db, user)
    added = 0
    for item in order.items:
        if not item.product_id:
            continue
        product = db.get(Product, item.product_id)
        if product is None or not product.is_active or not product.in_stock:
            continue
        try:
            add_item(db, cart, product.id, min(item.quantity, 20))
            added += 1
        except HTTPException:
            continue
    if added == 0:
        raise HTTPException(
            status_code=409,
            detail="None of the items from this order are available right now",
        )
    db.flush()
    return cart


def assign_partner(
    db: Session, order: Order, partner: DeliveryPartner, *, actor_id: str | None = None
) -> Delivery:
    if order.status in {OrderStatus.DELIVERED.value, OrderStatus.CANCELLED.value}:
        raise HTTPException(status_code=409, detail="Cannot assign a completed order")
    if not partner.is_verified or not partner.user.is_active:
        raise HTTPException(status_code=409, detail="Delivery partner is not available for assignment")
    existing = order.delivery
    if existing:
        existing.partner_id = partner.id
        existing.status = "ASSIGNED"
        existing.assigned_at = _now()
    else:
        existing = Delivery(
            order_id=order.id,
            partner_id=partner.id,
            status="ASSIGNED",
            distance_km=2.5,
            fee_paise=3000,
            otp=f"{secrets.randbelow(10_000):04d}",
        )
        db.add(existing)
        order.delivery = existing
    order.delivery_partner_id = partner.id
    order.events.append(
        OrderEvent(
            status=order.status,
            note=f"Delivery partner {partner.user.name} assigned",
            actor_id=actor_id,
        )
    )
    notify(
        db,
        user_id=partner.user_id,
        title="New delivery assigned",
        message=f"{order.order_number} • {order.line1}, {order.pincode}",
        type="delivery",
        order_id=order.id,
    )
    notify(
        db,
        user_id=order.user_id,
        title="Rider assigned",
        message=f"{partner.user.name} will deliver {order.order_number}.",
        order_id=order.id,
    )
    db.flush()
    return existing


def order_payload(
    order: Order, *, include_otp: bool = False, include_customer: bool = False
) -> OrderOut:
    payload = OrderOut.model_validate(order)
    delivery = None
    if order.delivery:
        d = order.delivery
        partner = d.partner
        delivery = DeliveryTrackingOut(
            id=d.id,
            status=d.status,
            partner_name=partner.user.name if partner and partner.user else None,
            partner_phone=partner.user.phone if partner and partner.user else None,
            vehicle_type=partner.vehicle_type if partner else None,
            vehicle_number=partner.vehicle_number if partner else None,
            distance_km=d.distance_km,
            assigned_at=d.assigned_at,
            picked_up_at=d.picked_up_at,
            delivered_at=d.delivered_at,
            otp=d.otp if include_otp else None,
        )
    update: dict = {"delivery": delivery}
    if include_customer and order.user:
        update.update(
            {
                "customer_name": order.user.name,
                "customer_email": order.user.email,
                "customer_phone": order.user.phone,
            }
        )
    if order.warehouse:
        update["warehouse_name"] = order.warehouse.name
    return payload.model_copy(update=update)


def delivery_partner_for_user(db: Session, user: User) -> DeliveryPartner:
    if user.role != UserRole.DELIVERY_PARTNER.value:
        raise HTTPException(status_code=403, detail="Delivery partner access required")
    partner = db.scalar(select(DeliveryPartner).where(DeliveryPartner.user_id == user.id))
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery partner profile not found")
    return partner
