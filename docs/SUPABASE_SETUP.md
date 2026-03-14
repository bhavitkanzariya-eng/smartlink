# Supabase Database Setup (SmartLine Backend)

## Current Integration Mode
SmartLine API integrates with Supabase through direct PostgreSQL connectivity.

This means:
- Required now: `DATABASE_URL` (Supabase pooled Postgres connection string)
- Optional now: Supabase API keys (`anon`, `service_role`) are not required for DB mode

## Environment Variables
Set these in `.env` (recommended: pooled connection string from Supabase "Connection pooling"):

```bash
STORAGE_BACKEND=postgres
DATABASE_URL=postgresql://<user>:<password>@<pooler-host>:6543/postgres?pgbouncer=true
DATABASE_SSL_MODE=require
DATABASE_SSL_REJECT_UNAUTHORIZED=false
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
# legacy-compatible frontend key naming (optional alias)
SUPABASE_ANON_KEY=eyJ...
# only when backend starts using Supabase Auth/Storage APIs:
SUPABASE_SERVICE_ROLE_KEY=...
```

## Local Run
```bash
./run_local.sh --supabase
```

`run_local.sh --supabase` now fails fast if:
- `DATABASE_URL` is missing
- `DATABASE_URL` still contains `[YOUR-PASSWORD]`

## Bootstrap Schema
Run the SmartLine schema/seed into Supabase Postgres once:

```bash
psql "$DATABASE_URL" -f data/postgres-bootstrap.sql
```

## Validation
- Health endpoint: `GET /api/health`
- Timeline endpoint: `GET /api/v1/timeline/handover`
- Tasks endpoint: `GET /api/v1/tasks`

## If you see `ENETUNREACH ... :5432`
Your direct DB host (`db.<project-ref>.supabase.co:5432`) may be IPv6-only in your environment.
Use the Supabase pooled connection string on port `6543` from:
- `Supabase Dashboard -> Settings -> Database -> Connection string -> Connection pooling`

## Next Optional Integration
If you want Supabase Auth/Storage/RLS integration in upcoming phases, then share:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (backend-only)
