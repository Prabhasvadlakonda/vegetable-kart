from __future__ import annotations

from dataclasses import dataclass

from app.core.config import settings


@dataclass
class LinePricing:
    price_paise: int
    mrp_paise: int
    quantity: int
    tax_rate_bps: int


@dataclass
class PriceBreakdown:
    subtotal_paise: int
    mrp_total_paise: int
    savings_paise: int
    discount_paise: int
    delivery_fee_paise: int
    packaging_fee_paise: int
    gst_paise: int
    total_paise: int
    free_delivery_remaining_paise: int


def gst_component(price_paise: int, tax_rate_bps: int) -> int:
    """GST is included in the shelf price; return the embedded tax component."""
    if tax_rate_bps <= 0:
        return 0
    return round(price_paise * tax_rate_bps / (10_000 + tax_rate_bps))


def compute_breakdown(
    lines: list[LinePricing],
    *,
    discount_paise: int = 0,
    delivery_fee_paise: int | None = None,
    packaging_fee_paise: int | None = None,
) -> PriceBreakdown:
    subtotal = sum(line.price_paise * line.quantity for line in lines)
    mrp_total = sum(line.mrp_paise * line.quantity for line in lines)
    gst = sum(gst_component(line.price_paise * line.quantity, line.tax_rate_bps) for line in lines)
    discount = max(0, min(discount_paise, subtotal))

    if delivery_fee_paise is None:
        delivery_fee_paise = 0 if subtotal - discount >= settings.free_delivery_threshold_paise else settings.delivery_fee_paise
    if packaging_fee_paise is None:
        packaging_fee_paise = settings.packaging_fee_paise if lines else 0
    if not lines:
        delivery_fee_paise = 0
        packaging_fee_paise = 0

    total = subtotal - discount + delivery_fee_paise + packaging_fee_paise
    remaining = max(0, settings.free_delivery_threshold_paise - (subtotal - discount))
    return PriceBreakdown(
        subtotal_paise=subtotal,
        mrp_total_paise=mrp_total,
        savings_paise=max(0, mrp_total - subtotal),
        discount_paise=discount,
        delivery_fee_paise=delivery_fee_paise,
        packaging_fee_paise=packaging_fee_paise,
        gst_paise=gst,
        total_paise=total,
        free_delivery_remaining_paise=remaining,
    )
