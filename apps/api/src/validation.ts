import { z } from "zod";

export const completeTaskSchema = z.object({
  result: z.enum(["pass", "fail"]),
  notes: z.string().optional()
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(["in_progress", "blocked", "canceled"]),
  reason: z.string().trim().optional()
});

export const createTaskSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(3),
  priority: z.enum(["low", "medium", "high", "critical"]),
  assigneeId: z.string().min(1),
  equipmentId: z.string().min(1),
  lineId: z.string().min(1),
  shiftId: z.string().min(1),
  workInstructionId: z.string().min(1),
  dueAt: z.string().datetime(),
  estimatedMinutes: z.number().int().positive()
});

export const createSafetyIncidentSchema = z.object({
  type: z.string().min(2),
  severity: z.enum(["low", "medium", "high", "critical"]),
  lineId: z.string().min(1),
  description: z.string().min(5)
});

export const updateIncidentStatusSchema = z.object({
  status: z.enum(["under_review", "closed"]),
  note: z.string().trim().optional()
});

export const createCorrectiveActionSchema = z.object({
  ownerId: z.string().min(1),
  title: z.string().min(3),
  description: z.string().trim().optional().default(""),
  dueAt: z.string().datetime()
});

export const updateCorrectiveActionSchema = z
  .object({
    status: z.enum(["open", "in_progress", "completed"]).optional(),
    verificationStatus: z.enum(["pending", "verified"]).optional(),
    note: z.string().trim().optional()
  })
  .refine((payload) => payload.status !== undefined || payload.verificationStatus !== undefined, {
    message: "Either status or verificationStatus must be provided."
  });

export const createWorkInstructionSchema = z.object({
  title: z.string().min(3),
  category: z.string().min(3),
  equipmentId: z.string().min(1),
  estimatedMinutes: z.number().int().positive()
});

export const createCommunicationSchema = z
  .object({
    channel: z.enum(["shift", "line", "broadcast"]),
    lineId: z.string().trim().optional(),
    shiftId: z.string().trim().optional(),
    severity: z.enum(["info", "warning", "critical"]),
    message: z.string().trim().min(3).max(1000)
  })
  .superRefine((payload, context) => {
    if (payload.channel === "line" && !payload.lineId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lineId"],
        message: "lineId is required for line channel messages."
      });
    }

    if (payload.channel === "shift" && !payload.shiftId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["shiftId"],
        message: "shiftId is required for shift channel messages."
      });
    }
  });

export const createQualityChecklistSchema = z.object({
  title: z.string().trim().min(3),
  template: z.string().trim().min(2),
  lineId: z.string().trim().min(1),
  shiftId: z.string().trim().min(1),
  ownerId: z.string().trim().min(1),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        label: z.string().trim().min(2),
        result: z.enum(["pending", "pass", "fail", "na"]).optional(),
        note: z.string().trim().max(500).optional()
      })
    )
    .min(1)
    .max(80)
});

export const completeQualityChecklistSchema = z.object({
  overallResult: z.enum(["pass", "fail"]),
  notes: z.string().trim().max(1000).optional(),
  itemResults: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        result: z.enum(["pending", "pass", "fail", "na"]),
        note: z.string().trim().max(500).optional()
      })
    )
    .max(80)
    .optional()
});

export const createDocumentSchema = z.object({
  title: z.string().trim().min(3),
  category: z.string().trim().min(2),
  referenceType: z.enum(["sop", "policy", "manual"]),
  status: z.enum(["draft", "published"]).default("draft"),
  ownerId: z.string().trim().min(1),
  lineId: z.string().trim().optional(),
  url: z.string().trim().url().optional()
});

export const upsertSavedViewSchema = z.object({
  scope: z.enum(["tasks", "incidents", "handover"]),
  name: z.string().trim().min(2).max(60),
  filters: z.record(z.string(), z.string()).default({})
});

export const authLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8)
});

export const authSignupSchema = z.object({
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(8),
  role: z
    .enum([
      "operator",
      "supervisor",
      "ehs_manager",
      "quality_inspector",
      "plant_manager",
      "site_admin",
      "org_admin"
    ])
    .optional(),
  line: z.string().trim().optional(),
  shift: z.string().trim().optional()
});

export const createManagedUserSchema = authSignupSchema.extend({
  role: z.enum([
    "operator",
    "supervisor",
    "ehs_manager",
    "quality_inspector",
    "plant_manager",
    "site_admin",
    "org_admin"
  ])
});

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(2).optional(),
    lastName: z.string().trim().min(2).optional(),
    line: z.string().trim().min(2).optional(),
    shift: z.string().trim().min(2).optional()
  })
  .refine((payload) => Object.keys(payload).length > 0, {
    message: "At least one profile field must be provided."
  });

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    siteName: z.string().trim().min(2).optional(),
    timezone: z.string().trim().min(2).optional()
  })
  .refine((payload) => Object.keys(payload).length > 0, {
    message: "At least one organization field must be provided."
  });

export const createSiteSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2),
  status: z.enum(["active", "inactive"]).default("active")
});

export const createLineSchema = z.object({
  siteId: z.string().trim().min(1),
  name: z.string().trim().min(2),
  status: z.enum(["running", "down", "maintenance", "idle"]).default("running")
});

export const createShiftSchema = z
  .object({
    siteId: z.string().trim().min(1),
    name: z.string().trim().min(2),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    status: z.enum(["scheduled", "in_progress", "completed"]).default("scheduled")
  })
  .refine((payload) => Date.parse(payload.startsAt) < Date.parse(payload.endsAt), {
    message: "Shift start must be earlier than shift end."
  });
