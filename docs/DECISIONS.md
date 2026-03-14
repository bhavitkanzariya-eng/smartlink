# SmartLine Architecture Decisions

## ADR-001: Monorepo
The project will use a monorepo with separate `apps/api` and `apps/web` packages. This keeps contracts, shared data shapes, and delivery tracking in one workspace while the MVP is still evolving quickly.

## ADR-002: MVP-first Implementation
The implementation will prioritize a runnable single-site MVP with demo data before deeper enterprise integration. This matches the roadmap and keeps delivery traceable.

## ADR-003: Status Tracking
`docs/STATUS.md` is updated as delivery progresses so implemented and pending work remains visible.

## ADR-004: SmartLine Product Identity
Implementation-facing assets should use the product name SmartLine: Digital Manufacturing Workforce Solution. Earlier generic references are treated as legacy planning labels.
