import assert from "node:assert/strict";
import test from "node:test";

import { repository } from "../repository.js";
import { systemService } from "./system-service.js";

test("handover timeline returns ordered events", async () => {
  const events = await systemService.getHandoverTimeline({ limit: 25 });

  assert.ok(events.length >= 1);

  for (let index = 1; index < events.length; index += 1) {
    const previous = Date.parse(events[index - 1]!.timestamp);
    const current = Date.parse(events[index]!.timestamp);
    assert.ok(previous >= current);
  }
});

test("handover timeline source filter returns only matching event type", async () => {
  const events = await systemService.getHandoverTimeline({ source: "incident", limit: 25 });

  assert.ok(events.length >= 1);
  assert.equal(events.every((event) => event.source === "incident"), true);
});

test("handover timeline line filter scopes events to selected line", async () => {
  const data = await repository.getData();
  const lineId = data.lines[0]?.id;

  if (!lineId) {
    throw new Error("Expected at least one production line in seed data.");
  }

  const events = await systemService.getHandoverTimeline({ lineId, limit: 25 });

  assert.equal(events.every((event) => event.lineId === lineId), true);
});
