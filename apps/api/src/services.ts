import type { DashboardOverview, SafetyIncident, Task } from "./types.js";

export function buildDashboardOverview(
  overview: DashboardOverview,
  workItems: Task[],
  incidents: SafetyIncident[]
): DashboardOverview {
  return {
    ...overview,
    openTasks: workItems.filter((task) => !["completed", "canceled"].includes(task.status)).length,
    blockedTasks: workItems.filter((task) => task.status === "blocked").length,
    openIncidents: incidents.filter((incident) => incident.status !== "closed").length
  };
}
