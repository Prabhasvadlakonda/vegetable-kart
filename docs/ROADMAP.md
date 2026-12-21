# Vegetable Kart — Development Roadmap

Work proceeds in small, verifiable phases. A phase is only marked complete when its behaviour has been exercised — by tests or a live browser run.

| Phase | Deliverable | Verification | Status |
|---|---|---|---|
| 1 | Requirements, architecture, stack rationale, ERD, API contract, roadmap | Documents reviewed against brief | ✅ Complete |
| 2 | Repository structure, env templates, backend/frontend toolchains | Imports, dev server boot | ✅ Complete |
| 3 | Database models, migrations, seed catalogue, auth + catalogue APIs | pytest + OpenAPI + seeded data | ✅ Complete |
| 4 | Customer storefront (home, categories, search, product) | Live browser flow | ✅ Complete |
| 5 | Cart, coupons, checkout, order placement, stock reservation | pytest + live browser flow | ✅ Complete |
| 6 | Auth UI, JWT/RBAC, Razorpay test adapter, COD, payment verification | pytest + simulated payment | ✅ Complete |
| 7 | Admin dashboard: metrics, products, inventory, orders, customers, partners, coupons, reports | Live browser + API tests | ✅ Complete |
| 8 | Delivery partner dashboard: assignments, status, OTP handover, earnings | Live browser + API tests | ✅ Complete |
| 9 | WebSocket tracking with polling fallback | Live browser + API test | ✅ Complete |
| 10 | AI recommendations, smart search, forecasts, price trends, offers | API tests + UI | ✅ Complete |
| 11 | Security hardening, unit/integration/e2e API tests | Full pytest suite | ✅ Complete |
| 12 | Dockerfiles, Compose, deployment docs, README, verification report | Compose YAML validated; Next standalone server run; Docker unavailable | ✅ Config complete / ⚠️ Docker not executed |

## What was actually run

- Backend test suite with pytest against a real SQLite database (15 passed).
- Backend served with uvicorn; OpenAPI inspected; live smoke test of `/health`, products and categories.
- Frontend type check and production build, including a standalone build served over HTTP (the container runtime path).
- End-to-end customer, admin and delivery flows exercised in Chromium via the in-app browser.
- Payment signature verification, stock reservation/deduction/release, role isolation and order state machine covered by tests.

## Honest limitations

- Docker and Git are not installed on this machine, so Compose was not executed.
- Razorpay live checkout was not executed because test API keys were not supplied. The adapter, signature verification and a clearly-labelled local mock mode are implemented and tested.
- Google Maps live routing was not executed (no API key); navigation uses keyless Google Maps deep links.
- PostgreSQL-specific `FOR UPDATE` locking is present in code but tests ran on SQLite. Production must use PostgreSQL.
- No Redis server was available locally; rate limiting ran on the in-memory fallback. Redis integration is implemented and configured in Compose.

## Next production steps

1. Provision PostgreSQL + Redis, run `alembic upgrade head`, verify row-lock behaviour under concurrent checkout.
2. Add Razorpay webhook endpoint secret and live/test keys; run a real test-mode payment.
3. Replace in-process WebSockets with Redis pub/sub for multi-replica.
4. Add refresh-token rotation, email/SMS OTP, and password reset.
5. Add object storage/CDN for product images and admin uploads.
6. Add Playwright E2E in CI, SAST/dependency scanning, and observability/alerting.
