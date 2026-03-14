import assert from "node:assert/strict";
import test from "node:test";
import { repository } from "./repository.js";
import {
  authLoginSchema,
  authSignupSchema,
  completeQualityChecklistSchema,
  createManagedUserSchema,
  createCommunicationSchema,
  createDocumentSchema,
  completeTaskSchema,
  createCorrectiveActionSchema,
  createLineSchema,
  createQualityChecklistSchema,
  createShiftSchema,
  createSiteSchema,
  createTaskSchema,
  upsertSavedViewSchema,
  updateOrganizationSchema,
  updateProfileSchema,
  updateCorrectiveActionSchema,
  updateIncidentStatusSchema,
  updateTaskStatusSchema
} from "./validation.js";

test("dashboard overview derives open counts from stored work items", async () => {
  const data = await repository.getData();
  const overview = await repository.getDashboardOverview();
  const expectedOpenTasks = data.tasks.filter((task) => task.status !== "completed").length;
  const expectedBlockedTasks = data.tasks.filter((task) => task.status === "blocked").length;
  const expectedOpenIncidents = data.safetyIncidents.filter((incident) => incident.status !== "closed").length;

  assert.equal(overview.site, data.organization.siteName);
  assert.equal(overview.openTasks, expectedOpenTasks);
  assert.equal(overview.blockedTasks, expectedBlockedTasks);
  assert.equal(overview.openIncidents, expectedOpenIncidents);
});

test("complete task payload rejects empty submissions", () => {
  const result = completeTaskSchema.safeParse({});

  assert.equal(result.success, false);
});

test("task creation payload requires the manufacturing context fields", () => {
  const result = createTaskSchema.safeParse({
    title: "Inspect filler line",
    description: "Perform startup inspection",
    priority: "high",
    assigneeId: "usr_ava",
    equipmentId: "eq_fill_1",
    lineId: "line_pack_1",
    shiftId: "shift_day_20260314",
    workInstructionId: "wi_startup_pack_1",
    dueAt: "2026-03-14T06:45:00.000Z",
    estimatedMinutes: 8
  });

  assert.equal(result.success, true);
});

test("task status payload validates controlled transitions", () => {
  const result = updateTaskStatusSchema.safeParse({
    status: "blocked",
    reason: "Material shortage at packer feeder."
  });

  assert.equal(result.success, true);
});

test("incident status payload validates review and closure transitions", () => {
  const result = updateIncidentStatusSchema.safeParse({
    status: "closed",
    note: "Area secured and spill cleanup verified."
  });

  assert.equal(result.success, true);
});

test("corrective action payload validates ownership and due date", () => {
  const result = createCorrectiveActionSchema.safeParse({
    ownerId: "usr_ava",
    title: "Install absorbent tray",
    description: "Add spill tray under discharge point.",
    dueAt: "2026-03-14T09:30:00.000Z"
  });

  assert.equal(result.success, true);
});

test("corrective action update payload requires actionable fields", () => {
  const result = updateCorrectiveActionSchema.safeParse({
    status: "in_progress"
  });

  assert.equal(result.success, true);
});

test("saved view payload validates scope, name, and filters", () => {
  const result = upsertSavedViewSchema.safeParse({
    scope: "tasks",
    name: "My day shift queue",
    filters: {
      status: "assigned",
      lineId: "line_pack_1",
      assigneeId: "usr_ava",
      query: ""
    }
  });

  assert.equal(result.success, true);
});

test("auth login payload validates email and password", () => {
  const result = authLoginSchema.safeParse({
    email: "jonah.reed@smartline.demo",
    password: "SmartLine@123"
  });

  assert.equal(result.success, true);
});

test("auth signup payload validates operator onboarding fields", () => {
  const result = authSignupSchema.safeParse({
    firstName: "Riya",
    lastName: "Shah",
    email: "riya.shah@smartline.demo",
    password: "SmartLine@123"
  });

  assert.equal(result.success, true);
});

test("managed user payload validates role-aware provisioning", () => {
  const result = createManagedUserSchema.safeParse({
    firstName: "Kai",
    lastName: "Verma",
    email: "kai.verma@smartline.demo",
    password: "SmartLine@123",
    role: "supervisor",
    line: "Packaging Line 1",
    shift: "Day Shift"
  });

  assert.equal(result.success, true);
});

test("profile update payload requires at least one field", () => {
  const result = updateProfileSchema.safeParse({
    firstName: "Ava"
  });

  assert.equal(result.success, true);
});

test("organization payload validates patch fields", () => {
  const result = updateOrganizationSchema.safeParse({
    siteName: "Plant 2 - Dallas"
  });

  assert.equal(result.success, true);
});

test("site, line, and shift payloads validate organization setup", () => {
  const siteResult = createSiteSchema.safeParse({
    name: "Plant 2 - Dallas",
    code: "DAL-P2",
    status: "active"
  });
  const lineResult = createLineSchema.safeParse({
    siteId: "site_packaging_1",
    name: "Packaging Line 3",
    status: "running"
  });
  const shiftResult = createShiftSchema.safeParse({
    siteId: "site_packaging_1",
    name: "Night Shift",
    startsAt: "2026-03-14T14:00:00.000Z",
    endsAt: "2026-03-14T22:00:00.000Z",
    status: "scheduled"
  });

  assert.equal(siteResult.success, true);
  assert.equal(lineResult.success, true);
  assert.equal(shiftResult.success, true);
});

test("communication payload enforces channel context and message body", () => {
  const result = createCommunicationSchema.safeParse({
    channel: "line",
    lineId: "line_pack_1",
    severity: "warning",
    message: "Labeler slowdown observed; maintenance requested."
  });

  assert.equal(result.success, true);
});

test("quality checklist payload validates items and context", () => {
  const result = createQualityChecklistSchema.safeParse({
    title: "Packaging startup quality check",
    template: "startup_quality_v1",
    lineId: "line_pack_1",
    shiftId: "shift_day_20260314",
    ownerId: "usr_luca",
    notes: "Focus on seal integrity and coding legibility.",
    items: [
      {
        label: "Seal integrity verified"
      },
      {
        label: "Code print legibility verified",
        result: "pending"
      }
    ]
  });

  assert.equal(result.success, true);
});

test("quality checklist completion payload validates overall result", () => {
  const result = completeQualityChecklistSchema.safeParse({
    overallResult: "pass",
    notes: "All quality checks passed for this shift.",
    itemResults: [
      {
        itemId: "qci_1001",
        result: "pass"
      }
    ]
  });

  assert.equal(result.success, true);
});

test("document payload validates controlled document metadata", () => {
  const result = createDocumentSchema.safeParse({
    title: "Lockout Tagout Procedure",
    category: "safety",
    referenceType: "policy",
    status: "published",
    ownerId: "usr_mei",
    lineId: "line_pack_1",
    url: "https://smartline.example.com/documents/lockout-tagout-v3.pdf"
  });

  assert.equal(result.success, true);
});
