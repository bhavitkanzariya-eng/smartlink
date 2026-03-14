CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  site_name TEXT NOT NULL,
  timezone TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS production_lines (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shifts (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id),
  name TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL,
  line TEXT NOT NULL,
  shift TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS user_saved_views (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  name TEXT NOT NULL,
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_user_saved_views_user_scope
  ON user_saved_views (user_id, scope);

CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  asset_tag TEXT NOT NULL,
  name TEXT NOT NULL,
  line TEXT NOT NULL,
  line_id TEXT NOT NULL REFERENCES production_lines(id),
  status TEXT NOT NULL,
  health_state TEXT NOT NULL,
  last_updated TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS work_instructions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  version INTEGER NOT NULL,
  category TEXT NOT NULL,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  estimated_minutes INTEGER NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  reference_type TEXT NOT NULL,
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  line_id TEXT REFERENCES production_lines(id),
  updated_at TIMESTAMPTZ NOT NULL,
  url TEXT
);

CREATE TABLE IF NOT EXISTS quality_checklists (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  template TEXT NOT NULL,
  line_id TEXT NOT NULL REFERENCES production_lines(id),
  shift_id TEXT NOT NULL REFERENCES shifts(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  overall_result TEXT NOT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS communications (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  line_id TEXT REFERENCES production_lines(id),
  shift_id TEXT REFERENCES shifts(id),
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  posted_by TEXT NOT NULL REFERENCES users(id),
  posted_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  assignee_id TEXT NOT NULL REFERENCES users(id),
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  line_id TEXT NOT NULL REFERENCES production_lines(id),
  shift_id TEXT NOT NULL REFERENCES shifts(id),
  work_instruction_id TEXT NOT NULL REFERENCES work_instructions(id),
  due_at TIMESTAMPTZ NOT NULL,
  estimated_minutes INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS safety_incidents (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  status TEXT NOT NULL,
  line TEXT NOT NULL,
  line_id TEXT NOT NULL REFERENCES production_lines(id),
  reported_by TEXT NOT NULL REFERENCES users(id),
  description TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS incident_corrective_actions (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES safety_incidents(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  verification_status TEXT NOT NULL DEFAULT 'pending',
  completed_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id)
);

INSERT INTO organizations (id, name, site_name, timezone)
VALUES ('org_smartline_demo', 'SmartLine Demo Manufacturing', 'Plant 1 - Houston', 'America/Chicago')
ON CONFLICT (id) DO NOTHING;

INSERT INTO sites (id, name, code, status)
VALUES ('site_packaging_1', 'Plant 1 - Houston', 'HOU-P1', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO production_lines (id, site_id, name, status)
VALUES
  ('line_pack_1', 'site_packaging_1', 'Packaging Line 1', 'running'),
  ('line_pack_2', 'site_packaging_1', 'Packaging Line 2', 'down'),
  ('line_util_1', 'site_packaging_1', 'Utilities', 'maintenance')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shifts (id, site_id, name, starts_at, ends_at, status)
VALUES (
  'shift_day_20260314',
  'site_packaging_1',
  'Day Shift',
  '2026-03-14T06:00:00.000Z',
  '2026-03-14T14:00:00.000Z',
  'in_progress'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, first_name, last_name, role, line, shift, status)
VALUES
  ('usr_ava', 'Ava', 'Patel', 'operator', 'Packaging Line 1', 'Day Shift', 'active'),
  ('usr_jonah', 'Jonah', 'Reed', 'supervisor', 'Packaging', 'Day Shift', 'active'),
  ('usr_mei', 'Mei', 'Santos', 'ehs_manager', 'Site', 'Day Shift', 'active'),
  ('usr_luca', 'Luca', 'Morris', 'quality_inspector', 'Packaging Line 2', 'Day Shift', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth_accounts (user_id, email, password_hash, created_at, updated_at)
VALUES
  (
    'usr_ava',
    'ava.patel@smartline.demo',
    'scrypt$2-BBFTlgRSup4AeRPiTKgg$gu1r2jJNLI-43Mlwu1v-eLDU1QrrMXU8kU0FA9psaRdqq7XN4NhLflmFwG_U-I-aHj2vNlS463wzAaF7hEGqsQ',
    '2026-03-14T06:00:00.000Z',
    '2026-03-14T06:00:00.000Z'
  ),
  (
    'usr_jonah',
    'jonah.reed@smartline.demo',
    'scrypt$GCpbBAt5SGdoQVxYF9_vOg$07SDihkBbH1J5djL4OelAPSRgjhobUXwlyXndF1MU6Wd_3qPI9q4z1zbv8GIPc0di-IjNGno8kB9O6_Hs0GN6Q',
    '2026-03-14T06:00:00.000Z',
    '2026-03-14T06:00:00.000Z'
  ),
  (
    'usr_mei',
    'mei.santos@smartline.demo',
    'scrypt$-EEPSND5bCLUPqZTT_Jkvw$QZbBPV77z4h50zzwUvaOWdicZfMz-9Y4qP_x5k-Kr2uCxJ3B9zC_u_nvvnuUP0z7iUDvdp5hIgxRIxBJsVgOvA',
    '2026-03-14T06:00:00.000Z',
    '2026-03-14T06:00:00.000Z'
  ),
  (
    'usr_luca',
    'luca.morris@smartline.demo',
    'scrypt$m-B6_BOUIyeR5omuT4BmBw$CsddyErY_5ZEPRyw9hd4Y4Tmzvmxx6mxyonCAspr-VsGoO4bMm0g8IuS3roxIzQ2907Z5sYHuMLiN64GtrZpIg',
    '2026-03-14T06:00:00.000Z',
    '2026-03-14T06:00:00.000Z'
  )
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO user_saved_views (id, user_id, scope, name, filters_json, created_at, updated_at)
VALUES
  (
    'view_tasks_supervisor_blockers',
    'usr_jonah',
    'tasks',
    'Supervisor Blockers',
    '{"status":"blocked","lineId":"all","assigneeId":"all","query":""}'::jsonb,
    '2026-03-14T06:45:00.000Z',
    '2026-03-14T06:45:00.000Z'
  ),
  (
    'view_incidents_ehs_high',
    'usr_mei',
    'incidents',
    'EHS High Severity',
    '{"status":"open","severity":"high","lineId":"all","query":""}'::jsonb,
    '2026-03-14T06:50:00.000Z',
    '2026-03-14T06:50:00.000Z'
  ),
  (
    'view_handover_operator_feed',
    'usr_ava',
    'handover',
    'Operator Feed',
    '{"source":"task","lineId":"line_pack_1","shiftId":"shift_day_20260314","query":""}'::jsonb,
    '2026-03-14T06:55:00.000Z',
    '2026-03-14T06:55:00.000Z'
  )
ON CONFLICT (user_id, id) DO NOTHING;

INSERT INTO equipment (id, asset_tag, name, line, line_id, status, health_state, last_updated)
VALUES
  ('eq_fill_1', 'FILL-001', 'Filler Line 1', 'Packaging Line 1', 'line_pack_1', 'running', 'warning', '2026-03-14T05:40:00.000Z'),
  ('eq_label_2', 'LABL-002', 'Labeler Line 2', 'Packaging Line 2', 'line_pack_2', 'down', 'critical', '2026-03-14T05:38:00.000Z'),
  ('eq_cip_4', 'CIP-004', 'CIP Tank 4', 'Utilities', 'line_util_1', 'maintenance', 'warning', '2026-03-14T05:32:00.000Z')
ON CONFLICT (id) DO NOTHING;

INSERT INTO work_instructions (id, title, version, category, equipment_id, estimated_minutes, status)
VALUES
  ('wi_startup_pack_1', 'Startup Inspection - Packaging Line 1', 7, 'startup', 'eq_fill_1', 8, 'published'),
  ('wi_changeover_fill', 'Filler Changeover Procedure', 4, 'changeover', 'eq_fill_1', 22, 'published'),
  ('wi_sanitation_cip', 'CIP Sanitation Verification', 3, 'sanitation', 'eq_cip_4', 12, 'published')
ON CONFLICT (id) DO NOTHING;

INSERT INTO documents (
  id, title, category, reference_type, version, status, owner_id, line_id, updated_at, url
)
VALUES
  (
    'doc_1001',
    'Startup Inspection - Packaging Line 1',
    'operations',
    'sop',
    7,
    'published',
    'usr_jonah',
    'line_pack_1',
    '2026-03-14T05:58:00.000Z',
    'https://smartline.demo/docs/startup-inspection-pack-line-1-v7'
  ),
  (
    'doc_1002',
    'Spill Response & Containment',
    'safety',
    'policy',
    3,
    'published',
    'usr_mei',
    'line_pack_1',
    '2026-03-14T05:20:00.000Z',
    'https://smartline.demo/docs/spill-response-containment-v3'
  ),
  (
    'doc_1003',
    'CIP Tank 4 Maintenance Guide',
    'maintenance',
    'manual',
    2,
    'draft',
    'usr_jonah',
    'line_util_1',
    '2026-03-14T04:50:00.000Z',
    NULL
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO quality_checklists (
  id,
  title,
  template,
  line_id,
  shift_id,
  owner_id,
  status,
  overall_result,
  items_json,
  notes,
  created_at,
  completed_at
)
VALUES
  (
    'qck_1001',
    'Packaging startup quality check',
    'startup_quality_v1',
    'line_pack_1',
    'shift_day_20260314',
    'usr_luca',
    'completed',
    'pass',
    '[
      {"id":"qci_1001","label":"Seal integrity verified","result":"pass"},
      {"id":"qci_1002","label":"Code print legibility verified","result":"pass"},
      {"id":"qci_1003","label":"Random weight check complete","result":"pass"}
    ]'::jsonb,
    'All checks passed before startup release.',
    '2026-03-14T05:30:00.000Z',
    '2026-03-14T05:46:00.000Z'
  ),
  (
    'qck_1002',
    'Changeover quality verification',
    'changeover_quality_v2',
    'line_pack_2',
    'shift_day_20260314',
    'usr_luca',
    'open',
    'pending',
    '[
      {"id":"qci_1004","label":"Label alignment validated","result":"pending"},
      {"id":"qci_1005","label":"Adhesive cure time recorded","result":"pending"},
      {"id":"qci_1006","label":"Scanner rejects less than threshold","result":"pending"}
    ]'::jsonb,
    'Blocked until labeler line recovers.',
    '2026-03-14T06:12:00.000Z',
    NULL
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO communications (id, channel, line_id, shift_id, severity, message, posted_by, posted_at)
VALUES
  (
    'msg_1001',
    'line',
    'line_pack_2',
    NULL,
    'critical',
    'Labeler Line 2 is down; maintenance ETA 20 minutes. Route urgent work to Line 1.',
    'usr_jonah',
    '2026-03-14T05:42:00.000Z'
  ),
  (
    'msg_1002',
    'shift',
    NULL,
    'shift_day_20260314',
    'warning',
    'Safety standup at 07:30 near Packaging Line 1 after spill containment review.',
    'usr_mei',
    '2026-03-14T06:00:00.000Z'
  ),
  (
    'msg_1003',
    'broadcast',
    NULL,
    NULL,
    'info',
    'SmartLine pilot active. Capture task notes and incident details for handover analytics.',
    'usr_jonah',
    '2026-03-14T06:10:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO tasks (id, title, description, status, priority, assignee_id, equipment_id, line_id, shift_id, work_instruction_id, due_at, estimated_minutes)
VALUES
  ('tsk_1001', 'Inspect filler line', 'Perform startup inspection and verify feeder guard and sensor cable.', 'assigned', 'high', 'usr_ava', 'eq_fill_1', 'line_pack_1', 'shift_day_20260314', 'wi_startup_pack_1', '2026-03-14T06:45:00.000Z', 8),
  ('tsk_1002', 'Resolve labeler jam', 'Coordinate with maintenance and verify line readiness after jam clearance.', 'blocked', 'critical', 'usr_jonah', 'eq_label_2', 'line_pack_2', 'shift_day_20260314', 'wi_changeover_fill', '2026-03-14T06:20:00.000Z', 15),
  ('tsk_1003', 'Sanitation verification', 'Confirm CIP completion and sign off sanitation checklist.', 'in_progress', 'medium', 'usr_ava', 'eq_cip_4', 'line_util_1', 'shift_day_20260314', 'wi_sanitation_cip', '2026-03-14T07:10:00.000Z', 12)
ON CONFLICT (id) DO NOTHING;

INSERT INTO safety_incidents (id, type, severity, status, line, line_id, reported_by, description, reported_at)
VALUES
  ('inc_1042', 'spill', 'high', 'open', 'Packaging Line 1', 'line_pack_1', 'usr_ava', 'Oil spill observed near conveyor discharge.', '2026-03-14T05:50:00.000Z')
ON CONFLICT (id) DO NOTHING;

INSERT INTO incident_corrective_actions (
  id, incident_id, owner_id, title, description, due_at, status, verification_status, completed_at, verified_at, created_at, updated_at
)
VALUES
  (
    'ca_1001',
    'inc_1042',
    'usr_jonah',
    'Isolate leak source and clean spill zone',
    'Stop feed valve, contain spill with absorbent pads, and post floor hazard signage.',
    '2026-03-14T08:30:00.000Z',
    'in_progress',
    'pending',
    NULL,
    NULL,
    '2026-03-14T06:05:00.000Z',
    '2026-03-14T06:40:00.000Z'
  ),
  (
    'ca_1002',
    'inc_1042',
    'usr_mei',
    'Re-brief line on spill response PPE protocol',
    'Conduct 10-minute safety standup and capture attendance before restart.',
    '2026-03-14T09:00:00.000Z',
    'completed',
    'verified',
    '2026-03-14T07:15:00.000Z',
    '2026-03-14T07:28:00.000Z',
    '2026-03-14T06:20:00.000Z',
    '2026-03-14T07:28:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO activity_log (id, entity_type, entity_id, action, timestamp, actor_id)
VALUES
  ('act_doc_1003', 'document', 'doc_1003', 'created', '2026-03-14T11:39:00.000Z', 'usr_jonah'),
  ('act_qck_1001', 'quality_checklist', 'qck_1001', 'completed:pass:with_notes', '2026-03-14T11:38:40.000Z', 'usr_luca'),
  ('act_msg_1002', 'communication', 'msg_1002', 'created', '2026-03-14T11:38:10.000Z', 'usr_mei'),
  ('act_1', 'task', 'tsk_1002', 'blocked', '2026-03-14T05:42:00.000Z', 'usr_jonah'),
  ('act_2', 'incident', 'inc_1042', 'created', '2026-03-14T05:50:00.000Z', 'usr_ava')
ON CONFLICT (id) DO NOTHING;
