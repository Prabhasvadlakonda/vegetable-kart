from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_customer, get_optional_user
from app.db.models import Order, OrderItem, OrderStatus, Product, Review, User
from app.db.session import get_db
from app.schemas.catalog import (
    CategoryOut,
    HomeOut,
    ProductListOut,
    ProductOut,
    ReviewIn,
    ReviewOut,
    ServiceabilityOut,
)
from app.services import catalog as catalog_service
from app.services import inventory as inventory_service

router = APIRouter(tags=["catalogue"])


@router.get("/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db)) -> list[CategoryOut]:
    return catalog_service.list_categories(db)


@router.get("/products", response_model=ProductListOut)
def products(
    category: str | None = Query(default=None, max_length=120),
    q: str | None = Query(default=None, max_length=120),
    organic: bool | None = None,
    min_price_paise: int | None = Query(default=None, ge=0),
    max_price_paise: int | None = Query(default=None, ge=0),
    sort: str = Query(default="popular", pattern="^(popular|price_low|price_high|rating|new|discount)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=60),
    db: Session = Depends(get_db),
) -> ProductListOut:
    return catalog_service.list_products(
        db,
        category=category,
        q=q,
        organic=organic,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.get("/home", response_model=HomeOut)
def home(
    user: User | None = Depends(get_optional_user), db: Session = Depends(get_db)
) -> HomeOut:
    return catalog_service.home_payload(db, user.id if user else None)


@router.get("/serviceability", response_model=ServiceabilityOut)
def serviceability(
    pincode: str = Query(pattern=r"^\d{6}$"), db: Session = Depends(get_db)
) -> ServiceabilityOut:
    from app.core.config import settings

    warehouse = inventory_service.warehouse_for_pincode(db, pincode)
    if warehouse is None:
        return ServiceabilityOut(
            serviceable=False,
            pincode=pincode,
            delivery_fee_paise=settings.delivery_fee_paise,
            free_delivery_threshold_paise=settings.free_delivery_threshold_paise,
            message="Not serviceable yet. We currently deliver across Hyderabad.",
        )
    return ServiceabilityOut(
        serviceable=True,
        pincode=pincode,
        warehouse_id=warehouse.id,
        warehouse_name=warehouse.name,
        eta_minutes=inventory_service.eta_for_warehouse(warehouse),
        delivery_fee_paise=settings.delivery_fee_paise,
        free_delivery_threshold_paise=settings.free_delivery_threshold_paise,
        message=f"Delivering fresh in {inventory_service.eta_for_warehouse(warehouse)} minutes",
    )


@router.get("/products/{slug}", response_model=ProductOut)
def product_detail(
    slug: str,
    user: User | None = Depends(get_optional_user),
    x_session_key: str | None = Header(default=None, alias="X-Session-Key"),
    db: Session = Depends(get_db),
) -> ProductOut:
    product = catalog_service.get_product_by_slug(db, slug)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    if user or x_session_key:
        catalog_service.record_view(db, product.id, user.id if user else None, x_session_key[:80] if x_session_key else None)
        db.commit()
    return ProductOut.model_validate(product)


@router.get("/products/{slug}/reviews", response_model=list[ReviewOut])
def product_reviews(slug: str, db: Session = Depends(get_db)) -> list[ReviewOut]:
    product = catalog_service.get_product_by_slug(db, slug)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    reviews = db.scalars(
        select(Review).where(Review.product_id == product.id).order_by(Review.created_at.desc()).limit(50)
    ).all()
    return [
        ReviewOut(
            id=r.id,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
            user_name=(r.user.name.split()[0] + " " + (r.user.name.split()[-1][0] + ".") if len(r.user.name.split()) > 1 else r.user.name)
            if r.user
            else "Customer",
        )
        for r in reviews
    ]


@router.post("/products/{slug}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(
    slug: str,
    payload: ReviewIn,
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
) -> ReviewOut:
    product = catalog_service.get_product_by_slug(db, slug)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    purchased = db.scalar(
        select(OrderItem.id)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            Order.user_id == user.id,
            Order.status == OrderStatus.DELIVERED.value,
            OrderItem.product_id == product.id,
        )
        .limit(1)
    )
    if purchased is None:
        raise HTTPException(
            status_code=403, detail="You can review this product after a delivered order"
        )
    review = db.scalar(
        select(Review).where(Review.user_id == user.id, Review.product_id == product.id)
    )
    if review is None:
        review = Review(user_id=user.id, product_id=product.id, rating=payload.rating, comment=payload.comment)
        db.add(review)
    else:
        review.rating = payload.rating
        review.comment = payload.comment
    db.flush()
    avg, count = db.execute(
        select(func.coalesce(func.avg(Review.rating), 0), func.count(Review.id)).where(
            Review.product_id == product.id
        )
    ).one()
    product.rating_avg = round(float(avg), 2)
    product.rating_count = int(count)
    db.commit()
    db.refresh(review)
    return ReviewOut(
        id=review.id,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
        user_name=user.name,
    )
