from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.routes import admin, ai, auth, cart, catalog, delivery, notifications, orders, payments, ws
from app.core.config import settings
from app.core.rate_limit import RateLimitMiddleware
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.seed import seed_database

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("vegetablekart")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.auto_seed:
        with SessionLocal() as db:
            try:
                seeded = seed_database(db)
                if seeded:
                    logger.info("Demo catalogue and sample data seeded")
            except Exception:
                db.rollback()
                logger.exception("Seed failed")
                if settings.environment == "production":
                    raise
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "Vegetable Kart quick-commerce API. Hyderabad-first fresh produce delivery "
            "with JWT auth, inventory reservations, Razorpay/COD payments, real-time "
            "tracking, admin operations and modular AI recommendations."
        ),
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    app.add_middleware(RateLimitMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Session-Key", "X-Request-ID"],
        expose_headers=["X-Request-ID", "X-RateLimit-Limit", "Retry-After"],
        max_age=600,
    )

    @app.middleware("http")
    async def platform_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:16]
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("Unhandled request error request_id=%s path=%s", request_id, request.url.path)
            response = JSONResponse(
                status_code=500,
                content={"detail": "Something went wrong. Please try again.", "code": "internal_error"},
            )
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        if request.url.path.startswith("/api/"):
            response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        return response

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        code = None
        headers = dict(exc.headers or {})
        if "X-Error-Code" in headers:
            code = headers.pop("X-Error-Code")
        content = {"detail": exc.detail}
        if code:
            content["code"] = code
        return JSONResponse(status_code=exc.status_code, content=content, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        errors = [
            {
                "loc": [str(part) for part in error.get("loc", [])],
                "msg": error.get("msg", "Invalid value"),
                "type": error.get("type", "validation_error"),
            }
            for error in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={"detail": "Please check the submitted values", "code": "validation_error", "errors": errors},
        )

    @app.exception_handler(Exception)
    async def unhandled_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error path=%s", request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "Something went wrong. Please try again.", "code": "internal_error"},
        )

    @app.get("/health", tags=["system"])
    def health():
        db_status = "ok"
        try:
            with SessionLocal() as db:
                db.execute(text("SELECT 1"))
        except Exception:
            db_status = "unavailable"
        return {
            "status": "ok" if db_status == "ok" else "degraded",
            "service": settings.app_name,
            "environment": settings.environment,
            "database": db_status,
            "payments": {
                "razorpay": settings.razorpay_enabled,
                "mock_mode": settings.allow_mock_payments and not settings.razorpay_enabled,
            },
            "version": "1.0.0",
        }

    prefix = settings.api_v1_prefix
    app.include_router(auth.router, prefix=prefix)
    app.include_router(catalog.router, prefix=prefix)
    app.include_router(cart.router, prefix=prefix)
    app.include_router(orders.router, prefix=prefix)
    app.include_router(payments.router, prefix=prefix)
    app.include_router(notifications.router, prefix=prefix)
    app.include_router(ai.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)
    app.include_router(delivery.router, prefix=prefix)
    app.include_router(ws.router, prefix=prefix)
    return app


app = create_app()
