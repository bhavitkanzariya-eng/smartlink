import { repository } from "../repository.js";
import type { User } from "../types.js";
import { ServiceError } from "./service-error.js";

export const communicationService = {
  listMessages(input?: {
    channel?: "shift" | "line" | "broadcast";
    lineId?: string;
    shiftId?: string;
    severity?: "info" | "warning" | "critical";
  }) {
    return repository.getData().then((data) =>
      data.communications.filter((message) => {
        if (input?.channel && message.channel !== input.channel) {
          return false;
        }

        if (input?.lineId && message.lineId !== input.lineId) {
          return false;
        }

        if (input?.shiftId && message.shiftId !== input.shiftId) {
          return false;
        }

        if (input?.severity && message.severity !== input.severity) {
          return false;
        }

        return true;
      })
    );
  },

  async createMessage(
    input: Omit<Parameters<typeof repository.createCommunicationMessage>[0], "postedBy">,
    actor: User
  ) {
    const data = await repository.getData();
    const line = input.lineId ? data.lines.find((entry) => entry.id === input.lineId) : undefined;
    const shift = input.shiftId ? data.shifts.find((entry) => entry.id === input.shiftId) : undefined;

    if (input.lineId && !line) {
      throw new ServiceError(400, "invalid_line_reference", "Communication lineId is not recognized.");
    }

    if (input.shiftId && !shift) {
      throw new ServiceError(400, "invalid_shift_reference", "Communication shiftId is not recognized.");
    }

    return repository.createCommunicationMessage(
      {
        ...input,
        postedBy: actor.id,
        message: input.message.trim()
      },
      actor.id
    );
  }
};
