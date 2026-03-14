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
- Vercel is well suited for the web app and static assets.
- If SmartLine keeps an Express API, production deployment should use a managed backend service or serverless adaptation instead of a single long-running process on Vercel.
- For now, Vercel is configured for the web workspace while backend deployment remains a separate concern.

## Required Secrets
- `VITE_API_BASE_URL`
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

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
   - `VITE_API_BASE_URL` (environment-specific API base URL)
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
