import { repository } from "../repository.js";
import type { RoleCode, SavedViewScope, User } from "../types.js";
import { ServiceError } from "./service-error.js";

const privilegedRoles: RoleCode[] = ["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"];

function canManageUserViews(actor: User, userId: string): boolean {
  return actor.id === userId || privilegedRoles.includes(actor.role);
}

export const savedViewService = {
  async listSavedViews(userId: string, actor: User) {
    const data = await repository.getData();
    const user = data.users.find((entry) => entry.id === userId);

    if (!user) {
      throw new ServiceError(404, "saved_view_user_not_found", `User ${userId} was not found.`);
    }

    if (!canManageUserViews(actor, userId)) {
      throw new ServiceError(403, "forbidden_saved_view_access", "You can only read saved views for your own persona.");
    }

    return repository.listUserSavedViews(userId);
  },

  async upsertSavedView(
    userId: string,
    viewId: string,
    input: {
      scope: SavedViewScope;
      name: string;
      filters: Record<string, string>;
    },
    actor: User
  ) {
    const data = await repository.getData();
    const user = data.users.find((entry) => entry.id === userId);

    if (!user) {
      throw new ServiceError(404, "saved_view_user_not_found", `User ${userId} was not found.`);
    }

    if (!canManageUserViews(actor, userId)) {
      throw new ServiceError(403, "forbidden_saved_view_access", "You can only modify saved views for your own persona.");
    }

    const normalizedName = input.name.trim();
    if (normalizedName.length < 2) {
      throw new ServiceError(400, "invalid_saved_view_name", "Saved view name must be at least 2 characters.");
    }

    if (viewId.trim().length < 3) {
      throw new ServiceError(400, "invalid_saved_view_id", "Saved view identifier is invalid.");
    }

    const existingViews = await repository.listUserSavedViews(userId);
    const duplicate = existingViews.find(
      (view) =>
        view.scope === input.scope &&
        view.id !== viewId &&
        view.name.trim().toLowerCase() === normalizedName.toLowerCase()
    );

    if (duplicate) {
      throw new ServiceError(
        409,
        "duplicate_saved_view_name",
        "A saved view with this name already exists for the selected scope."
      );
    }

    return repository.upsertUserSavedView({
      id: viewId.trim(),
      userId,
      scope: input.scope,
      name: normalizedName,
      filters: input.filters
    });
  },

  async deleteSavedView(userId: string, viewId: string, actor: User) {
    const data = await repository.getData();
    const user = data.users.find((entry) => entry.id === userId);

    if (!user) {
      throw new ServiceError(404, "saved_view_user_not_found", `User ${userId} was not found.`);
    }

    if (!canManageUserViews(actor, userId)) {
      throw new ServiceError(403, "forbidden_saved_view_access", "You can only delete saved views for your own persona.");
    }

    return repository.deleteUserSavedView(userId, viewId);
  }
};
