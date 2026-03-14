export type Severity = "low" | "medium" | "high" | "critical";
export type TaskStatus =
  | "draft"
  | "assigned"
  | "in_progress"
  | "blocked"
  | "completed"
  | "canceled";

export interface Organization {
  id: string;
  name: string;
  siteName: string;
  timezone: string;
}

export interface Site {
  id: string;
  name: string;
  code: string;
  status: "active" | "inactive";
}

export interface ProductionLine {
  id: string;
  siteId: string;
  name: string;
  status: "running" | "down" | "maintenance" | "idle";
}

export interface Shift {
  id: string;
  siteId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "in_progress" | "completed";
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  role: RoleCode;
  line: string;
  shift: string;
  status: "active" | "inactive";
}

export interface AuthAccount {
  userId: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export type RoleCode =
  | "operator"
  | "supervisor"
  | "ehs_manager"
  | "quality_inspector"
  | "plant_manager"
  | "site_admin"
  | "org_admin";

export interface Equipment {
  id: string;
  assetTag: string;
  name: string;
  line: string;
  lineId: string;
  status: "running" | "idle" | "down" | "maintenance";
  healthState: "healthy" | "warning" | "critical";
  lastUpdated: string;
}

export interface WorkInstruction {
  id: string;
  title: string;
  version: number;
  category: string;
  equipmentId: string;
  estimatedMinutes: number;
  status: "published" | "draft";
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: "low" | "medium" | "high" | "critical";
  assigneeId: string;
  equipmentId: string;
  lineId: string;
  shiftId: string;
  workInstructionId: string;
  dueAt: string;
  estimatedMinutes: number;
}

export interface SafetyIncident {
  id: string;
  type: string;
  severity: Severity;
  status: "open" | "under_review" | "closed";
  line: string;
  lineId: string;
  reportedBy: string;
  description: string;
  reportedAt: string;
}

export type CorrectiveActionStatus = "open" | "in_progress" | "completed";
export type CorrectiveActionVerificationStatus = "pending" | "verified";

export interface IncidentCorrectiveAction {
  id: string;
  incidentId: string;
  ownerId: string;
  title: string;
  description: string;
  dueAt: string;
  status: CorrectiveActionStatus;
  verificationStatus: CorrectiveActionVerificationStatus;
  completedAt?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type CommunicationSeverity = "info" | "warning" | "critical";

export interface CommunicationMessage {
  id: string;
  channel: "shift" | "line" | "broadcast";
  lineId?: string;
  shiftId?: string;
  severity: CommunicationSeverity;
  message: string;
  postedBy: string;
  postedAt: string;
}

export type QualityChecklistItemResult = "pending" | "pass" | "fail" | "na";

export interface QualityChecklistItem {
  id: string;
  label: string;
  result: QualityChecklistItemResult;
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

export interface ActivityLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  timestamp: string;
  actorId: string;
}

export type SavedViewScope = "tasks" | "incidents" | "handover";

export interface UserSavedView {
  id: string;
  userId: string;
  scope: SavedViewScope;
  name: string;
  filters: Record<string, string>;
  createdAt: string;
  updatedAt: string;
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

export interface AppData {
  organization: Organization;
  sites: Site[];
  lines: ProductionLine[];
  shifts: Shift[];
  users: User[];
  equipment: Equipment[];
  workInstructions: WorkInstruction[];
  documents: DocumentRecord[];
  tasks: Task[];
  safetyIncidents: SafetyIncident[];
  incidentCorrectiveActions: IncidentCorrectiveAction[];
  qualityChecklists: QualityChecklist[];
  communications: CommunicationMessage[];
  activityLog: ActivityLogEntry[];
}
