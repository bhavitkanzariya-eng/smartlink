import { repository } from "../repository.js";
import type { RoleCode, SafetyIncident, User } from "../types.js";
import { ServiceError } from "./service-error.js";

const privilegedRoles: RoleCode[] = [
  "supervisor",
  "ehs_manager",
  "site_admin",
  "org_admin",
  "plant_manager"
];

const allowedIncidentTransitions: Record<SafetyIncident["status"], SafetyIncident["status"][]> = {
  open: ["under_review"],
  under_review: ["closed"],
  closed: []
};

export const incidentService = {
  listIncidents() {
    return repository.getData().then((data) => data.safetyIncidents);
  },

  async createIncident(
    input: Omit<Parameters<typeof repository.createSafetyIncident>[0], "reportedBy" | "line">,
    actor: User
  ) {
    const data = await repository.getData();
    const line = data.lines.find((item) => item.id === input.lineId);

    if (!line) {
      throw new ServiceError(400, "invalid_line", "Safety incident line reference is invalid.");
    }

    return repository.createSafetyIncident(
      {
        ...input,
        line: line.name,
        reportedBy: actor.id
      },
      actor.id
    );
  },

  async transitionIncidentStatus(
    incidentId: string,
    nextStatus: "under_review" | "closed",
    note: string | undefined,
    actor: User
  ) {
    if (!privilegedRoles.includes(actor.role)) {
      throw new ServiceError(
        403,
        "forbidden_incident_transition",
        "Only supervisor-level or EHS roles can transition incident status."
      );
    }

    const data = await repository.getData();
    const incident = data.safetyIncidents.find((item) => item.id === incidentId);

    if (!incident) {
      return null;
    }

    if (incident.status === nextStatus) {
      throw new ServiceError(400, "duplicate_incident_status", "Incident already has the requested status.");
    }

    if (!allowedIncidentTransitions[incident.status].includes(nextStatus)) {
      throw new ServiceError(
        400,
        "invalid_incident_transition",
        `Incident cannot move from ${incident.status} to ${nextStatus}.`
      );
    }

    const normalizedNote = note?.trim() || undefined;

    if (nextStatus === "closed" && (!normalizedNote || normalizedNote.length < 8)) {
      throw new ServiceError(
        400,
        "closure_note_required",
        "Closing an incident requires a closure note with at least 8 characters."
      );
    }

    return repository.transitionIncidentStatus(incidentId, nextStatus, normalizedNote, actor.id);
  }
};
