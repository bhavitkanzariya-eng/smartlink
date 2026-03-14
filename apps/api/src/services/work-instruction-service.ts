import { repository } from "../repository.js";
import type { User } from "../types.js";
import { ServiceError } from "./service-error.js";

export const workInstructionService = {
  listWorkInstructions() {
    return repository.getData().then((data) => data.workInstructions);
  },

  async createWorkInstruction(input: Parameters<typeof repository.createWorkInstruction>[0], actor: User) {
    const data = await repository.getData();
    const equipment = data.equipment.find((item) => item.id === input.equipmentId);

    if (!equipment) {
      throw new ServiceError(
        400,
        "invalid_equipment_reference",
        "Work instruction must reference known equipment."
      );
    }

    return repository.createWorkInstruction(input, actor.id);
  }
};
