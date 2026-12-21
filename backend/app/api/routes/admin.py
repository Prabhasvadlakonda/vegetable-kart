from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_admin
from app.core.security import hash_password
from app.db.models import (
    Address,
    Category,
    Coupon,
    Delivery,
    DeliveryPartner,
    Inventory,
    Order,
    OrderItem,
    OrderStatus,
    Payment,
    PaymentStatus,
    PriceHistory,
    Product,
    RefundStatus,
    User,
    UserRole,
    Warehouse,
)
from app.db.session import get_db
from app.schemas.admin import (
    AdminOrderListOut,
    AdminOrderUpdateIn,
    AssignPartnerIn,
    CategoryCreateIn,
    CategoryUpdateIn,
    CouponCreateIn,
    CouponOut,
    CouponUpdateIn,
    CustomerOut,
    CustomerToggleIn,
    InventoryRowOut,
    InventoryUpdateIn,
    LowStockOut,
    MetricsOut,
    PartnerCreateIn,
    PartnerOut,
    PartnerUpdateIn,
    ProductCreateIn,
    ProductUpdateIn,
    ReportOut,
    SalesPoint,
    TopProductOut,
    WarehouseOut,
)
from app.schemas.auth import AddressOut
from app.schemas.catalog import ProductListOut, ProductOut
from app.services import inventory as inventory_service
from app.services import orders as order_service
from app.services.realtime_events import publish_order_update

router = APIRouter(prefix="/admin", tags=["admin"])


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "item"


def _unique_slug(db: Session, model, value: str) -> str:
    base = _slugify(value)
    slug = base
    suffix = 2
    while db.scalar(select(model.id).where(model.slug == slug)):
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def _today_start() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _aware(value: datetime) -> datetime:
    """SQLite returns naive datetimes; normalise before comparing."""
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


@router.get("/metrics", response_model=MetricsOut)
def metrics(_: User = Depends(get_current_admin), db: Session = Depends(get_db)) -> MetricsOut:
    now = datetime.now(timezone.utc)
    today = _today_start()
    week_start = today - timedelta(days=6)
    total_orders = db.scalar(select(func.count(Order.id))) or 0
    delivered_orders = db.scalar(
        select(func.count(Order.id)).where(Order.status == OrderStatus.DELIVERED.value)
    ) or 0
    revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_paise), 0)).where(
            Order.status == OrderStatus.DELIVERED.value
        )
    ) or 0
    revenue_today = db.scalar(
        select(func.coalesce(func.sum(Order.total_paise), 0)).where(
            Order.status == OrderStatus.DELIVERED.value, Order.created_at >= today
        )
    ) or 0
    orders_today = db.scalar(
        select(func.count(Order.id)).where(Order.created_at >= today)
    ) or 0
    active_customers = db.scalar(
        select(func.count(func.distinct(Order.user_id))).where(
            Order.created_at >= now - timedelta(days=30),
            Order.status != OrderStatus.CANCELLED.value,
        )
    ) or 0
    available_partners = db.scalar(
        select(func.count(DeliveryPartner.id))
        .join(User, DeliveryPartner.user_id == User.id)
        .where(
            DeliveryPartner.is_available.is_(True),
            DeliveryPartner.is_verified.is_(True),
            User.is_active.is_(True),
        )
    ) or 0
    total_products = db.scalar(
        select(func.count(Product.id)).where(Product.is_active.is_(True))
    ) or 0
    pending_orders = db.scalar(
        select(func.count(Order.id)).where(
            Order.status.in_(
                [
                    OrderStatus.PENDING.value,
                    OrderStatus.CONFIRMED.value,
                    OrderStatus.PACKING.value,
                    OrderStatus.READY_FOR_PICKUP.value,
                    OrderStatus.OUT_FOR_DELIVERY.value,
                ]
            )
        )
    ) or 0
    delivered_today = db.scalar(
        select(func.count(Order.id)).where(
            Order.status == OrderStatus.DELIVERED.value, Order.delivered_at >= today
        )
    ) or 0
    cancelled = db.scalar(
        select(func.count(Order.id)).where(Order.status == OrderStatus.CANCELLED.value)
    ) or 0
    avg_value = (revenue // delivered_orders) if delivered_orders else 0

    status_rows = db.execute(select(Order.status, func.count(Order.id)).group_by(Order.status)).all()
    status_breakdown = {s.value: 0 for s in OrderStatus}
    for status_value, count in status_rows:
        status_breakdown[status_value] = int(count)

    recent = db.scalars(
        select(Order).where(Order.created_at >= week_start, Order.status != OrderStatus.CANCELLED.value)
    ).all()
    by_day: dict[date, tuple[int, int]] = {}
    for i in range(7):
        day = (today - timedelta(days=6 - i)).date()
        by_day[day] = (0, 0)
    for order in recent:
        day = order.created_at.date()
        revenue_sum, count = by_day.get(day, (0, 0))
        by_day[day] = (revenue_sum + order.total_paise, count + 1)
    sales = [SalesPoint(date=day, revenue_paise=v[0], orders=v[1]) for day, v in sorted(by_day.items())]

    top_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name,
            func.sum(OrderItem.quantity),
            func.sum(OrderItem.line_total_paise),
            func.max(OrderItem.image_url),
        )
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.status != OrderStatus.CANCELLED.value)
        .group_by(OrderItem.product_id, OrderItem.product_name)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(5)
    ).all()
    top_products = [
        TopProductOut(
            product_id=pid or "",
            name=name,
            quantity=int(qty or 0),
            revenue_paise=int(revenue_sum or 0),
            image_url=image,
        )
        for pid, name, qty, revenue_sum, image in top_rows
    ]

    low_stock = [
        LowStockOut(
            inventory_id=inv.id,
            product_id=product.id,
            product_name=product.name,
            warehouse_id=warehouse.id,
            warehouse_name=warehouse.name,
            available_quantity=inv.available_quantity,
            threshold=inv.low_stock_threshold,
            unit=product.unit,
            image_url=product.image_url,
        )
        for inv, product, warehouse in inventory_service.low_stock_rows(db)
    ][:20]

    return MetricsOut(
        revenue_paise=int(revenue),
        revenue_today_paise=int(revenue_today),
        total_orders=total_orders,
        orders_today=orders_today,
        active_customers=active_customers,
        available_partners=available_partners,
        total_products=total_products,
        low_stock_count=len(inventory_service.low_stock_rows(db)),
        pending_orders=pending_orders,
        delivered_today=delivered_today,
        avg_order_value_paise=avg_value,
        cancellation_rate=round(cancelled * 100 / total_orders, 1) if total_orders else 0.0,
        status_breakdown=status_breakdown,
        sales_last_7_days=sales,
        top_products=top_products,
        low_stock=low_stock,
    )


@router.get("/reports", response_model=ReportOut)
def reports(
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly)$"),
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> ReportOut:
    now = datetime.now(timezone.utc)
    if period == "daily":
        start = (now - timedelta(days=13)).replace(hour=0, minute=0, second=0, microsecond=0)
        buckets = 14
        step_days = 1
    elif period == "weekly":
        start = (now - timedelta(weeks=7)).replace(hour=0, minute=0, second=0, microsecond=0)
        buckets = 8
        step_days = 7
    else:
        start = (now - timedelta(days=180)).replace(hour=0, minute=0, second=0, microsecond=0)
        buckets = 6
        step_days = 30
    orders = db.scalars(
        select(Order).where(Order.created_at >= start, Order.status != OrderStatus.CANCELLED.value)
    ).all()
    series: list[SalesPoint] = []
    for i in range(buckets):
        bucket_start = start + timedelta(days=i * step_days)
        bucket_end = bucket_start + timedelta(days=step_days)
        bucket_orders = [o for o in orders if bucket_start <= _aware(o.created_at) < bucket_end]
        series.append(
            SalesPoint(
                date=bucket_start.date(),
                revenue_paise=sum(o.total_paise for o in bucket_orders),
                orders=len(bucket_orders),
            )
        )
    total_revenue = sum(o.total_paise for o in orders)
    top_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name,
            func.sum(OrderItem.quantity),
            func.sum(OrderItem.line_total_paise),
            func.max(OrderItem.image_url),
        )
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.created_at >= start, Order.status != OrderStatus.CANCELLED.value)
        .group_by(OrderItem.product_id, OrderItem.product_name)
        .order_by(func.sum(OrderItem.line_total_paise).desc())
        .limit(8)
    ).all()
    return ReportOut(
        period=period,
        start_date=start.date(),
        end_date=now.date(),
        series=series,
        total_revenue_paise=total_revenue,
        total_orders=len(orders),
        avg_order_value_paise=total_revenue // len(orders) if orders else 0,
        top_products=[
            TopProductOut(
                product_id=pid or "",
                name=name,
                quantity=int(qty or 0),
                revenue_paise=int(revenue or 0),
                image_url=image,
            )
            for pid, name, qty, revenue, image in top_rows
        ],
    )


@router.get("/products", response_model=ProductListOut)
def admin_products(
    q: str | None = None,
    category: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> ProductListOut:
    query = select(Product).options(selectinload(Product.inventories), selectinload(Product.category))
    if q:
        query = query.where(Product.name.ilike(f"%{q}%"))
    if category:
        query = query.join(Category).where(Category.slug == category)
    products = db.scalars(query.order_by(Product.created_at.desc())).unique().all()
    total = len(products)
    items = products[(page - 1) * page_size : page * page_size]
    return ProductListOut(
        items=[ProductOut.model_validate(p) for p in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreateIn,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> ProductOut:
    if db.get(Category, payload.category_id) is None:
        raise HTTPException(status_code=400, detail="Category not found")
    if payload.mrp_paise < payload.price_paise:
        raise HTTPException(status_code=400, detail="MRP cannot be lower than the selling price")
    slug = payload.slug or _unique_slug(db, Product, payload.name)
    if db.scalar(select(Product.id).where(Product.slug == _slugify(slug))):
        raise HTTPException(status_code=409, detail="A product with this slug already exists")
    data = payload.model_dump(exclude={"initial_stock", "low_stock_threshold", "warehouse_id", "slug"})
    product = Product(slug=_slugify(slug), **data)
    db.add(product)
    db.flush()
    warehouse = (
        db.get(Warehouse, payload.warehouse_id)
        if payload.warehouse_id
        else db.scalar(select(Warehouse).where(Warehouse.is_active.is_(True)).order_by(Warehouse.name))
    )
    if warehouse is None:
        raise HTTPException(status_code=400, detail="No active warehouse configured")
    db.add(
        Inventory(
            product_id=product.id,
            warehouse_id=warehouse.id,
            quantity=payload.initial_stock,
            low_stock_threshold=payload.low_stock_threshold,
        )
    )
    db.add(PriceHistory(product_id=product.id, price_paise=product.price_paise))
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    payload: ProductUpdateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> ProductOut:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("category_id") and db.get(Category, data["category_id"]) is None:
        raise HTTPException(status_code=400, detail="Category not found")
    new_price = data.get("price_paise", product.price_paise)
    new_mrp = data.get("mrp_paise", product.mrp_paise)
    if new_mrp < new_price:
        raise HTTPException(status_code=400, detail="MRP cannot be lower than the selling price")
    old_price = product.price_paise
    for key, value in data.items():
        setattr(product, key, value)
    if product.price_paise != old_price:
        db.add(PriceHistory(product_id=product.id, price_paise=product.price_paise))
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.delete("/products/{product_id}", response_model=ProductOut)
def deactivate_product(
    product_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> ProductOut:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    product.is_active = False
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.get("/categories", response_model=list[dict])
def admin_categories(
    _: User = Depends(get_current_admin), db: Session = Depends(get_db)
):
    categories = db.scalars(select(Category).order_by(Category.sort_order)).all()
    counts = dict(
        db.execute(
            select(Product.category_id, func.count(Product.id)).group_by(Product.category_id)
        ).all()
    )
    return [
        {
            "id": c.id,
            "name": c.name,
            "slug": c.slug,
            "description": c.description,
            "image_url": c.image_url,
            "icon": c.icon,
            "sort_order": c.sort_order,
            "is_active": c.is_active,
            "product_count": int(counts.get(c.id, 0)),
        }
        for c in categories
    ]


@router.post("/categories", status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict:
    slug = _slugify(payload.slug or payload.name)
    if db.scalar(select(Category.id).where(Category.slug == slug)):
        raise HTTPException(status_code=409, detail="Category slug already exists")
    category = Category(slug=slug, **payload.model_dump(exclude={"slug"}))
    db.add(category)
    db.commit()
    db.refresh(category)
    return {"id": category.id, "name": category.name, "slug": category.slug}


@router.patch("/categories/{category_id}")
def update_category(
    category_id: str,
    payload: CategoryUpdateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(category, key, value)
    db.commit()
    return {"id": category.id, "name": category.name, "slug": category.slug, "is_active": category.is_active}


@router.get("/warehouses", response_model=list[WarehouseOut])
def warehouses(_: User = Depends(get_current_admin), db: Session = Depends(get_db)):
    return db.scalars(select(Warehouse).order_by(Warehouse.name)).all()


@router.get("/inventory", response_model=list[InventoryRowOut])
def inventory_list(
    warehouse_id: str | None = None,
    low_stock: bool | None = None,
    q: str | None = None,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    query = (
        select(Inventory, Product, Warehouse)
        .join(Product, Inventory.product_id == Product.id)
        .join(Warehouse, Inventory.warehouse_id == Warehouse.id)
    )
    if warehouse_id:
        query = query.where(Inventory.warehouse_id == warehouse_id)
    if q:
        query = query.where(Product.name.ilike(f"%{q}%"))
    rows = db.execute(query.order_by(Product.name)).all()
    result = []
    for inv, product, warehouse in rows:
        if low_stock and not inv.is_low_stock:
            continue
        result.append(
            InventoryRowOut(
                id=inv.id,
                product_id=product.id,
                product_name=product.name,
                product_slug=product.slug,
                warehouse_id=warehouse.id,
                warehouse_name=warehouse.name,
                quantity=inv.quantity,
                reserved_quantity=inv.reserved_quantity,
                available_quantity=inv.available_quantity,
                low_stock_threshold=inv.low_stock_threshold,
                is_low_stock=inv.is_low_stock,
                expiry_date=inv.expiry_date,
                unit=product.unit,
                image_url=product.image_url,
            )
        )
    return result


@router.patch("/inventory/{inventory_id}", response_model=InventoryRowOut)
def update_inventory(
    inventory_id: str,
    payload: InventoryUpdateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    inventory = db.get(Inventory, inventory_id)
    if inventory is None:
        raise HTTPException(status_code=404, detail="Inventory row not found")
    inventory_service.adjust_inventory(
        db,
        product_id=inventory.product_id,
        warehouse_id=inventory.warehouse_id,
        quantity=payload.quantity,
        low_stock_threshold=payload.low_stock_threshold,
        expiry_date=payload.expiry_date,
    )
    db.commit()
    db.refresh(inventory)
    product = inventory.product
    warehouse = inventory.warehouse
    return InventoryRowOut(
        id=inventory.id,
        product_id=product.id,
        product_name=product.name,
        product_slug=product.slug,
        warehouse_id=warehouse.id,
        warehouse_name=warehouse.name,
        quantity=inventory.quantity,
        reserved_quantity=inventory.reserved_quantity,
        available_quantity=inventory.available_quantity,
        low_stock_threshold=inventory.low_stock_threshold,
        is_low_stock=inventory.is_low_stock,
        expiry_date=inventory.expiry_date,
        unit=product.unit,
        image_url=product.image_url,
    )


@router.get("/orders", response_model=AdminOrderListOut)
def admin_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminOrderListOut:
    query = select(Order).join(User, Order.user_id == User.id)
    count_query = select(func.count(Order.id)).join(User, Order.user_id == User.id)
    if status_filter:
        query = query.where(Order.status == status_filter)
        count_query = count_query.where(Order.status == status_filter)
    if q:
        term = f"%{q}%"
        condition = or_(
            Order.order_number.ilike(term),
            User.name.ilike(term),
            User.email.ilike(term),
            Order.pincode.ilike(term),
        )
        query = query.where(condition)
        count_query = count_query.where(condition)
    total = db.scalar(count_query) or 0
    orders = db.scalars(
        query.order_by(Order.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return AdminOrderListOut(
        items=[order_service.order_payload(o, include_otp=True, include_customer=True) for o in orders],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/orders/{order_id}")
def admin_order_detail(
    order_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order_service.order_payload(order, include_otp=True, include_customer=True)


@router.patch("/orders/{order_id}/status")
async def admin_update_order_status(
    order_id: str,
    payload: AdminOrderUpdateIn,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    valid = {s.value for s in OrderStatus}
    if payload.status not in valid:
        raise HTTPException(status_code=400, detail="Invalid order status")
    if payload.delivery_partner_id:
        partner = db.get(DeliveryPartner, payload.delivery_partner_id)
        if partner is None:
            raise HTTPException(status_code=404, detail="Delivery partner not found")
        order_service.assign_partner(db, order, partner, actor_id=admin.id)
    if payload.status == OrderStatus.OUT_FOR_DELIVERY.value and order.delivery is None:
        raise HTTPException(status_code=409, detail="Assign a delivery partner before dispatch")
    try:
        order_service.transition_order(
            db, order, payload.status, actor_id=admin.id, note=payload.note
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    db.refresh(order)
    await publish_order_update(order, note=payload.note)
    return order_service.order_payload(order, include_otp=True, include_customer=True)


@router.post("/orders/{order_id}/assign")
async def assign_partner(
    order_id: str,
    payload: AssignPartnerIn,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    partner = db.get(DeliveryPartner, payload.partner_id)
    if partner is None:
        raise HTTPException(status_code=404, detail="Delivery partner not found")
    try:
        order_service.assign_partner(db, order, partner, actor_id=admin.id)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    db.refresh(order)
    await publish_order_update(order, note="Delivery partner assigned")
    return order_service.order_payload(order, include_otp=True, include_customer=True)


@router.post("/orders/{order_id}/refund")
async def process_refund(
    order_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.refund_status != RefundStatus.REQUESTED.value:
        raise HTTPException(status_code=409, detail="No pending refund for this order")
    order.refund_status = RefundStatus.PROCESSED.value
    order.payment_status = PaymentStatus.REFUNDED.value
    for payment in order.payments:
        if payment.status == PaymentStatus.PAID.value:
            payment.status = PaymentStatus.REFUNDED.value
    db.commit()
    db.refresh(order)
    await publish_order_update(order, note="Refund processed")
    return order_service.order_payload(order, include_otp=True, include_customer=True)


@router.get("/customers", response_model=list[CustomerOut])
def customers(_: User = Depends(get_current_admin), db: Session = Depends(get_db)):
    users = db.scalars(
        select(User).where(User.role == UserRole.CUSTOMER.value).order_by(User.created_at.desc())
    ).all()
    stats = {
        uid: (count, total, last)
        for uid, count, total, last in db.execute(
            select(
                Order.user_id,
                func.count(Order.id),
                func.coalesce(func.sum(Order.total_paise), 0),
                func.max(Order.created_at),
            )
            .where(Order.status != OrderStatus.CANCELLED.value)
            .group_by(Order.user_id)
        ).all()
    }
    return [
        CustomerOut(
            id=u.id,
            name=u.name,
            email=u.email,
            phone=u.phone,
            is_active=u.is_active,
            created_at=u.created_at,
            order_count=int(stats.get(u.id, (0, 0, None))[0]),
            total_spent_paise=int(stats.get(u.id, (0, 0, None))[1]),
            last_order_at=stats.get(u.id, (0, 0, None))[2],
            addresses=[AddressOut.model_validate(a) for a in u.addresses],
        )
        for u in users
    ]


@router.patch("/customers/{customer_id}")
def toggle_customer(
    customer_id: str,
    payload: CustomerToggleIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    user = db.get(User, customer_id)
    if user is None or user.role != UserRole.CUSTOMER.value:
        raise HTTPException(status_code=404, detail="Customer not found")
    user.is_active = payload.is_active
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.get("/partners", response_model=list[PartnerOut])
def partners(_: User = Depends(get_current_admin), db: Session = Depends(get_db)):
    profiles = db.scalars(select(DeliveryPartner).join(User)).all()
    active_counts = dict(
        db.execute(
            select(Delivery.partner_id, func.count(Delivery.id))
            .join(Order, Delivery.order_id == Order.id)
            .where(
                Order.status.in_(
                    [
                        OrderStatus.CONFIRMED.value,
                        OrderStatus.PACKING.value,
                        OrderStatus.READY_FOR_PICKUP.value,
                        OrderStatus.OUT_FOR_DELIVERY.value,
                    ]
                )
            )
            .group_by(Delivery.partner_id)
        ).all()
    )
    result = []
    for p in profiles:
        result.append(
            PartnerOut(
                id=p.id,
                user_id=p.user_id,
                name=p.user.name,
                email=p.user.email,
                phone=p.user.phone,
                is_active=p.user.is_active,
                vehicle_type=p.vehicle_type,
                vehicle_number=p.vehicle_number,
                license_number=p.license_number,
                is_available=p.is_available,
                is_verified=p.is_verified,
                rating=p.rating,
                total_deliveries=p.total_deliveries,
                earnings_paise=p.earnings_paise,
                active_orders=int(active_counts.get(p.id, 0)),
            )
        )
    return result


@router.post("/partners", response_model=PartnerOut, status_code=status.HTTP_201_CREATED)
def create_partner(
    payload: PartnerCreateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(
        name=payload.name,
        email=email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=UserRole.DELIVERY_PARTNER.value,
    )
    db.add(user)
    db.flush()
    profile = DeliveryPartner(
        user_id=user.id,
        vehicle_type=payload.vehicle_type,
        vehicle_number=payload.vehicle_number,
        license_number=payload.license_number,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return PartnerOut(
        id=profile.id,
        user_id=user.id,
        name=user.name,
        email=user.email,
        phone=user.phone,
        is_active=user.is_active,
        vehicle_type=profile.vehicle_type,
        vehicle_number=profile.vehicle_number,
        license_number=profile.license_number,
        is_available=profile.is_available,
        is_verified=profile.is_verified,
        rating=profile.rating,
        total_deliveries=profile.total_deliveries,
        earnings_paise=profile.earnings_paise,
        active_orders=0,
    )


@router.patch("/partners/{partner_id}", response_model=PartnerOut)
def update_partner(
    partner_id: str,
    payload: PartnerUpdateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    profile = db.get(DeliveryPartner, partner_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Delivery partner not found")
    data = payload.model_dump(exclude_unset=True)
    if "is_active" in data:
        profile.user.is_active = data.pop("is_active")
    for key, value in data.items():
        setattr(profile, key, value)
    db.commit()
    db.refresh(profile)
    return PartnerOut(
        id=profile.id,
        user_id=profile.user_id,
        name=profile.user.name,
        email=profile.user.email,
        phone=profile.user.phone,
        is_active=profile.user.is_active,
        vehicle_type=profile.vehicle_type,
        vehicle_number=profile.vehicle_number,
        license_number=profile.license_number,
        is_available=profile.is_available,
        is_verified=profile.is_verified,
        rating=profile.rating,
        total_deliveries=profile.total_deliveries,
        earnings_paise=profile.earnings_paise,
        active_orders=0,
    )


@router.get("/coupons", response_model=list[CouponOut])
def coupons(_: User = Depends(get_current_admin), db: Session = Depends(get_db)):
    return db.scalars(select(Coupon).order_by(Coupon.created_at.desc())).all()


@router.post("/coupons", response_model=CouponOut, status_code=status.HTTP_201_CREATED)
def create_coupon(
    payload: CouponCreateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    code = payload.code.upper().strip()
    if db.scalar(select(Coupon.id).where(func.upper(Coupon.code) == code)):
        raise HTTPException(status_code=409, detail="Coupon code already exists")
    if payload.discount_type == "percent" and payload.value > 90:
        raise HTTPException(status_code=400, detail="Percentage discount cannot exceed 90%")
    coupon = Coupon(code=code, **payload.model_dump(exclude={"code"}))
    db.add(coupon)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.patch("/coupons/{coupon_id}", response_model=CouponOut)
def update_coupon(
    coupon_id: str,
    payload: CouponUpdateIn,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status_code=404, detail="Coupon not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(coupon, key, value)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.delete("/coupons/{coupon_id}", response_model=CouponOut)
def deactivate_coupon(
    coupon_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status_code=404, detail="Coupon not found")
    coupon.is_active = False
    db.commit()
    db.refresh(coupon)
    return coupon
