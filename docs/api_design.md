# SmartLine API Design Notes

## API Style
- Base path: `/api/v1`
- JSON over HTTPS
- JWT bearer auth for user-facing clients
- Resource-oriented URLs with command sub-routes only for state transitions

## Versioning
- Use path versioning for public contracts: `/api/v1`
- Introduce `/api/v2` only when breaking response or behavior changes are unavoidable
- Add deprecation headers before removing old behavior

## Error Format
```json
{
  "code": "validation_error",
  "message": "One or more fields are invalid.",
  "details": {
    "field": "priority"
  }
}
```

## Real-Time Strategy
- WebSockets for live dashboard updates, alerts, and message streams
- Webhooks for outbound integrations such as ERP, CMMS, and identity workflows
- Event envelope should include `event_id`, `event_type`, `tenant_id`, `site_id`, and `occurred_at`

## Pagination and Filtering
- Cursor pagination for high-volume event feeds
- Offset pagination acceptable for small admin lists
- Standard query parameters:
  - `limit`
  - `cursor`
  - `sort`
  - `site_id`
  - `status`
  - `severity`
  - `updated_after`

## Endpoint Summary
### Identity
- `GET /api/v1/auth/me`

### Workforce
- `GET /api/v1/users`
- `POST /api/v1/users`
- `PATCH /api/v1/users/{id}`
- `POST /api/v1/users/{id}/role-assignments`

### Work Execution
- `GET /api/v1/tasks`
- `POST /api/v1/tasks`
- `POST /api/v1/tasks/{id}/start`
- `POST /api/v1/tasks/{id}/complete`
- `POST /api/v1/tasks/{id}/exceptions`

### SOPs and Knowledge
- `GET /api/v1/work-instructions`
- `POST /api/v1/work-instructions`
- `POST /api/v1/work-instructions/{id}/publish`
- `GET /api/v1/documents`

### Safety and Equipment
- `GET /api/v1/safety/incidents`
- `POST /api/v1/safety/incidents`
- `GET /api/v1/equipment`
- `POST /api/v1/equipment/{id}/events`

### Command Center
- `GET /api/v1/dashboard/overview`
- `GET /api/v1/analytics/kpis`
- `GET /api/v1/audit/events`

## Example Payload
### Create Safety Incident
Request:
```json
{
  "site_id": "site_packaging_1",
  "incident_type": "spill",
  "severity": "high",
  "equipment_id": "eq_fill_1",
  "description": "Oil spill observed near conveyor discharge."
}
```

Response:
```json
{
  "id": "inc_1042",
  "status": "open",
  "severity": "high",
  "reported_at": "2026-03-14T05:50:00.000Z"
}
```

## OpenAPI
The detailed contract baseline is maintained in [openapi.yaml](/home/bacancy/AIMAHAKURUKSHTRA/openapi.yaml).

