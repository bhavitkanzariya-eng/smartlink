import { repository } from "../repository.js";
import type { User } from "../types.js";
import { ServiceError } from "./service-error.js";

export const documentService = {
  listDocuments(input?: {
    status?: "draft" | "published";
    referenceType?: "sop" | "policy" | "manual";
    lineId?: string;
    ownerId?: string;
    query?: string;
  }) {
    const query = input?.query?.trim().toLowerCase();

    return repository.getData().then((data) =>
      data.documents.filter((document) => {
        if (input?.status && document.status !== input.status) {
          return false;
        }

        if (input?.referenceType && document.referenceType !== input.referenceType) {
          return false;
        }

        if (input?.lineId && document.lineId !== input.lineId) {
          return false;
        }

        if (input?.ownerId && document.ownerId !== input.ownerId) {
          return false;
        }

        if (
          query &&
          !document.title.toLowerCase().includes(query) &&
          !document.category.toLowerCase().includes(query) &&
          !document.id.toLowerCase().includes(query)
        ) {
          return false;
        }

        return true;
      })
    );
  },

  async createDocument(input: Parameters<typeof repository.createDocument>[0], actor: User) {
    const data = await repository.getData();
    const owner = data.users.find((entry) => entry.id === input.ownerId);
    const line = input.lineId ? data.lines.find((entry) => entry.id === input.lineId) : undefined;

    if (!owner || owner.status !== "active") {
      throw new ServiceError(400, "invalid_owner_reference", "Document owner must be an active SmartLine user.");
    }

    if (input.lineId && !line) {
      throw new ServiceError(400, "invalid_line_reference", "Document lineId is not recognized.");
    }

    return repository.createDocument(
      {
        ...input,
        title: input.title.trim(),
        category: input.category.trim(),
        url: input.url?.trim() || undefined
      },
      actor.id
    );
  }
};
