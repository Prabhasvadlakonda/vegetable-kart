from __future__ import annotations

from collections.abc import Callable

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.security import COOKIE_NAME, decode_access_token
from app.db.models import User, UserRole
from app.db.session import get_db


def _token_from_request(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth.split(" ", 1)[1].strip()
    return request.cookies.get(COOKIE_NAME)


def _user_from_token(db: Session, token: str | None) -> User | None:
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload:
        return None
    user = db.get(User, payload["sub"])
    if user is None or not user.is_active:
        return None
    return user


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    user = _user_from_token(db, _token_from_request(request))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please sign in to continue",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    return _user_from_token(db, _token_from_request(request))


def require_roles(*roles: UserRole) -> Callable:
    allowed = {role.value for role in roles}

    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(status_code=403, detail="You do not have access to this resource")
        return user

    return dependency


get_current_customer = require_roles(UserRole.CUSTOMER)
get_current_admin = require_roles(UserRole.ADMIN)
get_current_partner = require_roles(UserRole.DELIVERY_PARTNER)


def require_order_access(user: User, order) -> None:
    if user.role == UserRole.ADMIN.value:
        return
    if user.id == order.user_id:
        return
    if user.role == UserRole.DELIVERY_PARTNER.value and order.delivery_partner_id:
        profile = user.delivery_profile
        if profile and profile.id == order.delivery_partner_id:
            return
    raise HTTPException(status_code=403, detail="You do not have access to this order")
