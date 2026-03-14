import { repository } from "../repository.js";
import type { AppData, HandoverTimelineEvent, User } from "../types.js";

const DEFAULT_TIMELINE_LIMIT = 60;
const MAX_TIMELINE_LIMIT = 200;

export const systemService = {
  getAuthContext(user: User) {
    return Promise.resolve({
      user,
      roles: [user.role],
      productName: "SmartLine: Digital Manufacturing Workforce Solution"
    });
  },

  getSystemContext() {
    return repository.getData().then((data) => ({
      organization: data.organization,
      sites: data.sites,
      lines: data.lines,
      shifts: data.shifts
    }));
  },

  getUsers() {
    return repository.getData().then((data) => data.users);
  },

  getEquipment() {
    return repository.getData().then((data) => data.equipment);
  },

  getWorkInstructions() {
    return repository.getData().then((data) => data.workInstructions);
  },

  getTasks() {
    return repository.getData().then((data) => data.tasks);
  },

  getSafetyIncidents() {
    return repository.getData().then((data) => data.safetyIncidents);
  },

  getActivityLog() {
    return repository.getData().then((data) => data.activityLog);
  },

  getHandoverTimeline(input?: {
    lineId?: string;
    shiftId?: string;
    source?: HandoverTimelineEvent["source"];
    limit?: number;
  }) {
    return repository.getData().then((data) => buildHandoverTimeline(data, input));
  }
};

function buildHandoverTimeline(
  data: AppData,
  input?: {
    lineId?: string;
    shiftId?: string;
    source?: HandoverTimelineEvent["source"];
    limit?: number;
  }
): HandoverTimelineEvent[] {
  const incidentById = new Map(data.safetyIncidents.map((incident) => [incident.id, incident]));
  const taskById = new Map(data.tasks.map((task) => [task.id, task]));
  const correctiveById = new Map(data.incidentCorrectiveActions.map((action) => [action.id, action]));
  const equipmentById = new Map(data.equipment.map((equipment) => [equipment.id, equipment]));
  const workInstructionById = new Map(data.workInstructions.map((instruction) => [instruction.id, instruction]));
  const qualityChecklistById = new Map(data.qualityChecklists.map((checklist) => [checklist.id, checklist]));
  const communicationById = new Map(data.communications.map((message) => [message.id, message]));
  const documentById = new Map(data.documents.map((document) => [document.id, document]));
  const now = Date.now();
  const events: HandoverTimelineEvent[] = [];

  for (const task of data.tasks) {
    events.push({
      id: `task:${task.id}`,
      source: "task",
      entityId: task.id,
      lineId: task.lineId,
      shiftId: task.shiftId,
      status: task.status,
      severity:
        task.status === "blocked" || task.priority === "critical"
          ? "critical"
          : task.priority === "high" || task.status === "in_progress"
            ? "warning"
            : "info",
      title: `Task ${task.status.replace("_", " ")}: ${task.title}`,
      description: `Assignee ${task.assigneeId} · Priority ${task.priority} · Due ${task.dueAt}`,
      timestamp: task.dueAt
    });
  }

  for (const incident of data.safetyIncidents) {
    events.push({
      id: `incident:${incident.id}`,
      source: "incident",
      entityId: incident.id,
      lineId: incident.lineId,
      shiftId: shiftIdFromTimestamp(data, incident.reportedAt),
      status: incident.status,
      severity:
        incident.severity === "critical" || incident.severity === "high"
          ? "critical"
          : incident.severity === "medium"
            ? "warning"
            : "info",
      title: `Incident ${incident.status.replace("_", " ")}: ${incident.type}`,
      description: incident.description,
      timestamp: incident.reportedAt,
      actorId: incident.reportedBy
    });
  }

  for (const action of data.incidentCorrectiveActions) {
    const relatedIncident = incidentById.get(action.incidentId);
    const due = Date.parse(action.dueAt);
    const overdue = Number.isFinite(due) && due < now && action.verificationStatus !== "verified";

    events.push({
      id: `corrective:${action.id}`,
      source: "corrective_action",
      entityId: action.id,
      lineId: relatedIncident?.lineId,
      shiftId: shiftIdFromTimestamp(data, action.updatedAt),
      status: `${action.status}/${action.verificationStatus}`,
      severity: overdue ? "critical" : action.status === "completed" ? "info" : "warning",
      title: `Corrective action ${action.status.replace("_", " ")}: ${action.title}`,
      description: `Owner ${action.ownerId} · Verification ${action.verificationStatus} · Due ${action.dueAt}`,
      timestamp: action.updatedAt,
      actorId: action.ownerId
    });
  }

  for (const entry of data.activityLog) {
    const activityLineId =
      resolveLineFromActivity(
        entry.entityType,
        entry.entityId,
        taskById,
        incidentById,
        correctiveById,
        equipmentById,
        workInstructionById,
        qualityChecklistById,
        communicationById,
        documentById
      );

    events.push({
      id: `activity:${entry.id}`,
      source: "activity",
      entityId: entry.entityId,
      lineId: activityLineId,
      shiftId: shiftIdFromTimestamp(data, entry.timestamp),
      status: entry.action,
      severity:
        entry.action.includes("blocked") || entry.action.includes("critical")
          ? "critical"
          : entry.action.includes("canceled") || entry.action.includes("under_review")
            ? "warning"
            : "info",
      title: `Activity ${entry.entityType}`,
      description: `${entry.action} by ${entry.actorId}`,
      timestamp: entry.timestamp,
      actorId: entry.actorId
    });
  }

  const limit = Math.min(Math.max(input?.limit ?? DEFAULT_TIMELINE_LIMIT, 1), MAX_TIMELINE_LIMIT);

  return events
    .filter((event) => !input?.source || event.source === input.source)
    .filter((event) => !input?.lineId || event.lineId === input.lineId)
    .filter((event) => !input?.shiftId || event.shiftId === input.shiftId)
    .sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))
    .slice(0, limit);
}

function shiftIdFromTimestamp(data: AppData, timestamp: string): string | undefined {
  const value = Date.parse(timestamp);

  if (!Number.isFinite(value)) {
    return undefined;
  }

  for (const shift of data.shifts) {
    const startsAt = Date.parse(shift.startsAt);
    const endsAt = Date.parse(shift.endsAt);

    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) {
      continue;
    }

    if (value >= startsAt && value <= endsAt) {
      return shift.id;
    }
  }

  return undefined;
}

function resolveLineFromActivity(
  entityType: string,
  entityId: string,
  taskById: Map<string, AppData["tasks"][number]>,
  incidentById: Map<string, AppData["safetyIncidents"][number]>,
  correctiveById: Map<string, AppData["incidentCorrectiveActions"][number]>,
  equipmentById: Map<string, AppData["equipment"][number]>,
  workInstructionById: Map<string, AppData["workInstructions"][number]>,
  qualityChecklistById: Map<string, AppData["qualityChecklists"][number]>,
  communicationById: Map<string, AppData["communications"][number]>,
  documentById: Map<string, AppData["documents"][number]>
) {
  if (entityType === "task") {
    return taskById.get(entityId)?.lineId;
  }

  if (entityType === "incident") {
    return incidentById.get(entityId)?.lineId;
  }

  if (entityType === "corrective_action") {
    const action = correctiveById.get(entityId);
    return action ? incidentById.get(action.incidentId)?.lineId : undefined;
  }

  if (entityType === "equipment") {
    return equipmentById.get(entityId)?.lineId;
  }

  if (entityType === "work_instruction") {
    const instruction = workInstructionById.get(entityId);
    return instruction ? equipmentById.get(instruction.equipmentId)?.lineId : undefined;
  }

  if (entityType === "quality_checklist") {
    return qualityChecklistById.get(entityId)?.lineId;
  }

  if (entityType === "communication") {
    return communicationById.get(entityId)?.lineId;
  }

  if (entityType === "document") {
    return documentById.get(entityId)?.lineId;
  }

  return undefined;
}
