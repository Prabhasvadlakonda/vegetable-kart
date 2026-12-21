from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.security import sanitize_text
from app.schemas.catalog import ProductOut


class CartItemAddIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=36)
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdateIn(BaseModel):
    quantity: int = Field(ge=0, le=20)


class CartItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    product_id: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int
    product: ProductOut


class CartOut(BaseModel):
    items: list[CartItemOut]
    item_count: int
    subtotal_paise: int
    mrp_total_paise: int
    savings_paise: int
    delivery_fee_paise: int
    packaging_fee_paise: int
    gst_paise: int
    total_paise: int
    free_delivery_threshold_paise: int
    free_delivery_remaining_paise: int


class CartMergeIn(BaseModel):
    items: list[CartItemAddIn] = Field(default_factory=list, max_length=50)


class CouponValidateIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)

    @field_validator("code")
    @classmethod
    def clean_code(cls, value: str) -> str:
        return sanitize_text(value).upper()


class CouponValidationOut(BaseModel):
    valid: bool
    code: str
    description: str | None = None
    discount_paise: int = 0
    message: str


class PublicCouponOut(BaseModel):
    code: str
    description: str
    min_order_paise: int
    discount_type: str
    value: int


class CheckoutPreviewIn(BaseModel):
    address_id: str
    coupon_code: str | None = Field(default=None, max_length=40)
    payment_method: Literal["COD", "RAZORPAY"] = "COD"


class CheckoutLineOut(BaseModel):
    product_id: str
    name: str
    unit: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int
    available: bool


class CheckoutPreviewOut(BaseModel):
    serviceable: bool
    message: str
    warehouse_id: str | None = None
    warehouse_name: str | None = None
    eta_minutes: int | None = None
    lines: list[CheckoutLineOut] = []
    item_count: int = 0
    subtotal_paise: int = 0
    mrp_total_paise: int = 0
    savings_paise: int = 0
    discount_paise: int = 0
    coupon_code: str | None = None
    coupon_message: str | None = None
    delivery_fee_paise: int = 0
    packaging_fee_paise: int = 0
    gst_paise: int = 0
    total_paise: int = 0
    payment_method: str = "COD"
    free_delivery_threshold_paise: int


class OrderCreateIn(BaseModel):
    address_id: str
    payment_method: Literal["COD", "RAZORPAY"] = "COD"
    coupon_code: str | None = Field(default=None, max_length=40)
    delivery_instructions: str | None = Field(default=None, max_length=400)

    @field_validator("delivery_instructions")
    @classmethod
    def clean_instructions(cls, value: str | None) -> str | None:
        return sanitize_text(value, max_length=400) if value else value


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    product_id: str | None
    product_name: str
    product_slug: str
    image_url: str | None
    unit: str
    quantity: int
    unit_price_paise: int
    mrp_paise: int
    line_total_paise: int


class OrderEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    status: str
    note: str | None
    created_at: datetime


class DeliveryTrackingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    status: str
    partner_name: str | None = None
    partner_phone: str | None = None
    vehicle_type: str | None = None
    vehicle_number: str | None = None
    distance_km: float
    assigned_at: datetime
    picked_up_at: datetime | None = None
    delivered_at: datetime | None = None
    otp: str | None = None


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    order_number: str
    status: str
    payment_method: str
    payment_status: str
    refund_status: str
    subtotal_paise: int
    discount_paise: int
    delivery_fee_paise: int
    packaging_fee_paise: int
    gst_paise: int
    total_paise: int
    coupon_code: str | None = None
    recipient_name: str
    phone: str
    line1: str
    line2: str | None = None
    landmark: str | None = None
    city: str
    state: str
    pincode: str
    delivery_instructions: str | None = None
    estimated_minutes: int
    estimated_delivery_at: datetime | None = None
    cancellation_reason: str | None = None
    created_at: datetime
    updated_at: datetime
    confirmed_at: datetime | None = None
    delivered_at: datetime | None = None
    item_count: int = 0
    items: list[OrderItemOut] = []
    events: list[OrderEventOut] = []
    delivery: DeliveryTrackingOut | None = None
    customer_name: str | None = None
    customer_email: str | None = None
    customer_phone: str | None = None
    warehouse_name: str | None = None


class OrderListOut(BaseModel):
    items: list[OrderOut]
    total: int
    page: int
    page_size: int


class CancelOrderIn(BaseModel):
    reason: str = Field(min_length=3, max_length=400)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        return sanitize_text(value, max_length=400)


class ReorderIn(BaseModel):
    order_id: str


class PaymentConfigOut(BaseModel):
    enabled: bool
    provider: str = "razorpay"
    key_id: str | None = None
    mock_mode: bool
    currency: str = "INR"


class PaymentCreateOut(BaseModel):
    payment_id: str
    order_id: str
    order_number: str
    provider_order_id: str
    amount_paise: int
    currency: str = "INR"
    key_id: str | None = None
    mock: bool = False
    prefill_name: str | None = None
    prefill_email: str | None = None
    prefill_phone: str | None = None


class PaymentVerifyIn(BaseModel):
    razorpay_order_id: str = Field(min_length=3, max_length=120)
    razorpay_payment_id: str = Field(min_length=3, max_length=120)
    razorpay_signature: str = Field(min_length=10, max_length=255)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    order_id: str
    provider: str
    provider_order_id: str | None
    provider_payment_id: str | None
    amount_paise: int
    status: str
    method: str | None
    verified_at: datetime | None


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    message: str
    type: str
    order_id: str | None
    is_read: bool
    created_at: datetime
