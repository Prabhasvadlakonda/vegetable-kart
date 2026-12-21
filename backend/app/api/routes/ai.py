from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin, get_current_customer, get_optional_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.admin import (
    DemandForecastOut,
    OfferOut,
    PriceTrendOut,
    RecommendationsOut,
)
from app.schemas.catalog import SearchSuggestionOut
from app.services import recommendations as ai

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/recommendations", response_model=RecommendationsOut)
def recommendations(
    limit: int = Query(default=8, ge=1, le=20),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> RecommendationsOut:
    return ai.personalized(db, user.id if user else None, limit)


@router.get("/frequently-bought")
def frequently_bought(
    limit: int = Query(default=8, ge=1, le=20),
    user: User = Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    products = ai.frequently_bought(db, user.id, limit)
    return {
        "items": [
            {
                "product": ai._product_dict(p),
                "reason": "You buy this often",
            }
            for p in products
        ]
    }


@router.get("/search", response_model=SearchSuggestionOut)
def smart_search(
    q: str = Query(min_length=2, max_length=80), db: Session = Depends(get_db)
) -> SearchSuggestionOut:
    return ai.smart_search(db, q)


@router.get("/demand-forecast/{product_id}", response_model=DemandForecastOut)
def demand_forecast(
    product_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> DemandForecastOut:
    return ai.demand_forecast(db, product_id)


@router.get("/price-trends/{product_id}", response_model=PriceTrendOut)
def price_trends(product_id: str, db: Session = Depends(get_db)) -> PriceTrendOut:
    return ai.price_trend(db, product_id)


@router.get("/offers", response_model=list[OfferOut])
def offers(
    user: User | None = Depends(get_optional_user), db: Session = Depends(get_db)
) -> list[OfferOut]:
    return ai.offers(db, user)
