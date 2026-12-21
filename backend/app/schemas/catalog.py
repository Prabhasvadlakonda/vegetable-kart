from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.security import sanitize_text


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    description: str | None = None
    image_url: str | None = None
    icon: str
    sort_order: int
    is_active: bool
    product_count: int = 0


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    category_id: str
    name: str
    slug: str
    description: str | None = None
    image_url: str
    unit: str
    weight_grams: int
    freshness_note: str
    is_organic: bool
    is_active: bool
    is_bestseller: bool
    is_fresh_arrival: bool
    price_paise: int
    mrp_paise: int
    discount_percent: int
    tax_rate_bps: int
    shelf_life_days: int
    rating_avg: float
    rating_count: int
    available_quantity: int
    in_stock: bool
    category: CategoryOut | None = None


class ProductListOut(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int


class HomeOut(BaseModel):
    categories: list[CategoryOut]
    bestsellers: list[ProductOut]
    fresh_arrivals: list[ProductOut]
    offers: list[ProductOut]
    recommended: list[ProductOut]
    eta_minutes: int = 12
    delivery_promise: str = "10–30 min"


class ServiceabilityOut(BaseModel):
    serviceable: bool
    pincode: str
    warehouse_id: str | None = None
    warehouse_name: str | None = None
    eta_minutes: int | None = None
    delivery_fee_paise: int
    free_delivery_threshold_paise: int
    message: str


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=600)

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, value: str | None) -> str | None:
        return sanitize_text(value, max_length=600) if value else value


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    rating: int
    comment: str | None
    created_at: datetime
    user_name: str = "Customer"


class SearchSuggestionOut(BaseModel):
    query: str
    corrected_query: str | None = None
    products: list[ProductOut]
    suggestions: list[str]
