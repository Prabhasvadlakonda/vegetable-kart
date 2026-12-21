# Vegetable Kart

A quick-commerce platform for fresh vegetables, fruits and daily groceries, built for Hyderabad and inspired by Zepto, Blinkit and Swiggy Instamart. Customers shop, cart, pay (Razorpay test mode or Cash on Delivery), and track orders in real time. Admins run the catalogue, inventory, orders, customers, coupons, delivery partners and analytics. Delivery partners manage assigned orders, OTP handovers and earnings.

Prices are in Indian Rupees (INR), stored server-side as integer paise to avoid floating-point rounding.

## What is included

**Customer app** (`/`)
- Storefront with location/serviceability, search, categories, offers, best sellers, fresh arrivals, recently viewed
- Product listing/detail, ratings and reviews
- Server-authoritative cart with coupons, GST, delivery and packaging fees
- Address selection, checkout, COD or Razorpay (test) payment
- Order history, reorder, cancellation, live tracking (WebSocket + polling fallback)
- Account, addresses, notifications

**Admin dashboard** (`/admin`)
- Metrics and reports, products, categories, inventory with low-stock alerts, orders and state transitions, customers, delivery partners, coupons

**Delivery dashboard** (`/delivery`)
- Assigned orders, status updates, handover OTP, earnings

**Backend**
- FastAPI + SQLAlchemy 2.0 + Pydantic v2
- JWT auth with role-based access control, bcrypt hashing, rate limiting
- Inventory reservation/deduction/release inside transactions, order state machine
- Razorpay order creation with server-side HMAC verification, plus an explicitly-labelled local mock mode
- WebSockets for order and notification events
- Heuristic AI layer: recommendations, frequently-bought pairs, smart search, demand forecast, price trends, basket-aware offers

## Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript | One deployable for the shop, admin and delivery portals |
| Styling | Tailwind CSS, shadcn-style primitives, Framer Motion | Responsive Indian quick-commerce UI |
| Backend | Python 3.11, FastAPI, Pydantic v2 | Typed REST APIs, async WebSockets, OpenAPI docs |
| Database | PostgreSQL 16, SQLAlchemy 2.0, Alembic | ACID orders/inventory, migrations |
| Cache | Redis 7 | Rate limiting and shared state |
| Auth | JWT (HS256), bcrypt | Stateless sessions, RBAC |
| Payments | Razorpay (test mode), COD | Online and cash-on-delivery checkout |
| Deployment | Docker, Docker Compose | Reproducible multi-service stack |

More detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Cloud deployment (Render + Vercel): [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Repository structure

```text
.
├── backend/          FastAPI app, services, models, seed data, pytest suite
├── frontend/         Next.js app (shop, admin, delivery), components, lib
├── database/         PostgreSQL reference schema and notes
├── infrastructure/   Dockerfiles and backend entrypoint
├── docs/             Architecture, roadmap, verification report
├── docker-compose.yml
└── .env.example
```

## Quick start (local development)

Requirements: Python 3.11+, Node 20+.

Backend (defaults to SQLite, no external services needed):

```powershell
python -m venv .venv
.venv\Scripts\pip install -r backend\requirements.txt
cd backend
..\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

The API seeds a realistic catalogue on first start. Interactive docs: <http://localhost:8000/docs>.

Frontend (second terminal):

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000>. The backend URL is configured in `frontend/.env.local` (see `.env.local.example`).

### Demo accounts (seeded)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@vegetablekart.in` | `Admin@12345` |
| Customer | `demo@vegetablekart.in` | `Demo@12345` |
| Delivery partner | `rider@vegetablekart.in` | `Rider@12345` |

Change or disable these via environment variables before any public deployment.

## Run everything with Docker

Requires Docker Desktop with the Compose plugin.

```powershell
docker compose up --build
```

- Shop/admin/delivery UI: <http://localhost:3000>
- API and Swagger docs: <http://localhost:8000/docs>
- PostgreSQL: `localhost:5432`, Redis: `localhost:6379`

The stack uses PostgreSQL 16 and Redis 7. The backend container applies Alembic migrations and seeds demo data on first boot. To customise secrets and ports, copy `.env.example` to `.env` and edit it (Compose also works with defaults for local demos).

Useful commands:

```powershell
docker compose ps
docker compose logs -f backend
docker compose down          # stop
docker compose down -v       # stop and delete database volumes
```

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | SQLite file | Use `postgresql+psycopg://...` in production |
| `REDIS_URL` | empty | Memory fallback when unset |
| `SECRET_KEY` | dev value | Required to be 32+ strong chars in production |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | JWT lifetime |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Comma-separated allow-list |
| `COOKIE_SECURE` | `false` | Must be `true` in production (HTTPS) |
| `AUTO_SEED` | `true` | Seed demo catalogue on startup |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | empty | Test keys enable real Razorpay orders |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Signature check for webhooks |
| `ALLOW_MOCK_PAYMENTS` | `true` | Local simulated payment; refused in production |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` | `localhost:8000` | Frontend → API/WS endpoints (build-time) |

See `.env.example` for the full list.

## Tests

Backend suite (unit, API integration, auth, cart, checkout, inventory, payment verification):

```powershell
cd backend
..\.venv\Scripts\python -m pytest -q
```

Frontend type check and production build:

```powershell
cd frontend
npm run typecheck
npm run build
```

Current results are recorded in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

## Payments

Without Razorpay keys the app runs a clearly-labelled mock payment flow for local development. With test keys, the backend creates Razorpay orders, the frontend opens Razorpay Checkout, and the backend verifies the payment signature server-side before confirming stock and the order. Amounts always come from the server order, never from the client.

## Roadmap and status

Phase-by-phase progress and honest limitations: [`docs/ROADMAP.md`](docs/ROADMAP.md) and [`docs/VERIFICATION.md`](docs/VERIFICATION.md).
