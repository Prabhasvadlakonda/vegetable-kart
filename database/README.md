# Initial database schema

The application uses SQLAlchemy models in `backend/app/db/models.py` as the
single source of truth. Alembic migrations live in `backend/alembic/versions/`.

## Production (PostgreSQL)

```bash
cd backend
export DATABASE_URL=postgresql+psycopg://user:password@host:5432/vegetablekart
alembic upgrade head
```

## Local (SQLite)

```bash
cd backend
alembic upgrade head
```

For a fast local demo, the API also calls `Base.metadata.create_all()` and seeds
demo data on startup when `AUTO_SEED=true`. Production should set
`AUTO_SEED=false` and run migrations explicitly.

`database/schema.sql` contains the PostgreSQL DDL compiled from the same models
for review and BI tooling.
