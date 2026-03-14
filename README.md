# SmartLine: Digital Manufacturing Workforce Solution

This repository contains the implementation of SmartLine, a connected manufacturing workforce platform focused on frontline execution, safety, communication, and operational visibility.

## Repository Layout
- `apps/api`: backend API for tenant, workforce, task, safety, equipment, and dashboard workflows
- `apps/web`: React frontend for operators, supervisors, EHS, and plant managers
- `docs`: delivery tracking and implementation notes
- `openapi.yaml`: API contract baseline
- `schema.sql`: relational schema baseline

## Current State
This repository started from planning artifacts only. The implementation now includes a runnable monorepo foundation, traceable delivery status, design documentation, and the first vertical slice of the MVP.

## Environment
Copy `.env.example` to `.env` and adjust values as needed.

## Run Locally
Use the local runner:

```bash
./run_local.sh
```

This always starts SmartLine with `STORAGE_BACKEND=file` unless you explicitly pass `--postgres`.
Backend starts from compiled JS for reliability. If you change backend source files while running, restart `run_local.sh`.
If `4000` or `5173` are occupied, the runner automatically selects the next open ports.
API binds to `API_HOST` (default `127.0.0.1`) to avoid restricted `0.0.0.0` binding issues.
Runner also rewires `APP_BASE_URL` and `VITE_API_BASE_URL` so CORS and frontend API calls stay aligned with selected ports.
If you need multiple allowed web origins in API CORS, set `APP_BASE_URLS` as a comma-separated list.
Web UI now uses page-wise navigation via hash routes (`#/overview`, `#/tasks`, `#/incidents`, `#/sops`, `#/team`, `#/handover`).
Workspace includes persona switching, role-based default landing pages, persistent filters, and named saved views per persona (now synced through backend profile APIs).
App now includes end-to-end authentication screens (login/signup/logout), session restore, and profile update flows.
Team workspace now includes organization management workflows: update org settings, create site/line/shift, and role-based user onboarding.
Shift handover timeline is available on `#/handover` with source/line/shift filtering.
On mobile screens, SmartLine provides a fixed bottom navigation rail and a floating quick-actions sheet.
Live data sync is enabled through SSE (`/api/v1/stream`), and the web UI auto-refreshes when task/incident/corrective/work-instruction events occur.
Accessibility floor modes are available from sidebar/mobile actions and persist per active persona: high-contrast, large-touch, and reduced-motion.
Tasks workspace includes guided swimlanes and a role-aware "next best action" panel using task urgency and line-state signals.
Default demo credentials: `jonah.reed@smartline.demo` / `SmartLine@123`.
Auth endpoints include in-memory rate limiting (`AUTH_RATE_LIMIT_WINDOW_SECONDS`, `AUTH_RATE_LIMIT_MAX_ATTEMPTS`) to reduce brute-force risk.

To run against PostgreSQL after creating a local database:

```bash
./bootstrap_postgres.sh
./run_local.sh --postgres
```

To run against Supabase Postgres (or another managed Postgres):

```bash
# set DATABASE_URL in .env to your Supabase pooled connection string
./run_local.sh --supabase
```

Supabase notes:
- This backend uses direct Postgres connectivity, so the required credential is `DATABASE_URL`.
- For Supabase, use `DATABASE_SSL_MODE=require` and typically `DATABASE_SSL_REJECT_UNAUTHORIZED=false`.
- Prefer the Supabase pooled connection string (`port 6543`) for local development; direct `db.<project>.supabase.co:5432` can be IPv6-only in some networks.
- Supabase API keys (`SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY`) are optional for current DB mode; they are required once we integrate Supabase Auth/Storage/Edge APIs.
- Detailed setup is documented in `docs/SUPABASE_SETUP.md`.

## Full-Stack Vercel Deployment
- This repo supports deploying both frontend and backend in one Vercel project:
  - Frontend: `apps/web` (Vite)
  - Backend: `api/[...all].ts` (serverless wrapper over `apps/api/src/app.ts`)
- Set Vercel runtime env:
  - `STORAGE_BACKEND=postgres`
  - `DATABASE_URL=<Supabase pooled connection string>`
  - `DATABASE_SSL_MODE=require`
  - `DATABASE_SSL_REJECT_UNAUTHORIZED=false`
  - `AUTH_JWT_SECRET=<secure random value>`
  - `VITE_API_BASE_URL=/api/v1`
  - `APP_BASE_URL=<your Vercel production URL>`
- Ensure Supabase schema is bootstrapped using:
  - `./bootstrap_postgres.sh`

## Manual Commands
If you want to run the steps yourself:

```bash
npm install
npm run dev
```
