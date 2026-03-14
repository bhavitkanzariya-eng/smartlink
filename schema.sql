CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_status AS ENUM ('active', 'inactive', 'invited');
CREATE TYPE role_code AS ENUM (
  'operator',
  'technician',
  'quality_inspector',
  'ehs_manager',
  'supervisor',
  'plant_manager',
  'site_admin',
  'org_admin',
  'integration_service'
);
CREATE TYPE task_status AS ENUM ('draft', 'assigned', 'in_progress', 'blocked', 'completed', 'canceled');
CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE verification_mode AS ENUM ('none', 'signature', 'photo', 'photo_or_signature');
CREATE TYPE execution_status AS ENUM ('not_started', 'in_progress', 'completed');
CREATE TYPE execution_result AS ENUM ('pending', 'pass', 'fail');
CREATE TYPE work_instruction_status AS ENUM ('draft', 'in_review', 'approved', 'published', 'superseded', 'archived');
CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE equipment_status AS ENUM ('running', 'idle', 'down', 'maintenance');
CREATE TYPE health_state AS ENUM ('healthy', 'warning', 'critical');
CREATE TYPE severity_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE incident_status AS ENUM ('open', 'under_review', 'corrective_action', 'closed');
CREATE TYPE incident_type AS ENUM ('near_miss', 'injury', 'spill', 'unsafe_condition', 'quality_hold');
CREATE TYPE thread_context_type AS ENUM ('shift', 'task', 'equipment', 'incident');
CREATE TYPE thread_channel_type AS ENUM ('shift', 'task', 'equipment', 'incident', 'direct');
CREATE TYPE notification_status AS ENUM ('queued', 'delivered', 'failed', 'read');
CREATE TYPE delivery_channel AS ENUM ('push', 'in_app');

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  plan TEXT NOT NULL DEFAULT 'standard',
  timezone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  timezone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  address_line1 TEXT,
  city TEXT,
  region TEXT,
  postal_code TEXT,
  country TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  employee_id TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  auth_provider TEXT NOT NULL DEFAULT 'local',
  status user_status NOT NULL DEFAULT 'invited',
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, employee_id),
  UNIQUE (organization_id, email)
);

CREATE TABLE auth_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_sites (
  user_id UUID NOT NULL REFERENCES users(id),
  site_id UUID NOT NULL REFERENCES sites(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, site_id)
);

CREATE TABLE user_saved_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  scope TEXT NOT NULL,
  name TEXT NOT NULL,
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, scope, name)
);

CREATE TABLE role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  site_id UUID NOT NULL REFERENCES sites(id),
  role role_code NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  name TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  handover_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE equipment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  asset_tag TEXT NOT NULL,
  name TEXT NOT NULL,
  area TEXT,
  status equipment_status NOT NULL DEFAULT 'idle',
  health_state health_state NOT NULL DEFAULT 'healthy',
  last_heartbeat_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (site_id, asset_tag)
);

CREATE TABLE work_instructions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status work_instruction_status NOT NULL DEFAULT 'draft',
  approval_status approval_status NOT NULL DEFAULT 'pending',
  estimated_duration_minutes INTEGER,
  published_at TIMESTAMPTZ,
  supersedes_instruction_id UUID REFERENCES work_instructions(id),
  created_by UUID REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (site_id, title, version)
);

CREATE TABLE work_instruction_equipment (
  work_instruction_id UUID NOT NULL REFERENCES work_instructions(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES equipment(id),
  PRIMARY KEY (work_instruction_id, equipment_id)
);

CREATE TABLE work_instruction_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_instruction_id UUID NOT NULL REFERENCES work_instructions(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  title TEXT NOT NULL,
  content_type TEXT NOT NULL,
  content TEXT NOT NULL,
  requires_acknowledgement BOOLEAN NOT NULL DEFAULT FALSE,
  requires_photo BOOLEAN NOT NULL DEFAULT FALSE,
  requires_measurement BOOLEAN NOT NULL DEFAULT FALSE,
  safety_critical BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (work_instruction_id, sequence)
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  storage_uri TEXT NOT NULL,
  access_scope TEXT NOT NULL DEFAULT 'site',
  retention_policy TEXT NOT NULL DEFAULT 'default_7y',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  shift_id UUID REFERENCES shifts(id),
  assignee_id UUID REFERENCES users(id),
  equipment_id UUID REFERENCES equipment(id),
  work_instruction_id UUID REFERENCES work_instructions(id),
  type TEXT NOT NULL DEFAULT 'standard_work',
  title TEXT NOT NULL,
  description TEXT,
  priority task_priority NOT NULL DEFAULT 'medium',
  status task_status NOT NULL DEFAULT 'assigned',
  due_at TIMESTAMPTZ,
  verification_mode verification_mode NOT NULL DEFAULT 'none',
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE task_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  status execution_status NOT NULL DEFAULT 'not_started',
  result execution_result NOT NULL DEFAULT 'pending',
  notes TEXT,
  exception_count INTEGER NOT NULL DEFAULT 0,
  signature_user_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (task_id)
);

CREATE TABLE evidence_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  owner_type TEXT NOT NULL,
  owner_id UUID NOT NULL,
  evidence_type TEXT NOT NULL,
  storage_uri TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE task_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  severity severity_level NOT NULL DEFAULT 'medium',
  reason TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE safety_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  reported_by UUID NOT NULL REFERENCES users(id),
  shift_id UUID REFERENCES shifts(id),
  equipment_id UUID REFERENCES equipment(id),
  incident_type incident_type NOT NULL,
  severity severity_level NOT NULL,
  status incident_status NOT NULL DEFAULT 'open',
  description TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE incident_corrective_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES safety_incidents(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE quality_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  task_id UUID REFERENCES tasks(id),
  equipment_id UUID REFERENCES equipment(id),
  checklist_template_id UUID,
  result execution_result NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted',
  corrective_action_required BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_by UUID REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE equipment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id),
  event_type TEXT NOT NULL,
  severity severity_level NOT NULL DEFAULT 'medium',
  source TEXT NOT NULL DEFAULT 'manual',
  message TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE communication_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  context_type thread_context_type,
  context_id UUID,
  channel_type thread_channel_type NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE thread_participants (
  thread_id UUID NOT NULL REFERENCES communication_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (thread_id, user_id)
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES communication_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  site_id UUID REFERENCES sites(id),
  recipient_id UUID NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  severity severity_level NOT NULL DEFAULT 'low',
  status notification_status NOT NULL DEFAULT 'queued',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ
);

CREATE TABLE notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  channel delivery_channel NOT NULL,
  status notification_status NOT NULL DEFAULT 'queued',
  provider_message_id TEXT,
  error_message TEXT,
  attempted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  site_id UUID REFERENCES sites(id),
  actor_id UUID REFERENCES users(id),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE kpi_aggregates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  metric_date DATE NOT NULL,
  task_completion_rate NUMERIC(5,4),
  safety_incident_count INTEGER NOT NULL DEFAULT 0,
  quality_fail_rate NUMERIC(5,4),
  equipment_downtime_minutes INTEGER NOT NULL DEFAULT 0,
  daily_active_users INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (site_id, metric_date)
);

CREATE INDEX idx_sites_organization_id ON sites (organization_id);
CREATE INDEX idx_users_organization_id ON users (organization_id);
CREATE INDEX idx_user_sites_site_id ON user_sites (site_id);
CREATE INDEX idx_role_assignments_user_site ON role_assignments (user_id, site_id);
CREATE INDEX idx_shifts_site_id_starts_at ON shifts (site_id, starts_at);
CREATE INDEX idx_equipment_site_id_status ON equipment (site_id, status);
CREATE INDEX idx_work_instructions_site_status ON work_instructions (site_id, status);
CREATE INDEX idx_documents_site_status ON documents (site_id, status);
CREATE INDEX idx_tasks_site_shift_status ON tasks (site_id, shift_id, status);
CREATE INDEX idx_tasks_assignee_status ON tasks (assignee_id, status);
CREATE INDEX idx_task_exceptions_task_id ON task_exceptions (task_id);
CREATE INDEX idx_safety_incidents_site_reported_at ON safety_incidents (site_id, reported_at DESC);
CREATE INDEX idx_safety_incidents_status_severity ON safety_incidents (status, severity);
CREATE INDEX idx_quality_checks_site_submitted_at ON quality_checks (site_id, submitted_at DESC);
CREATE INDEX idx_equipment_events_equipment_occurred_at ON equipment_events (equipment_id, occurred_at DESC);
CREATE INDEX idx_threads_site_context ON communication_threads (site_id, context_type, context_id);
CREATE INDEX idx_messages_thread_created_at ON messages (thread_id, created_at DESC);
CREATE INDEX idx_notifications_recipient_status ON notifications (recipient_id, status, created_at DESC);
CREATE INDEX idx_audit_events_site_occurred_at ON audit_events (site_id, occurred_at DESC);
CREATE INDEX idx_audit_events_entity ON audit_events (entity_type, entity_id, occurred_at DESC);

CREATE TRIGGER organizations_set_updated_at
BEFORE UPDATE ON organizations
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER sites_set_updated_at
BEFORE UPDATE ON sites
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER shifts_set_updated_at
BEFORE UPDATE ON shifts
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER equipment_set_updated_at
BEFORE UPDATE ON equipment
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER work_instructions_set_updated_at
BEFORE UPDATE ON work_instructions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER documents_set_updated_at
BEFORE UPDATE ON documents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER tasks_set_updated_at
BEFORE UPDATE ON tasks
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER task_executions_set_updated_at
BEFORE UPDATE ON task_executions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER safety_incidents_set_updated_at
BEFORE UPDATE ON safety_incidents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER incident_corrective_actions_set_updated_at
BEFORE UPDATE ON incident_corrective_actions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE organizations IS 'Tenant root records for manufacturing customers.';
COMMENT ON TABLE tasks IS 'Operational work assigned by shift, user, equipment, or standard work.';
COMMENT ON TABLE task_executions IS 'Current execution state for a task, stored separately from the task definition.';
COMMENT ON TABLE audit_events IS 'Immutable operational and administrative event history.';
