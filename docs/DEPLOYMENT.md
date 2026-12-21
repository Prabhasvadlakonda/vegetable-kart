# Vegetable Kart - Deployment Guide (Render + Vercel)

Deploy the platform as three managed pieces:

| Part | Platform | Source |
|---|---|---|
| Frontend (Next.js shop, admin, delivery) | Vercel | `frontend/` |
| API (FastAPI) | Render Web Service | `backend/` |
| Database | Render PostgreSQL | - |
| Cache (optional) | Render Key Value (Redis) | - |

Repository: `https://github.com/Prabhasvadlakonda/vegetable-kart`

A self-hosted alternative is available with `docker compose up --build` (see the root `README.md`).

---

## Prerequisites

- [Render](https://render.com) account and the `vegetable-kart` repo connected.
- [Vercel](https://vercel.com) account and the same repo imported.
- Optionally a Razorpay test account for online payments.

---

## 1. Create the PostgreSQL database on Render

1. Render Dashboard -> **New +** -> **PostgreSQL**.
2. Name `vegetable-kart-db`, region **Singapore**, plan **Free**, create.
3. Copy the **Internal Database URL**:
   `postgresql://vegetablekart:...@dpg-xxxxx/dbname`
4. Convert the scheme for this app (SQLAlchemy + psycopg 3):
   `postgresql+psycopg://vegetablekart:...@dpg-xxxxx/dbname`

> URL-encode special characters in the password (`@` -> `%40`, `#` -> `%23`, etc.).

## 2. (Optional) Redis on Render

**New +** -> **Key Value**, name `vegetable-kart-redis`, free plan. Copy the internal
`REDIS_URL` (`redis://...`). Without it the API uses in-memory rate limiting.

## 3. Deploy the API on Render

**New +** -> **Web Service** -> connect `Prabhasvadlakonda/vegetable-kart`.

| Setting | Value |
|---|---|
| Name | `vegetable-kart-api` |
| Region | Singapore |
| Root Directory | `backend` |
| Runtime | Python 3 |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/health` |
| Instance Type | Free |

### Environment variables

| Key | Value |
|---|---|
| `ENVIRONMENT` | `production` |
| `PYTHON_VERSION` | `3.11.9` |
| `SECRET_KEY` | 64 random hex chars (snippet below) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` |
| `DATABASE_URL` | `postgresql+psycopg://...` from step 1 |
| `REDIS_URL` | from step 2, or empty |
| `CORS_ORIGINS` | `https://<your-app>.vercel.app` (set after step 4) |
| `COOKIE_SECURE` | `true` (required in production) |
| `AUTO_SEED` | `true` for the first deploy |
| `RATE_LIMIT_PER_MINUTE` | `240` |
| `ADMIN_EMAIL` | `admin@vegetablekart.in` |
| `ADMIN_PASSWORD` | a strong password you choose |
| `DEMO_CUSTOMER_EMAIL` / `DEMO_CUSTOMER_PASSWORD` | strong values |
| `DEMO_PARTNER_EMAIL` / `DEMO_PARTNER_PASSWORD` | strong values |
| `ALLOW_MOCK_PAYMENTS` | `false` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | optional test keys |

Generate a secret in PowerShell:

```powershell
$b = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
-join ($b | ForEach-Object { $_.ToString("x2") })
```

> **Production guard:** with `ENVIRONMENT=production`, the API refuses to start if mock
> payments are enabled without Razorpay keys. Keep `ALLOW_MOCK_PAYMENTS=false` (Cash on
> Delivery works), or provide Razorpay test keys.

After deploy, verify:

- `https://<render-host>/health` -> status `ok`
- `https://<render-host>/docs` -> Swagger UI

## 4. Deploy the frontend on Vercel

1. Vercel -> **Add New** -> **Project** -> import `Prabhasvadlakonda/vegetable-kart`.
2. Set **Root Directory** to `frontend` (framework auto-detects Next.js).
3. Add environment variables **before deploying** (they are baked in at build time):

| Key | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/backend/api/v1` |
| `BACKEND_ORIGIN` | `https://<render-host>` |

Routing API calls through the Vercel rewrite in `frontend/next.config.mjs` keeps the auth
cookie first-party, which matches the backend's `SameSite=Lax` cookie. Real-time WebSocket
tracking then falls back to the app's 10-second polling.

For live sockets instead: set `NEXT_PUBLIC_WS_URL=wss://<render-host>/api/v1` and change
`samesite="lax"` to `samesite="none"` in `backend/app/api/routes/auth.py` (requires
`COOKIE_SECURE=true`).

4. Deploy and copy the production URL.

## 5. Connect CORS

In Render -> `vegetable-kart-api` -> Environment:

```text
CORS_ORIGINS=https://<your-app>.vercel.app
```

Save; Render redeploys automatically.

## 6. Keep-alive workflow

`.github/workflows/keep-alive.yml` pings the API every 10 minutes so the free Render
instance does not sleep after ~15 minutes of inactivity.

After the API is live, add a repository variable:

GitHub -> repo -> **Settings** -> **Secrets and variables** -> **Actions** -> **Variables**:

```text
RENDER_API_URL = https://<render-host>
```

Notes: scheduled workflows run only from the default branch and are paused after 60 days
of repo inactivity. Keeping the service awake 24/7 uses ~730 of Render's 750 free hours per
month.

## 7. Verification checklist

- [ ] `/health` on Render returns `ok`
- [ ] Homepage on Vercel shows categories and products
- [ ] Admin login -> `/admin` dashboard loads
- [ ] Add to cart -> checkout with Cash on Delivery -> confirmation
- [ ] Customer order history and tracking load
- [ ] Delivery partner login -> `/delivery`
- [ ] No CORS or 401 errors in browser devtools
- [ ] Set `AUTO_SEED=false` after the first successful boot if you manage real data

## 8. Custom domains (optional)

1. Vercel -> Project -> Settings -> Domains -> add `app.yourdomain.com`.
2. Render -> API service -> Settings -> Custom Domains -> add `api.yourdomain.com`.
3. Update `CORS_ORIGINS` on Render to `https://app.yourdomain.com`, set
   `BACKEND_ORIGIN=https://api.yourdomain.com` on Vercel, and redeploy both.

## 9. Operations and security

- Free Render services sleep after inactivity; the first request can take ~50 seconds.
- Never commit `.env` files. Set secrets only in Render/Vercel dashboards.
- Change every demo password before sharing the URL. The seed only creates missing users,
  so set passwords **before the first boot** (or update the users in the database later).
- `COOKIE_SECURE=true` requires HTTPS - both platforms provide it.
- Use a strong `SECRET_KEY`; rotating it invalidates all sessions.

## Troubleshooting

| Symptom | Fix |
|---|---|
| App crashes on Render with a ValueError | Production guards: `COOKIE_SECURE` must be `true`, `SECRET_KEY` 32+ chars, and mock payments need Razorpay keys |
| Database connection error | `DATABASE_URL` must use `postgresql+psycopg://`; check the password encoding |
| Frontend cannot call the API | `NEXT_PUBLIC_API_URL` is build-time: change it in Vercel and redeploy |
| Login does not persist | Cross-site cookie blocked - use the `/backend/api/v1` proxy or `SameSite=None` |
| WebSocket not connecting | Expected behind the proxy; polling fallback works, or deploy API and frontend on the same site |
