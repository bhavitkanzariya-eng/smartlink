import assert from "node:assert/strict";
import test from "node:test";

import { repository } from "../repository.js";
import { correctiveActionService } from "./corrective-action-service.js";
import { ServiceError } from "./service-error.js";

test("corrective action creation blocks non-privileged roles", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_ava");

  if (!actor) {
    throw new Error("Expected operator actor usr_ava in seed data.");
  }

  await assert.rejects(
    () =>
      correctiveActionService.createCorrectiveAction(
        "inc_1042",
        {
          ownerId: "usr_ava",
          title: "Contain spill area",
          description: "Deploy absorbent pads around leak source.",
          dueAt: "2026-03-14T08:30:00.000Z"
        },
        actor
      ),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "forbidden_corrective_action_create"
  );
});

test("corrective action update blocks non-owner non-privileged actor", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_luca");
  const action = data.incidentCorrectiveActions.find((item) => item.ownerId !== "usr_luca");

  if (!actor || !action) {
    throw new Error("Expected actor usr_luca and a corrective action owned by a different user in seed data.");
  }

  await assert.rejects(
    () =>
      correctiveActionService.updateCorrectiveAction(
        action.id,
        {
          status: "in_progress"
        },
        actor
      ),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "forbidden_corrective_action_update"
  );
});

test("corrective action verification requires completion state", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_mei");
  const action = data.incidentCorrectiveActions.find((item) => item.status !== "completed");

  if (!actor || !action) {
    throw new Error("Expected actor usr_mei and a non-completed corrective action in seed data.");
  }

  await assert.rejects(
    () =>
      correctiveActionService.updateCorrectiveAction(
        action.id,
        {
          verificationStatus: "verified",
          note: "Validated fix on floor."
        },
        actor
      ),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "verification_requires_completion"
  );
});

test("corrective action update returns null for unknown action id", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_mei");

  if (!actor) {
    throw new Error("Expected actor usr_mei in seed data.");
  }

  const result = await correctiveActionService.updateCorrectiveAction(
    "ca_missing_test",
    { status: "in_progress" },
    actor
  );

  assert.equal(result, null);
});
