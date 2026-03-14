import { repository } from "../repository.js";
import type { RoleCode, User } from "../types.js";
import { ServiceError } from "./service-error.js";

const qualityManagerRoles: RoleCode[] = [
  "quality_inspector",
  "supervisor",
  "site_admin",
  "org_admin",
  "plant_manager"
];

function hasQualityManagerRole(role: string): boolean {
  return qualityManagerRoles.includes(role as RoleCode);
}

export const qualityService = {
  listChecklists(input?: {
    lineId?: string;
    shiftId?: string;
    status?: "open" | "in_progress" | "completed";
    ownerId?: string;
  }) {
    return repository.getData().then((data) =>
      data.qualityChecklists.filter((checklist) => {
        if (input?.lineId && checklist.lineId !== input.lineId) {
          return false;
        }

        if (input?.shiftId && checklist.shiftId !== input.shiftId) {
          return false;
        }

        if (input?.status && checklist.status !== input.status) {
          return false;
        }

        if (input?.ownerId && checklist.ownerId !== input.ownerId) {
          return false;
        }

        return true;
      })
    );
  },

  async createChecklist(input: Parameters<typeof repository.createQualityChecklist>[0], actor: User) {
    const data = await repository.getData();
    const line = data.lines.find((entry) => entry.id === input.lineId);
    const shift = data.shifts.find((entry) => entry.id === input.shiftId);
    const owner = data.users.find((entry) => entry.id === input.ownerId);
    const normalizedItems = input.items
      .map((item) => ({
        ...item,
        label: item.label.trim(),
        note: item.note?.trim()
      }))
      .filter((item) => item.label.length > 0);

    if (!line) {
      throw new ServiceError(400, "invalid_line_reference", "Quality checklist must reference an existing line.");
    }

    if (!shift) {
      throw new ServiceError(400, "invalid_shift_reference", "Quality checklist must reference an existing shift.");
    }

    if (!owner || owner.status !== "active") {
      throw new ServiceError(400, "invalid_owner_reference", "Quality checklist owner must be an active SmartLine user.");
    }

    if (normalizedItems.length === 0) {
      throw new ServiceError(400, "invalid_quality_items", "Quality checklist must include at least one item.");
    }

    return repository.createQualityChecklist(
      {
        ...input,
        title: input.title.trim(),
        template: input.template.trim(),
        notes: input.notes?.trim(),
        items: normalizedItems
      },
      actor.id
    );
  },

  async completeChecklist(
    checklistId: string,
    input: Parameters<typeof repository.completeQualityChecklist>[1],
    actor: User
  ) {
    const data = await repository.getData();
    const checklist = data.qualityChecklists.find((entry) => entry.id === checklistId);

    if (!checklist) {
      return null;
    }

    if (checklist.status === "completed") {
      throw new ServiceError(400, "quality_checklist_already_completed", "Quality checklist is already completed.");
    }

    const isOwner = checklist.ownerId === actor.id;
    const isManager = hasQualityManagerRole(actor.role);

    if (!isOwner && !isManager) {
      throw new ServiceError(
        403,
        "forbidden_quality_completion",
        "Only checklist owners or quality manager roles can complete checklists."
      );
    }

    if (input.itemResults && input.itemResults.length > 0) {
      const knownIds = new Set(checklist.items.map((item) => item.id));
      const unknownItem = input.itemResults.find((item) => !knownIds.has(item.itemId));

      if (unknownItem) {
        throw new ServiceError(400, "invalid_quality_item_reference", `Unknown checklist item id ${unknownItem.itemId}.`);
      }
    }

    return repository.completeQualityChecklist(
      checklistId,
      {
        ...input,
        notes: input.notes?.trim()
      },
      actor.id
    );
  }
};
