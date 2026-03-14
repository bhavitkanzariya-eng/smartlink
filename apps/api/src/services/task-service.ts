import { repository } from "../repository.js";
import type { AppData, RoleCode, Task, TaskStatus, User } from "../types.js";
import { ServiceError } from "./service-error.js";

function normalizeContextValue(value: string) {
  return value.trim().toLowerCase();
}

function hasContextMatch(userContext: string, taskContext: string) {
  return normalizeContextValue(userContext) === normalizeContextValue(taskContext);
}

const privilegedRoles: RoleCode[] = ["supervisor", "site_admin", "org_admin", "plant_manager"];

const allowedTransitions: Record<TaskStatus, TaskStatus[]> = {
  draft: ["assigned", "canceled"],
  assigned: ["in_progress", "blocked", "canceled", "completed"],
  in_progress: ["blocked", "canceled", "completed"],
  blocked: ["in_progress", "canceled"],
  completed: [],
  canceled: []
};

function isPrivilegedRole(role: RoleCode) {
  return privilegedRoles.includes(role);
}

function assertTransitionAllowed(currentStatus: TaskStatus, nextStatus: TaskStatus) {
  if (currentStatus === nextStatus) {
    throw new ServiceError(400, "duplicate_task_status", "Task is already in the requested status.");
  }

  if (!allowedTransitions[currentStatus].includes(nextStatus)) {
    throw new ServiceError(400, "invalid_task_transition", `Task cannot move from ${currentStatus} to ${nextStatus}.`);
  }
}

function assertTaskContextForOperator(data: AppData, task: Task, actor: User) {
  const taskLine = data.lines.find((line) => line.id === task.lineId);
  const taskShift = data.shifts.find((shift) => shift.id === task.shiftId);

  if (!taskLine || !taskShift) {
    throw new ServiceError(400, "invalid_task_context", "Task references unknown line or shift context.");
  }

  if (!hasContextMatch(actor.line, taskLine.name)) {
    throw new ServiceError(403, "task_line_mismatch", "Task can only be completed by assignees working on the assigned line.");
  }

  if (!hasContextMatch(actor.shift, taskShift.name)) {
    throw new ServiceError(403, "task_shift_mismatch", "Task can only be completed by assignees in the assigned shift.");
  }
}

export const taskService = {
  listTasks() {
    return repository.getData().then((data) => data.tasks);
  },

  async createTask(input: Parameters<typeof repository.createTask>[0], actor: User) {
    const data = await repository.getData();
    const assignee = data.users.find((user) => user.id === input.assigneeId);
    const equipment = data.equipment.find((item) => item.id === input.equipmentId);
    const line = data.lines.find((item) => item.id === input.lineId);
    const shift = data.shifts.find((item) => item.id === input.shiftId);
    const workInstruction = data.workInstructions.find((item) => item.id === input.workInstructionId);

    if (!assignee || assignee.status !== "active") {
      throw new ServiceError(400, "invalid_assignee", "Task assignee must be an active SmartLine user.");
    }

    if (!equipment || !line || !shift || !workInstruction) {
      throw new ServiceError(400, "invalid_reference", "Task references include unknown equipment, line, shift, or work instruction.");
    }

    if (equipment.lineId !== line.id) {
      throw new ServiceError(400, "line_equipment_mismatch", "Equipment and line must belong to the same production context.");
    }

    if (workInstruction.equipmentId !== equipment.id) {
      throw new ServiceError(400, "instruction_equipment_mismatch", "Work instruction must match the selected equipment.");
    }

    if (!hasContextMatch(assignee.line, line.name)) {
      throw new ServiceError(400, "assignee_line_mismatch", "Assignee line coverage must match the selected production line.");
    }

    if (!hasContextMatch(assignee.shift, shift.name)) {
      throw new ServiceError(400, "assignee_shift_mismatch", "Assignee shift coverage must match the selected task shift.");
    }

    return repository.createTask(input, actor.id);
  },

  async completeTask(taskId: string, result: "pass" | "fail", notes: string | undefined, actor: User) {
    const data = await repository.getData();
    const task = data.tasks.find((item) => item.id === taskId);

    if (!task) {
      return null;
    }

    const isPrivileged = isPrivilegedRole(actor.role);
    const isAssignee = task.assigneeId === actor.id;

    if (!isPrivileged && !isAssignee) {
      throw new ServiceError(403, "forbidden_task_completion", "Only assignees or privileged roles can complete this task.");
    }

    if (!isPrivileged) {
      assertTaskContextForOperator(data, task, actor);
    }

    assertTransitionAllowed(task.status, "completed");
    return repository.completeTask(taskId, result, notes, actor.id);
  },

  async transitionTaskStatus(taskId: string, nextStatus: "in_progress" | "blocked" | "canceled", reason: string | undefined, actor: User) {
    const data = await repository.getData();
    const task = data.tasks.find((item) => item.id === taskId);

    if (!task) {
      return null;
    }

    const isPrivileged = isPrivilegedRole(actor.role);
    const isAssignee = task.assigneeId === actor.id;
    const normalizedReason = reason?.trim() || undefined;
    const requiresSupervisor = nextStatus === "blocked" || nextStatus === "canceled";

    assertTransitionAllowed(task.status, nextStatus);

    if (requiresSupervisor) {
      if (!isPrivileged) {
        throw new ServiceError(
          403,
          "critical_transition_requires_supervisor",
          "Only supervisor-level roles can set tasks to blocked or canceled."
        );
      }

      if (!normalizedReason || normalizedReason.length < 8) {
        throw new ServiceError(
          400,
          "transition_reason_required",
          "Blocked and canceled transitions require a reason of at least 8 characters."
        );
      }
    } else {
      if (!isPrivileged && !isAssignee) {
        throw new ServiceError(
          403,
          "forbidden_task_transition",
          "Only assignees or privileged roles can move this task to in progress."
        );
      }

      if (!isPrivileged) {
        assertTaskContextForOperator(data, task, actor);
      }
    }

    return repository.transitionTaskStatus(taskId, nextStatus, normalizedReason, actor.id);
  }
};
