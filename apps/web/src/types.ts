export interface DashboardOverview {
  site: string;
  shift: string;
  taskCompletionRate: number;
  openTasks: number;
  blockedTasks: number;
  openIncidents: number;
  downtimeMinutes: number;
  recommendations: string[];
}

export interface OrganizationContext {
  organization: {
    id: string;
    name: string;
    siteName: string;
    timezone: string;
  };
  sites: {
    id: string;
    name: string;
    code: string;
    status: string;
  }[];
  lines: {
    id: string;
    siteId: string;
    name: string;
    status: string;
  }[];
  shifts: {
    id: string;
    siteId: string;
    name: string;
    startsAt: string;
    endsAt: string;
    status: string;
  }[];
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  line: string;
  shift: string;
  status: string;
}

export interface AuthSession {
  token: string;
  expiresInSeconds: number;
  email: string;
  user: User;
}

export interface AuthContext {
  user: User;
  roles: string[];
  email: string | null;
  productName: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assigneeId: string;
  equipmentId: string;
  lineId: string;
  shiftId: string;
  workInstructionId: string;
  dueAt: string;
  estimatedMinutes: number;
}

export interface Equipment {
  id: string;
  assetTag: string;
  name: string;
  line: string;
  lineId: string;
  status: string;
  healthState: string;
  lastUpdated: string;
}

export interface WorkInstruction {
  id: string;
  title: string;
  version: number;
  category: string;
  equipmentId: string;
  estimatedMinutes: number;
  status: string;
}

export interface SafetyIncident {
  id: string;
  type: string;
  severity: string;
  status: string;
  line: string;
  lineId: string;
  reportedBy: string;
  description: string;
  reportedAt: string;
}

export interface IncidentCorrectiveAction {
  id: string;
  incidentId: string;
  ownerId: string;
  title: string;
  description: string;
  dueAt: string;
  status: "open" | "in_progress" | "completed";
  verificationStatus: "pending" | "verified";
  completedAt?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationMessage {
  id: string;
  channel: "shift" | "line" | "broadcast";
  lineId?: string;
  shiftId?: string;
  severity: "info" | "warning" | "critical";
  message: string;
  postedBy: string;
  postedAt: string;
}

export interface QualityChecklistItem {
  id: string;
  label: string;
  result: "pending" | "pass" | "fail" | "na";
  note?: string;
}

export interface QualityChecklist {
  id: string;
  title: string;
  template: string;
  lineId: string;
  shiftId: string;
  ownerId: string;
  status: "open" | "in_progress" | "completed";
  overallResult: "pending" | "pass" | "fail";
  items: QualityChecklistItem[];
  notes?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  category: string;
  referenceType: "sop" | "policy" | "manual";
  version: number;
  status: "draft" | "published";
  ownerId: string;
  lineId?: string;
  updatedAt: string;
  url?: string;
}

export interface HandoverTimelineEvent {
  id: string;
  source: "task" | "incident" | "corrective_action" | "activity";
  entityId: string;
  lineId?: string;
  shiftId?: string;
  status?: string;
  severity: "info" | "warning" | "critical";
  title: string;
  description: string;
  timestamp: string;
  actorId?: string;
}

export interface ActivityLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  timestamp: string;
  actorId: string;
}

export interface OrganizationWorkspace {
  organization: OrganizationContext["organization"];
  sites: OrganizationContext["sites"];
  lines: OrganizationContext["lines"];
  shifts: OrganizationContext["shifts"];
  users: User[];
}

export type SavedViewScope = "tasks" | "incidents" | "handover";

export interface SavedViewRecord {
  id: string;
  userId: string;
  scope: SavedViewScope;
  name: string;
  filters: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface RealtimeUpdateEvent {
  id: string;
  eventType: string;
  entityType:
    | "task"
    | "incident"
    | "corrective_action"
    | "work_instruction"
    | "quality_checklist"
    | "communication"
    | "document"
    | "organization"
    | "site"
    | "line"
    | "shift"
    | "user";
  entityId: string;
  actorId?: string;
  resources: (
    | "overview"
    | "tasks"
    | "incidents"
    | "correctiveActions"
    | "handoverTimeline"
    | "activityLog"
    | "workInstructions"
    | "documents"
    | "qualityChecklists"
    | "communications"
    | "systemContext"
  )[];
  message: string;
  occurredAt: string;
}
