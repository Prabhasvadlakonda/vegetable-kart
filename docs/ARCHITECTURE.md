# Vegetable Kart — System Architecture

> Status: implemented and locally verified. Docker configuration is provided but was **not executed** on the development machine (Docker is not installed there). See `docs/VERIFICATION.md`.

## 1. Product scope

Vegetable Kart is a Hyderabad-first quick-commerce platform for fresh vegetables, fruits and grocery essentials. Customers browse, search, cart, apply coupons, choose an address, pay online (Razorpay test mode) or by cash on delivery, and track orders in real time. Admins manage catalogue, inventory, orders, customers, delivery partners, coupons and analytics. Delivery partners manage assigned orders, navigation and earnings.

Non-goals for this reference build: multi-city logistics optimisation, split shipments, warehouse transfer workflows, and a production payment/PCI deployment. The architecture leaves explicit seams for each.

## 2. System context

```mermaid
flowchart LR
  C[Customer web app<br/>Next.js] -->|HTTPS JSON + WS| API[FastAPI API]
  A[Admin dashboard<br/>Next.js /admin] -->|HTTPS JSON + WS| API
  D[Delivery app<br/>Next.js /delivery] -->|HTTPS JSON + WS| API

  API --> SVC[Domain services<br/>catalog, cart, orders, inventory, payments, AI]
  SVC --> PG[(PostgreSQL)]
  SVC --> RD[(Redis)]
  SVC --> RZ[Razorpay API]
  SVC --> GM[Google Maps / external maps]
  SVC -. optional .-> LLM[External AI provider]
  API --> WS[WebSocket hub<br/>order rooms + user rooms]
```

## 3. Technology choices and *why*

| Layer | Technology | Why this choice |
|---|---|---|
| Frontend | Next.js 15 App Router + React 19 + TypeScript | Server-rendered shell for fast first paint, client components for interactive cart/tracking, one deployable for all three portals. |
| Styling | Tailwind CSS 3 + shadcn-style primitives + Framer Motion | Utility-first design tokens, accessible Radix primitives, motion used sparingly for feedback rather than decoration. |
| Backend | Python 3.11 + FastAPI + Pydantic v2 | Typed request/response contracts, automatic OpenAPI, async WebSockets, excellent validation ergonomics. |
| ORM | SQLAlchemy 2.0 | Explicit transactions and row locking for stock; same models on SQLite and PostgreSQL. |
| Database | PostgreSQL 16 | ACID order/inventory transactions, partial indexes, JSONB, mature operational tooling. |
| Cache / limiter | Redis 7 | Shared sliding-window rate limits and cache across replicas. Optional locally, memory fallback. |
| Auth | JWT (HS256) + bcrypt | Stateless API auth; httpOnly cookie for browsers, Bearer token for API clients/tests. |
| Real-time | Native WebSockets | Lower overhead than polling for order rooms; polling fallback keeps tracking reliable behind restrictive proxies. |
| Payments | Razorpay Orders API + HMAC verification | Server-created orders, signature verified server-side, never trusting client amounts. |
| Maps | Google Maps deep links / optional Distance Matrix | Navigation works with zero API key; distance provider is isolated for later. |
| Deployment | Docker + Compose | Reproducible multi-service environment; production uses managed Postgres/Redis and TLS termination. |
| AI | Heuristic provider behind interface | Recommendations/forecasting work offline and deterministically; external providers are additive. |

## 4. Backend module layout

```text
backend/app/
├── main.py                  # app factory, middleware, routers, lifespan
├── core/
│   ├── config.py            # env-backed settings + production guards
│   ├── security.py          # bcrypt, JWT, cookie helpers, sanitisation
│   ├── rate_limit.py        # Redis/memory sliding window
│   └── errors.py            # consistent error envelope
├── db/
│   ├── base.py              # declarative base, naming convention
│   ├── session.py           # engine/session factory, get_db
│   └── models.py            # all entities and relationships
├── schemas/                 # Pydantic request/response contracts
├── services/
│   ├── catalog.py           # product projection/search
│   ├── cart.py              # authoritative cart + pricing
│   ├── inventory.py         # reserve/deduct/release/adjust
│   ├── coupons.py           # validation and discount calculation
│   ├── orders.py            # checkout, transitions, reorder, refunds
│   ├── payments.py          # Razorpay adapter + mock mode + HMAC
│   ├── recommendations.py   # AI provider interface + heuristics
│   ├── notifications.py     # persisted notifications
│   └── realtime.py          # WebSocket connection manager
├── api/
│   ├── deps.py              # DB/user/role dependencies
│   └── routes/              # auth, catalog, cart, orders, payments, admin,
│                            # delivery, reviews, notifications, ai, ws
├── seed.py                  # idempotent realistic demo data
└── tests/                   # pytest unit/integration/end-to-end API tests
```

**Rule:** routes orchestrate and authorise; services own business invariants; models own persistence. A route never calculates a total or trusts a client price.

## 5. Database architecture

Money is stored as **integer paise** (`price_paise`, `total_paise`). This eliminates binary-float rounding. All tables use UUID string primary keys, UTC timestamps, foreign keys and explicit indexes.

```mermaid
erDiagram
  USERS ||--o{ ADDRESSES : has
  USERS ||--o| CARTS : owns
  CARTS ||--o{ CART_ITEMS : contains
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDERS ||--o{ ORDER_EVENTS : logs
  ORDERS ||--o{ PAYMENTS : attempts
  ORDERS ||--o| DELIVERIES : fulfils
  USERS ||--o| DELIVERY_PARTNERS : profile
  DELIVERY_PARTNERS ||--o{ DELIVERIES : handles
  WAREHOUSES ||--o{ INVENTORY : stocks
  PRODUCTS ||--o{ INVENTORY : stocked_as
  CATEGORIES ||--o{ PRODUCTS : groups
  PRODUCTS ||--o{ CART_ITEMS : added
  PRODUCTS ||--o{ ORDER_ITEMS : sold_as
  PRODUCTS ||--o{ REVIEWS : reviewed
  PRODUCTS ||--o{ PRICE_HISTORY : tracks
  USERS ||--o{ REVIEWS : writes
  USERS ||--o{ NOTIFICATIONS : receives
  COUPONS ||--o{ ORDERS : discounts
```

### Entity responsibilities

- **User** — identity, role (`customer`, `admin`, `delivery_partner`), active flag.
- **Address** — pincode-indexed delivery address with optional coordinates and default flag.
- **Warehouse** — Hyderabad dark store; `serviceable_pincodes` JSON, prep time, radius, active flag.
- **Category / Product** — catalogue. Product carries unit, weight, MRP, selling price, GST rate, freshness note, organic flag, rating aggregates.
- **Inventory** — unique `(product, warehouse)`; `quantity`, `reserved_quantity`, low-stock threshold, expiry. Available = quantity − reserved.
- **Cart / CartItem** — one server cart per authenticated user; guest cart lives client-side and merges at login.
- **Order / OrderItem** — immutable snapshots of address, product name, unit, price and tax at purchase time.
- **OrderEvent** — append-only status history for audit and customer timeline.
- **Payment** — provider order/payment IDs, amount, status, verified timestamp. Amount is always read from the order.
- **DeliveryPartner / Delivery** — partner profile, assignment, pickup/delivery timestamps, fee, handover OTP.
- **Coupon** — percent or fixed, minimum order, cap, validity window, usage limit, first-order-only.
- **Review** — one per customer/product; verified-purchase check; updates product rating aggregate.
- **Notification** — persisted user notifications, read state, optional order link.
- **PriceHistory** — daily price snapshots for AI price-trend analysis.
- **ProductView** — recently viewed and recommendation signals.

### Key constraints / indexes

- `users.email` unique; `products.slug` unique; `orders.order_number` unique; `coupons.code` unique.
- `inventory(product_id, warehouse_id)` unique — prevents duplicate stock rows.
- `cart_items(cart_id, product_id)` unique — add-to-cart is an upsert.
- `reviews(user_id, product_id)` unique.
- Indexes on `orders(user_id, created_at)`, `orders(status)`, `orders(created_at)`, `products(category_id)`, `products(is_active)`, `notifications(user_id, is_read)`, `inventory(warehouse_id)`, `price_history(product_id, recorded_at)`.
- Check-style validation at schema layer: quantity 1–20, rating 1–5, non-negative prices.

## 6. API design

Base path: `/api/v1`. OpenAPI at `/docs`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me` |
| Catalogue | `GET /categories`, `GET /products`, `GET /products/{slug}`, `GET /home`, `GET /serviceability?pincode=` |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/{id}`, `DELETE /cart/items/{id}`, `DELETE /cart`, `POST /cart/merge` |
| Coupons | `GET /coupons/public`, `POST /coupons/validate` |
| Checkout | `POST /checkout/preview`, `POST /orders` |
| Orders | `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/cancel`, `POST /orders/{id}/reorder`, `GET /orders/{id}/tracking` |
| Payments | `GET /payments/config`, `POST /payments/{order_id}/create`, `POST /payments/verify`, `POST /payments/mock/{payment_id}/success`, `POST /payments/webhook` |
| Reviews | `GET /products/{product_id}/reviews`, `POST /products/{product_id}/reviews` |
| Notifications | `GET /notifications`, `POST /notifications/{id}/read` |
| AI | `GET /ai/recommendations`, `GET /ai/frequently-bought`, `GET /ai/search`, `GET /ai/demand-forecast`, `GET /ai/price-trends`, `GET /ai/offers` |
| Admin | `/admin/metrics`, `/admin/reports`, `/admin/products`, `/admin/categories`, `/admin/inventory`, `/admin/orders`, `/admin/customers`, `/admin/partners`, `/admin/coupons` |
| Delivery | `GET /delivery/orders`, `GET /delivery/orders/{id}`, `POST /delivery/orders/{id}/status`, `GET /delivery/earnings` |
| Realtime | `WS /ws/orders/{order_id}`, `WS /ws/notifications` |

### Conventions

- Errors: `{"detail": "...", "code": "..."}` with 400/401/403/404/409/422/429.
- Pagination: `?page=1&page_size=20`, response `{items,total,page,page_size}`.
- Timestamps ISO-8601 UTC.
- Every mutating route is idempotent where practical (`add to cart` upserts; payment verification is safe to retry).
- Role guards: customer routes require a user; admin routes require `admin`; delivery routes require `delivery_partner`.

## 7. Order lifecycle and inventory invariants

```text
PENDING ──(COD / verified payment)──> CONFIRMED
CONFIRMED ──> PACKING ──> READY_FOR_PICKUP ──> OUT_FOR_DELIVERY ──> DELIVERED
PENDING / CONFIRMED / PACKING / READY_FOR_PICKUP ──> CANCELLED
```

- **Placement** (in one DB transaction): validate serviceability, re-price from DB, validate coupon, lock inventory rows, verify availability, create order + snapshots + event, increment `reserved_quantity`.
- **COD** confirms immediately and deducts stock.
- **Online** stays `PENDING` until server-verified payment; verification is idempotent and confirms/deducts exactly once.
- **Cancellation** releases reservations if stock was not deducted, or restores stock if it was. Paid online orders get `refund_status=REQUESTED`; admin marks `PROCESSED`.
- **Delivery** requires an assigned partner and handover OTP; delivery completion updates partner earnings and counters.
- **Admin transitions** are validated against the state machine; invalid transitions return 409.
- **Low stock** is raised when available quantity falls to/below threshold; admins see it in metrics and notifications.

## 8. Security model

- bcrypt password hashing with per-password salt; passwords never logged or returned.
- JWT HS256, configurable expiry, `sub`/`role`/`iat`/`exp`; production requires a 32+ character secret.
- Browser auth uses `httpOnly`, `SameSite=Lax` cookie (Secure in production). Bearer auth is supported for API clients. Logout clears the cookie.
- RBAC dependencies on every protected route + object-level checks (customer owns order, partner is assigned, admin only).
- Pydantic validation and bounded fields; text sanitisation strips control characters; ORM parameterisation prevents SQL injection.
- Redis-backed sliding-window rate limit (memory fallback) per IP + route class; stricter auth limit.
- CORS allow-list, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP for API), request IDs.
- Payment amounts come from the server order; HMAC signature verification with constant-time compare; webhook secret separate; mock payments are refused in production.
- Secrets only in backend env; frontend receives only the Razorpay public key id (never the secret).
- Generic 500 responses in production; validation errors return structured 422 without stack traces.
- Stock operations use `SELECT … FOR UPDATE` on PostgreSQL to prevent oversell races.

## 9. Real-time design

- In-process `ConnectionManager` maps order IDs and user IDs to WebSocket sets.
- Handshake authorises the cookie/Bearer token and verifies order ownership (or admin/assigned partner).
- Status transitions publish a compact event (`order.status_changed`) after commit.
- Frontend connects, applies the update immediately, and also polls every 10s as a fallback; reconnects with exponential backoff.
- Multi-replica deployment needs Redis pub/sub; the manager is isolated behind `publish_*` methods so swapping the transport does not change routes.

## 10. AI subsystem

`AIProvider` protocol → `HeuristicProvider` (default). Endpoints expose structured outputs, not prose:

- **Personalised recommendations** — category affinity from order history + co-purchase frequency + recency; cold-start falls back to popularity.
- **Frequently bought** — repeat-purchase counts, weighted by recency.
- **Smart search** — synonym normalisation (e.g. *alu* → potato, *tamatar* → tomato), fuzzy contains, popularity ranking.
- **Demand forecast** — 28-day daily sales, 7-day moving average, weekday factor, projected next-7-day demand and stock-risk flag.
- **Price trends** — `price_history` snapshots, 7/30-day change.
- **Dynamic offers** — basket-aware coupon suggestions and free-delivery nudges.

The provider is selected by `AI_PROVIDER=mock` today. Adding OpenAI/Gemini later means implementing the protocol; no route or schema changes. Forecasts are labelled as heuristics in the UI.

## 11. Deployment topology

```mermaid
flowchart TB
  LB[TLS reverse proxy / CDN] --> FE[Next.js container]
  LB --> API[FastAPI container xN]
  API --> PG[(Managed PostgreSQL)]
  API --> RD[(Managed Redis)]
  API --> RZ[Razorpay]
  API --> OBS[Logs / metrics / alerts]
```

- `docker-compose.yml`: Postgres 16, Redis 7, backend (uvicorn), frontend (Next standalone), health checks, named volumes.
- Backend runs Alembic migrations before serving in production.
- Frontend uses `NEXT_PUBLIC_API_URL`; browser calls go same-origin through a rewrite where possible.
- Horizontal API scaling requires Redis rate limits and Redis pub/sub for WebSockets (documented next step).

## 12. Deliberate trade-offs

| Decision | Trade-off |
|---|---|
| Modular monolith | Simpler transactions and deployment; split only when load/team boundaries demand it. |
| Heuristic AI | Deterministic, free, testable; less nuanced than an LLM. Interface makes replacement safe. |
| SQLite fallback | Enables verification without Docker; PostgreSQL-specific row locking is used when available and documented as the production path. |
| In-process WebSockets | Zero extra infrastructure; needs Redis pub/sub for multi-replica. |
| Cookie JWT | No refresh-token rotation yet; short-ish session and logout revocation are documented next steps. |
| Local product photography | Reliable offline demos; production would use a CDN/image pipeline. |
