from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.deps import get_current_customer
from app.db.models import User
from app.db.session import get_db
from app.schemas.commerce import (
    PaymentConfigOut,
    PaymentCreateOut,
    PaymentOut,
    PaymentVerifyIn,
)
from app.services import orders as order_service
from app.services import payments as payment_service
from app.services.realtime_events import publish_order_update

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("/config", response_model=PaymentConfigOut)
def config() -> PaymentConfigOut:
    return PaymentConfigOut(**payment_service.payment_config())


@router.post("/{order_id}/create", response_model=PaymentCreateOut)
def create_payment(
    order_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> PaymentCreateOut:
    order = order_service.get_owned_order(db, user, order_id)
    result = payment_service.create_payment(db, order, user)
    db.commit()
    return result


@router.post("/verify", response_model=PaymentOut)
async def verify_payment(
    payload: PaymentVerifyIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> PaymentOut:
    try:
        payment = payment_service.verify_payment(
            db,
            user=user,
            razorpay_order_id=payload.razorpay_order_id,
            razorpay_payment_id=payload.razorpay_payment_id,
            razorpay_signature=payload.razorpay_signature,
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    order = payment.order
    await publish_order_update(order, note="Payment verified")
    return PaymentOut.model_validate(payment)


@router.post("/mock/{payment_id}/success", response_model=PaymentOut)
async def mock_success(
    payment_id: str,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> PaymentOut:
    try:
        payment = payment_service.confirm_mock_payment(db, payment_id, user)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    order = payment.order
    await publish_order_update(order, note="Payment verified (mock)")
    return PaymentOut.model_validate(payment)


@router.post("/webhook")
async def webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None, alias="X-Razorpay-Signature"),
    db: Session = Depends(get_db),
) -> dict:
    raw = await request.body()
    return payment_service.handle_webhook(db, raw, x_razorpay_signature)
