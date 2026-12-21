from __future__ import annotations

import json
import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings

_EXEMPT_PREFIXES = ("/health", "/docs", "/redoc", "/openapi.json", "/api/v1/ws")
_AUTH_PREFIXES = ("/api/v1/auth/login", "/api/v1/auth/register")


class SlidingWindowLimiter:
    """Redis-backed limiter with an in-process fallback.

    Redis is used when configured so limits are shared across replicas.
    The memory path keeps local development and tests dependency-free.
    """

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._redis = None
        if settings.redis_url:
            try:
                import redis

                self._redis = redis.Redis.from_url(settings.redis_url, decode_responses=True)
                self._redis.ping()
            except Exception:
                self._redis = None

    def allow(self, key: str, limit: int, window_seconds: int = 60) -> tuple[bool, int]:
        now = time.time()
        if self._redis is not None:
            try:
                redis_key = f"vk:rate:{key}:{int(now // window_seconds)}"
                count = self._redis.incr(redis_key)
                if count == 1:
                    self._redis.expire(redis_key, window_seconds + 1)
                return count <= limit, max(0, window_seconds - int(now % window_seconds))
            except Exception:
                self._redis = None
        with self._lock:
            bucket = self._hits[key]
            cutoff = now - window_seconds
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry = max(1, int(window_seconds - (now - bucket[0])))
                return False, retry
            bucket.append(now)
            return True, window_seconds


limiter = SlidingWindowLimiter()


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if request.method == "OPTIONS" or path.startswith(_EXEMPT_PREFIXES):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            client_ip = forwarded.split(",")[0].strip()[:64]

        is_auth = path.startswith(_AUTH_PREFIXES)
        limit = 20 if is_auth else settings.rate_limit_per_minute
        allowed, retry_after = limiter.allow(f"{client_ip}:{'auth' if is_auth else 'api'}", limit)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down.", "code": "rate_limited"},
                headers={"Retry-After": str(retry_after)},
            )
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        return response


def cache_get(key: str):
    if not settings.redis_url:
        return None
    try:
        import redis

        client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        raw = client.get(f"vk:cache:{key}")
        return json.loads(raw) if raw else None
    except Exception:
        return None


def cache_set(key: str, value, ttl_seconds: int = 60) -> None:
    if not settings.redis_url:
        return
    try:
        import redis

        client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        client.setex(f"vk:cache:{key}", ttl_seconds, json.dumps(value))
    except Exception:
        return
