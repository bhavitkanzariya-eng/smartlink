# Connected Manufacturing Workforce Platform MVP Backlog

## Planning Assumptions
- This backlog translates `user_stories.md` into implementation-ready work for one cross-functional product team.
- Ticket estimates are relative and intended for sprint planning, not contractual forecasting.
- Platform and product tickets are mixed intentionally because MVP delivery depends on both.

## Estimation Scale
- `1`: trivial change or wiring
- `2`: small implementation
- `3`: moderate implementation
- `5`: multi-part implementation
- `8`: large cross-surface effort
- `13`: major initiative with integration or architecture complexity

## Milestone 1: Platform Foundation
### BL-001 Tenant and Site Data Model
Type: Backend
Estimate: `5`
Depends on: None

Scope:
- Create organization and site persistence models.
- Add tenant-scoped query patterns and repository filters.
- Seed a default site for sandbox environments.

Definition of done:
- Organization and site records can be created, updated, and fetched through internal services.
- Tenant isolation rules are covered by automated tests.

### BL-002 Authentication and Session Framework
Type: Backend
Estimate: `8`
Depends on: `BL-001`

Scope:
- Implement token-based auth with current-user context.
- Add refresh and logout flows.
- Record authentication audit events.

Definition of done:
- Mobile and web clients can authenticate against a shared auth API.
- Session invalidation works.
- Audit entries are emitted for sign-in, sign-out, and token refresh failure paths.

### BL-003 User and Role Administration APIs
Type: Backend
Estimate: `8`
Depends on: `BL-001`, `BL-002`

Scope:
- Implement user CRUD, site assignment, and role assignment endpoints.
- Enforce role-based access on management operations.
- Add audit logging for user and role changes.

Definition of done:
- Site admins can manage users in their scope.
- Org admins can manage tenant-wide policy objects.
- Permission enforcement is integration-tested.

### BL-004 Mobile App Shell
Type: Frontend Mobile
Estimate: `5`
Depends on: `BL-002`

Scope:
- Establish navigation, authenticated session bootstrap, and base offline storage.
- Create role-aware home screen scaffolding.
- Add device/session identifier plumbing.

Definition of done:
- A signed-in mobile user lands in a working app shell.
- Session recovery works after app restart.

### BL-005 Web App Shell
Type: Frontend Web
Estimate: `5`
Depends on: `BL-002`

Scope:
- Establish supervisor/admin navigation and authenticated routes.
- Add base API client and error handling patterns.
- Implement basic role-aware layout.

Definition of done:
- A signed-in web user can access empty-state admin and supervisor surfaces.

### BL-006 Audit Event Infrastructure
Type: Platform
Estimate: `5`
Depends on: `BL-001`

Scope:
- Create audit event schema, write helpers, and common event envelope.
- Expose searchable audit retrieval endpoint.
- Add correlation IDs to API requests.

Definition of done:
- Core auth and admin actions emit immutable audit records.
- Audit events are queryable by tenant, actor, and entity.

### BL-007 CI/CD and Environment Bootstrap
Type: Platform
Estimate: `5`
Depends on: None

Scope:
- Set up build pipelines, migrations, lint/test gates, and deploy environments.
- Add secrets management and environment config conventions.
- Create basic observability hooks.

Definition of done:
- Main branch deployments are automated for non-production environments.
- Rollback path is documented.

## Milestone 2: Frontline Execution MVP
### BL-008 Work Instruction Data Model and APIs
Type: Backend
Estimate: `8`
Depends on: `BL-003`, `BL-006`

Scope:
- Implement work instruction drafts, steps, versioning, and lifecycle transitions.
- Support equipment linkage and approval metadata.
- Prevent edits to published versions.

Definition of done:
- Draft, review, approval, and publish flows work through API tests.

### BL-009 Work Instruction Authoring UI
Type: Frontend Web
Estimate: `8`
Depends on: `BL-008`, `BL-005`

Scope:
- Build work instruction list, editor, and review actions.
- Support ordered step creation with text and media references.
- Expose status and version history.

Definition of done:
- Supervisors can create and publish instruction versions without direct database intervention.

### BL-010 Mobile Work Instruction Viewer
Type: Frontend Mobile
Estimate: `5`
Depends on: `BL-008`, `BL-004`

Scope:
- Render instruction steps on mobile.
- Capture acknowledgements for required steps.
- Cache recent instructions for offline use.

Definition of done:
- Operators can open and navigate assigned instructions online and offline.

### BL-011 Task Management APIs
Type: Backend
Estimate: `8`
Depends on: `BL-003`, `BL-008`

Scope:
- Implement task creation, listing, reassignment, and lifecycle commands.
- Attach tasks to shifts, equipment, and work instructions.
- Enforce verification rules on completion.

Definition of done:
- Supervisors can create and assign tasks.
- Operators can start and complete tasks through tested APIs.

### BL-012 Mobile Task Inbox and Execution Flow
Type: Frontend Mobile
Estimate: `8`
Depends on: `BL-010`, `BL-011`

Scope:
- Build assigned task list, detail view, start, pause, and complete actions.
- Support notes, evidence, and result capture.
- Show sync state for task submissions.

Definition of done:
- An operator can execute an end-to-end guided task from mobile.

### BL-013 Supervisor Task Console
Type: Frontend Web
Estimate: `5`
Depends on: `BL-011`, `BL-005`

Scope:
- Add task creation form, queue view, and assignment controls.
- Show task state by shift and priority.
- Surface blocked and overdue tasks.

Definition of done:
- Supervisors can manage daily work without leaving the web console.

### BL-014 Messaging and Thread APIs
Type: Backend
Estimate: `5`
Depends on: `BL-003`

Scope:
- Implement communication threads, participants, and messages.
- Link threads to task, shift, equipment, or incident context.
- Emit notification events for new messages.

Definition of done:
- Messaging endpoints support thread creation and message send/read flows.

### BL-015 Messaging UI on Mobile and Web
Type: Frontend Shared
Estimate: `8`
Depends on: `BL-014`, `BL-004`, `BL-005`

Scope:
- Build thread list, thread detail, and compose interaction.
- Surface context labels and unread indicators.
- Handle empty, error, and reconnect states.

Definition of done:
- Users can coordinate work in-platform from both mobile and web.

### BL-016 Controlled Document Repository
Type: Full Stack
Estimate: `5`
Depends on: `BL-003`, `BL-005`

Scope:
- Implement document metadata, access controls, and upload references.
- Add search and active/archive filtering.
- Log controlled document access.

Definition of done:
- Site admins can manage frontline reference documents.
- Operators can open active documents allowed for their role.

## Milestone 3: Operational Response and Compliance
### BL-017 Notification Rules and Delivery Service
Type: Backend
Estimate: `8`
Depends on: `BL-014`, `BL-006`

Scope:
- Implement notification rule configuration by event, severity, and recipient group.
- Deliver in-app and push notifications.
- Track delivery state and failures.

Definition of done:
- Critical event notifications meet the target delivery SLA in test conditions.

### BL-018 Task Exception Workflow
Type: Full Stack
Estimate: `5`
Depends on: `BL-011`, `BL-017`

Scope:
- Add blocked-task and exception reporting flows.
- Notify supervisors when blockers are submitted.
- Preserve exception history in task detail.

Definition of done:
- Operators can raise blockers and supervisors can act on them.

### BL-019 Shift Handover Workflow
Type: Full Stack
Estimate: `8`
Depends on: `BL-013`, `BL-018`

Scope:
- Create handover summaries, unresolved issue carry-forward, and acknowledgement flow.
- Block handover close when critical incidents are unresolved.
- Persist searchable handover records.

Definition of done:
- Incoming shift leads can review and acknowledge a prior shift handover.

### BL-020 Safety Incident APIs and Escalation
Type: Backend
Estimate: `8`
Depends on: `BL-017`, `BL-006`

Scope:
- Implement incident create, list, update, and close workflows.
- Trigger immediate escalation for high-severity incidents.
- Support evidence attachment and corrective action records.

Definition of done:
- Incident lifecycle is covered by API and domain-rule tests.

### BL-021 Mobile Safety Reporting
Type: Frontend Mobile
Estimate: `5`
Depends on: `BL-020`, `BL-004`

Scope:
- Build incident reporting form with severity, description, and photo attachment support.
- Show status and follow-up state for submitted incidents.
- Queue incident submissions offline.

Definition of done:
- Operators can submit incidents from the plant floor in under a few minutes.

### BL-022 EHS Incident Management Console
Type: Frontend Web
Estimate: `5`
Depends on: `BL-020`, `BL-005`

Scope:
- Build incident queue, severity filters, corrective action assignment, and close workflow.
- Surface SLA timers and overdue actions.

Definition of done:
- EHS users can manage incident follow-up without admin tooling.

### BL-023 Equipment Registry and Event Capture
Type: Full Stack
Estimate: `5`
Depends on: `BL-003`, `BL-017`

Scope:
- Implement equipment list, status model, and manual event creation.
- Link equipment events to tasks and incidents.
- Expose equipment summaries in supervisor views.

Definition of done:
- Operators and supervisors can log and review equipment abnormalities.

### BL-024 Quality Checklist Workflow
Type: Full Stack
Estimate: `8`
Depends on: `BL-011`, `BL-017`

Scope:
- Implement checklist submission, pass/fail result capture, and corrective action trigger.
- Link quality results to tasks, equipment, and shifts where applicable.

Definition of done:
- Quality users can submit digital checks and trigger follow-up for failed critical checks.

## Milestone 4: Production Hardening
### BL-025 Operations Dashboard
Type: Full Stack
Estimate: `8`
Depends on: `BL-011`, `BL-020`, `BL-023`

Scope:
- Build site dashboard cards for task execution, incidents, and equipment alerts.
- Add near-real-time refresh behavior.
- Respect role and site access boundaries.

Definition of done:
- Plant managers and supervisors can monitor current-state operations from the dashboard.

### BL-026 KPI Aggregation and Export Jobs
Type: Backend
Estimate: `5`
Depends on: `BL-025`, `BL-006`

Scope:
- Aggregate daily KPI metrics by site.
- Implement async export jobs for audit and KPI downloads.
- Add CSV generation and secured file retrieval.

Definition of done:
- KPI and audit exports can be requested and downloaded by authorized users.

### BL-027 Offline Sync Engine Hardening
Type: Frontend Mobile + Backend
Estimate: `13`
Depends on: `BL-012`, `BL-021`

Scope:
- Finalize local queue format, idempotent write semantics, and sync conflict handling.
- Add retry strategy, sync status indicators, and conflict surfacing.
- Validate timestamp preservation and attachment reconciliation.

Definition of done:
- Task execution and safety reporting succeed across disconnect/reconnect scenarios in field testing.

### BL-028 Performance and Load Validation
Type: Platform
Estimate: `5`
Depends on: `BL-017`, `BL-025`

Scope:
- Load test shift-start concurrency, task lists, and notification spikes.
- Measure API p95 and dashboard load time against targets.
- Tune indexes, query plans, and queue throughput.

Definition of done:
- Documented performance baseline meets MVP targets or includes approved remediation plan.

### BL-029 Security and Compliance Readiness
Type: Platform
Estimate: `5`
Depends on: `BL-020`, `BL-026`

Scope:
- Validate RBAC coverage, admin MFA, object storage access control, and audit completeness.
- Review retention configuration and export access patterns.
- Produce operational runbooks for auth, notifications, and backup restore.

Definition of done:
- Pre-pilot security checklist is complete and signed off.

### BL-030 Pilot Launch Preparation
Type: Product + Engineering
Estimate: `3`
Depends on: `BL-025`, `BL-027`, `BL-029`

Scope:
- Prepare pilot site config, seeded content, training checklist, and support contacts.
- Capture baseline metrics and success targets for the pilot area.

Definition of done:
- Pilot site can onboard with a documented rollout checklist and support model.

## Recommended Sprint Sequence
### Sprint 1 to 2
- `BL-001`, `BL-002`, `BL-004`, `BL-005`, `BL-007`

### Sprint 3 to 4
- `BL-003`, `BL-006`, `BL-008`, `BL-009`

### Sprint 5 to 6
- `BL-010`, `BL-011`, `BL-012`, `BL-013`, `BL-014`

### Sprint 7 to 8
- `BL-015`, `BL-016`, `BL-017`, `BL-018`

### Sprint 9 to 10
- `BL-019`, `BL-020`, `BL-021`, `BL-022`, `BL-023`

### Sprint 11 to 12
- `BL-024`, `BL-025`, `BL-026`

### Sprint 13 to 14
- `BL-027`, `BL-028`, `BL-029`, `BL-030`

## Backlog Gaps to Resolve During Inception
- Choose the exact auth provider and enterprise SSO rollout timing.
- Confirm whether quality checklists are in MVP phase 3 or deferred to post-pilot.
- Confirm whether document uploads are direct-to-object-store in MVP or admin-managed only.
- Decide whether push notifications are mandatory for the first pilot or whether in-app delivery is sufficient.
