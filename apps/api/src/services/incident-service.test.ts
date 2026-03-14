import assert from "node:assert/strict";
import test from "node:test";

import { repository } from "../repository.js";
import { incidentService } from "./incident-service.js";
import { ServiceError } from "./service-error.js";

test("incident status transition blocks non-privileged roles", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_ava");

  if (!actor) {
    throw new Error("Expected operator actor usr_ava in seed data.");
  }

  await assert.rejects(
    () => incidentService.transitionIncidentStatus("inc_1042", "under_review", "triage start", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 403 &&
      error.code === "forbidden_incident_transition"
  );
});

test("incident transition enforces lifecycle ordering", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_jonah");

  if (!actor) {
    throw new Error("Expected supervisor actor usr_jonah in seed data.");
  }

  await assert.rejects(
    () => incidentService.transitionIncidentStatus("inc_1042", "closed", "incident resolved fully", actor),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 400 &&
      error.code === "invalid_incident_transition"
  );
});

test("incident transition returns null for unknown incident id", async () => {
  const data = await repository.getData();
  const actor = data.users.find((user) => user.id === "usr_mei");

  if (!actor) {
    throw new Error("Expected EHS actor usr_mei in seed data.");
  }

  const result = await incidentService.transitionIncidentStatus(
    "inc_missing_test",
    "under_review",
    "triage initiated",
    actor
  );

  assert.equal(result, null);
});
