from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.db.models import Category, Product, ProductView
from app.schemas.catalog import CategoryOut, HomeOut, ProductListOut, ProductOut


def product_query():
    return select(Product).options(
        selectinload(Product.inventories), selectinload(Product.category)
    )


def category_out(category: Category, count: int = 0) -> CategoryOut:
    return CategoryOut(
        id=category.id,
        name=category.name,
        slug=category.slug,
        description=category.description,
        image_url=category.image_url,
        icon=category.icon,
        sort_order=category.sort_order,
        is_active=category.is_active,
        product_count=count,
    )


def list_categories(db: Session, *, active_only: bool = True) -> list[CategoryOut]:
    query = select(Category)
    if active_only:
        query = query.where(Category.is_active.is_(True))
    categories = db.scalars(query.order_by(Category.sort_order, Category.name)).all()
    counts = dict(
        db.execute(
            select(Product.category_id, func.count(Product.id))
            .where(Product.is_active.is_(True))
            .group_by(Product.category_id)
        ).all()
    )
    return [category_out(c, counts.get(c.id, 0)) for c in categories]


def get_product_by_slug(db: Session, slug: str) -> Product | None:
    return db.scalar(product_query().where(Product.slug == slug, Product.is_active.is_(True)))


def list_products(
    db: Session,
    *,
    category: str | None = None,
    q: str | None = None,
    organic: bool | None = None,
    min_price_paise: int | None = None,
    max_price_paise: int | None = None,
    sort: str = "popular",
    page: int = 1,
    page_size: int = 24,
    include_out_of_stock: bool = False,
) -> ProductListOut:
    query = product_query().where(Product.is_active.is_(True))
    if category:
        query = query.join(Category, Product.category_id == Category.id).where(Category.slug == category)
    if q:
        term = f"%{q.strip()}%"
        query = query.where(or_(Product.name.ilike(term), Product.description.ilike(term)))
    if organic is not None:
        query = query.where(Product.is_organic.is_(organic))
    if min_price_paise is not None:
        query = query.where(Product.price_paise >= min_price_paise)
    if max_price_paise is not None:
        query = query.where(Product.price_paise <= max_price_paise)

    if sort == "price_low":
        query = query.order_by(Product.price_paise.asc())
    elif sort == "price_high":
        query = query.order_by(Product.price_paise.desc())
    elif sort == "rating":
        query = query.order_by(Product.rating_avg.desc(), Product.rating_count.desc())
    elif sort == "new":
        query = query.order_by(Product.created_at.desc())
    elif sort == "discount":
        query = query.order_by((Product.mrp_paise - Product.price_paise).desc())
    else:
        query = query.order_by(Product.is_bestseller.desc(), Product.rating_avg.desc(), Product.name)

    products = db.scalars(query).unique().all()
    if not include_out_of_stock:
        products = [p for p in products if p.in_stock]
    total = len(products)
    start = (page - 1) * page_size
    page_items = products[start : start + page_size]
    return ProductListOut(
        items=[ProductOut.model_validate(p) for p in page_items],
        total=total,
        page=page,
        page_size=page_size,
    )


def home_payload(db: Session, user_id: str | None = None) -> HomeOut:
    categories = list_categories(db)
    all_products = [
        p
        for p in db.scalars(
            product_query().where(Product.is_active.is_(True)).order_by(Product.rating_avg.desc())
        ).unique().all()
        if p.in_stock
    ]
    bestsellers = sorted(
        all_products,
        key=lambda p: (p.is_bestseller, p.rating_avg, -p.price_paise),
        reverse=True,
    )[:10]
    fresh = [p for p in all_products if p.is_fresh_arrival][:10]
    if len(fresh) < 4:
        fresh = all_products[:8]
    offers = sorted(all_products, key=lambda p: p.discount_percent, reverse=True)[:10]

    recommended: list[Product] = []
    if user_id:
        from app.services.recommendations import recommend_for_user

        recommended = recommend_for_user(db, user_id, limit=8)
    if not recommended:
        recommended = bestsellers[:8]

    return HomeOut(
        categories=categories,
        bestsellers=[ProductOut.model_validate(p) for p in bestsellers],
        fresh_arrivals=[ProductOut.model_validate(p) for p in fresh],
        offers=[ProductOut.model_validate(p) for p in offers],
        recommended=[ProductOut.model_validate(p) for p in recommended],
        eta_minutes=12,
    )


def record_view(db: Session, product_id: str, user_id: str | None, session_key: str | None) -> None:
    db.add(ProductView(product_id=product_id, user_id=user_id, session_key=session_key))
