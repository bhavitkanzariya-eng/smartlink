# SmartLine Data Model

## Model Goals
- Support multi-tenant manufacturing organizations with site-level operational isolation.
- Support real-time frontline workflows and historical analytics.
- Preserve compliance evidence and auditability.
- Scale from one site to enterprise multi-site operations.

## Core Entities
### Organizations
Critical attributes:
- `id`, `name`, `status`, `plan`, `timezone`

Relationships:
- One organization has many sites, users, notifications, audit events, and configuration policies.

Analytics enabled:
- Active sites by organization
- Adoption and utilization by customer

### Sites
Critical attributes:
- `id`, `organization_id`, `name`, `code`, `timezone`, `status`, `address`

Relationships:
- One site has many lines, shifts, users, equipment, tasks, documents, incidents, and KPI aggregates.

Analytics enabled:
- Site-level throughput, incident rate, task completion rate, downtime, DAU

### Production Lines
Critical attributes:
- `id`, `site_id`, `name`, `code`, `line_type`, `status`

Relationships:
- One line has many equipment assets, shifts, tasks, quality checks, and downtime events.

Analytics enabled:
- Downtime by line
- Changeover duration by line

### Equipment
Critical attributes:
- `id`, `site_id`, `line_id`, `asset_tag`, `name`, `status`, `health_state`, `last_heartbeat_at`

Relationships:
- One equipment asset has many events, work instructions, maintenance observations, incidents, and sensor streams.

Analytics enabled:
- MTBF and downtime trend
- Most frequently failing assets

### Users
Critical attributes:
- `id`, `organization_id`, `employee_id`, `name`, `email`, `status`, `preferred_language`

Relationships:
- Many-to-many with sites
- One-to-many with tasks, incidents, messages, approvals, and audit events
- One-to-many with role assignments

Analytics enabled:
- Daily active users by role
- Training completion by team

### Role Assignments
Critical attributes:
- `id`, `user_id`, `site_id`, `role`, `effective_from`, `effective_to`

Relationships:
- Links users and sites to permission scope.

Analytics enabled:
- Role coverage by site
- Supervisor span of control

### Shifts and Schedules
Critical attributes:
- `id`, `site_id`, `line_id`, `name`, `starts_at`, `ends_at`, `status`, `handover_status`

Relationships:
- One shift has many tasks, handover notes, incidents, and attendance entries.

Analytics enabled:
- Overtime risk
- Handover delays

### Work Instructions and SOPs
Critical attributes:
- `id`, `site_id`, `title`, `category`, `version`, `status`, `approval_status`, `published_at`

Relationships:
- One instruction has many steps
- Many-to-many with equipment
- One-to-many with tasks that reference a published version

Analytics enabled:
- SOP usage frequency
- SOP versions correlated with fewer defects

### Tasks and Workflows
Critical attributes:
- `id`, `site_id`, `shift_id`, `line_id`, `assignee_id`, `equipment_id`, `work_instruction_id`, `priority`, `status`, `due_at`

Relationships:
- One task has one current execution record, many exceptions, many evidence items, and optional links to incidents or quality checks.

Analytics enabled:
- Cycle time
- Overdue rate
- Blocker rate by task type

### Inventory and Assets
Critical attributes:
- `id`, `site_id`, `sku`, `name`, `quantity_on_hand`, `reorder_threshold`, `location_code`

Relationships:
- May be linked to tasks, replenishment alerts, and production line usage patterns.

Analytics enabled:
- Stockout frequency
- Material usage per line

### Safety Incidents and Near Misses
Critical attributes:
- `id`, `site_id`, `reported_by`, `shift_id`, `equipment_id`, `severity`, `incident_type`, `status`, `reported_at`

Relationships:
- One incident has many corrective actions, messages, notifications, evidence items, and audit events.

Analytics enabled:
- Incident rate by line and shift
- Mean time to close

### Quality Checklists and Defects
Critical attributes:
- `id`, `site_id`, `task_id`, `equipment_id`, `result`, `status`, `corrective_action_required`, `submitted_at`

Relationships:
- Links to tasks, lines, products, equipment, and corrective actions.

Analytics enabled:
- Fail rate by line and SKU
- Time from defect detection to containment

### Communications and Alerts
Critical attributes:
- Threads: `id`, `site_id`, `context_type`, `context_id`, `channel_type`
- Messages: `id`, `thread_id`, `sender_id`, `body`, `created_at`
- Notifications: `id`, `recipient_id`, `type`, `severity`, `status`

Relationships:
- Alerts and threads can reference tasks, incidents, equipment, and shifts.

Analytics enabled:
- Response time to blocker alerts
- Message activity during incidents

### Sensor Data and IoT Events
Critical attributes:
- `id`, `equipment_id`, `metric_name`, `value`, `unit`, `sampled_at`
- Event stream: `id`, `equipment_id`, `event_type`, `severity`, `source`, `occurred_at`

Relationships:
- Linked to equipment and optionally to incidents, downtime, or predictive models.

Analytics enabled:
- Drift detection
- Sensor threshold excursions prior to failures

### Audit Events
Critical attributes:
- `id`, `organization_id`, `site_id`, `actor_id`, `entity_type`, `entity_id`, `action`, `metadata`, `occurred_at`

Relationships:
- References any regulated or traceable business entity.

Analytics enabled:
- Change history
- Compliance evidence trails

## ERD
```mermaid
erDiagram
  ORGANIZATIONS ||--o{ SITES : contains
  ORGANIZATIONS ||--o{ USERS : owns
  SITES ||--o{ PRODUCTION_LINES : contains
  SITES ||--o{ EQUIPMENT : contains
  SITES ||--o{ SHIFTS : schedules
  SITES ||--o{ TASKS : tracks
  SITES ||--o{ WORK_INSTRUCTIONS : publishes
  SITES ||--o{ DOCUMENTS : stores
  SITES ||--o{ SAFETY_INCIDENTS : records
  SITES ||--o{ QUALITY_CHECKS : records
  SITES ||--o{ KPI_AGGREGATES : summarizes
  USERS ||--o{ ROLE_ASSIGNMENTS : has
  USERS ||--o{ TASKS : assigned
  USERS ||--o{ SAFETY_INCIDENTS : reports
  USERS ||--o{ MESSAGES : sends
  PRODUCTION_LINES ||--o{ EQUIPMENT : groups
  PRODUCTION_LINES ||--o{ TASKS : serves
  SHIFTS ||--o{ TASKS : contains
  EQUIPMENT ||--o{ EQUIPMENT_EVENTS : emits
  EQUIPMENT ||--o{ SENSOR_READINGS : streams
  WORK_INSTRUCTIONS ||--o{ WORK_INSTRUCTION_STEPS : defines
  WORK_INSTRUCTIONS ||--o{ TASKS : guides
  TASKS ||--|| TASK_EXECUTIONS : has
  TASKS ||--o{ TASK_EXCEPTIONS : logs
  TASKS ||--o{ EVIDENCE_ITEMS : attaches
  SAFETY_INCIDENTS ||--o{ INCIDENT_CORRECTIVE_ACTIONS : requires
  COMMUNICATION_THREADS ||--o{ MESSAGES : contains
```

## Performance and Scalability Notes
- Partition high-volume tables such as `audit_events`, `sensor_readings`, and `equipment_events` by tenant and time.
- Add materialized read models for supervisor dashboards and KPI views.
- Use async aggregation pipelines for cross-site trend reporting.
- Store files and image evidence in object storage, not relational blobs.

## Security Notes
- All operational records must be tenant-scoped.
- Site-scoped RBAC is mandatory for reads and writes.
- PII exposure should be minimized in analytics and exports.
- Evidence and document access should use short-lived signed URLs.

## Example Queries
### Overdue high-priority tasks by line
```sql
SELECT t.id, t.title, l.name AS line_name, u.first_name, u.last_name, t.due_at
FROM tasks t
JOIN production_lines l ON l.id = t.line_id
LEFT JOIN users u ON u.id = t.assignee_id
WHERE t.site_id = $1
  AND t.priority IN ('high', 'critical')
  AND t.status NOT IN ('completed', 'canceled')
  AND t.due_at < NOW()
ORDER BY t.due_at ASC;
```

### Incident closure time by severity
```sql
SELECT severity,
       AVG(EXTRACT(EPOCH FROM (closed_at - reported_at)) / 3600.0) AS avg_hours_to_close
FROM safety_incidents
WHERE site_id = $1
  AND closed_at IS NOT NULL
GROUP BY severity
ORDER BY severity;
```

### Equipment with the most abnormality reports in the last 7 days
```sql
SELECT e.asset_tag, e.name, COUNT(*) AS abnormality_count
FROM equipment_events ev
JOIN equipment e ON e.id = ev.equipment_id
WHERE ev.occurred_at >= NOW() - INTERVAL '7 days'
  AND ev.severity IN ('high', 'critical')
GROUP BY e.asset_tag, e.name
ORDER BY abnormality_count DESC
LIMIT 10;
```

## Sample SQL Operations
### Insert a new task
```sql
INSERT INTO tasks (
  site_id,
  shift_id,
  assignee_id,
  equipment_id,
  work_instruction_id,
  title,
  priority,
  status,
  due_at
)
VALUES ($1, $2, $3, $4, $5, $6, 'high', 'assigned', $7)
RETURNING id;
```

### Complete a task
```sql
UPDATE tasks
SET status = 'completed',
    updated_at = NOW()
WHERE id = $1;

UPDATE task_executions
SET status = 'completed',
    result = 'pass',
    completed_at = NOW(),
    updated_at = NOW()
WHERE task_id = $1;
```

