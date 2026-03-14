import { repository } from "../repository.js";
import type {
  CorrectiveActionStatus,
  CorrectiveActionVerificationStatus,
  IncidentCorrectiveAction,
  RoleCode,
  User
} from "../types.js";
import { ServiceError } from "./service-error.js";

const privilegedRoles: RoleCode[] = [
  "supervisor",
  "ehs_manager",
  "site_admin",
  "org_admin",
  "plant_manager"
];

const verificationRoles: RoleCode[] = [
  "ehs_manager",
  "supervisor",
  "site_admin",
  "org_admin",
  "plant_manager"
];

const allowedStatusTransitions: Record<CorrectiveActionStatus, CorrectiveActionStatus[]> = {
  open: ["in_progress"],
  in_progress: ["completed"],
  completed: []
};

function isPrivileged(actor: User) {
  return privilegedRoles.includes(actor.role);
}

function isVerificationActor(actor: User) {
  return verificationRoles.includes(actor.role);
}

export const correctiveActionService = {
  async listCorrectiveActions(incidentId?: string) {
    const data = await repository.getData();
    const actions = incidentId
      ? data.incidentCorrectiveActions.filter((action) => action.incidentId === incidentId)
      : data.incidentCorrectiveActions;

    return [...actions].sort((left, right) => left.dueAt.localeCompare(right.dueAt));
  },

  async createCorrectiveAction(
    incidentId: string,
    input: {
      ownerId: string;
      title: string;
      description?: string;
      dueAt: string;
    },
    actor: User
  ) {
    if (!isPrivileged(actor)) {
      throw new ServiceError(
        403,
        "forbidden_corrective_action_create",
        "Only supervisor-level or EHS roles can create corrective actions."
      );
    }

    const data = await repository.getData();
    const incident = data.safetyIncidents.find((item) => item.id === incidentId);
    const owner = data.users.find((user) => user.id === input.ownerId);

    if (!incident) {
      throw new ServiceError(400, "invalid_incident", "Corrective action must reference a valid incident.");
    }

    if (incident.status === "closed") {
      throw new ServiceError(
        400,
        "incident_closed",
        "Cannot add corrective actions to an incident that is already closed."
      );
    }

    if (!owner || owner.status !== "active") {
      throw new ServiceError(400, "invalid_owner", "Corrective action owner must be an active SmartLine user.");
    }

    return repository.createIncidentCorrectiveAction(
      {
        incidentId,
        ownerId: input.ownerId,
        title: input.title.trim(),
        description: input.description?.trim() ?? "",
        dueAt: input.dueAt
      },
      actor.id
    );
  },

  async updateCorrectiveAction(
    actionId: string,
    updates: {
      status?: CorrectiveActionStatus;
      verificationStatus?: CorrectiveActionVerificationStatus;
      note?: string;
    },
    actor: User
  ) {
    const data = await repository.getData();
    const action = data.incidentCorrectiveActions.find((item) => item.id === actionId);

    if (!action) {
      return null;
    }

    const isOwner = action.ownerId === actor.id;
    const actorPrivileged = isPrivileged(actor);
    const note = updates.note?.trim() || undefined;

    if (!isOwner && !actorPrivileged) {
      throw new ServiceError(
        403,
        "forbidden_corrective_action_update",
        "Only the corrective action owner or privileged roles can update this action."
      );
    }

    if (updates.status) {
      if (updates.status === action.status) {
        throw new ServiceError(400, "duplicate_corrective_action_status", "Corrective action already has this status.");
      }

      if (!allowedStatusTransitions[action.status].includes(updates.status)) {
        throw new ServiceError(
          400,
          "invalid_corrective_action_transition",
          `Corrective action cannot move from ${action.status} to ${updates.status}.`
        );
      }
    }

    if (updates.verificationStatus) {
      if (!isVerificationActor(actor)) {
        throw new ServiceError(
          403,
          "forbidden_corrective_action_verify",
          "Only supervisor-level or EHS roles can verify corrective actions."
        );
      }

      if (action.status !== "completed" && updates.status !== "completed") {
        throw new ServiceError(
          400,
          "verification_requires_completion",
          "Corrective action must be completed before it can be verified."
        );
      }

      if (updates.verificationStatus === action.verificationStatus) {
        throw new ServiceError(
          400,
          "duplicate_verification_status",
          "Corrective action already has the requested verification status."
        );
      }

      if (updates.verificationStatus === "verified" && (!note || note.length < 8)) {
        throw new ServiceError(
          400,
          "verification_note_required",
          "Verification requires a note with at least 8 characters."
        );
      }
    }

    return repository.updateIncidentCorrectiveAction(
      actionId,
      {
        ...updates,
        note
      },
      actor.id
    );
  },

  linkActionsToIncidents(
    incidents: { id: string }[],
    actions: IncidentCorrectiveAction[]
  ) {
    const actionMap = new Map<string, IncidentCorrectiveAction[]>();

    for (const incident of incidents) {
      actionMap.set(incident.id, []);
    }

    for (const action of actions) {
      const bucket = actionMap.get(action.incidentId);
      if (bucket) {
        bucket.push(action);
      }
    }

    return actionMap;
  }
};
