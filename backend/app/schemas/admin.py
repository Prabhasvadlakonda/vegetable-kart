from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import sanitize_text
from app.schemas.auth import AddressOut
from app.schemas.commerce import OrderOut


class SalesPoint(BaseModel):
    date: date
    revenue_paise: int
    orders: int


class TopProductOut(BaseModel):
    product_id: str
    name: str
    quantity: int
    revenue_paise: int
    image_url: str | None = None


class LowStockOut(BaseModel):
    inventory_id: str
    product_id: str
    product_name: str
    warehouse_id: str
    warehouse_name: str
    available_quantity: int
    threshold: int
    unit: str
    image_url: str | None = None


class MetricsOut(BaseModel):
    revenue_paise: int
    revenue_today_paise: int
    total_orders: int
    orders_today: int
    active_customers: int
    available_partners: int
    total_products: int
    low_stock_count: int
    pending_orders: int
    delivered_today: int
    avg_order_value_paise: int
    cancellation_rate: float
    status_breakdown: dict[str, int]
    sales_last_7_days: list[SalesPoint]
    top_products: list[TopProductOut]
    low_stock: list[LowStockOut]


class ReportOut(BaseModel):
    period: str
    start_date: date
    end_date: date
    series: list[SalesPoint]
    total_revenue_paise: int
    total_orders: int
    avg_order_value_paise: int
    top_products: list[TopProductOut]


class ProductCreateIn(BaseModel):
    category_id: str
    name: str = Field(min_length=2, max_length=160)
    slug: str | None = Field(default=None, max_length=180)
    description: str | None = Field(default=None, max_length=3000)
    image_url: str = Field(default="/products/tomato.jpg", max_length=500)
    unit: str = Field(default="500g", max_length=40)
    weight_grams: int = Field(default=500, ge=1, le=50_000)
    freshness_note: str = Field(default="Farm fresh", max_length=120)
    is_organic: bool = False
    is_active: bool = True
    is_bestseller: bool = False
    is_fresh_arrival: bool = False
    price_paise: int = Field(ge=1, le=10_000_000)
    mrp_paise: int = Field(ge=1, le=10_000_000)
    cost_price_paise: int = Field(default=0, ge=0, le=10_000_000)
    tax_rate_bps: int = Field(default=0, ge=0, le=2800)
    shelf_life_days: int = Field(default=5, ge=0, le=365)
    initial_stock: int = Field(default=0, ge=0, le=100_000)
    low_stock_threshold: int = Field(default=10, ge=0, le=10_000)
    warehouse_id: str | None = None

    @field_validator("name", "description", "freshness_note", "unit")
    @classmethod
    def clean_text(cls, value: str | None) -> str | None:
        return sanitize_text(value) if value else value


class ProductUpdateIn(BaseModel):
    category_id: str | None = None
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=3000)
    image_url: str | None = Field(default=None, max_length=500)
    unit: str | None = Field(default=None, max_length=40)
    weight_grams: int | None = Field(default=None, ge=1, le=50_000)
    freshness_note: str | None = Field(default=None, max_length=120)
    is_organic: bool | None = None
    is_active: bool | None = None
    is_bestseller: bool | None = None
    is_fresh_arrival: bool | None = None
    price_paise: int | None = Field(default=None, ge=1, le=10_000_000)
    mrp_paise: int | None = Field(default=None, ge=1, le=10_000_000)
    cost_price_paise: int | None = Field(default=None, ge=0, le=10_000_000)
    tax_rate_bps: int | None = Field(default=None, ge=0, le=2800)
    shelf_life_days: int | None = Field(default=None, ge=0, le=365)


class CategoryCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=400)
    image_url: str | None = Field(default=None, max_length=500)
    icon: str = Field(default="🥬", max_length=20)
    sort_order: int = 0
    is_active: bool = True


class CategoryUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=400)
    image_url: str | None = Field(default=None, max_length=500)
    icon: str | None = Field(default=None, max_length=20)
    sort_order: int | None = None
    is_active: bool | None = None


class InventoryRowOut(BaseModel):
    id: str
    product_id: str
    product_name: str
    product_slug: str
    warehouse_id: str
    warehouse_name: str
    quantity: int
    reserved_quantity: int
    available_quantity: int
    low_stock_threshold: int
    is_low_stock: bool
    expiry_date: date | None = None
    unit: str
    image_url: str | None = None


class InventoryUpdateIn(BaseModel):
    quantity: int | None = Field(default=None, ge=0, le=1_000_000)
    low_stock_threshold: int | None = Field(default=None, ge=0, le=10_000)
    expiry_date: date | None = None


class CouponCreateIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    description: str = Field(min_length=3, max_length=255)
    discount_type: str = Field(pattern="^(percent|fixed)$")
    value: int = Field(ge=1, le=100_000)
    min_order_paise: int = Field(default=0, ge=0)
    max_discount_paise: int | None = Field(default=None, ge=1)
    usage_limit: int | None = Field(default=None, ge=1)
    valid_from: datetime | None = None
    valid_until: datetime | None = None
    first_order_only: bool = False
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def clean_code(cls, value: str) -> str:
        return sanitize_text(value).upper()


class CouponUpdateIn(BaseModel):
    description: str | None = None
    is_active: bool | None = None
    usage_limit: int | None = Field(default=None, ge=1)
    valid_until: datetime | None = None


class CouponOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    description: str
    discount_type: str
    value: int
    min_order_paise: int
    max_discount_paise: int | None
    usage_limit: int | None
    used_count: int
    valid_from: datetime | None
    valid_until: datetime | None
    first_order_only: bool
    is_active: bool


class PartnerCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=8, max_length=72)
    vehicle_type: str = Field(default="Bike", max_length=40)
    vehicle_number: str | None = Field(default=None, max_length=30)
    license_number: str | None = Field(default=None, max_length=40)


class PartnerOut(BaseModel):
    id: str
    user_id: str
    name: str
    email: str
    phone: str | None
    is_active: bool
    vehicle_type: str
    vehicle_number: str | None
    license_number: str | None
    is_available: bool
    is_verified: bool
    rating: float
    total_deliveries: int
    earnings_paise: int
    active_orders: int = 0


class PartnerUpdateIn(BaseModel):
    is_available: bool | None = None
    is_verified: bool | None = None
    is_active: bool | None = None


class AvailabilityIn(BaseModel):
    is_available: bool


class WarehouseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    address: str
    city: str
    pincode: str
    serviceable_pincodes: list[str]
    avg_prep_minutes: int
    is_active: bool


class CustomerOut(BaseModel):
    id: str
    name: str
    email: str
    phone: str | None
    is_active: bool
    created_at: datetime
    order_count: int
    total_spent_paise: int
    last_order_at: datetime | None = None
    addresses: list[AddressOut] = []


class AdminOrderListOut(BaseModel):
    items: list[OrderOut]
    total: int
    page: int
    page_size: int


class AdminOrderUpdateIn(BaseModel):
    status: str
    note: str | None = Field(default=None, max_length=300)
    delivery_partner_id: str | None = None


class AssignPartnerIn(BaseModel):
    partner_id: str


class CustomerToggleIn(BaseModel):
    is_active: bool


class DeliveryStatusIn(BaseModel):
    status: str = Field(pattern="^(OUT_FOR_DELIVERY|DELIVERED|FAILED)$")
    otp: str | None = Field(default=None, min_length=4, max_length=6)
    note: str | None = Field(default=None, max_length=255)


class DeliveryEarningsOut(BaseModel):
    total_paise: int
    today_paise: int
    week_paise: int
    completed_deliveries: int
    active_deliveries: int
    deliveries: list[dict]


class RecommendationItemOut(BaseModel):
    product: dict
    reason: str
    score: float


class RecommendationsOut(BaseModel):
    items: list[RecommendationItemOut]
    strategy: str


class ForecastPointOut(BaseModel):
    date: date
    quantity: int


class DemandForecastOut(BaseModel):
    product_id: str
    product_name: str
    history: list[ForecastPointOut]
    avg_daily_units: float
    forecast_next_7_days: int
    weekday_factor: float
    current_stock: int
    stock_risk: str
    recommendation: str


class PricePointOut(BaseModel):
    date: date
    price_paise: int


class PriceTrendOut(BaseModel):
    product_id: str
    product_name: str
    current_price_paise: int
    change_7d_pct: float
    change_30d_pct: float
    points: list[PricePointOut]
    insight: str


class OfferOut(BaseModel):
    title: str
    message: str
    code: str | None = None
    discount_label: str
    min_order_paise: int
    kind: str
