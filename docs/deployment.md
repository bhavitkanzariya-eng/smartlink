# SmartLine Deployment and CI/CD

## Target Flow
1. Developer pushes code to GitHub.
2. GitHub Actions runs install, lint, build, and tests.
3. `Vercel Preview` workflow deploys a preview URL for pull requests after quality gates pass.
4. A human reviewer validates the preview.
5. `Vercel Production` workflow is manually triggered and deploys to production after quality gates pass.
6. Post-deploy tasks run, including database migrations where applicable.

## Environment Strategy
- `development`: local API and web app with demo data
- `preview`: Vercel preview for web UI and API contract validation
- `production`: approved deployment backed by managed infrastructure

## Vercel Notes
- SmartLine now supports full-stack Vercel deployment:
  - Frontend from `apps/web` (`vite` build to `apps/web/dist`)
  - Backend API via Vercel serverless function at `api/[...all].ts`, reusing `apps/api/src/app.ts`
- With this setup, both frontend and backend deploy in one Vercel project.
- Ensure `STORAGE_BACKEND=postgres` in Vercel env; file storage is not suitable for serverless production.

## Required Secrets
- `VITE_API_BASE_URL`
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

## Required Runtime Environment Variables (Vercel Project)
- `STORAGE_BACKEND=postgres`
- `DATABASE_URL=<Supabase pooled Postgres URL>`
- `DATABASE_SSL_MODE=require`
- `DATABASE_SSL_REJECT_UNAUTHORIZED=false`
- `AUTH_JWT_SECRET=<strong random secret>`
- `AUTH_JWT_TTL_SECONDS=28800`
- `AUTH_RATE_LIMIT_WINDOW_SECONDS=60`
- `AUTH_RATE_LIMIT_MAX_ATTEMPTS=12`
- `APP_BASE_URL=<your production Vercel URL>`
- `APP_BASE_URLS=<optional comma-separated additional origins>`
- `VITE_API_BASE_URL=/api/v1`

## GitHub Workflows
- `.github/workflows/ci.yml`
  - Runs lint, build, and tests on push/PR/manual trigger.
- `.github/workflows/vercel-preview.yml`
  - Runs quality gates and deploys a Vercel preview URL for PRs.
  - Skips deployment for fork PRs without repository secrets.
- `.github/workflows/vercel-production.yml`
  - Manual `workflow_dispatch` release.
  - Runs quality gates, deploys with `vercel deploy --prod`, and smoke-checks the URL.
  - Uses the `production` environment for approval controls.

## GitHub Environment Setup
1. Create GitHub environment: `production`.
2. Add required reviewers for manual approval.
3. Add environment secrets:
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`

## Vercel Setup Notes
1. Connect repository to Vercel project.
2. Ensure Vercel root is repository root and output is `apps/web/dist` (aligned with `vercel.json`).
3. Configure Vercel env vars for preview/production:
   - `VITE_API_BASE_URL=/api/v1`
   - API runtime variables listed above (`STORAGE_BACKEND`, `DATABASE_URL`, etc.)
4. From Vercel project settings, copy:
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`
   and add them to GitHub secrets.

## Local Release Checklist
- `npm install`
- `npm run lint`
- `npm run build`
- `npm run test`

## Promotion Checklist
- Preview build passes
- Smoke test of dashboard, tasks, incidents, and work instructions
- API contract diff reviewed
- Database migration verified in staging
- Rollback plan documented
