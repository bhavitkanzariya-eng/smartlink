import { repository } from "../repository.js";
import type { User } from "../types.js";
import { ServiceError } from "./service-error.js";

const organizationManagerRoles = ["supervisor", "site_admin", "org_admin", "plant_manager"];

function assertCanManageOrganization(actor: User) {
  if (!organizationManagerRoles.includes(actor.role)) {
    throw new ServiceError(403, "forbidden_organization_action", "Your role cannot manage organization settings.");
  }
}

export const organizationService = {
  getWorkspace() {
    return repository.getData().then((data) => ({
      organization: data.organization,
      sites: data.sites,
      lines: data.lines,
      shifts: data.shifts,
      users: data.users
    }));
  },

  async updateOrganization(
    updates: Partial<{
      name: string;
      siteName: string;
      timezone: string;
    }>,
    actor: User
  ) {
    assertCanManageOrganization(actor);
    return repository.updateOrganization(updates);
  },

  async createSite(
    input: {
      name: string;
      code: string;
      status: "active" | "inactive";
    },
    actor: User
  ) {
    assertCanManageOrganization(actor);
    return repository.createSite(input);
  },

  async createLine(
    input: {
      siteId: string;
      name: string;
      status: "running" | "down" | "maintenance" | "idle";
    },
    actor: User
  ) {
    assertCanManageOrganization(actor);
    return repository.createLine(input);
  },

  async createShift(
    input: {
      siteId: string;
      name: string;
      startsAt: string;
      endsAt: string;
      status: "scheduled" | "in_progress" | "completed";
    },
    actor: User
  ) {
    assertCanManageOrganization(actor);
    return repository.createShift(input);
  }
};
