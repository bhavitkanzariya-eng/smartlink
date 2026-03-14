# Connected Manufacturing Workforce Platform Technical Specification

## Scope
This document defines the technical foundation for the Connected Manufacturing Workforce Platform MVP and the near-term extensibility required for multi-site scale.

## Architecture Baseline
- Client applications: mobile app for frontline use, responsive web app for supervisors and administrators.
- Backend: API-first service platform with event-driven workflows for alerts and integrations.
- Data model: multi-tenant, organization -> site -> line/area hierarchy.
- Deployment model: SaaS by default, with logical tenant isolation and optional dedicated environments for enterprise customers.

## Core Domain Model
### Tenant and Organization Entities
#### Organization
```json
{
  "id": "org_123",
  "name": "Acme Manufacturing",
  "status": "active",
  "plan": "enterprise",
  "timezone": "America/Chicago",
  "created_at": "2026-03-14T08:00:00Z",
  "updated_at": "2026-03-14T08:00:00Z"
}
```

#### Site
```json
{
  "id": "site_123",
  "organization_id": "org_123",
  "name": "Plant 1",
  "code": "P1",
  "timezone": "America/Chicago",
  "status": "active",
  "address": {
    "line1": "100 Industry Way",
    "city": "Houston",
    "region": "TX",
    "postal_code": "77001",
    "country": "US"
  }
}
```

### Identity and Access
#### User
```json
{
  "id": "usr_123",
  "organization_id": "org_123",
  "site_ids": ["site_123"],
  "employee_id": "E1024",
  "first_name": "Ava",
  "last_name": "Patel",
  "email": "ava.patel@example.com",
  "phone": "+15551234567",
  "status": "active",
  "preferred_language": "en",
  "auth_provider": "oidc",
  "last_login_at": "2026-03-14T08:00:00Z"
}
```

#### RoleAssignment
```json
{
  "id": "ra_123",
  "user_id": "usr_123",
  "site_id": "site_123",
  "role": "supervisor",
  "effective_from": "2026-03-01T00:00:00Z",
  "effective_to": null
}
```

Supported base roles:
- `operator`
- `technician`
- `quality_inspector`
- `ehs_manager`
- `supervisor`
- `plant_manager`
- `site_admin`
- `org_admin`
- `integration_service`

### Workforce Operations
#### Shift
```json
{
  "id": "shift_123",
  "site_id": "site_123",
  "name": "Day Shift",
  "starts_at": "2026-03-14T06:00:00-05:00",
  "ends_at": "2026-03-14T14:00:00-05:00",
  "status": "in_progress",
  "handover_status": "pending"
}
```

#### Task
```json
{
  "id": "task_123",
  "site_id": "site_123",
  "shift_id": "shift_123",
  "type": "standard_work",
  "title": "Inspect filler line",
  "description": "Perform start-of-shift inspection",
  "priority": "high",
  "status": "assigned",
  "assignee_id": "usr_123",
  "equipment_id": "eq_123",
  "work_instruction_id": "wi_123",
  "due_at": "2026-03-14T07:00:00-05:00",
  "verification_mode": "photo_or_signature"
}
```

#### TaskExecution
```json
{
  "id": "tex_123",
  "task_id": "task_123",
  "started_at": "2026-03-14T06:20:00Z",
  "completed_at": null,
  "status": "in_progress",
  "result": "pending",
  "evidence": [],
  "exception_count": 0
}
```

### Work Instructions and Documents
#### WorkInstruction
```json
{
  "id": "wi_123",
  "site_id": "site_123",
  "title": "Filler Line Changeover",
  "status": "published",
  "version": 7,
  "category": "changeover",
  "equipment_ids": ["eq_123"],
  "estimated_duration_minutes": 20,
  "approval_status": "approved",
  "published_at": "2026-03-01T10:00:00Z"
}
```

#### WorkInstructionStep
```json
{
  "id": "wis_123",
  "work_instruction_id": "wi_123",
  "sequence": 1,
  "title": "Lock out machine",
  "content_type": "rich_text",
  "content": "Follow lockout-tagout procedure.",
  "requires_acknowledgement": true,
  "requires_photo": false,
  "requires_measurement": false,
  "safety_critical": true
}
```

#### Document
```json
{
  "id": "doc_123",
  "site_id": "site_123",
  "type": "sop",
  "title": "Sanitation SOP",
  "version": "4.2",
  "status": "active",
  "storage_uri": "s3://tenant/site/doc.pdf",
  "access_scope": "site",
  "retention_policy": "default_7y"
}
```

### Equipment and Maintenance
#### Equipment
```json
{
  "id": "eq_123",
  "site_id": "site_123",
  "asset_tag": "FILL-001",
  "name": "Filler Line 1",
  "area": "Packaging",
  "status": "running",
  "health_state": "warning",
  "last_heartbeat_at": "2026-03-14T08:00:00Z"
}
```

#### EquipmentEvent
```json
{
  "id": "eveq_123",
  "equipment_id": "eq_123",
  "event_type": "operator_abnormality",
  "severity": "medium",
  "source": "manual",
  "message": "Vibration observed on feeder motor",
  "occurred_at": "2026-03-14T08:05:00Z",
  "task_id": "task_123"
}
```

### Safety and Quality
#### SafetyIncident
```json
{
  "id": "si_123",
  "site_id": "site_123",
  "reported_by": "usr_123",
  "incident_type": "near_miss",
  "severity": "high",
  "status": "open",
  "equipment_id": "eq_123",
  "shift_id": "shift_123",
  "description": "Oil spill near conveyor",
  "reported_at": "2026-03-14T08:10:00Z"
}
```

#### QualityCheck
```json
{
  "id": "qc_123",
  "site_id": "site_123",
  "task_id": "task_123",
  "checklist_template_id": "qct_123",
  "result": "fail",
  "status": "submitted",
  "corrective_action_required": true,
  "submitted_at": "2026-03-14T08:15:00Z"
}
```

### Communication and Notifications
#### CommunicationThread
```json
{
  "id": "thr_123",
  "site_id": "site_123",
  "context_type": "task",
  "context_id": "task_123",
  "channel_type": "shift",
  "created_by": "usr_123"
}
```

#### Notification
```json
{
  "id": "ntf_123",
  "organization_id": "org_123",
  "site_id": "site_123",
  "type": "safety_incident_created",
  "severity": "high",
  "delivery_channels": ["push", "in_app"],
  "recipient_ids": ["usr_456"],
  "status": "queued",
  "created_at": "2026-03-14T08:10:10Z"
}
```

### Audit and Analytics
#### AuditEvent
```json
{
  "id": "aud_123",
  "organization_id": "org_123",
  "site_id": "site_123",
  "actor_id": "usr_123",
  "entity_type": "task",
  "entity_id": "task_123",
  "action": "complete",
  "metadata": {
    "ip": "10.0.0.5",
    "device_id": "dev_123"
  },
  "occurred_at": "2026-03-14T08:20:00Z"
}
```

#### KPIAggregate
```json
{
  "id": "kpi_123",
  "site_id": "site_123",
  "metric_date": "2026-03-14",
  "task_completion_rate": 0.94,
  "safety_incident_count": 1,
  "quality_fail_rate": 0.03,
  "equipment_downtime_minutes": 42,
  "daily_active_users": 97
}
```

## Entity Rules
- Every domain entity must be tenant-scoped by `organization_id` directly or through `site_id`.
- Site-bound operational records must not be reassigned across organizations.
- Published work instructions are immutable; edits create a new version.
- Deleting operational records is disallowed at the application level; use soft delete or archived status.
- User-visible timestamps must honor site timezone, while storage remains UTC.

## API Design Standards
- Protocol: HTTPS REST for CRUD and command endpoints.
- Eventing: webhooks and internal event bus for notifications, integrations, and async workflows.
- Real-time updates: WebSocket or server-sent events for supervisor dashboards and messaging.
- Serialization: JSON UTF-8.
- Authentication: OAuth 2.1 / OIDC with JWT access tokens.
- Versioning: `/v1/...` path versioning.

## Primary API Contract Groups
### Authentication
- `POST /v1/auth/login`
- `POST /v1/auth/refresh`
- `POST /v1/auth/logout`
- `GET /v1/auth/me`

### Users and Roles
- `GET /v1/users`
- `POST /v1/users`
- `PATCH /v1/users/{id}`
- `GET /v1/roles`
- `POST /v1/users/{id}/role-assignments`

### Work Execution
- `GET /v1/tasks`
- `POST /v1/tasks`
- `GET /v1/tasks/{id}`
- `POST /v1/tasks/{id}/start`
- `POST /v1/tasks/{id}/complete`
- `POST /v1/tasks/{id}/exceptions`
- `POST /v1/tasks/{id}/reassign`

### Work Instructions
- `GET /v1/work-instructions`
- `POST /v1/work-instructions`
- `POST /v1/work-instructions/{id}/submit-for-approval`
- `POST /v1/work-instructions/{id}/approve`
- `POST /v1/work-instructions/{id}/publish`

### Equipment and Incidents
- `GET /v1/equipment`
- `GET /v1/equipment/{id}`
- `POST /v1/equipment/{id}/events`
- `POST /v1/safety/incidents`
- `POST /v1/quality/checks`

### Communication and Notifications
- `GET /v1/threads`
- `POST /v1/threads`
- `POST /v1/threads/{id}/messages`
- `GET /v1/notifications`
- `POST /v1/notification-rules`

### Analytics and Audit
- `GET /v1/analytics/kpis`
- `GET /v1/analytics/dashboards/operations`
- `GET /v1/audit/events`
- `POST /v1/exports`

## Representative Request and Response
### Complete Task
`POST /v1/tasks/{id}/complete`

Request:
```json
{
  "completed_at": "2026-03-14T08:20:00Z",
  "result": "pass",
  "notes": "No abnormalities found",
  "evidence": [
    {
      "type": "photo",
      "uri": "s3://tenant/evidence/photo1.jpg"
    }
  ],
  "signature": {
    "signed_by": "usr_123"
  }
}
```

Response:
```json
{
  "task_id": "task_123",
  "status": "completed",
  "completed_at": "2026-03-14T08:20:00Z",
  "next_actions": []
}
```

## Permission Model
### Operators
- Read assigned tasks, published instructions, relevant documents, and personal notifications.
- Create task exceptions, safety incidents, equipment observations, and thread messages.
- Cannot publish instructions, modify roles, or alter audit history.

### Supervisors
- All operator permissions.
- Create and assign tasks.
- Approve handovers and resolve most operational escalations.
- View site dashboards and team activity.

### EHS and Quality Roles
- Manage incident classification, corrective actions, and closure workflows within their domain.
- Access compliance evidence and export reports.

### Site Admins
- Manage users, devices, site settings, templates, and document visibility.
- Configure notification rules and site-level integrations.

### Org Admins
- Manage tenant settings, multi-site governance, SSO, retention policies, and enterprise integrations.

## Workflow and Business Logic
### Task Lifecycle
- Valid states: `draft -> assigned -> in_progress -> blocked -> completed | canceled`.
- A task requiring verification cannot transition to `completed` until required evidence is attached.
- Reassignment requires actor permission and is written to the audit log.
- Overdue tasks trigger reminder notifications and optional escalation after a configurable threshold.

### Work Instruction Lifecycle
- Valid states: `draft -> in_review -> approved -> published -> superseded -> archived`.
- Only `supervisor`, `site_admin`, or `org_admin` may approve or publish, subject to policy.
- A published version is referenced by active tasks until superseded.
- Safety-critical instruction updates require dual approval if enabled by tenant policy.

### Shift Handover
- Handover cannot close while high-severity open incidents remain unacknowledged.
- The incoming lead must acknowledge handover before the shift status becomes `accepted`.
- Unfinished tasks can be transferred to the next shift while preserving execution history.

### Safety Incident Escalation
- Severity rules determine mandatory recipients and SLA timers.
- High-severity incidents notify supervisor and EHS immediately.
- Incident closure requires corrective action evidence when classification requires it.

### Quality Failure Handling
- Failed critical checks may automatically create a corrective action task.
- Product-release decisions can be restricted to quality-authorized roles.
- A failed check linked to a task may block task completion if configured.

## Offline and Sync Rules
- Mobile clients must support offline viewing of assigned tasks, published instructions, recent documents, and draft submissions.
- Local writes use client-generated UUIDs and sync through an idempotent upsert protocol.
- Conflict resolution policy:
  - Execution records are append-only when possible.
  - Latest approved version wins for mutable metadata.
  - Conflicts on the same draft object surface to the user for manual resolution.
- Audit events generated offline must preserve original device timestamp and sync timestamp.

## Performance and Scalability Requirements
- API p95 response time under 400 ms for standard reads at nominal load.
- Task list and dashboard initial load under 2 seconds on plant Wi-Fi for 95% of sessions.
- Notification fan-out initiation within 5 seconds for critical incidents.
- Support at least:
  - 100 organizations
  - 250 sites
  - 50,000 registered users
  - 10,000 concurrent mobile sessions
  - 5 million audit events per day
- Data architecture must support partitioning by organization and time for high-volume audit and telemetry tables.

## Reliability Requirements
- Platform availability target: 99.9% for MVP, 99.95% for enterprise tier.
- No single point of failure in production services.
- RPO: 15 minutes.
- RTO: 4 hours for MVP, 2 hours for enterprise tier.
- Background jobs must be retryable and idempotent.

## Security Requirements
- SSO via SAML 2.0 or OIDC for enterprise customers.
- MFA required for administrative roles and configurable for all users.
- RBAC enforced on every API request and document access.
- Encryption in transit with TLS 1.2+ and encryption at rest for databases and object storage.
- Signed URLs or equivalent controls for evidence and document downloads.
- Device session revocation and remote logout support.
- Comprehensive audit trail for authentication, authorization, admin changes, and regulated workflows.

## Compliance Requirements
- Configurable record retention policies for safety, quality, training, and audit data.
- Audit exports suitable for OSHA-, ISO-, GMP-, and customer-specific process evidence needs.
- Electronic acknowledgement and signature support where procedural evidence is required.
- Data residency and dedicated environment options should be available for regulated customers if needed.

## Observability and Operations
- Structured application logs with correlation IDs.
- Metrics for API latency, queue depth, push notification success, sync failure rate, and mobile crash rate.
- Distributed tracing across API, job workers, and notification services.
- Alerting on SLO breaches, job backlogs, auth anomalies, and integration failures.
- Daily encrypted backups and quarterly restore validation.
- Runbooks required for auth outage, notification failure, sync backlog, and regional service degradation.

## Integration Requirements
- Identity providers: Okta, Azure AD, Google Workspace via standards-based SSO.
- Business systems: ERP, MES, CMMS, HRIS via REST, flat-file import, or webhook adapters.
- Shop-floor systems: optional ingestion from PLC/IoT gateways through a normalized equipment-event API.
- Device support: rugged Android devices first, iOS optional, shared-device session controls required.

## Data Governance
- PII collection must be minimized to operational needs.
- Access to incident and workforce data must be scoped by site and role.
- Analytics exports must support masking or exclusion of personal identifiers.
- Tenant-specific configuration changes must be versioned and auditable.

## Testing and Quality Gates
- Unit tests for domain rules and permissions.
- Contract tests for public API endpoints and webhooks.
- End-to-end tests for task execution, incident escalation, and offline sync.
- Load tests for notification spikes and shift-start concurrency.
- Mobile field validation on low-connectivity networks and shared devices.

## Assumptions
- The MVP targets single-site deployment but preserves data boundaries needed for later multi-site expansion.
- Equipment status can begin with manual and simple integration-driven updates before full IoT streaming support.
- Advanced AI features remain out of MVP scope, but event and analytics schemas should be extensible to support them later.
