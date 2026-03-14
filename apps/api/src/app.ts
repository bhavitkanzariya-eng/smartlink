import cors from "cors";
import express from "express";

import { attachRequestContext, requireRole } from "./auth.js";
import { config } from "./config.js";
import { createInMemoryRateLimiter } from "./rate-limit.js";
import { realtimeHub } from "./realtime.js";
import type { RealtimeUpdateEvent } from "./realtime.js";
import { repository } from "./repository.js";
import { authService } from "./services/auth-service.js";
import { communicationService } from "./services/communication-service.js";
import { correctiveActionService } from "./services/corrective-action-service.js";
import { documentService } from "./services/document-service.js";
import { incidentService } from "./services/incident-service.js";
import { organizationService } from "./services/organization-service.js";
import { qualityService } from "./services/quality-service.js";
import { savedViewService } from "./services/saved-view-service.js";
import { ServiceError } from "./services/service-error.js";
import { systemService } from "./services/system-service.js";
import { taskService } from "./services/task-service.js";
import { workInstructionService } from "./services/work-instruction-service.js";
import {
  authLoginSchema,
  authSignupSchema,
  completeQualityChecklistSchema,
  createManagedUserSchema,
  createLineSchema,
  createCommunicationSchema,
  createDocumentSchema,
  completeTaskSchema,
  createCorrectiveActionSchema,
  createQualityChecklistSchema,
  createShiftSchema,
  createSiteSchema,
  createSafetyIncidentSchema,
  createTaskSchema,
  createWorkInstructionSchema,
  updateOrganizationSchema,
  updateProfileSchema,
  updateCorrectiveActionSchema,
  updateIncidentStatusSchema,
  updateTaskStatusSchema,
  upsertSavedViewSchema
} from "./validation.js";

const app = express();

function publishRealtimeUpdate(event: Omit<RealtimeUpdateEvent, "id" | "occurredAt">): void {
  realtimeHub.publish(event);
}

function buildAllowedOrigins(baseOrigin: string): Set<string> {
  const allowed = new Set<string>();
  const vercelOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "";
  const vercelProductionOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "";
  const rawOrigins = [
    baseOrigin,
    vercelOrigin,
    vercelProductionOrigin,
    ...(process.env.APP_BASE_URLS?.split(",") ?? [])
  ]
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  for (const rawOrigin of rawOrigins) {
    allowed.add(rawOrigin);

    try {
      const url = new URL(rawOrigin);

      if (url.hostname === "localhost") {
        allowed.add(`${url.protocol}//127.0.0.1${url.port ? `:${url.port}` : ""}`);
      }

      if (url.hostname === "127.0.0.1") {
        allowed.add(`${url.protocol}//localhost${url.port ? `:${url.port}` : ""}`);
      }
    } catch {
      // Ignore invalid configured origins and keep processing.
    }
  }

  return allowed;
}

const allowedOrigins = buildAllowedOrigins(config.appBaseUrl);
const authRateLimiter = createInMemoryRateLimiter({
  windowSeconds: config.authRateLimitWindowSeconds,
  maxAttempts: config.authRateLimitMaxAttempts,
  keyGenerator(request) {
    const rawEmail = typeof request.body?.email === "string" ? request.body.email : "unknown";
    return `${request.path}:${request.ip ?? "unknown"}:${rawEmail.trim().toLowerCase()}`;
  }
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS origin ${origin} is not allowed.`));
    }
  })
);
app.use(express.json());
app.use(attachRequestContext);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", product: "SmartLine", timestamp: new Date().toISOString() });
});

app.get("/api/v1/stream", (req, res) => {
  realtimeHub.connect(req, res);
});

app.post("/api/v1/auth/login", authRateLimiter, (req, res, next) => {
  const parseResult = authLoginSchema.safeParse(req.body);

  if (!parseResult.success) {
    res.status(400).json({
      code: "validation_error",
      message: "Invalid login payload.",
      details: parseResult.error.flatten()
    });
    return;
  }

  void authService
    .login(parseResult.data)
    .then((session) => {
      res.json({ data: session });
    })
    .catch(next);
});

app.post("/api/v1/auth/signup", authRateLimiter, (req, res, next) => {
  const parseResult = authSignupSchema.safeParse(req.body);

  if (!parseResult.success) {
    res.status(400).json({
      code: "validation_error",
      message: "Invalid signup payload.",
      details: parseResult.error.flatten()
    });
    return;
  }

  void authService
    .signup({
      ...parseResult.data,
      role: "operator"
    })
    .then((session) => {
      res.status(201).json({ data: session });
    })
    .catch(next);
});

app.get("/api/v1/auth/me", (req, res, next) => {
  const user = req.context?.user;

  if (!user) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  void authService
    .getAuthProfile(user.id)
    .then((authAccount) =>
      systemService.getAuthContext(user).then((context) => ({
        ...context,
        email: authAccount?.email ?? null
      }))
    )
    .then((context) => {
      res.json(context);
    })
    .catch(next);
});

app.post("/api/v1/auth/logout", (req, res) => {
  if (!req.context?.user) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  res.status(204).send();
});

app.patch("/api/v1/users/me/profile", (req, res, next) => {
  const parseResult = updateProfileSchema.safeParse(req.body);
  const actor = req.context?.user;

  if (!actor) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  if (!parseResult.success) {
    res.status(400).json({
      code: "validation_error",
      message: "Invalid profile payload.",
      details: parseResult.error.flatten()
    });
    return;
  }

  void authService
    .updateProfile(actor.id, parseResult.data)
    .then((profile) => {
      res.json({ data: profile });
    })
    .catch(next);
});

app.get("/api/v1/system/context", (_req, res, next) => {
  void systemService
    .getSystemContext()
    .then((context) => {
      res.json(context);
    })
    .catch(next);
});

app.get("/api/v1/dashboard/overview", (_req, res, next) => {
  void repository
    .getDashboardOverview()
    .then((overview) => {
      res.json({
        data: overview
      });
    })
    .catch(next);
});

app.get("/api/v1/users", (_req, res, next) => {
  void systemService
    .getUsers()
    .then((users) => {
      res.json({ data: users });
    })
    .catch(next);
});

app.get("/api/v1/organization/workspace", (_req, res, next) => {
  void organizationService
    .getWorkspace()
    .then((workspace) => {
      res.json({ data: workspace });
    })
    .catch(next);
});

app.patch(
  "/api/v1/organization",
  requireRole(["supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = updateOrganizationSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid organization payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void organizationService
      .updateOrganization(parseResult.data, actor)
      .then((organization) => {
        publishRealtimeUpdate({
          eventType: "organization.updated",
          entityType: "organization",
          entityId: organization.id,
          actorId: actor.id,
          resources: ["systemContext", "activityLog"],
          message: "Organization settings updated."
        });
        res.json({ data: organization });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/organization/sites",
  requireRole(["supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createSiteSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid site payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void organizationService
      .createSite(parseResult.data, actor)
      .then((site) => {
        publishRealtimeUpdate({
          eventType: "organization.site_created",
          entityType: "site",
          entityId: site.id,
          actorId: actor.id,
          resources: ["systemContext"],
          message: `Site ${site.name} created.`
        });
        res.status(201).json({ data: site });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/organization/lines",
  requireRole(["supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createLineSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid line payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void organizationService
      .createLine(parseResult.data, actor)
      .then((line) => {
        publishRealtimeUpdate({
          eventType: "organization.line_created",
          entityType: "line",
          entityId: line.id,
          actorId: actor.id,
          resources: ["systemContext"],
          message: `Line ${line.name} created.`
        });
        res.status(201).json({ data: line });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/organization/shifts",
  requireRole(["supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createShiftSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid shift payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void organizationService
      .createShift(parseResult.data, actor)
      .then((shift) => {
        publishRealtimeUpdate({
          eventType: "organization.shift_created",
          entityType: "shift",
          entityId: shift.id,
          actorId: actor.id,
          resources: ["systemContext"],
          message: `Shift ${shift.name} created.`
        });
        res.status(201).json({ data: shift });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/organization/users",
  requireRole(["site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createManagedUserSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid user onboarding payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void authService
      .signup(parseResult.data)
      .then((session) => {
        publishRealtimeUpdate({
          eventType: "organization.user_created",
          entityType: "user",
          entityId: session.user.id,
          actorId: actor.id,
          resources: ["systemContext", "activityLog"],
          message: `User ${session.user.firstName} ${session.user.lastName} created.`
        });
        res.status(201).json({
          data: {
            user: session.user,
            email: session.email
          }
        });
      })
      .catch(next);
  }
);

app.get("/api/v1/users/:userId/saved-views", (req, res, next) => {
  const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const actor = req.context?.user;

  if (!actor) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  void savedViewService
    .listSavedViews(userId, actor)
    .then((savedViews) => {
      res.json({ data: savedViews });
    })
    .catch(next);
});

app.put("/api/v1/users/:userId/saved-views/:viewId", (req, res, next) => {
  const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const viewId = Array.isArray(req.params.viewId) ? req.params.viewId[0] : req.params.viewId;
  const actor = req.context?.user;
  const parseResult = upsertSavedViewSchema.safeParse(req.body);

  if (!actor) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  if (!parseResult.success) {
    res.status(400).json({
      code: "validation_error",
      message: "Invalid saved view payload.",
      details: parseResult.error.flatten()
    });
    return;
  }

  void savedViewService
    .upsertSavedView(userId, viewId, parseResult.data, actor)
    .then((savedView) => {
      res.json({ data: savedView });
    })
    .catch(next);
});

app.delete("/api/v1/users/:userId/saved-views/:viewId", (req, res, next) => {
  const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const viewId = Array.isArray(req.params.viewId) ? req.params.viewId[0] : req.params.viewId;
  const actor = req.context?.user;

  if (!actor) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  void savedViewService
    .deleteSavedView(userId, viewId, actor)
    .then((deleted) => {
      if (!deleted) {
        res.status(404).json({
          code: "not_found",
          message: `Saved view ${viewId} was not found for user ${userId}.`
        });
        return;
      }

      res.status(204).send();
    })
    .catch(next);
});

app.get("/api/v1/equipment", (_req, res, next) => {
  void systemService
    .getEquipment()
    .then((equipment) => {
      res.json({ data: equipment });
    })
    .catch(next);
});

app.get("/api/v1/work-instructions", (_req, res, next) => {
  void workInstructionService
    .listWorkInstructions()
    .then((instructions) => {
      res.json({ data: instructions });
    })
    .catch(next);
});

app.post(
  "/api/v1/work-instructions",
  requireRole(["supervisor", "site_admin", "org_admin"]),
  (req, res, next) => {
    const parseResult = createWorkInstructionSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid work instruction payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void workInstructionService
      .createWorkInstruction(parseResult.data, actor)
      .then((instruction) => {
        publishRealtimeUpdate({
          eventType: "work_instruction.created",
          entityType: "work_instruction",
          entityId: instruction.id,
          actorId: actor.id,
          resources: ["workInstructions", "activityLog"],
          message: `Work instruction ${instruction.title} created.`
        });
        res.status(201).json({ data: instruction });
      })
      .catch(next);
  }
);

app.get("/api/v1/documents", (req, res, next) => {
  const status = req.query.status === "draft" || req.query.status === "published" ? req.query.status : undefined;
  const referenceType =
    req.query.referenceType === "sop" || req.query.referenceType === "policy" || req.query.referenceType === "manual"
      ? req.query.referenceType
      : undefined;
  const lineId = typeof req.query.lineId === "string" && req.query.lineId.length > 0 ? req.query.lineId : undefined;
  const ownerId = typeof req.query.ownerId === "string" && req.query.ownerId.length > 0 ? req.query.ownerId : undefined;
  const query = typeof req.query.query === "string" && req.query.query.length > 0 ? req.query.query : undefined;

  void documentService
    .listDocuments({
      status,
      referenceType,
      lineId,
      ownerId,
      query
    })
    .then((documents) => {
      res.json({ data: documents });
    })
    .catch(next);
});

app.post(
  "/api/v1/documents",
  requireRole(["quality_inspector", "supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createDocumentSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid document payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void documentService
      .createDocument(
        {
          ...parseResult.data,
          lineId: parseResult.data.lineId?.trim() || undefined,
          url: parseResult.data.url?.trim() || undefined
        },
        actor
      )
      .then((document) => {
        publishRealtimeUpdate({
          eventType: "document.created",
          entityType: "document",
          entityId: document.id,
          actorId: actor.id,
          resources: ["documents", "activityLog", "handoverTimeline"],
          message: `Document ${document.title} created.`
        });
        res.status(201).json({ data: document });
      })
      .catch(next);
  }
);

app.get("/api/v1/communications", (req, res, next) => {
  const channel =
    req.query.channel === "shift" || req.query.channel === "line" || req.query.channel === "broadcast"
      ? req.query.channel
      : undefined;
  const lineId = typeof req.query.lineId === "string" && req.query.lineId.length > 0 ? req.query.lineId : undefined;
  const shiftId =
    typeof req.query.shiftId === "string" && req.query.shiftId.length > 0 ? req.query.shiftId : undefined;
  const severity =
    req.query.severity === "info" || req.query.severity === "warning" || req.query.severity === "critical"
      ? req.query.severity
      : undefined;

  void communicationService
    .listMessages({
      channel,
      lineId,
      shiftId,
      severity
    })
    .then((messages) => {
      res.json({ data: messages });
    })
    .catch(next);
});

app.post(
  "/api/v1/communications",
  requireRole(["operator", "supervisor", "ehs_manager", "quality_inspector", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createCommunicationSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid communication payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void communicationService
      .createMessage(
        {
          ...parseResult.data,
          lineId: parseResult.data.lineId?.trim() || undefined,
          shiftId: parseResult.data.shiftId?.trim() || undefined
        },
        actor
      )
      .then((message) => {
        publishRealtimeUpdate({
          eventType: "communication.created",
          entityType: "communication",
          entityId: message.id,
          actorId: actor.id,
          resources: ["communications", "activityLog", "handoverTimeline"],
          message: "Team communication posted."
        });
        res.status(201).json({ data: message });
      })
      .catch(next);
  }
);

app.get("/api/v1/quality/checklists", (req, res, next) => {
  const lineId = typeof req.query.lineId === "string" && req.query.lineId.length > 0 ? req.query.lineId : undefined;
  const shiftId =
    typeof req.query.shiftId === "string" && req.query.shiftId.length > 0 ? req.query.shiftId : undefined;
  const status =
    req.query.status === "open" || req.query.status === "in_progress" || req.query.status === "completed"
      ? req.query.status
      : undefined;
  const ownerId = typeof req.query.ownerId === "string" && req.query.ownerId.length > 0 ? req.query.ownerId : undefined;

  void qualityService
    .listChecklists({
      lineId,
      shiftId,
      status,
      ownerId
    })
    .then((checklists) => {
      res.json({ data: checklists });
    })
    .catch(next);
});

app.post(
  "/api/v1/quality/checklists",
  requireRole(["quality_inspector", "supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createQualityChecklistSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid quality checklist payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void qualityService
      .createChecklist(
        {
          ...parseResult.data,
          notes: parseResult.data.notes?.trim()
        },
        actor
      )
      .then((checklist) => {
        publishRealtimeUpdate({
          eventType: "quality_checklist.created",
          entityType: "quality_checklist",
          entityId: checklist.id,
          actorId: actor.id,
          resources: ["qualityChecklists", "activityLog", "handoverTimeline"],
          message: `Quality checklist ${checklist.title} created.`
        });
        res.status(201).json({ data: checklist });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/quality/checklists/:checklistId/complete",
  requireRole(["operator", "quality_inspector", "supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = completeQualityChecklistSchema.safeParse(req.body);
    const checklistId = Array.isArray(req.params.checklistId) ? req.params.checklistId[0] : req.params.checklistId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid quality checklist completion payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void qualityService
      .completeChecklist(checklistId, parseResult.data, actor)
      .then((checklist) => {
        if (!checklist) {
          res.status(404).json({
            code: "not_found",
            message: `Quality checklist ${checklistId} was not found.`
          });
          return;
        }

        publishRealtimeUpdate({
          eventType: "quality_checklist.completed",
          entityType: "quality_checklist",
          entityId: checklist.id,
          actorId: actor.id,
          resources: ["qualityChecklists", "activityLog", "handoverTimeline", "overview"],
          message: `Quality checklist ${checklist.id} completed as ${checklist.overallResult}.`
        });

        res.json({ data: checklist });
      })
      .catch(next);
  }
);

app.get("/api/v1/tasks", (_req, res, next) => {
  void taskService
    .listTasks()
    .then((tasks) => {
      res.json({ data: tasks });
    })
    .catch(next);
});

app.post("/api/v1/tasks", requireRole(["supervisor", "site_admin", "org_admin"]), (req, res, next) => {
  const parseResult = createTaskSchema.safeParse(req.body);
  const actor = req.context?.user;

  if (!actor) {
    res.status(401).json({
      code: "unauthorized",
      message: "A valid SmartLine user context is required."
    });
    return;
  }

  if (!parseResult.success) {
    res.status(400).json({
      code: "validation_error",
      message: "Invalid task payload.",
      details: parseResult.error.flatten()
    });
    return;
  }

  void taskService
    .createTask(parseResult.data, actor)
    .then((task) => {
      publishRealtimeUpdate({
        eventType: "task.created",
        entityType: "task",
        entityId: task.id,
        actorId: actor.id,
        resources: ["overview", "tasks", "handoverTimeline", "activityLog"],
        message: `Task ${task.title} assigned.`
      });
      res.status(201).json({ data: task });
    })
    .catch(next);
});

app.get("/api/v1/safety/incidents", (_req, res, next) => {
  void incidentService
    .listIncidents()
    .then((incidents) => {
      res.json({ data: incidents });
    })
    .catch(next);
});

app.post(
  "/api/v1/safety/incidents",
  requireRole(["operator", "supervisor", "ehs_manager", "site_admin", "org_admin"]),
  (req, res, next) => {
    const parseResult = createSafetyIncidentSchema.safeParse(req.body);
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid incident payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void incidentService
      .createIncident(parseResult.data, actor)
      .then((incident) => {
        publishRealtimeUpdate({
          eventType: "incident.created",
          entityType: "incident",
          entityId: incident.id,
          actorId: actor.id,
          resources: ["overview", "incidents", "handoverTimeline", "activityLog"],
          message: `Incident ${incident.type} reported on ${incident.line}.`
        });
        res.status(201).json({ data: incident });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/safety/incidents/:incidentId/status",
  requireRole(["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = updateIncidentStatusSchema.safeParse(req.body);
    const incidentId = Array.isArray(req.params.incidentId) ? req.params.incidentId[0] : req.params.incidentId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid incident status payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void incidentService
      .transitionIncidentStatus(incidentId, parseResult.data.status, parseResult.data.note, actor)
      .then((result) => {
        if (!result) {
          res.status(404).json({
            code: "not_found",
            message: `Incident ${incidentId} was not found.`
          });
          return;
        }

        res.json({
          data: result
        });
        publishRealtimeUpdate({
          eventType: "incident.status_changed",
          entityType: "incident",
          entityId: result.incidentId,
          actorId: actor.id,
          resources: ["overview", "incidents", "handoverTimeline", "activityLog"],
          message: `Incident ${result.incidentId} moved to ${result.status}.`
        });
      })
      .catch(next);
  }
);

app.get("/api/v1/safety/corrective-actions", (req, res, next) => {
  const incidentId = typeof req.query.incidentId === "string" ? req.query.incidentId : undefined;

  void correctiveActionService
    .listCorrectiveActions(incidentId)
    .then((actions) => {
      res.json({ data: actions });
    })
    .catch(next);
});

app.post(
  "/api/v1/safety/incidents/:incidentId/corrective-actions",
  requireRole(["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = createCorrectiveActionSchema.safeParse(req.body);
    const incidentId = Array.isArray(req.params.incidentId) ? req.params.incidentId[0] : req.params.incidentId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid corrective action payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void correctiveActionService
      .createCorrectiveAction(incidentId, parseResult.data, actor)
      .then((action) => {
        publishRealtimeUpdate({
          eventType: "corrective_action.created",
          entityType: "corrective_action",
          entityId: action.id,
          actorId: actor.id,
          resources: ["overview", "incidents", "correctiveActions", "handoverTimeline", "activityLog"],
          message: `Corrective action ${action.title} created.`
        });
        res.status(201).json({ data: action });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/safety/corrective-actions/:actionId",
  requireRole(["operator", "supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = updateCorrectiveActionSchema.safeParse(req.body);
    const actionId = Array.isArray(req.params.actionId) ? req.params.actionId[0] : req.params.actionId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid corrective action update payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void correctiveActionService
      .updateCorrectiveAction(actionId, parseResult.data, actor)
      .then((action) => {
        if (!action) {
          res.status(404).json({
            code: "not_found",
            message: `Corrective action ${actionId} was not found.`
          });
          return;
        }

        publishRealtimeUpdate({
          eventType: "corrective_action.updated",
          entityType: "corrective_action",
          entityId: action.id,
          actorId: actor.id,
          resources: ["overview", "incidents", "correctiveActions", "handoverTimeline", "activityLog"],
          message: `Corrective action ${action.id} updated.`
        });

        res.json({ data: action });
      })
      .catch(next);
  }
);

app.get("/api/v1/activity-log", (_req, res, next) => {
  void systemService
    .getActivityLog()
    .then((activityLog) => {
      res.json({ data: activityLog });
    })
    .catch(next);
});

app.get("/api/v1/timeline/handover", (req, res, next) => {
  const lineId = typeof req.query.lineId === "string" && req.query.lineId.length > 0 ? req.query.lineId : undefined;
  const shiftId =
    typeof req.query.shiftId === "string" && req.query.shiftId.length > 0 ? req.query.shiftId : undefined;
  const source =
    req.query.source === "task" ||
    req.query.source === "incident" ||
    req.query.source === "corrective_action" ||
    req.query.source === "activity"
      ? req.query.source
      : undefined;
  const parsedLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
  const limit = Number.isFinite(parsedLimit) ? parsedLimit : undefined;

  void systemService
    .getHandoverTimeline({
      lineId,
      shiftId,
      source,
      limit
    })
    .then((events) => {
      res.json({ data: events });
    })
    .catch(next);
});

app.post(
  "/api/v1/tasks/:taskId/complete",
  requireRole(["operator", "supervisor", "site_admin", "org_admin"]),
  (req, res, next) => {
    const parseResult = completeTaskSchema.safeParse(req.body);
    const taskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid task completion payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void taskService
      .completeTask(taskId, parseResult.data.result, parseResult.data.notes, actor)
      .then((result) => {
        if (!result) {
          res.status(404).json({
            code: "not_found",
            message: `Task ${taskId} was not found.`
          });
          return;
        }

        res.json({
          data: result
        });
        publishRealtimeUpdate({
          eventType: "task.completed",
          entityType: "task",
          entityId: result.taskId,
          actorId: actor.id,
          resources: ["overview", "tasks", "handoverTimeline", "activityLog"],
          message: `Task ${result.taskId} completed.`
        });
      })
      .catch(next);
  }
);

app.post(
  "/api/v1/tasks/:taskId/status",
  requireRole(["operator", "supervisor", "site_admin", "org_admin", "plant_manager"]),
  (req, res, next) => {
    const parseResult = updateTaskStatusSchema.safeParse(req.body);
    const taskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
    const actor = req.context?.user;

    if (!actor) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!parseResult.success) {
      res.status(400).json({
        code: "validation_error",
        message: "Invalid task status payload.",
        details: parseResult.error.flatten()
      });
      return;
    }

    void taskService
      .transitionTaskStatus(taskId, parseResult.data.status, parseResult.data.reason, actor)
      .then((result) => {
        if (!result) {
          res.status(404).json({
            code: "not_found",
            message: `Task ${taskId} was not found.`
          });
          return;
        }

        res.json({
          data: result
        });
        publishRealtimeUpdate({
          eventType: "task.status_changed",
          entityType: "task",
          entityId: result.taskId,
          actorId: actor.id,
          resources: ["overview", "tasks", "handoverTimeline", "activityLog"],
          message: `Task ${result.taskId} moved to ${result.status}.`
        });
      })
      .catch(next);
  }
);

app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ServiceError) {
    res.status(error.statusCode).json({
      code: error.code,
      message: error.message
    });
    return;
  }

  res.status(500).json({
    code: "internal_error",
    message: error.message
  });
});

app.use((req, res) => {
  res.status(404).json({
    code: "not_found",
    message: `No route found for ${req.method} ${req.path}.`
  });
});

export { app };
