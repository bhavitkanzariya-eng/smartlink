import assert from "node:assert/strict";
import test from "node:test";

import { repository } from "../repository.js";
import { taskService } from "./task-service.js";
import { ServiceError } from "./service-error.js";

test("task service returns seeded tasks", async () => {
  const tasks = await taskService.listTasks();

  assert.ok(tasks.length >= 1);
  assert.equal(typeof tasks[0]?.title, "string");
});

test("task completion blocks non-assignees without privileged roles", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_luca");

  if (!actor) {
    throw new Error("Expected test actor usr_luca in seed data.");
  }

  await assert.rejects(
    () => taskService.completeTask("tsk_1001", "pass", "attempted unauthorized close", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "forbidden_task_completion"
  );
});

test("task creation rejects line and equipment mismatches", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.role === "supervisor");

  if (!actor) {
    throw new Error("Expected supervisor actor in seed data.");
  }

  await assert.rejects(
    () =>
      taskService.createTask(
        {
          title: "Mismatch task",
          description: "Should fail due to equipment-line mismatch.",
          priority: "high",
          assigneeId: "usr_ava",
          equipmentId: "eq_fill_1",
          lineId: "line_pack_2",
          shiftId: "shift_day_20260314",
          workInstructionId: "wi_startup_pack_1",
          dueAt: "2026-03-14T08:00:00.000Z",
          estimatedMinutes: 10
        },
        actor
      ),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "line_equipment_mismatch"
  );
});

test("task creation rejects assignee line mismatches", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.role === "supervisor");

  if (!actor) {
    throw new Error("Expected supervisor actor in seed data.");
  }

  await assert.rejects(
    () =>
      taskService.createTask(
        {
          title: "Line mismatch task",
          description: "Should fail because assignee line does not match selected line.",
          priority: "medium",
          assigneeId: "usr_luca",
          equipmentId: "eq_fill_1",
          lineId: "line_pack_1",
          shiftId: "shift_day_20260314",
          workInstructionId: "wi_startup_pack_1",
          dueAt: "2026-03-14T08:15:00.000Z",
          estimatedMinutes: 12
        },
        actor
      ),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "assignee_line_mismatch"
  );
});

test("task completion rejects assignee outside shift context", async () => {
  const data = await repository.getData();
  const task = data.tasks.find((item) => item.assigneeId === "usr_ava" && item.lineId === "line_pack_1");
  const actor = data.users.find((user) => user.id === "usr_ava");

  if (!task || !actor) {
    throw new Error("Expected assignee usr_ava and a matching task in seed data.");
  }

  await assert.rejects(
    () => taskService.completeTask(task.id, "pass", "wrong shift context", { ...actor, shift: "Night Shift" }),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "task_shift_mismatch"
  );
});

test("task status transition rejects blocked/canceled without supervisor role", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_ava");

  if (!actor) {
    throw new Error("Expected operator actor usr_ava in seed data.");
  }

  await assert.rejects(
    () => taskService.transitionTaskStatus("tsk_1003", "blocked", "line jam persists", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "critical_transition_requires_supervisor"
  );
});

test("task status transition requires reason for blocked/canceled", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_jonah");

  if (!actor) {
    throw new Error("Expected supervisor actor usr_jonah in seed data.");
  }

  await assert.rejects(
    () => taskService.transitionTaskStatus("tsk_1003", "blocked", "short", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "transition_reason_required"
  );
});

test("task status transition blocks invalid lifecycle movement", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_jonah");

  if (!actor) {
    throw new Error("Expected supervisor actor usr_jonah in seed data.");
  }

  await assert.rejects(
    () => taskService.transitionTaskStatus("tsk_1001", "in_progress", "resume after completion", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "invalid_task_transition"
  );
});
