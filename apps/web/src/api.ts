const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const DEMO_OPERATOR_ID = "usr_ava";
const DEMO_SUPERVISOR_ID = "usr_jonah";
let authToken = "";
type ApiMessage = { message?: string; error?: string };

function getStreamUrl(): string {
  const base = API_BASE_URL.endsWith("/api/v1")
    ? `${API_BASE_URL}/stream`
    : `${API_BASE_URL.replace(/\/$/, "")}/stream`;

  if (!authToken) {
    return base;
  }

  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}token=${encodeURIComponent(authToken)}`;
}

function buildHeaders(input?: {
  userId?: string;
  includeJsonContentType?: boolean;
}): HeadersInit {
  const headers: Record<string, string> = {};

  if (input?.includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  if (input?.userId) {
    headers["x-user-id"] = input.userId;
  }

  return headers;
}

async function readResponseBody<T>(response: Response): Promise<(T & ApiMessage) | ApiMessage | undefined> {
  const rawBody = await response.text();

  if (!rawBody) {
    return undefined;
  }

  try {
    return JSON.parse(rawBody) as T & ApiMessage;
  } catch {
    return { message: rawBody.trim() };
  }
}

function toRequestError(response: Response, responseBody: unknown): Error {
  if (responseBody && typeof responseBody === "object") {
    const maybeMessage =
      "message" in responseBody && typeof responseBody.message === "string"
        ? responseBody.message
        : "error" in responseBody && typeof responseBody.error === "string"
          ? responseBody.error
          : undefined;

    if (maybeMessage && maybeMessage.trim().length > 0) {
      return new Error(maybeMessage);
    }
  }

  return new Error(`Request failed: ${response.status}`);
}

async function fetchJson<T>(path: string, userId?: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: buildHeaders({ userId })
  });

  const responseBody = await readResponseBody<T>(response);

  if (!response.ok) {
    throw toRequestError(response, responseBody);
  }

  if (!responseBody) {
    throw new Error(`Empty response body for ${path}`);
  }

  return responseBody as T;
}

async function postJson<T>(path: string, payload: unknown, userId: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: buildHeaders({
      userId,
      includeJsonContentType: true
    }),
    body: JSON.stringify(payload)
  });

  const responseBody = await readResponseBody<T>(response);

  if (!response.ok) {
    throw toRequestError(response, responseBody);
  }

  if (!responseBody) {
    throw new Error(`Empty response body for ${path}`);
  }

  return responseBody as T;
}

async function putJson<T>(path: string, payload: unknown, userId: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "PUT",
    headers: buildHeaders({
      userId,
      includeJsonContentType: true
    }),
    body: JSON.stringify(payload)
  });

  const responseBody = await readResponseBody<T>(response);

  if (!response.ok) {
    throw toRequestError(response, responseBody);
  }

  if (!responseBody) {
    throw new Error(`Empty response body for ${path}`);
  }

  return responseBody as T;
}

async function patchJson<T>(path: string, payload: unknown, userId?: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "PATCH",
    headers: buildHeaders({
      userId,
      includeJsonContentType: true
    }),
    body: JSON.stringify(payload)
  });

  const responseBody = await readResponseBody<T>(response);

  if (!response.ok) {
    throw toRequestError(response, responseBody);
  }

  if (!responseBody) {
    throw new Error(`Empty response body for ${path}`);
  }

  return responseBody as T;
}

async function deleteRequest(path: string, userId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "DELETE",
    headers: buildHeaders({ userId })
  });

  if (!response.ok) {
    const responseBody = await readResponseBody(response);
    throw toRequestError(response, responseBody);
  }
}

async function postWithoutBody(path: string, userId?: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: buildHeaders({ userId })
  });

  if (!response.ok) {
    const responseBody = await readResponseBody(response);
    throw toRequestError(response, responseBody);
  }
}

export const api = {
  setAuthToken: (token: string) => {
    authToken = token.trim();
  },
  clearAuthToken: () => {
    authToken = "";
  },
  me: () => fetchJson<import("./types").AuthContext>("/auth/me"),
  login: (payload: { email: string; password: string }) =>
    postJson<{ data: import("./types").AuthSession }>("/auth/login", payload, ""),
  signup: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) =>
    postJson<{ data: import("./types").AuthSession }>(
      "/auth/signup",
      {
        ...payload,
        role: "operator"
      },
      ""
    ),
  logout: () => postWithoutBody("/auth/logout"),
  updateMyProfile: (
    payload: {
      firstName?: string;
      lastName?: string;
      line?: string;
      shift?: string;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => patchJson<{ data: { user: import("./types").User; email: string | null } }>("/users/me/profile", payload, actorId),
  systemContext: () => fetchJson<import("./types").OrganizationContext>("/system/context"),
  organizationWorkspace: () => fetchJson<{ data: import("./types").OrganizationWorkspace }>("/organization/workspace"),
  updateOrganization: (
    payload: {
      name?: string;
      siteName?: string;
      timezone?: string;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => patchJson<{ data: import("./types").OrganizationContext["organization"] }>("/organization", payload, actorId),
  createSite: (
    payload: {
      name: string;
      code: string;
      status: "active" | "inactive";
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: import("./types").OrganizationContext["sites"][number] }>("/organization/sites", payload, actorId),
  createLine: (
    payload: {
      siteId: string;
      name: string;
      status: "running" | "down" | "maintenance" | "idle";
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: import("./types").OrganizationContext["lines"][number] }>("/organization/lines", payload, actorId),
  createShift: (
    payload: {
      siteId: string;
      name: string;
      startsAt: string;
      endsAt: string;
      status: "scheduled" | "in_progress" | "completed";
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: import("./types").OrganizationContext["shifts"][number] }>("/organization/shifts", payload, actorId),
  createManagedUser: (
    payload: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      role: string;
      line?: string;
      shift?: string;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: { user: import("./types").User; email: string } }>("/organization/users", payload, actorId),
  overview: () => fetchJson<{ data: import("./types").DashboardOverview }>("/dashboard/overview"),
  users: () => fetchJson<{ data: import("./types").User[] }>("/users"),
  savedViews: (userId: string, actorId = userId) =>
    fetchJson<{ data: import("./types").SavedViewRecord[] }>(
      `/users/${encodeURIComponent(userId)}/saved-views`,
      actorId
    ),
  tasks: () => fetchJson<{ data: import("./types").Task[] }>("/tasks"),
  incidents: () => fetchJson<{ data: import("./types").SafetyIncident[] }>("/safety/incidents"),
  correctiveActions: (incidentId?: string) =>
    fetchJson<{ data: import("./types").IncidentCorrectiveAction[] }>(
      `/safety/corrective-actions${incidentId ? `?incidentId=${encodeURIComponent(incidentId)}` : ""}`
    ),
  equipment: () => fetchJson<{ data: import("./types").Equipment[] }>("/equipment"),
  workInstructions: () => fetchJson<{ data: import("./types").WorkInstruction[] }>("/work-instructions"),
  documents: (params?: {
    status?: "draft" | "published";
    referenceType?: "sop" | "policy" | "manual";
    lineId?: string;
    ownerId?: string;
    query?: string;
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.status) {
      searchParams.set("status", params.status);
    }

    if (params?.referenceType) {
      searchParams.set("referenceType", params.referenceType);
    }

    if (params?.lineId) {
      searchParams.set("lineId", params.lineId);
    }

    if (params?.ownerId) {
      searchParams.set("ownerId", params.ownerId);
    }

    if (params?.query) {
      searchParams.set("query", params.query);
    }

    const query = searchParams.toString();
    return fetchJson<{ data: import("./types").DocumentRecord[] }>(`/documents${query ? `?${query}` : ""}`);
  },
  communications: (params?: {
    channel?: "shift" | "line" | "broadcast";
    lineId?: string;
    shiftId?: string;
    severity?: "info" | "warning" | "critical";
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.channel) {
      searchParams.set("channel", params.channel);
    }

    if (params?.lineId) {
      searchParams.set("lineId", params.lineId);
    }

    if (params?.shiftId) {
      searchParams.set("shiftId", params.shiftId);
    }

    if (params?.severity) {
      searchParams.set("severity", params.severity);
    }

    const query = searchParams.toString();
    return fetchJson<{ data: import("./types").CommunicationMessage[] }>(
      `/communications${query ? `?${query}` : ""}`
    );
  },
  qualityChecklists: (params?: {
    lineId?: string;
    shiftId?: string;
    status?: "open" | "in_progress" | "completed";
    ownerId?: string;
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.lineId) {
      searchParams.set("lineId", params.lineId);
    }

    if (params?.shiftId) {
      searchParams.set("shiftId", params.shiftId);
    }

    if (params?.status) {
      searchParams.set("status", params.status);
    }

    if (params?.ownerId) {
      searchParams.set("ownerId", params.ownerId);
    }

    const query = searchParams.toString();
    return fetchJson<{ data: import("./types").QualityChecklist[] }>(
      `/quality/checklists${query ? `?${query}` : ""}`
    );
  },
  activityLog: () => fetchJson<{ data: import("./types").ActivityLogEntry[] }>("/activity-log"),
  handoverTimeline: (params?: {
    lineId?: string;
    shiftId?: string;
    source?: "task" | "incident" | "corrective_action" | "activity";
    limit?: number;
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.lineId) {
      searchParams.set("lineId", params.lineId);
    }

    if (params?.shiftId) {
      searchParams.set("shiftId", params.shiftId);
    }

    if (params?.source) {
      searchParams.set("source", params.source);
    }

    if (params?.limit) {
      searchParams.set("limit", String(params.limit));
    }

    const query = searchParams.toString();

    return fetchJson<{ data: import("./types").HandoverTimelineEvent[] }>(
      `/timeline/handover${query ? `?${query}` : ""}`
    );
  },
  completeTask: (
    taskId: string,
    payload: { result: "pass" | "fail"; notes?: string },
    actorId = DEMO_OPERATOR_ID
  ) =>
    postJson<{ data: { taskId: string; status: string; completedAt: string; result: "pass" | "fail"; notes?: string } }>(
      `/tasks/${taskId}/complete`,
      payload,
      actorId
    ),
  updateTaskStatus: (
    taskId: string,
    payload: { status: "in_progress" | "blocked" | "canceled"; reason?: string },
    actorId = DEMO_OPERATOR_ID
  ) =>
    postJson<{ data: { taskId: string; status: string; updatedAt: string; reason?: string } }>(
      `/tasks/${taskId}/status`,
      payload,
      actorId
    ),
  createTask: (payload: {
    title: string;
    description: string;
    priority: string;
    assigneeId: string;
    equipmentId: string;
    lineId: string;
    shiftId: string;
    workInstructionId: string;
    dueAt: string;
    estimatedMinutes: number;
  }, actorId = DEMO_SUPERVISOR_ID) =>
    postJson<{ data: import("./types").Task }>("/tasks", payload, actorId),
  createIncident: (payload: {
    type: string;
    severity: string;
    lineId: string;
    description: string;
  }, actorId = DEMO_OPERATOR_ID) =>
    postJson<{ data: import("./types").SafetyIncident }>("/safety/incidents", payload, actorId),
  updateIncidentStatus: (
    incidentId: string,
    payload: { status: "under_review" | "closed"; note?: string },
    actorId = DEMO_SUPERVISOR_ID
  ) =>
    postJson<{ data: { incidentId: string; status: string; updatedAt: string; note?: string } }>(
      `/safety/incidents/${incidentId}/status`,
      payload,
      actorId
    ),
  createCorrectiveAction: (
    incidentId: string,
    payload: {
      ownerId: string;
      title: string;
      description?: string;
      dueAt: string;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) =>
    postJson<{ data: import("./types").IncidentCorrectiveAction }>(
      `/safety/incidents/${incidentId}/corrective-actions`,
      payload,
      actorId
    ),
  updateCorrectiveAction: (
    actionId: string,
    payload: {
      status?: "open" | "in_progress" | "completed";
      verificationStatus?: "pending" | "verified";
      note?: string;
    },
    actorId = DEMO_OPERATOR_ID
  ) =>
    postJson<{ data: import("./types").IncidentCorrectiveAction }>(
      `/safety/corrective-actions/${actionId}`,
      payload,
      actorId
    ),
  createCommunication: (
    payload: {
      channel: "shift" | "line" | "broadcast";
      lineId?: string;
      shiftId?: string;
      severity: "info" | "warning" | "critical";
      message: string;
    },
    actorId = DEMO_OPERATOR_ID
  ) => postJson<{ data: import("./types").CommunicationMessage }>("/communications", payload, actorId),
  createQualityChecklist: (
    payload: {
      title: string;
      template: string;
      lineId: string;
      shiftId: string;
      ownerId: string;
      notes?: string;
      items: Array<{
        label: string;
        result?: "pending" | "pass" | "fail" | "na";
        note?: string;
      }>;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: import("./types").QualityChecklist }>("/quality/checklists", payload, actorId),
  completeQualityChecklist: (
    checklistId: string,
    payload: {
      overallResult: "pass" | "fail";
      notes?: string;
      itemResults?: Array<{
        itemId: string;
        result: "pending" | "pass" | "fail" | "na";
        note?: string;
      }>;
    },
    actorId = DEMO_OPERATOR_ID
  ) =>
    postJson<{ data: import("./types").QualityChecklist }>(
      `/quality/checklists/${checklistId}/complete`,
      payload,
      actorId
    ),
  createDocument: (
    payload: {
      title: string;
      category: string;
      referenceType: "sop" | "policy" | "manual";
      status: "draft" | "published";
      ownerId: string;
      lineId?: string;
      url?: string;
    },
    actorId = DEMO_SUPERVISOR_ID
  ) => postJson<{ data: import("./types").DocumentRecord }>("/documents", payload, actorId),
  upsertSavedView: (
    userId: string,
    viewId: string,
    payload: {
      scope: import("./types").SavedViewScope;
      name: string;
      filters: Record<string, string>;
    },
    actorId = userId
  ) =>
    putJson<{ data: import("./types").SavedViewRecord }>(
      `/users/${encodeURIComponent(userId)}/saved-views/${encodeURIComponent(viewId)}`,
      payload,
      actorId
    ),
  deleteSavedView: (userId: string, viewId: string, actorId = userId) =>
    deleteRequest(`/users/${encodeURIComponent(userId)}/saved-views/${encodeURIComponent(viewId)}`, actorId),
  subscribeToUpdates: (
    onUpdate: (event: import("./types").RealtimeUpdateEvent) => void,
    onError?: (error: Event) => void
  ) => {
    if (typeof window === "undefined" || typeof window.EventSource === "undefined") {
      return () => undefined;
    }

    const stream = new EventSource(getStreamUrl());

    const handleUpdate = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data) as import("./types").RealtimeUpdateEvent;
        onUpdate(payload);
      } catch {
        // Ignore malformed events and keep stream alive.
      }
    };

    const handleError = (event: Event) => {
      if (onError) {
        onError(event);
      }
    };

    stream.addEventListener("smartline.update", handleUpdate as EventListener);
    stream.addEventListener("error", handleError);

    return () => {
      stream.removeEventListener("smartline.update", handleUpdate as EventListener);
      stream.removeEventListener("error", handleError);
      stream.close();
    };
  }
};
