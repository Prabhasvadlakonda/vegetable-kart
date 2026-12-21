from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Order, OrderStatus, Payment, PaymentStatus, User
from app.schemas.commerce import PaymentCreateOut
from app.services.orders import transition_order

RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders"


def payment_config() -> dict:
    return {
        "enabled": settings.razorpay_enabled,
        "provider": "razorpay",
        "key_id": settings.razorpay_key_id,
        "mock_mode": bool(settings.allow_mock_payments and not settings.razorpay_enabled),
        "currency": "INR",
    }


def _razorpay_create_order(order: Order) -> str:
    if not settings.razorpay_enabled:
        raise HTTPException(status_code=503, detail="Online payments are not configured")
    try:
        response = httpx.post(
            RAZORPAY_ORDERS_URL,
            auth=(settings.razorpay_key_id or "", settings.razorpay_key_secret or ""),
            json={
                "amount": order.total_paise,
                "currency": "INR",
                "receipt": order.order_number,
                "notes": {"order_id": order.id, "order_number": order.order_number},
            },
            timeout=15.0,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Payment provider is unavailable") from exc
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not create a payment order")
    data = response.json()
    provider_order_id = data.get("id")
    if not provider_order_id:
        raise HTTPException(status_code=502, detail="Payment provider returned an invalid response")
    return str(provider_order_id)


def create_payment(db: Session, order: Order, user: User) -> PaymentCreateOut:
    if order.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your order")
    if order.payment_method != "RAZORPAY":
        raise HTTPException(status_code=400, detail="This order is cash on delivery")
    if order.status == OrderStatus.CANCELLED.value:
        raise HTTPException(status_code=409, detail="This order was cancelled")
    if order.payment_status == PaymentStatus.PAID.value:
        raise HTTPException(status_code=409, detail="This order is already paid")
    if order.status != OrderStatus.PENDING.value:
        raise HTTPException(status_code=409, detail="This order is not awaiting payment")

    existing = db.scalar(
        select(Payment)
        .where(Payment.order_id == order.id, Payment.status == PaymentStatus.PENDING.value)
        .order_by(Payment.created_at.desc())
    )
    if existing and existing.provider_order_id:
        return PaymentCreateOut(
            payment_id=existing.id,
            order_id=order.id,
            order_number=order.order_number,
            provider_order_id=existing.provider_order_id,
            amount_paise=existing.amount_paise,
            key_id=settings.razorpay_key_id,
            mock=existing.provider == "mock",
            prefill_name=user.name,
            prefill_email=user.email,
            prefill_phone=user.phone,
        )

    mock = not settings.razorpay_enabled
    if mock and not settings.allow_mock_payments:
        raise HTTPException(status_code=503, detail="Online payments are not configured")
    provider = "mock" if mock else "razorpay"
    provider_order_id = (
        f"mock_order_{uuid.uuid4().hex[:18]}" if mock else _razorpay_create_order(order)
    )
    payment = Payment(
        order_id=order.id,
        provider=provider,
        provider_order_id=provider_order_id,
        amount_paise=order.total_paise,
        status=PaymentStatus.PENDING.value,
    )
    db.add(payment)
    db.flush()
    return PaymentCreateOut(
        payment_id=payment.id,
        order_id=order.id,
        order_number=order.order_number,
        provider_order_id=provider_order_id,
        amount_paise=order.total_paise,
        key_id=settings.razorpay_key_id,
        mock=mock,
        prefill_name=user.name,
        prefill_email=user.email,
        prefill_phone=user.phone,
    )


def verify_signature(provider_order_id: str, provider_payment_id: str, signature: str) -> bool:
    if not settings.razorpay_key_secret:
        return False
    message = f"{provider_order_id}|{provider_payment_id}".encode()
    expected = hmac.new(
        settings.razorpay_key_secret.encode(), message, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def _mark_paid_and_confirm(db: Session, payment: Payment, provider_payment_id: str, signature: str | None = None) -> Payment:
    if payment.status == PaymentStatus.PAID.value:
        return payment
    order = payment.order
    if order.status == OrderStatus.CANCELLED.value:
        raise HTTPException(status_code=409, detail="Order was cancelled before payment completed")
    if payment.amount_paise != order.total_paise:
        raise HTTPException(status_code=409, detail="Payment amount does not match the order")
    payment.status = PaymentStatus.PAID.value
    payment.provider_payment_id = provider_payment_id
    payment.signature = signature
    payment.verified_at = datetime.now(timezone.utc)
    payment.method = payment.provider
    order.payment_status = PaymentStatus.PAID.value
    if order.status == OrderStatus.PENDING.value:
        transition_order(
            db,
            order,
            OrderStatus.CONFIRMED.value,
            actor_id=None,
            note="Payment verified — order confirmed",
        )
    db.flush()
    return payment


def verify_payment(
    db: Session,
    *,
    user: User,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
) -> Payment:
    payment = db.scalar(
        select(Payment).where(Payment.provider_order_id == razorpay_order_id)
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment.order.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your payment")
    if payment.provider != "razorpay":
        raise HTTPException(status_code=400, detail="Use the mock confirmation flow for this payment")
    if not verify_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
        payment.status = PaymentStatus.FAILED.value
        payment.failure_reason = "Signature verification failed"
        db.flush()
        raise HTTPException(status_code=400, detail="Payment signature verification failed")
    return _mark_paid_and_confirm(db, payment, razorpay_payment_id, razorpay_signature)


def confirm_mock_payment(db: Session, payment_id: str, user: User) -> Payment:
    if settings.razorpay_enabled or not settings.allow_mock_payments:
        raise HTTPException(status_code=400, detail="Mock payments are disabled")
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment.order.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your payment")
    if payment.provider != "mock":
        raise HTTPException(status_code=400, detail="Not a mock payment")
    return _mark_paid_and_confirm(db, payment, f"mock_pay_{secrets.token_hex(8)}")


def handle_webhook(db: Session, raw_body: bytes, signature: str | None) -> dict:
    if not settings.razorpay_webhook_secret:
        raise HTTPException(status_code=503, detail="Webhook secret is not configured")
    if not signature:
        raise HTTPException(status_code=400, detail="Missing webhook signature")
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode(), raw_body, hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    try:
        event = json.loads(raw_body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid webhook payload") from exc
    if event.get("event") not in {"payment.captured", "order.paid"}:
        return {"status": "ignored"}
    entity = (event.get("payload", {}).get("payment", {}) or {}).get("entity", {})
    provider_order_id = entity.get("order_id")
    provider_payment_id = entity.get("id")
    if not provider_order_id or not provider_payment_id:
        return {"status": "ignored"}
    payment = db.scalar(select(Payment).where(Payment.provider_order_id == provider_order_id))
    if payment is None:
        return {"status": "unknown_payment"}
    _mark_paid_and_confirm(db, payment, provider_payment_id, None)
    db.commit()
    return {"status": "ok"}
