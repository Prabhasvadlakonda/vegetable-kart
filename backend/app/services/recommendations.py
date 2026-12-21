from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Protocol

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.db.models import (
    Category,
    Coupon,
    Inventory,
    Order,
    OrderItem,
    OrderStatus,
    Product,
    User,
)
from app.schemas.admin import (
    DemandForecastOut,
    ForecastPointOut,
    OfferOut,
    PricePointOut,
    PriceTrendOut,
    RecommendationItemOut,
    RecommendationsOut,
)
from app.schemas.catalog import ProductOut, SearchSuggestionOut
from app.services.catalog import product_query

SYNONYMS = {
    "tamatar": "tomato",
    "tamater": "tomato",
    "aloo": "potato",
    "alu": "potato",
    "pyaz": "onion",
    "pyaaz": "onion",
    "palak": "spinach",
    "gobhi": "cauliflower",
    "gobi": "cauliflower",
    "baingan": "brinjal",
    "bhindi": "okra",
    "kheera": "cucumber",
    "kakdi": "cucumber",
    "mirchi": "capsicum",
    "adrak": "ginger",
    "lehsun": "garlic",
    "dhania": "coriander",
    "dhaniya": "coriander",
    "pudina": "mint",
    "seb": "apple",
    "kela": "banana",
    "aam": "mango",
    "santra": "orange",
    "anar": "pomegranate",
    "angur": "grapes",
    "doodh": "milk",
    "ande": "eggs",
    "chawal": "rice",
    "atta": "flour",
}


class AIProvider(Protocol):
    """Replaceable AI contract. Routes only depend on these methods."""

    def recommendations(self, db: Session, user_id: str | None, limit: int) -> RecommendationsOut: ...

    def demand_forecast(self, db: Session, product_id: str) -> DemandForecastOut: ...


def _product_dict(product: Product) -> dict:
    return ProductOut.model_validate(product).model_dump(mode="json")


def _load_products(db: Session, ids: list[str]) -> dict[str, Product]:
    if not ids:
        return {}
    products = db.scalars(
        product_query().where(Product.id.in_(ids), Product.is_active.is_(True))
    ).unique().all()
    return {p.id: p for p in products if p.in_stock}


def _popularity(db: Session) -> dict[str, int]:
    rows = db.execute(
        select(OrderItem.product_id, func.sum(OrderItem.quantity))
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.status != OrderStatus.CANCELLED.value, OrderItem.product_id.is_not(None))
        .group_by(OrderItem.product_id)
    ).all()
    return {pid: int(qty or 0) for pid, qty in rows if pid}


def recommend_for_user(db: Session, user_id: str | None, limit: int = 8) -> list[Product]:
    popularity = _popularity(db)
    purchased: dict[str, int] = {}
    categories: dict[str, int] = {}
    order_ids: list[str] = []
    if user_id:
        orders = db.scalars(
            select(Order)
            .where(Order.user_id == user_id, Order.status != OrderStatus.CANCELLED.value)
            .options(
                selectinload(Order.items)
                .selectinload(OrderItem.product)
                .selectinload(Product.category)
            )
        ).all()
        for order in orders:
            order_ids.append(order.id)
            for item in order.items:
                if not item.product_id or item.product is None:
                    continue
                purchased[item.product_id] = purchased.get(item.product_id, 0) + item.quantity
                category = item.product.category
                if category:
                    categories[category.name] = categories.get(category.name, 0) + item.quantity

    co_purchase: dict[str, int] = {}
    if order_ids:
        rows = db.execute(
            select(OrderItem.product_id, func.count(func.distinct(OrderItem.order_id)))
            .where(
                OrderItem.order_id.in_(order_ids),
                OrderItem.product_id.is_not(None),
                OrderItem.product_id.notin_(list(purchased.keys()) or [""]),
            )
            .group_by(OrderItem.product_id)
        ).all()
        co_purchase = {pid: int(count) for pid, count in rows if pid}

    all_products = [
        p
        for p in db.scalars(
            product_query().where(Product.is_active.is_(True))
        ).unique().all()
        if p.in_stock
    ]
    scored: list[tuple[float, Product, str]] = []
    for product in all_products:
        if product.id in purchased:
            count = purchased[product.id]
            score = 3.0 + min(count, 4) * 1.2 + product.rating_avg / 10
            reason = "Buy again — a regular in your basket"
        elif product.category and product.category.name in categories:
            score = 2.0 + categories[product.category.name] * 0.35 + popularity.get(product.id, 0) * 0.05
            reason = f"Because you buy {product.category.name.lower()}"
        else:
            score = popularity.get(product.id, 0) * 0.12 + product.rating_avg / 10
            reason = "Popular with customers near you"
        if product.id in co_purchase:
            score += co_purchase[product.id] * 0.8
            reason = "Often bought with your favourites"
        if product.is_bestseller:
            score += 0.3
        if product.discount_percent >= 20:
            score += 0.15
        scored.append((score, product, reason))
    scored.sort(key=lambda row: row[0], reverse=True)
    return [row[1] for row in scored[:limit]]


def personalized(db: Session, user_id: str | None, limit: int = 8) -> RecommendationsOut:
    products = recommend_for_user(db, user_id, limit)
    items = []
    for product in products:
        if user_id:
            reason = "Picked for your basket"
        else:
            reason = "Fresh and popular near you"
        if product.is_bestseller:
            reason = "Bestseller near you"
        if product.discount_percent >= 20:
            reason = f"{product.discount_percent}% off today"
        items.append(
            RecommendationItemOut(
                product=_product_dict(product),
                reason=reason,
                score=round(product.rating_avg, 2),
            )
        )
    return RecommendationsOut(
        items=items, strategy="hybrid: repeat purchase + category affinity + popularity"
    )


def frequently_bought(db: Session, user_id: str, limit: int = 8) -> list[Product]:
    rows = db.execute(
        select(OrderItem.product_id, func.sum(OrderItem.quantity), func.max(Order.created_at))
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            Order.user_id == user_id,
            Order.status != OrderStatus.CANCELLED.value,
            OrderItem.product_id.is_not(None),
        )
        .group_by(OrderItem.product_id)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(limit)
    ).all()
    products = _load_products(db, [pid for pid, _, _ in rows if pid])
    ordered = []
    for pid, _, _ in rows:
        if pid in products:
            ordered.append(products[pid])
    if len(ordered) < limit:
        for product in recommend_for_user(db, user_id, limit * 2):
            if product.id not in {p.id for p in ordered}:
                ordered.append(product)
            if len(ordered) >= limit:
                break
    return ordered


def normalize_query(query: str) -> str:
    words = query.lower().strip().split()
    return " ".join(SYNONYMS.get(word, word) for word in words)


def smart_search(db: Session, query: str, limit: int = 12) -> SearchSuggestionOut:
    raw = query.strip()
    normalized = normalize_query(raw)
    terms = [t for t in normalized.split() if len(t) >= 2]
    products: list[Product] = []
    for term in terms or [normalized]:
        pattern = f"%{term}%"
        rows = db.scalars(
            product_query()
            .join(Category, Product.category_id == Category.id)
            .where(
                Product.is_active.is_(True),
                or_(
                    Product.name.ilike(pattern),
                    Product.description.ilike(pattern),
                    Category.name.ilike(pattern),
                ),
            )
            .order_by(Product.is_bestseller.desc(), Product.rating_avg.desc())
            .limit(limit * 2)
        ).unique().all()
        for row in rows:
            if row.id not in {p.id for p in products}:
                products.append(row)
    products = [p for p in products if p.in_stock][:limit]

    suggestion_rows = db.scalars(
        select(Product.name).where(Product.is_active.is_(True)).order_by(Product.name).limit(80)
    ).all()
    suggestions = [
        name for name in suggestion_rows if normalized.split()[0] in name.lower()
    ][:6]
    corrected = normalized if normalized != raw.lower() else None
    return SearchSuggestionOut(
        query=raw,
        corrected_query=corrected,
        products=[ProductOut.model_validate(p) for p in products],
        suggestions=suggestions,
    )


def demand_forecast(db: Session, product_id: str) -> DemandForecastOut:
    product = db.get(Product, product_id)
    if product is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Product not found")
    start = datetime.now(timezone.utc) - timedelta(days=27)
    rows = db.execute(
        select(OrderItem.quantity, Order.created_at)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            OrderItem.product_id == product_id,
            Order.status != OrderStatus.CANCELLED.value,
            Order.created_at >= start,
        )
    ).all()
    by_day: dict[date, int] = {}
    for quantity, created_at in rows:
        if created_at is None:
            continue
        day = created_at.date() if created_at.tzinfo else created_at.date()
        by_day[day] = by_day.get(day, 0) + quantity
    today = datetime.now(timezone.utc).date()
    history = [
        ForecastPointOut(date=today - timedelta(days=27 - i), quantity=by_day.get(today - timedelta(days=27 - i), 0))
        for i in range(28)
    ]
    avg_daily = sum(p.quantity for p in history) / 28
    weekday_factor = 1.18 if today.weekday() >= 5 else 1.0
    forecast = round(avg_daily * 7 * weekday_factor)
    stock = int(
        db.scalar(
            select(func.coalesce(func.sum(Inventory.quantity - Inventory.reserved_quantity), 0)).where(
                Inventory.product_id == product_id
            )
        )
        or 0
    )
    if stock < forecast * 0.5:
        risk = "high"
        recommendation = f"Reorder soon — projected 7-day demand is {forecast} units against {stock} available."
    elif stock < forecast:
        risk = "medium"
        recommendation = f"Stock covers less than a week of projected demand ({forecast} units)."
    else:
        risk = "low"
        recommendation = "Stock comfortably covers the projected week."
    return DemandForecastOut(
        product_id=product.id,
        product_name=product.name,
        history=history,
        avg_daily_units=round(avg_daily, 2),
        forecast_next_7_days=forecast,
        weekday_factor=weekday_factor,
        current_stock=stock,
        stock_risk=risk,
        recommendation=recommendation,
    )


def price_trend(db: Session, product_id: str) -> PriceTrendOut:
    product = db.get(Product, product_id)
    if product is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Product not found")
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    history = [
        h
        for h in product.price_history
        if (h.recorded_at if h.recorded_at.tzinfo else h.recorded_at.replace(tzinfo=timezone.utc)) >= cutoff
    ]
    points = [PricePointOut(date=h.recorded_at.date(), price_paise=h.price_paise) for h in history]
    if not points:
        points = [PricePointOut(date=datetime.now(timezone.utc).date(), price_paise=product.price_paise)]
    current = product.price_paise
    first = points[0].price_paise
    change_30 = round((current - first) * 100 / first, 1) if first else 0.0
    week_points = [p for p in points if (points[-1].date - p.date).days <= 7]
    week_base = week_points[0].price_paise if week_points else current
    change_7 = round((current - week_base) * 100 / week_base, 1) if week_base else 0.0
    if change_30 < -2:
        insight = f"Prices eased {abs(change_30):.1f}% over 30 days — a good time to stock up."
    elif change_30 > 2:
        insight = f"Prices rose {change_30:.1f}% over 30 days. Consider buying a smaller pack."
    else:
        insight = "Prices have been stable over the last month."
    return PriceTrendOut(
        product_id=product.id,
        product_name=product.name,
        current_price_paise=current,
        change_7d_pct=change_7,
        change_30d_pct=change_30,
        points=points,
        insight=insight,
    )


def offers(db: Session, user: User | None = None) -> list[OfferOut]:
    result: list[OfferOut] = []
    coupons = db.scalars(
        select(Coupon).where(Coupon.is_active.is_(True)).order_by(Coupon.min_order_paise)
    ).all()
    now = datetime.now(timezone.utc)
    for coupon in coupons:
        if coupon.valid_until:
            until = coupon.valid_until if coupon.valid_until.tzinfo else coupon.valid_until.replace(tzinfo=timezone.utc)
            if until < now:
                continue
        if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
            continue
        label = f"{coupon.value}% off" if coupon.discount_type == "percent" else f"₹{coupon.value / 100:.0f} off"
        result.append(
            OfferOut(
                title=coupon.description,
                message=f"Use {coupon.code} on orders above ₹{coupon.min_order_paise / 100:.0f}",
                code=coupon.code,
                discount_label=label,
                min_order_paise=coupon.min_order_paise,
                kind="coupon",
            )
        )
    result.append(
        OfferOut(
            title="Free delivery over ₹199",
            message="Fill your basket with fresh produce and skip the delivery fee.",
            code=None,
            discount_label="Free delivery",
            min_order_paise=settings.free_delivery_threshold_paise,
            kind="delivery",
        )
    )
    return result[:6]


class HeuristicProvider:
    def recommendations(self, db: Session, user_id: str | None, limit: int) -> RecommendationsOut:
        return personalized(db, user_id, limit)

    def demand_forecast(self, db: Session, product_id: str) -> DemandForecastOut:
        return demand_forecast(db, product_id)


provider: AIProvider = HeuristicProvider()
