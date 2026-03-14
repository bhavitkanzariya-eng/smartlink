import { useEffect, useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import { api } from "./api";
import type {
  ActivityLogEntry,
  CommunicationMessage,
  DashboardOverview,
  DocumentRecord,
  Equipment,
  HandoverTimelineEvent,
  IncidentCorrectiveAction,
  OrganizationContext,
  QualityChecklist,
  RealtimeUpdateEvent,
  SafetyIncident,
  SavedViewRecord,
  SavedViewScope,
  Task,
  User,
  WorkInstruction
} from "./types";

const NAV_ITEMS = [
  {
    id: "overview",
    label: "Overview",
    subtitle: "Operations pulse"
  },
  {
    id: "tasks",
    label: "Tasks",
    subtitle: "Execution control"
  },
  {
    id: "incidents",
    label: "Incidents",
    subtitle: "Safety escalation"
  },
  {
    id: "sops",
    label: "SOPs",
    subtitle: "Controlled docs"
  },
  {
    id: "team",
    label: "Team",
    subtitle: "Shift visibility"
  },
  {
    id: "handover",
    label: "Handover",
    subtitle: "Shift timeline"
  }
] as const;

type PageId = (typeof NAV_ITEMS)[number]["id"];
type TaskTransitionStatus = "in_progress" | "blocked" | "canceled";
type TaskPriority = "low" | "medium" | "high" | "critical";
type IncidentSeverity = "low" | "medium" | "high" | "critical";
type TaskStatusFilter = "all" | "draft" | "assigned" | "in_progress" | "blocked" | "completed" | "canceled";
type IncidentStatusFilter = "all" | "open" | "under_review" | "closed";
type IncidentSeverityFilter = "all" | IncidentSeverity;
type TimelineSourceFilter = "all" | "task" | "incident" | "corrective_action" | "activity";
type LiveSyncState = "connecting" | "live" | "degraded";
type LineContext = OrganizationContext["lines"][number];

const ACTIVE_USER_STORAGE_KEY = "smartline.activeUserId.v1";
const TASK_FILTER_STORAGE_KEY = "smartline.taskFilters.v1";
const INCIDENT_FILTER_STORAGE_KEY = "smartline.incidentFilters.v1";
const HANDOVER_FILTER_STORAGE_KEY = "smartline.handoverFilters.v1";
const SAVED_VIEWS_STORAGE_KEY = "smartline.savedViews.v1";
const ACCESSIBILITY_PREFS_STORAGE_KEY = "smartline.accessibilityPrefsByUser.v1";
const DEFAULT_ACCESSIBILITY_PREFS_OWNER = "__default__";
const SESSION_TOKEN_STORAGE_KEY = "smartline.sessionToken.v1";

const roleDefaultPage: Record<string, PageId> = {
  operator: "tasks",
  supervisor: "tasks",
  ehs_manager: "incidents",
  quality_inspector: "incidents",
  plant_manager: "overview",
  site_admin: "overview",
  org_admin: "overview"
};

const taskCreatorRoles = ["supervisor", "site_admin", "org_admin", "plant_manager"];
const incidentManagerRoles = ["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"];
const correctiveManagerRoles = ["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"];
const correctiveVerifierRoles = ["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"];
const qualityManagerRoles = ["quality_inspector", "supervisor", "site_admin", "org_admin", "plant_manager"];
const organizationManagerRoles = ["supervisor", "site_admin", "org_admin", "plant_manager"];
const organizationUserManagerRoles = ["site_admin", "org_admin", "plant_manager"];
const personaSwitcherRoles = ["supervisor", "ehs_manager", "site_admin", "org_admin", "plant_manager"];

const rolePresetSummary: Record<string, string> = {
  operator: "My active tasks + task timeline focus",
  supervisor: "Blocked tasks + open incidents",
  ehs_manager: "Safety incident queue + corrective timeline",
  quality_inspector: "Incident quality checks + activity timeline",
  plant_manager: "All operations overview + critical timeline",
  site_admin: "All operations overview + critical timeline",
  org_admin: "All operations overview + critical timeline"
};

interface ScreenState {
  context?: OrganizationContext;
  overview?: DashboardOverview;
  users: User[];
  tasks: Task[];
  incidents: SafetyIncident[];
  correctiveActions: IncidentCorrectiveAction[];
  communications: CommunicationMessage[];
  qualityChecklists: QualityChecklist[];
  documents: DocumentRecord[];
  handoverTimeline: HandoverTimelineEvent[];
  equipment: Equipment[];
  workInstructions: WorkInstruction[];
  activityLog: ActivityLogEntry[];
}

interface TaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  estimatedMinutes: number;
  assigneeId: string;
  equipmentId: string;
  lineId: string;
  shiftId: string;
  workInstructionId: string;
}

interface IncidentDraft {
  type: string;
  severity: IncidentSeverity;
  lineId: string;
  description: string;
}

interface CorrectiveActionDraft {
  incidentId: string;
  ownerId: string;
  title: string;
  description: string;
  dueAt: string;
}

interface AuthDraft {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

interface ProfileDraft {
  firstName: string;
  lastName: string;
  line: string;
  shift: string;
}

interface OrganizationDraft {
  name: string;
  siteName: string;
  timezone: string;
}

interface SiteDraft {
  name: string;
  code: string;
  status: "active" | "inactive";
}

interface LineDraft {
  siteId: string;
  name: string;
  status: "running" | "down" | "maintenance" | "idle";
}

interface ShiftDraft {
  siteId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "in_progress" | "completed";
}

interface ManagedUserDraft {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: string;
  line: string;
  shift: string;
}

interface CommunicationDraft {
  channel: "shift" | "line" | "broadcast";
  lineId: string;
  shiftId: string;
  severity: "info" | "warning" | "critical";
  message: string;
}

interface QualityChecklistDraft {
  title: string;
  template: string;
  lineId: string;
  shiftId: string;
  ownerId: string;
  notes: string;
  itemLabels: string;
}

interface DocumentDraft {
  title: string;
  category: string;
  referenceType: "sop" | "policy" | "manual";
  status: "draft" | "published";
  ownerId: string;
  lineId: string;
  url: string;
}

interface TaskFilters {
  status: TaskStatusFilter;
  lineId: string;
  assigneeId: string;
  query: string;
}

interface IncidentFilters {
  status: IncidentStatusFilter;
  severity: IncidentSeverityFilter;
  lineId: string;
  query: string;
}

interface HandoverFilters {
  source: TimelineSourceFilter;
  lineId: string;
  shiftId: string;
  query: string;
}

interface SavedFilterView<T> {
  id: string;
  name: string;
  filters: T;
  createdAt: string;
  updatedAt: string;
}

interface PersonaSavedViews {
  tasks: SavedFilterView<TaskFilters>[];
  incidents: SavedFilterView<IncidentFilters>[];
  handover: SavedFilterView<HandoverFilters>[];
}

type SavedViewsByUser = Record<string, PersonaSavedViews>;

interface SavedViewSelections {
  tasks: string;
  incidents: string;
  handover: string;
}

interface SavedViewDraftNames {
  tasks: string;
  incidents: string;
  handover: string;
}

interface AccessibilityPreferences {
  highContrast: boolean;
  largeTouch: boolean;
  reducedMotion: boolean;
}

type AccessibilityPreferencesByUser = Record<string, AccessibilityPreferences>;

const defaultTaskFilters: TaskFilters = {
  status: "all",
  lineId: "all",
  assigneeId: "all",
  query: ""
};

const defaultIncidentFilters: IncidentFilters = {
  status: "all",
  severity: "all",
  lineId: "all",
  query: ""
};

const defaultHandoverFilters: HandoverFilters = {
  source: "all",
  lineId: "all",
  shiftId: "all",
  query: ""
};

const emptySavedViews: PersonaSavedViews = {
  tasks: [],
  incidents: [],
  handover: []
};

const defaultSavedViewSelections: SavedViewSelections = {
  tasks: "",
  incidents: "",
  handover: ""
};

const defaultSavedViewDraftNames: SavedViewDraftNames = {
  tasks: "",
  incidents: "",
  handover: ""
};

const defaultAccessibilityPreferences: AccessibilityPreferences = {
  highContrast: false,
  largeTouch: false,
  reducedMotion: false
};

const emptyState: ScreenState = {
  users: [],
  tasks: [],
  incidents: [],
  correctiveActions: [],
  communications: [],
  qualityChecklists: [],
  documents: [],
  handoverTimeline: [],
  equipment: [],
  workInstructions: [],
  activityLog: []
};

const pageCopy: Record<PageId, { title: string; summary: string }> = {
  overview: {
    title: "Factory Command Center",
    summary: "Glanceable floor performance, immediate risks, and intervention guidance."
  },
  tasks: {
    title: "Task Operations",
    summary: "Start, block, cancel, or complete frontline work with clear ownership."
  },
  incidents: {
    title: "Incident Desk",
    summary: "Capture hazards quickly and monitor unresolved safety and quality events."
  },
  sops: {
    title: "SOP Library",
    summary: "Find published instructions with version context and estimated effort."
  },
  team: {
    title: "Shift Team View",
    summary: "Track who is on the floor and recent actions across critical workflows."
  },
  handover: {
    title: "Shift Handover Timeline",
    summary: "Chronological handover feed across tasks, incidents, corrective actions, and floor activity."
  }
};

const mobileNavMeta: Record<PageId, { label: string; icon: string }> = {
  overview: { label: "Home", icon: "O" },
  tasks: { label: "Tasks", icon: "T" },
  incidents: { label: "Alerts", icon: "A" },
  sops: { label: "SOPs", icon: "S" },
  team: { label: "Team", icon: "U" },
  handover: { label: "Shift", icon: "H" }
};

function getPageFromHash(hash: string): PageId {
  const value = hash.replace("#/", "").replace("#", "").trim();
  return NAV_ITEMS.some((item) => item.id === value) ? (value as PageId) : "overview";
}

function App() {
  const [state, setState] = useState<ScreenState>(emptyState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authBootstrapping, setAuthBootstrapping] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authUserId, setAuthUserId] = useState("");
  const [sessionToken, setSessionToken] = useState<string>(() => readStoredString(SESSION_TOKEN_STORAGE_KEY, ""));
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authDraft, setAuthDraft] = useState<AuthDraft>({
    firstName: "",
    lastName: "",
    email: "jonah.reed@smartline.demo",
    password: "SmartLine@123"
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [busyCorrectiveActionId, setBusyCorrectiveActionId] = useState<string | null>(null);
  const [busyQualityChecklistId, setBusyQualityChecklistId] = useState<string | null>(null);
  const [busyOrganizationAction, setBusyOrganizationAction] = useState<string | null>(null);
  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({});
  const [incidentNotes, setIncidentNotes] = useState<Record<string, string>>({});
  const [correctiveActionNotes, setCorrectiveActionNotes] = useState<Record<string, string>>({});
  const [qualityChecklistNotes, setQualityChecklistNotes] = useState<Record<string, string>>({});
  const [activeUserId, setActiveUserId] = useState<string>(() => readStoredString(ACTIVE_USER_STORAGE_KEY, ""));
  const [page, setPage] = useState<PageId>(() =>
    typeof window === "undefined" ? "overview" : getPageFromHash(window.location.hash)
  );
  const [taskFilters, setTaskFilters] = useState<TaskFilters>(() =>
    readStoredJson<TaskFilters>(TASK_FILTER_STORAGE_KEY, defaultTaskFilters)
  );
  const [incidentFilters, setIncidentFilters] = useState<IncidentFilters>(() =>
    readStoredJson<IncidentFilters>(INCIDENT_FILTER_STORAGE_KEY, defaultIncidentFilters)
  );
  const [handoverFilters, setHandoverFilters] = useState<HandoverFilters>(() =>
    readStoredJson<HandoverFilters>(HANDOVER_FILTER_STORAGE_KEY, defaultHandoverFilters)
  );
  const [savedViewsByUser, setSavedViewsByUser] = useState<SavedViewsByUser>(() =>
    readStoredJson<SavedViewsByUser>(SAVED_VIEWS_STORAGE_KEY, {})
  );
  const [accessibilityPreferencesByUser, setAccessibilityPreferencesByUser] = useState<AccessibilityPreferencesByUser>(
    () => readStoredJson<AccessibilityPreferencesByUser>(ACCESSIBILITY_PREFS_STORAGE_KEY, {})
  );
  const [selectedSavedViewIds, setSelectedSavedViewIds] = useState<SavedViewSelections>(
    defaultSavedViewSelections
  );
  const [savedViewDraftNames, setSavedViewDraftNames] = useState<SavedViewDraftNames>(
    defaultSavedViewDraftNames
  );
  const [activePresetSummary, setActivePresetSummary] = useState("Custom");
  const [mobileActionSheetOpen, setMobileActionSheetOpen] = useState(false);
  const [liveSyncState, setLiveSyncState] = useState<LiveSyncState>("connecting");
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState("");
  const [taskDraft, setTaskDraft] = useState<TaskDraft>({
    title: "",
    description: "",
    priority: "medium",
    estimatedMinutes: 10,
    assigneeId: "",
    equipmentId: "",
    lineId: "",
    shiftId: "",
    workInstructionId: ""
  });
  const [incidentDraft, setIncidentDraft] = useState<IncidentDraft>({
    type: "spill",
    severity: "medium",
    lineId: "",
    description: ""
  });
  const [correctiveActionDraft, setCorrectiveActionDraft] = useState<CorrectiveActionDraft>({
    incidentId: "",
    ownerId: "",
    title: "",
    description: "",
    dueAt: ""
  });
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>({
    firstName: "",
    lastName: "",
    line: "",
    shift: ""
  });
  const [organizationDraft, setOrganizationDraft] = useState<OrganizationDraft>({
    name: "",
    siteName: "",
    timezone: ""
  });
  const [siteDraft, setSiteDraft] = useState<SiteDraft>({
    name: "",
    code: "",
    status: "active"
  });
  const [lineDraft, setLineDraft] = useState<LineDraft>({
    siteId: "",
    name: "",
    status: "running"
  });
  const [shiftDraft, setShiftDraft] = useState<ShiftDraft>({
    siteId: "",
    name: "",
    startsAt: "",
    endsAt: "",
    status: "scheduled"
  });
  const [managedUserDraft, setManagedUserDraft] = useState<ManagedUserDraft>({
    firstName: "",
    lastName: "",
    email: "",
    password: "SmartLine@123",
    role: "operator",
    line: "",
    shift: ""
  });
  const [communicationDraft, setCommunicationDraft] = useState<CommunicationDraft>({
    channel: "shift",
    lineId: "",
    shiftId: "",
    severity: "info",
    message: ""
  });
  const [qualityChecklistDraft, setQualityChecklistDraft] = useState<QualityChecklistDraft>({
    title: "",
    template: "startup_quality_v1",
    lineId: "",
    shiftId: "",
    ownerId: "",
    notes: "",
    itemLabels: "Seal integrity verified\nCode print legibility verified\nRandom weight check complete"
  });
  const [documentDraft, setDocumentDraft] = useState<DocumentDraft>({
    title: "",
    category: "operations",
    referenceType: "sop",
    status: "draft",
    ownerId: "",
    lineId: "",
    url: ""
  });
  const [sopFilter, setSopFilter] = useState("");

  async function refreshData(options?: { silent?: boolean; force?: boolean }): Promise<void> {
    if (!isAuthenticated && !options?.force) {
      setLoading(false);
      return;
    }

    if (!options?.silent) {
      setLoading(true);
    }

    try {
      const [
        context,
        overview,
        users,
        tasks,
        incidents,
        correctiveActions,
        communications,
        qualityChecklists,
        documents,
        handoverTimeline,
        equipment,
        workInstructions,
        activityLog
      ] =
        await Promise.all([
          api.systemContext(),
          api.overview(),
          api.users(),
          api.tasks(),
          api.incidents(),
          api.correctiveActions(),
          api.communications(),
          api.qualityChecklists(),
          api.documents(),
          api.handoverTimeline({ limit: 120 }),
          api.equipment(),
          api.workInstructions(),
          api.activityLog()
        ]);

      setState({
        context,
        overview: overview.data,
        users: users.data,
        tasks: tasks.data,
        incidents: incidents.data,
        correctiveActions: correctiveActions.data,
        communications: communications.data,
        qualityChecklists: qualityChecklists.data,
        documents: documents.data,
        handoverTimeline: handoverTimeline.data,
        equipment: equipment.data,
        workInstructions: workInstructions.data,
        activityLog: activityLog.data
      });

      setActiveUserId((current) => {
        if (current && users.data.some((user) => user.id === current)) {
          return current;
        }

        if (authUserId && users.data.some((user) => user.id === authUserId)) {
          return authUserId;
        }

        return users.data.find((user) => user.role === "supervisor")?.id ?? users.data[0]?.id ?? "";
      });

      setTaskDraft((current) => ({
        ...current,
        assigneeId: current.assigneeId || users.data[0]?.id || "",
        equipmentId: current.equipmentId || equipment.data[0]?.id || "",
        lineId: current.lineId || context.lines[0]?.id || "",
        shiftId: current.shiftId || context.shifts[0]?.id || "",
        workInstructionId: current.workInstructionId || workInstructions.data[0]?.id || ""
      }));

      setIncidentDraft((current) => ({
        ...current,
        lineId: current.lineId || context.lines[0]?.id || ""
      }));

      setCorrectiveActionDraft((current) => ({
        ...current,
        incidentId: current.incidentId || incidents.data[0]?.id || "",
        ownerId: current.ownerId || users.data[0]?.id || "",
        dueAt:
          current.dueAt ||
          new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)
      }));

      setProfileDraft((current) => {
        const active = users.data.find((user) => user.id === activeUserId) ?? users.data[0];

        return {
          firstName: active?.firstName ?? current.firstName,
          lastName: active?.lastName ?? current.lastName,
          line: active?.line ?? current.line,
          shift: active?.shift ?? current.shift
        };
      });

      setOrganizationDraft({
        name: context.organization.name,
        siteName: context.organization.siteName,
        timezone: context.organization.timezone
      });
      setSiteDraft((current) => ({
        ...current
      }));
      setLineDraft((current) => ({
        ...current,
        siteId: current.siteId || context.sites[0]?.id || ""
      }));
      setShiftDraft((current) => ({
        ...current,
        siteId: current.siteId || context.sites[0]?.id || "",
        startsAt: current.startsAt || new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 16),
        endsAt: current.endsAt || new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16)
      }));
      setManagedUserDraft((current) => ({
        ...current,
        line: current.line || context.lines[0]?.name || "",
        shift: current.shift || context.shifts[0]?.name || ""
      }));
      setCommunicationDraft((current) => ({
        ...current,
        lineId: current.lineId || context.lines[0]?.id || "",
        shiftId: current.shiftId || context.shifts[0]?.id || ""
      }));
      setQualityChecklistDraft((current) => ({
        ...current,
        lineId: current.lineId || context.lines[0]?.id || "",
        shiftId: current.shiftId || context.shifts[0]?.id || "",
        ownerId: current.ownerId || users.data.find((user) => user.role === "quality_inspector")?.id || users.data[0]?.id || ""
      }));
      setDocumentDraft((current) => ({
        ...current,
        ownerId: current.ownerId || users.data[0]?.id || "",
        lineId: current.lineId || context.lines[0]?.id || ""
      }));

      setError(null);
    } catch (caughtError) {
      const message = getErrorMessage(caughtError);
      const normalized = message.toLowerCase();

      if (normalized.includes("valid smartline user context") || normalized.includes("unauthorized")) {
        clearSession();
        setAuthError("Session expired. Please log in again.");
      } else {
        setError("SmartLine could not load live data. Verify the API is running.");
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      const token = readStoredString(SESSION_TOKEN_STORAGE_KEY, "");

      if (!token) {
        api.clearAuthToken();
        if (!cancelled) {
          setSessionToken("");
          setIsAuthenticated(false);
          setAuthUserId("");
          setAuthBootstrapping(false);
          setLoading(false);
        }
        return;
      }

      api.setAuthToken(token);

      try {
        const context = await api.me();

        if (cancelled) {
          return;
        }

        setSessionToken(token);
        setIsAuthenticated(true);
        setAuthUserId(context.user.id);
        setAuthEmail(context.email ?? "");
        setActiveUserId(context.user.id);
        setAuthDraft((current) => ({
          ...current,
          firstName: context.user.firstName,
          lastName: context.user.lastName,
          email: context.email ?? current.email,
          password: ""
        }));
      } catch {
        api.clearAuthToken();
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
        }

        if (!cancelled) {
          setSessionToken("");
          setIsAuthenticated(false);
          setAuthUserId("");
          setAuthEmail("");
        }
      } finally {
        if (!cancelled) {
          setAuthBootstrapping(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setState(emptyState);
      setLiveSyncState("connecting");
      setLastLiveSyncAt("");
      return;
    }

    void refreshData();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const closeStream = api.subscribeToUpdates(
      (event: RealtimeUpdateEvent) => {
        setLiveSyncState("live");
        setLastLiveSyncAt(event.occurredAt);

        if (refreshTimer) {
          return;
        }

        refreshTimer = setTimeout(() => {
          refreshTimer = null;
          void refreshData({ silent: true });
        }, 420);
      },
      () => {
        setLiveSyncState("degraded");
      }
    );

    return () => {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
      }

      closeStream();
    };
  }, [isAuthenticated, sessionToken]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncPage = () => {
      setPage(getPageFromHash(window.location.hash));
    };

    syncPage();
    window.addEventListener("hashchange", syncPage);
    return () => window.removeEventListener("hashchange", syncPage);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!isAuthenticated) {
      window.localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
      return;
    }

    if (!activeUserId) {
      return;
    }

    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, activeUserId);
  }, [activeUserId, isAuthenticated]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!sessionToken) {
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      return;
    }

    window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, sessionToken);
  }, [sessionToken]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(TASK_FILTER_STORAGE_KEY, JSON.stringify(taskFilters));
  }, [taskFilters]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(INCIDENT_FILTER_STORAGE_KEY, JSON.stringify(incidentFilters));
  }, [incidentFilters]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(HANDOVER_FILTER_STORAGE_KEY, JSON.stringify(handoverFilters));
  }, [handoverFilters]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(savedViewsByUser));
  }, [savedViewsByUser]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(
      ACCESSIBILITY_PREFS_STORAGE_KEY,
      JSON.stringify(accessibilityPreferencesByUser)
    );
  }, [accessibilityPreferencesByUser]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    if (!activeUserId) {
      return;
    }

    void syncSavedViewsForUser(activeUserId, activeUserId);
  }, [activeUserId, isAuthenticated]);

  useEffect(() => {
    setMobileActionSheetOpen(false);
  }, [page]);

  const authenticatedUser = state.users.find((user) => user.id === authUserId);
  const canSwitchPersona = authenticatedUser ? hasRole(authenticatedUser.role, personaSwitcherRoles) : false;
  const activeUser = state.users.find((user) => user.id === activeUserId);
  const activeActorId = activeUser?.id ?? "usr_jonah";
  const activeAccessibilityPrefs = getAccessibilityPreferencesForUser(
    accessibilityPreferencesByUser,
    activeUserId || DEFAULT_ACCESSIBILITY_PREFS_OWNER
  );
  const shellClassName = buildShellClassName(activeAccessibilityPrefs);
  const activeUserSavedViews = getSavedViewsForUser(savedViewsByUser, activeUserId);
  const canCreateTask = activeUser ? hasRole(activeUser.role, taskCreatorRoles) : false;
  const canManageIncidents = activeUser ? hasRole(activeUser.role, incidentManagerRoles) : false;
  const canManageCorrectiveActions = activeUser ? hasRole(activeUser.role, correctiveManagerRoles) : false;
  const canVerifyCorrectiveActions = activeUser ? hasRole(activeUser.role, correctiveVerifierRoles) : false;
  const canManageQuality = activeUser ? hasRole(activeUser.role, qualityManagerRoles) : false;
  const canManageOrganization = activeUser ? hasRole(activeUser.role, organizationManagerRoles) : false;
  const canManageOrganizationUsers = activeUser ? hasRole(activeUser.role, organizationUserManagerRoles) : false;

  const taskRows = state.tasks.filter((task) => {
    const matchesStatus = taskFilters.status === "all" || task.status === taskFilters.status;
    const matchesLine = taskFilters.lineId === "all" || task.lineId === taskFilters.lineId;
    const matchesAssignee = taskFilters.assigneeId === "all" || task.assigneeId === taskFilters.assigneeId;
    const matchesQuery = containsValue(taskFilters.query, [task.title, task.description, task.id]);

    return matchesStatus && matchesLine && matchesAssignee && matchesQuery;
  });

  const incidentRows = state.incidents.filter((incident) => {
    const matchesStatus = incidentFilters.status === "all" || incident.status === incidentFilters.status;
    const matchesSeverity = incidentFilters.severity === "all" || incident.severity === incidentFilters.severity;
    const matchesLine = incidentFilters.lineId === "all" || incident.lineId === incidentFilters.lineId;
    const matchesQuery = containsValue(incidentFilters.query, [incident.type, incident.description, incident.id]);

    return matchesStatus && matchesSeverity && matchesLine && matchesQuery;
  });

  const handoverRows = state.handoverTimeline.filter((event) => {
    const matchesSource = handoverFilters.source === "all" || event.source === handoverFilters.source;
    const matchesLine = handoverFilters.lineId === "all" || event.lineId === handoverFilters.lineId;
    const matchesShift = handoverFilters.shiftId === "all" || event.shiftId === handoverFilters.shiftId;
    const matchesQuery = containsValue(handoverFilters.query, [event.title, event.description, event.entityId]);

    return matchesSource && matchesLine && matchesShift && matchesQuery;
  });

  const nextTask = taskRows.find((task) => !["completed", "canceled"].includes(task.status));
  const filteredSops = state.workInstructions.filter((instruction) =>
    instruction.title.toLowerCase().includes(sopFilter.trim().toLowerCase())
  );

  const userById = new Map(state.users.map((user) => [user.id, user]));
  const incidentById = new Map(state.incidents.map((incident) => [incident.id, incident]));

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!activeUser) {
      return;
    }

    const rawHash = window.location.hash.replace("#/", "").replace("#", "").trim();
    if (rawHash.length > 0) {
      return;
    }

    const defaultPage = defaultPageForRole(activeUser.role);
    setPage(defaultPage);
    window.location.hash = `/${defaultPage}`;
  }, [activeUser?.id]);

  function goToPage(nextPage: PageId) {
    setPage(nextPage);
    if (typeof window !== "undefined") {
      window.location.hash = `/${nextPage}`;
    }
  }

  function applyRolePresetsForUser(user: User) {
    const presets = buildRolePresets(user.role, user.id);
    setTaskFilters(presets.taskFilters);
    setIncidentFilters(presets.incidentFilters);
    setHandoverFilters(presets.handoverFilters);
    setActivePresetSummary(rolePresetSummary[user.role] ?? "Role preset applied");
  }

  function switchActiveUser(nextUserId: string) {
    if (authUserId && nextUserId !== authUserId && !canSwitchPersona) {
      setError("Your role can only view your own persona.");
      setActiveUserId(authUserId);
      return;
    }

    setActiveUserId(nextUserId);
    const user = state.users.find((item) => item.id === nextUserId);

    if (!user) {
      return;
    }

    setSelectedSavedViewIds(defaultSavedViewSelections);
    setSavedViewDraftNames(defaultSavedViewDraftNames);
    applyRolePresetsForUser(user);
    goToPage(defaultPageForRole(user.role));
  }

  function toggleAccessibilityMode(mode: keyof AccessibilityPreferences) {
    const ownerId = activeUserId || DEFAULT_ACCESSIBILITY_PREFS_OWNER;

    setAccessibilityPreferencesByUser((current) => {
      const currentPrefs = getAccessibilityPreferencesForUser(current, ownerId);

      return {
        ...current,
        [ownerId]: {
          ...currentPrefs,
          [mode]: !currentPrefs[mode]
        }
      };
    });
  }

  async function syncSavedViewsForUser(userId: string, actorId: string) {
    if (!userId) {
      return;
    }

    try {
      const response = await api.savedViews(userId, actorId);
      const mappedViews = mapSavedViewRecords(response.data);
      setSavedViewsByUser((current) => ({
        ...current,
        [userId]: mappedViews
      }));
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  function updateSavedViewDraftName(scope: SavedViewScope, value: string) {
    setSavedViewDraftNames((current) => ({
      ...current,
      [scope]: value
    }));
  }

  async function saveCurrentFiltersAsView(scope: SavedViewScope) {
    if (!activeUserId) {
      setError("Select an active persona before saving views.");
      return;
    }

    const name = savedViewDraftNames[scope].trim();

    if (name.length < 2) {
      setError("Saved view name must be at least 2 characters.");
      return;
    }

    const filters = getCurrentFiltersByScope(scope, taskFilters, incidentFilters, handoverFilters);
    const normalizedFilters = normalizeSavedViewFilters(scope, filters);
    const existingView = activeUserSavedViews[scope].find((view) => view.name.toLowerCase() === name.toLowerCase());
    const selectedViewId = existingView?.id ?? createLocalId("view");

    try {
      const response = await api.upsertSavedView(
        activeUserId,
        selectedViewId,
        {
          scope,
          name,
          filters: normalizedFilters
        },
        activeActorId
      );

      setSavedViewsByUser((current) => {
        const personaViews = getSavedViewsForUser(current, activeUserId);

        return {
          ...current,
          [activeUserId]: upsertSavedViewRecord(personaViews, response.data)
        };
      });
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
      return;
    }

    setSelectedSavedViewIds((current) => ({
      ...current,
      [scope]: selectedViewId
    }));
    setSavedViewDraftNames((current) => ({
      ...current,
      [scope]: ""
    }));
    setActivePresetSummary(`Saved ${scope} view: ${name}`);
    setError(null);
  }

  function applySavedView(scope: SavedViewScope, identifier: string) {
    if (!activeUserId) {
      setError("Select an active persona before applying views.");
      return;
    }

    const view = activeUserSavedViews[scope].find((item) => item.id === identifier || item.name === identifier);

    if (!view) {
      setError("Selected saved view was not found.");
      return;
    }

    applyScopeFilters(scope, view.filters, setTaskFilters, setIncidentFilters, setHandoverFilters);
    setSelectedSavedViewIds((current) => ({
      ...current,
      [scope]: view.id
    }));
    setActivePresetSummary(`Saved view applied: ${view.name}`);
    setError(null);
  }

  async function deleteSavedView(scope: SavedViewScope, viewId: string) {
    if (!activeUserId) {
      setError("Select an active persona before deleting views.");
      return;
    }

    const target = activeUserSavedViews[scope].find((view) => view.id === viewId);

    try {
      await api.deleteSavedView(activeUserId, viewId, activeActorId);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
      return;
    }

    setSavedViewsByUser((current) => {
      const personaViews = getSavedViewsForUser(current, activeUserId);

      return {
        ...current,
        [activeUserId]: {
          ...personaViews,
          [scope]: personaViews[scope].filter((view) => view.id !== viewId)
        }
      };
    });

    setSelectedSavedViewIds((current) =>
      current[scope] === viewId
        ? {
            ...current,
            [scope]: ""
          }
        : current
    );

    if (target) {
      setActivePresetSummary(`Deleted saved view: ${target.name}`);
    }
  }

  function closeMobileActionSheet() {
    setMobileActionSheetOpen(false);
  }

  function handleRefreshQuickAction() {
    closeMobileActionSheet();
    void refreshData();
  }

  function handleApplyRecommendedQuickAction() {
    if (activeUser) {
      applyRolePresetsForUser(activeUser);
    }
    closeMobileActionSheet();
  }

  function handleResetCurrentFiltersQuickAction() {
    if (page === "tasks") {
      setTaskFilters(defaultTaskFilters);
      setSelectedSavedViewIds((current) => ({ ...current, tasks: "" }));
      setActivePresetSummary("Task filters reset");
      closeMobileActionSheet();
      return;
    }

    if (page === "incidents") {
      setIncidentFilters(defaultIncidentFilters);
      setSelectedSavedViewIds((current) => ({ ...current, incidents: "" }));
      setActivePresetSummary("Incident filters reset");
      closeMobileActionSheet();
      return;
    }

    if (page === "handover") {
      setHandoverFilters(defaultHandoverFilters);
      setSelectedSavedViewIds((current) => ({ ...current, handover: "" }));
      setActivePresetSummary("Handover filters reset");
      closeMobileActionSheet();
      return;
    }

    setTaskFilters(defaultTaskFilters);
    setIncidentFilters(defaultIncidentFilters);
    setHandoverFilters(defaultHandoverFilters);
    setSelectedSavedViewIds(defaultSavedViewSelections);
    setActivePresetSummary("Workspace filters reset");
    closeMobileActionSheet();
  }

  function setTaskNote(taskId: string, value: string) {
    setTaskNotes((current) => ({ ...current, [taskId]: value }));
  }

  function clearTaskNote(taskId: string) {
    setTaskNotes((current) => {
      const next = { ...current };
      delete next[taskId];
      return next;
    });
  }

  function setIncidentNote(incidentId: string, value: string) {
    setIncidentNotes((current) => ({ ...current, [incidentId]: value }));
  }

  function clearIncidentNote(incidentId: string) {
    setIncidentNotes((current) => {
      const next = { ...current };
      delete next[incidentId];
      return next;
    });
  }

  function setCorrectiveActionNote(actionId: string, value: string) {
    setCorrectiveActionNotes((current) => ({ ...current, [actionId]: value }));
  }

  function clearCorrectiveActionNote(actionId: string) {
    setCorrectiveActionNotes((current) => {
      const next = { ...current };
      delete next[actionId];
      return next;
    });
  }

  function setQualityChecklistNote(checklistId: string, value: string) {
    setQualityChecklistNotes((current) => ({ ...current, [checklistId]: value }));
  }

  function clearQualityChecklistNote(checklistId: string) {
    setQualityChecklistNotes((current) => {
      const next = { ...current };
      delete next[checklistId];
      return next;
    });
  }

  async function submitCommunication() {
    if (!communicationDraft.message.trim()) {
      setError("Communication message is required.");
      return;
    }

    if (communicationDraft.channel === "line" && !communicationDraft.lineId) {
      setError("Select a line for line-channel communication.");
      return;
    }

    if (communicationDraft.channel === "shift" && !communicationDraft.shiftId) {
      setError("Select a shift for shift-channel communication.");
      return;
    }

    try {
      const response = await api.createCommunication(
        {
          channel: communicationDraft.channel,
          lineId: communicationDraft.channel === "line" ? communicationDraft.lineId : undefined,
          shiftId: communicationDraft.channel === "shift" ? communicationDraft.shiftId : undefined,
          severity: communicationDraft.severity,
          message: communicationDraft.message.trim()
        },
        activeActorId
      );

      if (response?.data) {
        setCommunicationDraft((current) => ({
          ...current,
          message: "",
          severity: "info"
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function submitQualityChecklist() {
    if (!qualityChecklistDraft.title.trim()) {
      setError("Quality checklist title is required.");
      return;
    }

    if (!qualityChecklistDraft.lineId || !qualityChecklistDraft.shiftId || !qualityChecklistDraft.ownerId) {
      setError("Select line, shift, and owner for the quality checklist.");
      return;
    }

    const items = qualityChecklistDraft.itemLabels
      .split(/\r?\n/g)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
      .map((label) => ({
        label,
        result: "pending" as const
      }));

    if (items.length === 0) {
      setError("Add at least one checklist item.");
      return;
    }

    try {
      const response = await api.createQualityChecklist(
        {
          title: qualityChecklistDraft.title.trim(),
          template: qualityChecklistDraft.template.trim(),
          lineId: qualityChecklistDraft.lineId,
          shiftId: qualityChecklistDraft.shiftId,
          ownerId: qualityChecklistDraft.ownerId,
          notes: qualityChecklistDraft.notes.trim() || undefined,
          items
        },
        activeActorId
      );

      if (response?.data) {
        setQualityChecklistDraft((current) => ({
          ...current,
          title: "",
          notes: ""
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function completeQualityChecklist(checklist: QualityChecklist, result: "pass" | "fail") {
    const note = qualityChecklistNotes[checklist.id]?.trim();

    setBusyQualityChecklistId(checklist.id);

    try {
      const response = await api.completeQualityChecklist(
        checklist.id,
        {
          overallResult: result,
          notes: note || undefined
        },
        activeActorId
      );

      if (response?.data) {
        clearQualityChecklistNote(checklist.id);
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyQualityChecklistId(null);
    }
  }

  async function submitDocument() {
    if (!documentDraft.title.trim() || !documentDraft.category.trim() || !documentDraft.ownerId) {
      setError("Document title, category, and owner are required.");
      return;
    }

    if (documentDraft.url.trim() && !isValidHttpUrl(documentDraft.url.trim())) {
      setError("Document URL must be a valid http or https link.");
      return;
    }

    try {
      const response = await api.createDocument(
        {
          title: documentDraft.title.trim(),
          category: documentDraft.category.trim(),
          referenceType: documentDraft.referenceType,
          status: documentDraft.status,
          ownerId: documentDraft.ownerId,
          lineId: documentDraft.lineId || undefined,
          url: documentDraft.url.trim() || undefined
        },
        activeActorId
      );

      if (response?.data) {
        setDocumentDraft((current) => ({
          ...current,
          title: "",
          url: "",
          status: "draft"
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function submitTask() {
    if (!taskDraft.title.trim() || !taskDraft.description.trim()) {
      setError("Task title and description are required.");
      return;
    }

    if (
      !taskDraft.assigneeId ||
      !taskDraft.equipmentId ||
      !taskDraft.lineId ||
      !taskDraft.shiftId ||
      !taskDraft.workInstructionId
    ) {
      setError("Task context is incomplete. Select assignee, equipment, line, shift, and instruction.");
      return;
    }

    try {
      const response = await api.createTask({
        title: taskDraft.title.trim(),
        description: taskDraft.description.trim(),
        priority: taskDraft.priority,
        assigneeId: taskDraft.assigneeId,
        equipmentId: taskDraft.equipmentId,
        lineId: taskDraft.lineId,
        shiftId: taskDraft.shiftId,
        workInstructionId: taskDraft.workInstructionId,
        dueAt: new Date(Date.now() + taskDraft.estimatedMinutes * 60_000).toISOString(),
        estimatedMinutes: taskDraft.estimatedMinutes
      }, activeActorId);

      if (response?.data) {
        setTaskDraft((current) => ({
          ...current,
          title: "",
          description: "",
          priority: "medium",
          estimatedMinutes: 10
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function submitIncident() {
    if (!incidentDraft.description.trim()) {
      setError("Incident description is required.");
      return;
    }

    if (!incidentDraft.lineId) {
      setError("Select a line before submitting an incident.");
      return;
    }

    try {
      const response = await api.createIncident({
        type: incidentDraft.type,
        severity: incidentDraft.severity,
        lineId: incidentDraft.lineId,
        description: incidentDraft.description.trim()
      }, activeActorId);

      if (response?.data) {
        setIncidentDraft((current) => ({
          ...current,
          description: "",
          type: "spill",
          severity: "medium"
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function completeTask(task: Task) {
    if (!["assigned", "in_progress"].includes(task.status)) {
      return;
    }

    setBusyTaskId(task.id);

    try {
      const response = await api.completeTask(task.id, {
        result: "pass",
        notes: taskNotes[task.id]?.trim() || "Completed from SmartLine workspace."
      }, activeActorId);

      if (response?.data) {
        clearTaskNote(task.id);
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyTaskId(null);
    }
  }

  async function transitionTask(task: Task, nextStatus: TaskTransitionStatus) {
    const reason = taskNotes[task.id]?.trim();
    const isCriticalTransition = nextStatus === "blocked" || nextStatus === "canceled";

    if (isCriticalTransition && (!reason || reason.length < 8)) {
      setError("Block and cancel transitions require a reason of at least 8 characters.");
      return;
    }

    setBusyTaskId(task.id);

    try {
      const response = await api.updateTaskStatus(
        task.id,
        {
          status: nextStatus,
          reason
        },
        activeActorId
      );

      if (response?.data) {
        clearTaskNote(task.id);
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyTaskId(null);
    }
  }

  async function transitionIncident(
    incident: SafetyIncident,
    nextStatus: "under_review" | "closed"
  ) {
    const note = incidentNotes[incident.id]?.trim();

    if (nextStatus === "closed" && (!note || note.length < 8)) {
      setError("Closing an incident requires a note with at least 8 characters.");
      return;
    }

    try {
      const response = await api.updateIncidentStatus(
        incident.id,
        {
          status: nextStatus,
          note
        },
        activeActorId
      );

      if (response?.data) {
        clearIncidentNote(incident.id);
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function submitCorrectiveAction() {
    if (!correctiveActionDraft.incidentId || !correctiveActionDraft.ownerId) {
      setError("Select an incident and owner before creating a corrective action.");
      return;
    }

    if (!correctiveActionDraft.title.trim()) {
      setError("Corrective action title is required.");
      return;
    }

    if (!correctiveActionDraft.dueAt) {
      setError("Corrective action due date is required.");
      return;
    }

    const dueAtDate = new Date(correctiveActionDraft.dueAt);

    if (Number.isNaN(dueAtDate.getTime())) {
      setError("Corrective action due date is invalid.");
      return;
    }

    const dueAtIso = dueAtDate.toISOString();

    try {
      const response = await api.createCorrectiveAction(correctiveActionDraft.incidentId, {
        ownerId: correctiveActionDraft.ownerId,
        title: correctiveActionDraft.title.trim(),
        description: correctiveActionDraft.description.trim(),
        dueAt: dueAtIso
      }, activeActorId);

      if (response?.data) {
        setCorrectiveActionDraft((current) => ({
          ...current,
          title: "",
          description: "",
          dueAt: new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)
        }));
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function updateCorrectiveAction(
    action: IncidentCorrectiveAction,
    operation: "start" | "complete" | "verify"
  ) {
    const note = correctiveActionNotes[action.id]?.trim();
    const payload: {
      status?: "open" | "in_progress" | "completed";
      verificationStatus?: "pending" | "verified";
      note?: string;
    } = {};

    if (operation === "start") {
      payload.status = "in_progress";
    }

    if (operation === "complete") {
      payload.status = "completed";
    }

    if (operation === "verify") {
      if (!note || note.length < 8) {
        setError("Verification requires a note with at least 8 characters.");
        return;
      }

      payload.verificationStatus = "verified";
      payload.note = note;
    }

    setBusyCorrectiveActionId(action.id);

    try {
      const response = await api.updateCorrectiveAction(action.id, payload, activeActorId);
      if (response?.data) {
        clearCorrectiveActionNote(action.id);
        await refreshData();
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyCorrectiveActionId(null);
    }
  }

  function clearSession() {
    api.clearAuthToken();
    setSessionToken("");
    setIsAuthenticated(false);
    setAuthUserId("");
    setAuthEmail("");
    setAuthError(null);
    setActiveUserId("");
    setState(emptyState);
    setLoading(false);
    setLiveSyncState("connecting");
    setLastLiveSyncAt("");
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      window.location.hash = "/overview";
    }
    setPage("overview");
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const email = authDraft.email.trim().toLowerCase();
    const password = authDraft.password;

    if (!email.includes("@")) {
      setAuthError("Enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setAuthError("Password must be at least 8 characters.");
      return;
    }

    if (authMode === "signup") {
      if (authDraft.firstName.trim().length < 2 || authDraft.lastName.trim().length < 2) {
        setAuthError("First and last name must each be at least 2 characters.");
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError(null);
    setError(null);

    try {
      const response =
        authMode === "login"
          ? await api.login({
              email,
              password
            })
          : await api.signup({
              firstName: authDraft.firstName.trim(),
              lastName: authDraft.lastName.trim(),
              email,
              password
            });
      const session = response.data;

      api.setAuthToken(session.token);
      setSessionToken(session.token);
      setIsAuthenticated(true);
      setAuthUserId(session.user.id);
      setAuthEmail(session.email);
      setActiveUserId(session.user.id);
      setAuthDraft((current) => ({
        ...current,
        firstName: session.user.firstName,
        lastName: session.user.lastName,
        email: session.email,
        password: ""
      }));
      applyRolePresetsForUser(session.user);
      goToPage(defaultPageForRole(session.user.role));
      await refreshData({ force: true });
    } catch (caughtError) {
      setAuthError(getErrorMessage(caughtError));
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    setError(null);
    try {
      await api.logout();
    } catch {
      // Ignore logout transport errors and clear local session anyway.
    }

    clearSession();
  }

  async function submitProfileUpdate() {
    if (!profileDraft.firstName.trim() || !profileDraft.lastName.trim()) {
      setError("Profile first and last name are required.");
      return;
    }

    setBusyOrganizationAction("profile");
    try {
      const response = await api.updateMyProfile(
        {
          firstName: profileDraft.firstName.trim(),
          lastName: profileDraft.lastName.trim(),
          line: profileDraft.line.trim(),
          shift: profileDraft.shift.trim()
        },
        activeActorId
      );

      setAuthEmail(response.data.email ?? authEmail);
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  async function submitOrganizationUpdate() {
    if (!canManageOrganization) {
      setError("Your role cannot update organization settings.");
      return;
    }

    if (
      !organizationDraft.name.trim() ||
      !organizationDraft.siteName.trim() ||
      !organizationDraft.timezone.trim()
    ) {
      setError("Organization name, site name, and timezone are required.");
      return;
    }

    setBusyOrganizationAction("organization");
    try {
      await api.updateOrganization(
        {
          name: organizationDraft.name.trim(),
          siteName: organizationDraft.siteName.trim(),
          timezone: organizationDraft.timezone.trim()
        },
        activeActorId
      );
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  async function submitSiteCreate() {
    if (!canManageOrganization) {
      setError("Your role cannot create sites.");
      return;
    }

    if (!siteDraft.name.trim() || !siteDraft.code.trim()) {
      setError("Site name and code are required.");
      return;
    }

    setBusyOrganizationAction("site");
    try {
      await api.createSite(
        {
          name: siteDraft.name.trim(),
          code: siteDraft.code.trim().toUpperCase(),
          status: siteDraft.status
        },
        activeActorId
      );
      setSiteDraft({
        name: "",
        code: "",
        status: "active"
      });
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  async function submitLineCreate() {
    if (!canManageOrganization) {
      setError("Your role cannot create production lines.");
      return;
    }

    if (!lineDraft.siteId || !lineDraft.name.trim()) {
      setError("Line site and name are required.");
      return;
    }

    setBusyOrganizationAction("line");
    try {
      await api.createLine(
        {
          siteId: lineDraft.siteId,
          name: lineDraft.name.trim(),
          status: lineDraft.status
        },
        activeActorId
      );
      setLineDraft((current) => ({
        ...current,
        name: "",
        status: "running"
      }));
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  async function submitShiftCreate() {
    if (!canManageOrganization) {
      setError("Your role cannot create shifts.");
      return;
    }

    if (!shiftDraft.siteId || !shiftDraft.name.trim() || !shiftDraft.startsAt || !shiftDraft.endsAt) {
      setError("Shift site, name, start, and end are required.");
      return;
    }

    const startTime = new Date(shiftDraft.startsAt);
    const endTime = new Date(shiftDraft.endsAt);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
      setError("Shift start and end times are invalid.");
      return;
    }

    setBusyOrganizationAction("shift");
    try {
      await api.createShift(
        {
          siteId: shiftDraft.siteId,
          name: shiftDraft.name.trim(),
          startsAt: startTime.toISOString(),
          endsAt: endTime.toISOString(),
          status: shiftDraft.status
        },
        activeActorId
      );
      setShiftDraft((current) => ({
        ...current,
        name: "",
        startsAt: new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 16),
        endsAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16),
        status: "scheduled"
      }));
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  async function submitManagedUserCreate() {
    if (!canManageOrganizationUsers) {
      setError("Your role cannot onboard organization users.");
      return;
    }

    if (
      managedUserDraft.firstName.trim().length < 2 ||
      managedUserDraft.lastName.trim().length < 2 ||
      !managedUserDraft.email.trim().includes("@")
    ) {
      setError("New user first name, last name, and a valid email are required.");
      return;
    }

    if (managedUserDraft.password.trim().length < 8) {
      setError("New user password must be at least 8 characters.");
      return;
    }

    setBusyOrganizationAction("user");
    try {
      await api.createManagedUser(
        {
          firstName: managedUserDraft.firstName.trim(),
          lastName: managedUserDraft.lastName.trim(),
          email: managedUserDraft.email.trim().toLowerCase(),
          password: managedUserDraft.password.trim(),
          role: managedUserDraft.role,
          line: managedUserDraft.line.trim(),
          shift: managedUserDraft.shift.trim()
        },
        activeActorId
      );
      setManagedUserDraft((current) => ({
        ...current,
        firstName: "",
        lastName: "",
        email: "",
        password: "SmartLine@123"
      }));
      await refreshData({ silent: true, force: true });
      setError(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyOrganizationAction(null);
    }
  }

  if (authBootstrapping) {
    return <AuthBootstrapScreen />;
  }

  if (!isAuthenticated) {
    return (
      <AuthScreen
        mode={authMode}
        draft={authDraft}
        error={authError}
        busy={authSubmitting}
        onModeChange={setAuthMode}
        onDraftChange={setAuthDraft}
        onSubmit={handleAuthSubmit}
      />
    );
  }

  const content = renderPage({
    page,
    state,
    activeUser,
    nextTask,
    taskRows,
    incidentRows,
    handoverRows,
    filteredSops,
    sopFilter,
    setSopFilter,
    taskFilters,
    setTaskFilters,
    incidentFilters,
    setIncidentFilters,
    handoverFilters,
    setHandoverFilters,
    savedViews: activeUserSavedViews,
    selectedSavedViewIds,
    savedViewDraftNames,
    updateSavedViewDraftName,
    saveCurrentFiltersAsView,
    applySavedView,
    deleteSavedView,
    busyTaskId,
    busyCorrectiveActionId,
    busyQualityChecklistId,
    userById,
    incidentById,
    canCreateTask,
    canManageIncidents,
    canManageCorrectiveActions,
    canVerifyCorrectiveActions,
    canManageQuality,
    canManageOrganization,
    canManageOrganizationUsers,
    taskNotes,
    setTaskNote,
    taskDraft,
    setTaskDraft,
    incidentDraft,
    setIncidentDraft,
    correctiveActionDraft,
    setCorrectiveActionDraft,
    submitTask,
    submitIncident,
    submitCorrectiveAction,
    transitionTask,
    completeTask,
    incidentNotes,
    setIncidentNote,
    transitionIncident,
    correctiveActionNotes,
    setCorrectiveActionNote,
    updateCorrectiveAction,
    qualityChecklistNotes,
    setQualityChecklistNote,
    communicationDraft,
    setCommunicationDraft,
    submitCommunication,
    qualityChecklistDraft,
    setQualityChecklistDraft,
    submitQualityChecklist,
    completeQualityChecklist,
    documentDraft,
    setDocumentDraft,
    submitDocument,
    profileDraft,
    setProfileDraft,
    submitProfileUpdate,
    organizationDraft,
    setOrganizationDraft,
    submitOrganizationUpdate,
    siteDraft,
    setSiteDraft,
    submitSiteCreate,
    lineDraft,
    setLineDraft,
    submitLineCreate,
    shiftDraft,
    setShiftDraft,
    submitShiftCreate,
    managedUserDraft,
    setManagedUserDraft,
    submitManagedUserCreate,
    busyOrganizationAction
  });

  return (
    <div className={shellClassName}>
      <aside className="sidebar">
        <SmartLineLogo />
        <div className="persona-panel">
          <label className="field">
            Active persona
            <select
              value={activeUserId}
              onChange={(event) => switchActiveUser(event.target.value)}
              disabled={!canSwitchPersona}
            >
              {state.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.firstName} {user.lastName} ({user.role})
                </option>
              ))}
            </select>
          </label>
          <p>
            {activeUser
              ? `Default landing: ${pageCopy[defaultPageForRole(activeUser.role)].title}`
              : "Loading personas..."}
          </p>
          <p className="session-email">Signed in as {authEmail || "authenticated user"}</p>
          {!canSwitchPersona ? (
            <p className="preset-summary">Persona switching is limited for this role.</p>
          ) : null}
          <button
            type="button"
            className="ghost-button"
            onClick={() => (activeUser ? applyRolePresetsForUser(activeUser) : undefined)}
            disabled={!activeUser}
          >
            Apply Recommended Filters
          </button>
          <button type="button" className="ghost-button" onClick={() => void handleLogout()}>
            Sign Out
          </button>
          <p className="preset-summary">View mode: {activePresetSummary}</p>
          <p className="preset-summary">Auth role enforcement uses the signed-in account.</p>
          <FloorModeToggles
            preferences={activeAccessibilityPrefs}
            onToggle={toggleAccessibilityMode}
          />
        </div>
        <nav className="nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${page === item.id ? "active" : ""}`}
              onClick={() => goToPage(item.id)}
            >
              <span>{item.label}</span>
              <small>{item.subtitle}</small>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <strong>SmartLine Workspace</strong>
          <p>Role-aware control center for operators, supervisors, and plant leaders.</p>
        </div>
      </aside>

      <main className="workspace">
        <section className="mobile-persona-bar">
          <label className="field">
            Active persona
            <select
              value={activeUserId}
              onChange={(event) => switchActiveUser(event.target.value)}
              disabled={!canSwitchPersona}
            >
              {state.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.firstName} {user.lastName} ({user.role})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={handleApplyRecommendedQuickAction}
            disabled={!activeUser}
          >
            Apply Preset
          </button>
          <button type="button" className="mobile-logout" onClick={() => void handleLogout()}>
            Sign Out
          </button>
        </section>
        <header className="workspace-header">
          <div>
            <span className="kicker">{pageCopy[page].title}</span>
            <h2>{state.context?.organization.siteName ?? "Plant context loading"}</h2>
            <p>{pageCopy[page].summary}</p>
            <p className={`live-sync ${liveSyncState}`}>
              Live sync:{" "}
              {liveSyncState === "live"
                ? `active${lastLiveSyncAt ? ` · last update ${formatTime(lastLiveSyncAt)}` : ""}`
                : liveSyncState === "connecting"
                  ? "connecting"
                  : "reconnecting"}
            </p>
          </div>
          <div className="metric-strip">
            <MetricPill
              label="Completion"
              value={formatPercent(state.overview?.taskCompletionRate ?? 0)}
              tone="success"
            />
            <MetricPill
              label="Downtime"
              value={`${state.overview?.downtimeMinutes ?? 0}m`}
              tone="warning"
            />
            <MetricPill
              label="Open incidents"
              value={String(state.overview?.openIncidents ?? 0)}
              tone="danger"
            />
          </div>
        </header>

        {error ? <div className="error-banner">{error}</div> : null}

        {loading ? <LoadingState /> : content}
      </main>

      <button
        type="button"
        className={`mobile-quick-fab ${mobileActionSheetOpen ? "open" : ""}`}
        aria-label={mobileActionSheetOpen ? "Close quick actions" : "Open quick actions"}
        aria-expanded={mobileActionSheetOpen}
        onClick={() => setMobileActionSheetOpen((open) => !open)}
      >
        <span className="mobile-quick-fab-label">Actions</span>
        <span className="mobile-quick-fab-chevron" aria-hidden="true">
          {mobileActionSheetOpen ? "v" : "^"}
        </span>
      </button>
      <div
        className={`mobile-sheet-backdrop ${mobileActionSheetOpen ? "open" : ""}`}
        onClick={closeMobileActionSheet}
      />
      <section className={`mobile-action-sheet ${mobileActionSheetOpen ? "open" : ""}`}>
        <div className="card-head">
          <div>
            <span className="kicker">Quick Actions</span>
            <h3>{pageCopy[page].title}</h3>
          </div>
          <button type="button" className="sheet-close" onClick={closeMobileActionSheet}>
            Close
          </button>
        </div>
        <div className="mobile-action-grid">
          <button type="button" onClick={handleRefreshQuickAction}>
            Refresh Data
          </button>
          <button type="button" onClick={handleApplyRecommendedQuickAction} disabled={!activeUser}>
            Apply Recommended
          </button>
          <button type="button" onClick={handleResetCurrentFiltersQuickAction}>
            Reset Filters
          </button>
          <button
            type="button"
            onClick={() => {
              goToPage("tasks");
              closeMobileActionSheet();
            }}
          >
            Go Tasks
          </button>
          <button
            type="button"
            onClick={() => {
              goToPage("incidents");
              closeMobileActionSheet();
            }}
          >
            Go Incidents
          </button>
          <button
            type="button"
            onClick={() => {
              goToPage("handover");
              closeMobileActionSheet();
            }}
          >
            Go Handover
          </button>
          <button
            type="button"
            onClick={() => {
              closeMobileActionSheet();
              void handleLogout();
            }}
          >
            Sign Out
          </button>
        </div>
        <FloorModeToggles
          compact
          preferences={activeAccessibilityPrefs}
          onToggle={toggleAccessibilityMode}
        />
      </section>

      <nav className="mobile-bottom-nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-bottom-item ${page === item.id ? "active" : ""}`}
            onClick={() => goToPage(item.id)}
            aria-label={item.label}
          >
            <span className="mobile-bottom-icon">{mobileNavMeta[item.id].icon}</span>
            <small>{mobileNavMeta[item.id].label}</small>
          </button>
        ))}
      </nav>
    </div>
  );
}

interface RenderPageProps {
  page: PageId;
  state: ScreenState;
  activeUser?: User;
  nextTask: Task | undefined;
  taskRows: Task[];
  incidentRows: SafetyIncident[];
  handoverRows: HandoverTimelineEvent[];
  filteredSops: WorkInstruction[];
  sopFilter: string;
  setSopFilter: (value: string) => void;
  taskFilters: TaskFilters;
  setTaskFilters: Dispatch<SetStateAction<TaskFilters>>;
  incidentFilters: IncidentFilters;
  setIncidentFilters: Dispatch<SetStateAction<IncidentFilters>>;
  handoverFilters: HandoverFilters;
  setHandoverFilters: Dispatch<SetStateAction<HandoverFilters>>;
  savedViews: PersonaSavedViews;
  selectedSavedViewIds: SavedViewSelections;
  savedViewDraftNames: SavedViewDraftNames;
  updateSavedViewDraftName: (scope: SavedViewScope, value: string) => void;
  saveCurrentFiltersAsView: (scope: SavedViewScope) => Promise<void>;
  applySavedView: (scope: SavedViewScope, viewId: string) => void;
  deleteSavedView: (scope: SavedViewScope, viewId: string) => Promise<void>;
  busyTaskId: string | null;
  busyCorrectiveActionId: string | null;
  busyQualityChecklistId: string | null;
  userById: Map<string, User>;
  incidentById: Map<string, SafetyIncident>;
  canCreateTask: boolean;
  canManageIncidents: boolean;
  canManageCorrectiveActions: boolean;
  canVerifyCorrectiveActions: boolean;
  canManageQuality: boolean;
  canManageOrganization: boolean;
  canManageOrganizationUsers: boolean;
  taskNotes: Record<string, string>;
  setTaskNote: (taskId: string, value: string) => void;
  taskDraft: TaskDraft;
  setTaskDraft: Dispatch<SetStateAction<TaskDraft>>;
  incidentDraft: IncidentDraft;
  setIncidentDraft: Dispatch<SetStateAction<IncidentDraft>>;
  correctiveActionDraft: CorrectiveActionDraft;
  setCorrectiveActionDraft: Dispatch<SetStateAction<CorrectiveActionDraft>>;
  submitTask: () => Promise<void>;
  submitIncident: () => Promise<void>;
  submitCorrectiveAction: () => Promise<void>;
  transitionTask: (task: Task, nextStatus: TaskTransitionStatus) => Promise<void>;
  completeTask: (task: Task) => Promise<void>;
  incidentNotes: Record<string, string>;
  setIncidentNote: (incidentId: string, value: string) => void;
  transitionIncident: (incident: SafetyIncident, nextStatus: "under_review" | "closed") => Promise<void>;
  correctiveActionNotes: Record<string, string>;
  setCorrectiveActionNote: (actionId: string, value: string) => void;
  updateCorrectiveAction: (
    action: IncidentCorrectiveAction,
    operation: "start" | "complete" | "verify"
  ) => Promise<void>;
  qualityChecklistNotes: Record<string, string>;
  setQualityChecklistNote: (checklistId: string, value: string) => void;
  communicationDraft: CommunicationDraft;
  setCommunicationDraft: Dispatch<SetStateAction<CommunicationDraft>>;
  submitCommunication: () => Promise<void>;
  qualityChecklistDraft: QualityChecklistDraft;
  setQualityChecklistDraft: Dispatch<SetStateAction<QualityChecklistDraft>>;
  submitQualityChecklist: () => Promise<void>;
  completeQualityChecklist: (checklist: QualityChecklist, result: "pass" | "fail") => Promise<void>;
  documentDraft: DocumentDraft;
  setDocumentDraft: Dispatch<SetStateAction<DocumentDraft>>;
  submitDocument: () => Promise<void>;
  profileDraft: ProfileDraft;
  setProfileDraft: Dispatch<SetStateAction<ProfileDraft>>;
  submitProfileUpdate: () => Promise<void>;
  organizationDraft: OrganizationDraft;
  setOrganizationDraft: Dispatch<SetStateAction<OrganizationDraft>>;
  submitOrganizationUpdate: () => Promise<void>;
  siteDraft: SiteDraft;
  setSiteDraft: Dispatch<SetStateAction<SiteDraft>>;
  submitSiteCreate: () => Promise<void>;
  lineDraft: LineDraft;
  setLineDraft: Dispatch<SetStateAction<LineDraft>>;
  submitLineCreate: () => Promise<void>;
  shiftDraft: ShiftDraft;
  setShiftDraft: Dispatch<SetStateAction<ShiftDraft>>;
  submitShiftCreate: () => Promise<void>;
  managedUserDraft: ManagedUserDraft;
  setManagedUserDraft: Dispatch<SetStateAction<ManagedUserDraft>>;
  submitManagedUserCreate: () => Promise<void>;
  busyOrganizationAction: string | null;
}

function renderPage(props: RenderPageProps) {
  if (props.page === "overview") {
    return (
      <section className="page-grid">
        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Next Action</span>
              <h3>{props.nextTask?.title ?? "No active task"}</h3>
            </div>
            <span className={`badge ${statusTone(props.nextTask?.status)}`}>
              {props.nextTask?.status ?? "idle"}
            </span>
          </div>
          <p>{props.nextTask?.description ?? "SmartLine has no pending frontline tasks right now."}</p>
          <div className="meta-row">
            <span>Due {formatTime(props.nextTask?.dueAt)}</span>
            <span>{props.nextTask?.estimatedMinutes ?? 0} min</span>
            <span>{props.nextTask?.priority ?? "normal"}</span>
          </div>
          <div className="action-row">
            <button
              type="button"
              onClick={() => (props.nextTask ? void props.transitionTask(props.nextTask, "in_progress") : undefined)}
              disabled={!props.nextTask || props.nextTask.status !== "assigned" || props.busyTaskId === props.nextTask.id}
            >
              Start Task
            </button>
            <button
              type="button"
              onClick={() => (props.nextTask ? void props.completeTask(props.nextTask) : undefined)}
              disabled={
                !props.nextTask ||
                !["assigned", "in_progress"].includes(props.nextTask.status) ||
                props.busyTaskId === props.nextTask.id
              }
            >
              Complete
            </button>
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Open Alerts</span>
              <h3>Incident queue</h3>
            </div>
          </div>
          <div className="list">
            {props.state.incidents.slice(0, 5).map((incident) => (
              <div className="list-item" key={incident.id}>
                <div>
                  <strong>{incident.type.toUpperCase()}</strong>
                  <p>{incident.description}</p>
                </div>
                <span className={`badge ${severityTone(incident.severity)}`}>{incident.severity}</span>
              </div>
            ))}
            {props.state.incidents.length === 0 ? <p className="empty">No incidents reported.</p> : null}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">AI Recommendations</span>
              <h3>Suggested interventions</h3>
            </div>
          </div>
          <ul className="recommendation-list">
            {props.state.overview?.recommendations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Equipment Pulse</span>
              <h3>Asset health</h3>
            </div>
          </div>
          <div className="list">
            {props.state.equipment.slice(0, 5).map((asset) => (
              <div className="list-item" key={asset.id}>
                <div>
                  <strong>{asset.name}</strong>
                  <p>{asset.assetTag}</p>
                </div>
                <span className={`badge ${statusTone(asset.healthState)}`}>{asset.healthState}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    );
  }

  if (props.page === "tasks") {
    const lineById = new Map((props.state.context?.lines ?? []).map((line) => [line.id, line]));
    const taskGuidance = buildTaskGuidance(props.taskRows, props.activeUser, lineById);
    const guidedTask = taskGuidance.nextTask;
    const guidedTaskLine = guidedTask ? lineById.get(guidedTask.lineId) : undefined;
    const canGuideStart = guidedTask?.status === "assigned" || guidedTask?.status === "blocked";
    const canGuideComplete = guidedTask?.status === "in_progress" || guidedTask?.status === "assigned";
    const isGuidedTaskBusy = guidedTask ? props.busyTaskId === guidedTask.id : false;

    return (
      <section className="page-grid">
        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Execution Control</span>
              <h3>Task board</h3>
            </div>
          </div>
          <section className="task-guidance">
            <article className="task-guidance-next">
              <div className="card-head">
                <div>
                  <span className="kicker">Guided Focus</span>
                  <h3>{guidedTask?.title ?? "No active task candidates"}</h3>
                  <p>{taskGuidance.rationale}</p>
                </div>
                <span className={`badge ${statusTone(guidedTask?.status)}`}>
                  {guidedTask?.status ?? "idle"}
                </span>
              </div>
              {guidedTask ? (
                <>
                  <div className="meta-row">
                    <span>Line: {guidedTaskLine?.name ?? guidedTask.lineId}</span>
                    <span>Line state: {guidedTaskLine?.status ?? "unknown"}</span>
                    <span>Due: {formatTime(guidedTask.dueAt)}</span>
                    <span>Priority: {guidedTask.priority}</span>
                  </div>
                  <div className="action-row">
                    {canGuideStart ? (
                      <button
                        type="button"
                        disabled={isGuidedTaskBusy}
                        onClick={() => void props.transitionTask(guidedTask, "in_progress")}
                      >
                        {guidedTask.status === "blocked" ? "Resume Guided Task" : "Start Guided Task"}
                      </button>
                    ) : null}
                    {canGuideComplete ? (
                      <button
                        type="button"
                        disabled={isGuidedTaskBusy}
                        onClick={() => void props.completeTask(guidedTask)}
                      >
                        Complete Guided Task
                      </button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </article>

            <div className="task-swimlane-grid">
              {taskGuidance.lanes.map((lane) => (
                <article className="task-swimlane" key={lane.id}>
                  <div className="task-swimlane-head">
                    <strong>{lane.title}</strong>
                    <small>{lane.summary}</small>
                  </div>
                  <div className="task-swimlane-list">
                    {lane.tasks.slice(0, 4).map((task) => {
                      const line = lineById.get(task.lineId);

                      return (
                        <div className="task-swimlane-item" key={task.id}>
                          <div className="task-swimlane-item-head">
                            <span>{task.title}</span>
                            <span className={`badge ${statusTone(task.status)}`}>{task.status}</span>
                          </div>
                          <small>
                            {line?.name ?? task.lineId} ({line?.status ?? "unknown"}) · due {formatTime(task.dueAt)} ·{" "}
                            {task.priority}
                          </small>
                        </div>
                      );
                    })}
                    {lane.tasks.length === 0 ? (
                      <p className="empty">No tasks currently in this lane.</p>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>
          <div className="form-grid task-filters">
            <label className="field">
              Search
              <input
                value={props.taskFilters.query}
                onChange={(event) =>
                  props.setTaskFilters((current) => ({ ...current, query: event.target.value }))
                }
                placeholder="Task title, description, or ID"
              />
            </label>
            <label className="field">
              Status
              <select
                value={props.taskFilters.status}
                onChange={(event) =>
                  props.setTaskFilters((current) => ({
                    ...current,
                    status: event.target.value as TaskStatusFilter
                  }))
                }
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In progress</option>
                <option value="blocked">Blocked</option>
                <option value="completed">Completed</option>
                <option value="canceled">Canceled</option>
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.taskFilters.lineId}
                onChange={(event) =>
                  props.setTaskFilters((current) => ({ ...current, lineId: event.target.value }))
                }
              >
                <option value="all">All lines</option>
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Assignee
              <select
                value={props.taskFilters.assigneeId}
                onChange={(event) =>
                  props.setTaskFilters((current) => ({ ...current, assigneeId: event.target.value }))
                }
              >
                <option value="all">All assignees</option>
                {props.state.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.firstName} {user.lastName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SavedViewControls
            scope="tasks"
            title="Saved Task Views"
            views={props.savedViews.tasks}
            selectedId={props.selectedSavedViewIds.tasks}
            draftName={props.savedViewDraftNames.tasks}
            onDraftNameChange={(value) => props.updateSavedViewDraftName("tasks", value)}
            onSave={() => void props.saveCurrentFiltersAsView("tasks")}
            onApply={(viewId) => props.applySavedView("tasks", viewId)}
            onDelete={(viewId) => void props.deleteSavedView("tasks", viewId)}
          />
          <div className="task-board">
            {props.taskRows.slice(0, 15).map((task) => {
              const assignee = props.userById.get(task.assigneeId);
              const note = props.taskNotes[task.id] ?? "";
              const canStart = task.status === "assigned";
              const canResume = task.status === "blocked";
              const canComplete = task.status === "assigned" || task.status === "in_progress";
              const isTerminal = task.status === "completed" || task.status === "canceled";
              const isBusy = props.busyTaskId === task.id;

              return (
                <div className="task-card" key={task.id}>
                  <div className="card-head">
                    <div>
                      <strong>{task.title}</strong>
                      <p>{task.description}</p>
                    </div>
                    <span className={`badge ${statusTone(task.status)}`}>{task.status}</span>
                  </div>
                  <div className="meta-row">
                    <span>Assignee: {assignee ? `${assignee.firstName} ${assignee.lastName}` : task.assigneeId}</span>
                    <span>Due: {formatTime(task.dueAt)}</span>
                    <span>Priority: {task.priority}</span>
                  </div>
                  <label className="field">
                    Transition note
                    <input
                      value={note}
                      onChange={(event) => props.setTaskNote(task.id, event.target.value)}
                      placeholder="Reason required for Block/Cancel"
                      disabled={isTerminal}
                    />
                  </label>
                  <div className="action-row">
                    {canStart ? (
                      <button type="button" disabled={isBusy} onClick={() => void props.transitionTask(task, "in_progress")}>
                        Start
                      </button>
                    ) : null}
                    {canResume ? (
                      <button type="button" disabled={isBusy} onClick={() => void props.transitionTask(task, "in_progress")}>
                        Resume
                      </button>
                    ) : null}
                    {canComplete ? (
                      <button type="button" disabled={isBusy} onClick={() => void props.completeTask(task)}>
                        Complete
                      </button>
                    ) : null}
                    {!isTerminal ? (
                      <button type="button" disabled={isBusy} onClick={() => void props.transitionTask(task, "blocked")}>
                        Block
                      </button>
                    ) : null}
                    {!isTerminal ? (
                      <button type="button" disabled={isBusy} onClick={() => void props.transitionTask(task, "canceled")}>
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {props.taskRows.length === 0 ? <p className="empty">No tasks match the current filters.</p> : null}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Supervisor Action</span>
              <h3>Create task</h3>
            </div>
          </div>
          <div className="form-grid">
            <label className="field">
              Task title
              <input
                value={props.taskDraft.title}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="Create a floor action"
              />
            </label>
            <label className="field">
              Priority
              <select
                value={props.taskDraft.priority}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({
                    ...current,
                    priority: event.target.value as TaskPriority
                  }))
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="field">
              Assignee
              <select
                value={props.taskDraft.assigneeId}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, assigneeId: event.target.value }))
                }
              >
                {props.state.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.firstName} {user.lastName} ({user.role})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Shift
              <select
                value={props.taskDraft.shiftId}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, shiftId: event.target.value }))
                }
              >
                {props.state.context?.shifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.taskDraft.lineId}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, lineId: event.target.value }))
                }
              >
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Equipment
              <select
                value={props.taskDraft.equipmentId}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, equipmentId: event.target.value }))
                }
              >
                {props.state.equipment.map((equipment) => (
                  <option key={equipment.id} value={equipment.id}>
                    {equipment.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Work instruction
              <select
                value={props.taskDraft.workInstructionId}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({
                    ...current,
                    workInstructionId: event.target.value
                  }))
                }
              >
                {props.state.workInstructions.map((instruction) => (
                  <option key={instruction.id} value={instruction.id}>
                    {instruction.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Estimated minutes
              <input
                type="number"
                min={1}
                value={props.taskDraft.estimatedMinutes}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({
                    ...current,
                    estimatedMinutes: Number(event.target.value)
                  }))
                }
              />
            </label>
            <label className="field field-full">
              Description
              <textarea
                value={props.taskDraft.description}
                onChange={(event) =>
                  props.setTaskDraft((current) => ({ ...current, description: event.target.value }))
                }
                placeholder="Describe expected checks, risks, and completion criteria."
              />
            </label>
          </div>
          <div className="action-row">
            <button type="button" onClick={() => void props.submitTask()} disabled={!props.canCreateTask}>
              Assign Task
            </button>
          </div>
          {!props.canCreateTask ? <p className="empty">Switch to a supervisor-level persona to assign tasks.</p> : null}
        </article>
      </section>
    );
  }

  if (props.page === "incidents") {
    return (
      <section className="page-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Quick Capture</span>
              <h3>Report incident</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              Incident type
              <select
                value={props.incidentDraft.type}
                onChange={(event) =>
                  props.setIncidentDraft((current) => ({ ...current, type: event.target.value }))
                }
              >
                <option value="spill">Spill</option>
                <option value="near_miss">Near miss</option>
                <option value="unsafe_condition">Unsafe condition</option>
              </select>
            </label>
            <label className="field">
              Severity
              <select
                value={props.incidentDraft.severity}
                onChange={(event) =>
                  props.setIncidentDraft((current) => ({
                    ...current,
                    severity: event.target.value as IncidentSeverity
                  }))
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.incidentDraft.lineId}
                onChange={(event) =>
                  props.setIncidentDraft((current) => ({ ...current, lineId: event.target.value }))
                }
              >
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Description
              <textarea
                value={props.incidentDraft.description}
                onChange={(event) =>
                  props.setIncidentDraft((current) => ({
                    ...current,
                    description: event.target.value
                  }))
                }
                placeholder="Describe what happened, where, and immediate risk."
              />
            </label>
          </div>
          <div className="action-row">
            <button type="button" onClick={() => void props.submitIncident()}>
              Submit Incident
            </button>
          </div>

          <hr className="section-divider" />

          <div className="card-head">
            <div>
              <span className="kicker">Corrective Actions</span>
              <h3>Create action</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              Incident
              <select
                value={props.correctiveActionDraft.incidentId}
                onChange={(event) =>
                  props.setCorrectiveActionDraft((current) => ({
                    ...current,
                    incidentId: event.target.value
                  }))
                }
              >
                {props.state.incidents.map((incident) => (
                  <option key={incident.id} value={incident.id}>
                    {incident.type.toUpperCase()} ({incident.status}) - {incident.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Owner
              <select
                value={props.correctiveActionDraft.ownerId}
                onChange={(event) =>
                  props.setCorrectiveActionDraft((current) => ({
                    ...current,
                    ownerId: event.target.value
                  }))
                }
              >
                {props.state.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.firstName} {user.lastName} ({user.role})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Due at
              <input
                type="datetime-local"
                value={props.correctiveActionDraft.dueAt}
                onChange={(event) =>
                  props.setCorrectiveActionDraft((current) => ({
                    ...current,
                    dueAt: event.target.value
                  }))
                }
              />
            </label>
            <label className="field">
              Action title
              <input
                value={props.correctiveActionDraft.title}
                onChange={(event) =>
                  props.setCorrectiveActionDraft((current) => ({
                    ...current,
                    title: event.target.value
                  }))
                }
                placeholder="Contain spill area"
              />
            </label>
            <label className="field">
              Description
              <textarea
                value={props.correctiveActionDraft.description}
                onChange={(event) =>
                  props.setCorrectiveActionDraft((current) => ({
                    ...current,
                    description: event.target.value
                  }))
                }
                placeholder="Describe containment, ownership, and verification expectation."
              />
            </label>
          </div>
          <div className="action-row">
            <button
              type="button"
              onClick={() => void props.submitCorrectiveAction()}
              disabled={!props.canManageCorrectiveActions}
            >
              Add Corrective Action
            </button>
          </div>
          {!props.canManageCorrectiveActions ? (
            <p className="empty">Supervisor or EHS persona required to create corrective actions.</p>
          ) : null}
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Open incidents</span>
              <h3>Response queue</h3>
            </div>
          </div>
          <div className="form-grid incident-filters">
            <label className="field">
              Search
              <input
                value={props.incidentFilters.query}
                onChange={(event) =>
                  props.setIncidentFilters((current) => ({ ...current, query: event.target.value }))
                }
                placeholder="Incident type, description, or ID"
              />
            </label>
            <label className="field">
              Status
              <select
                value={props.incidentFilters.status}
                onChange={(event) =>
                  props.setIncidentFilters((current) => ({
                    ...current,
                    status: event.target.value as IncidentStatusFilter
                  }))
                }
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="under_review">Under review</option>
                <option value="closed">Closed</option>
              </select>
            </label>
            <label className="field">
              Severity
              <select
                value={props.incidentFilters.severity}
                onChange={(event) =>
                  props.setIncidentFilters((current) => ({
                    ...current,
                    severity: event.target.value as IncidentSeverityFilter
                  }))
                }
              >
                <option value="all">All severities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.incidentFilters.lineId}
                onChange={(event) =>
                  props.setIncidentFilters((current) => ({ ...current, lineId: event.target.value }))
                }
              >
                <option value="all">All lines</option>
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SavedViewControls
            scope="incidents"
            title="Saved Incident Views"
            views={props.savedViews.incidents}
            selectedId={props.selectedSavedViewIds.incidents}
            draftName={props.savedViewDraftNames.incidents}
            onDraftNameChange={(value) => props.updateSavedViewDraftName("incidents", value)}
            onSave={() => void props.saveCurrentFiltersAsView("incidents")}
            onApply={(viewId) => props.applySavedView("incidents", viewId)}
            onDelete={(viewId) => void props.deleteSavedView("incidents", viewId)}
          />
          <div className="list">
            {props.incidentRows.map((incident) => (
              <div className="list-item" key={incident.id}>
                <div className="incident-body">
                  <strong>{incident.type.toUpperCase()}</strong>
                  <p>{incident.description}</p>
                  <small>
                    {incident.line} | reported {formatDateTime(incident.reportedAt)}
                  </small>
                  <small>
                    Corrective actions: {
                      props.state.correctiveActions.filter((action) => action.incidentId === incident.id).length
                    }
                  </small>
                  {incident.status !== "closed" ? (
                    <label className="field">
                      Status note
                      <input
                        value={props.incidentNotes[incident.id] ?? ""}
                        onChange={(event) =>
                          props.setIncidentNote(incident.id, event.target.value)
                        }
                        placeholder="Required for close action"
                      />
                    </label>
                  ) : null}
                </div>
                <div className="incident-tags">
                  <span className={`badge ${severityTone(incident.severity)}`}>{incident.severity}</span>
                  <span className={`badge ${statusTone(incident.status)}`}>{incident.status}</span>
                  {incident.status === "open" ? (
                    <button
                      type="button"
                      disabled={!props.canManageIncidents}
                      onClick={() => void props.transitionIncident(incident, "under_review")}
                    >
                      Start Review
                    </button>
                  ) : null}
                  {incident.status === "under_review" ? (
                    <button
                      type="button"
                      disabled={!props.canManageIncidents}
                      onClick={() => void props.transitionIncident(incident, "closed")}
                    >
                      Close Incident
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
            {props.incidentRows.length === 0 ? (
              <p className="empty">No incidents match the current filters.</p>
            ) : null}
          </div>
          {!props.canManageIncidents ? (
            <p className="empty">Supervisor or EHS persona required to transition incident status.</p>
          ) : null}
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Corrective Tracker</span>
              <h3>Linked actions</h3>
            </div>
          </div>
          <div className="list">
            {props.state.correctiveActions.map((action) => {
              const owner = props.userById.get(action.ownerId);
              const incident = props.incidentById.get(action.incidentId);
              const note = props.correctiveActionNotes[action.id] ?? "";
              const isBusy = props.busyCorrectiveActionId === action.id;

              return (
                <div className="list-item" key={action.id}>
                  <div className="incident-body">
                    <strong>{action.title}</strong>
                    <p>{action.description || "No description provided."}</p>
                    <small>
                      Incident: {incident ? `${incident.type} (${incident.id})` : action.incidentId}
                    </small>
                    <small>
                      Owner: {owner ? `${owner.firstName} ${owner.lastName}` : action.ownerId} | Due{" "}
                      {formatDateTime(action.dueAt)}
                    </small>
                    {action.verificationStatus !== "verified" ? (
                      <label className="field">
                        Note
                        <input
                          value={note}
                          onChange={(event) =>
                            props.setCorrectiveActionNote(action.id, event.target.value)
                          }
                          placeholder="Add verification or completion note"
                        />
                      </label>
                    ) : null}
                  </div>
                  <div className="incident-tags">
                    <span className={`badge ${statusTone(action.status)}`}>{action.status}</span>
                    <span className={`badge ${statusTone(action.verificationStatus)}`}>
                      {action.verificationStatus}
                    </span>
                    {action.status === "open" ? (
                      <button
                        type="button"
                        disabled={isBusy || !props.canManageCorrectiveActions}
                        onClick={() => void props.updateCorrectiveAction(action, "start")}
                      >
                        Start
                      </button>
                    ) : null}
                    {action.status === "in_progress" ? (
                      <button
                        type="button"
                        disabled={isBusy || !props.canManageCorrectiveActions}
                        onClick={() => void props.updateCorrectiveAction(action, "complete")}
                      >
                        Complete
                      </button>
                    ) : null}
                    {action.status === "completed" && action.verificationStatus === "pending" ? (
                      <button
                        type="button"
                        disabled={isBusy || !props.canVerifyCorrectiveActions}
                        onClick={() => void props.updateCorrectiveAction(action, "verify")}
                      >
                        Verify
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {props.state.correctiveActions.length === 0 ? (
              <p className="empty">No corrective actions linked yet.</p>
            ) : null}
          </div>
          {!props.canVerifyCorrectiveActions ? (
            <p className="empty">Verification requires supervisor or EHS persona.</p>
          ) : null}
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Quality Control</span>
              <h3>Shift quality checklists</h3>
            </div>
          </div>
          <div className="form-grid organization-grid">
            <label className="field">
              Title
              <input
                value={props.qualityChecklistDraft.title}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    title: event.target.value
                  }))
                }
                placeholder="Packaging startup quality check"
              />
            </label>
            <label className="field">
              Template
              <input
                value={props.qualityChecklistDraft.template}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    template: event.target.value
                  }))
                }
                placeholder="startup_quality_v1"
              />
            </label>
            <label className="field">
              Owner
              <select
                value={props.qualityChecklistDraft.ownerId}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    ownerId: event.target.value
                  }))
                }
              >
                {props.state.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.firstName} {user.lastName} ({user.role})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.qualityChecklistDraft.lineId}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    lineId: event.target.value
                  }))
                }
              >
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Shift
              <select
                value={props.qualityChecklistDraft.shiftId}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    shiftId: event.target.value
                  }))
                }
              >
                {props.state.context?.shifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field field-full">
              Checklist items (one per line)
              <textarea
                value={props.qualityChecklistDraft.itemLabels}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    itemLabels: event.target.value
                  }))
                }
              />
            </label>
            <label className="field field-full">
              Notes
              <textarea
                value={props.qualityChecklistDraft.notes}
                onChange={(event) =>
                  props.setQualityChecklistDraft((current) => ({
                    ...current,
                    notes: event.target.value
                  }))
                }
                placeholder="Add context for the inspector and shift team."
              />
            </label>
          </div>
          <div className="action-row">
            <button type="button" disabled={!props.canManageQuality} onClick={() => void props.submitQualityChecklist()}>
              Create Quality Checklist
            </button>
          </div>
          {!props.canManageQuality ? (
            <p className="empty">Quality inspector or supervisor-level persona required.</p>
          ) : null}

          <hr className="section-divider" />

          <div className="list">
            {props.state.qualityChecklists.map((checklist) => {
              const owner = props.userById.get(checklist.ownerId);
              const note = props.qualityChecklistNotes[checklist.id] ?? "";
              const isBusy = props.busyQualityChecklistId === checklist.id;

              return (
                <div className="list-item" key={checklist.id}>
                  <div className="incident-body">
                    <strong>{checklist.title}</strong>
                    <p>
                      Template: {checklist.template} · Items: {checklist.items.length}
                    </p>
                    <small>
                      Owner: {owner ? `${owner.firstName} ${owner.lastName}` : checklist.ownerId} · Created{" "}
                      {formatDateTime(checklist.createdAt)}
                    </small>
                    <small>
                      Line {checklist.lineId} · Shift {checklist.shiftId}
                    </small>
                    <small>{checklist.notes || "No notes provided."}</small>
                    {checklist.status !== "completed" ? (
                      <label className="field">
                        Completion note
                        <input
                          value={note}
                          onChange={(event) => props.setQualityChecklistNote(checklist.id, event.target.value)}
                          placeholder="Optional note for pass/fail outcome"
                        />
                      </label>
                    ) : null}
                  </div>
                  <div className="incident-tags">
                    <span className={`badge ${statusTone(checklist.status)}`}>{checklist.status}</span>
                    <span className={`badge ${statusTone(checklist.overallResult)}`}>{checklist.overallResult}</span>
                    {checklist.status !== "completed" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void props.completeQualityChecklist(checklist, "pass")}
                        >
                          Mark Pass
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void props.completeQualityChecklist(checklist, "fail")}
                        >
                          Mark Fail
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {props.state.qualityChecklists.length === 0 ? (
              <p className="empty">No quality checklists available.</p>
            ) : null}
          </div>
        </article>
      </section>
    );
  }

  if (props.page === "handover") {
    const sourceCounts = {
      task: props.handoverRows.filter((event) => event.source === "task").length,
      incident: props.handoverRows.filter((event) => event.source === "incident").length,
      corrective_action: props.handoverRows.filter((event) => event.source === "corrective_action").length,
      activity: props.handoverRows.filter((event) => event.source === "activity").length
    };

    return (
      <section className="page-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Handover Filters</span>
              <h3>Timeline scope</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              Search
              <input
                value={props.handoverFilters.query}
                onChange={(event) =>
                  props.setHandoverFilters((current) => ({ ...current, query: event.target.value }))
                }
                placeholder="Search title, details, or entity ID"
              />
            </label>
            <label className="field">
              Source
              <select
                value={props.handoverFilters.source}
                onChange={(event) =>
                  props.setHandoverFilters((current) => ({
                    ...current,
                    source: event.target.value as TimelineSourceFilter
                  }))
                }
              >
                <option value="all">All sources</option>
                <option value="task">Tasks</option>
                <option value="incident">Incidents</option>
                <option value="corrective_action">Corrective actions</option>
                <option value="activity">Activity log</option>
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.handoverFilters.lineId}
                onChange={(event) =>
                  props.setHandoverFilters((current) => ({ ...current, lineId: event.target.value }))
                }
              >
                <option value="all">All lines</option>
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Shift
              <select
                value={props.handoverFilters.shiftId}
                onChange={(event) =>
                  props.setHandoverFilters((current) => ({ ...current, shiftId: event.target.value }))
                }
              >
                <option value="all">All shifts</option>
                {props.state.context?.shifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SavedViewControls
            scope="handover"
            title="Saved Handover Views"
            views={props.savedViews.handover}
            selectedId={props.selectedSavedViewIds.handover}
            draftName={props.savedViewDraftNames.handover}
            onDraftNameChange={(value) => props.updateSavedViewDraftName("handover", value)}
            onSave={() => void props.saveCurrentFiltersAsView("handover")}
            onApply={(viewId) => props.applySavedView("handover", viewId)}
            onDelete={(viewId) => void props.deleteSavedView("handover", viewId)}
          />
          <div className="timeline-summary">
            <span className="badge neutral">Tasks {sourceCounts.task}</span>
            <span className="badge warning">Incidents {sourceCounts.incident}</span>
            <span className="badge danger">Corrective {sourceCounts.corrective_action}</span>
            <span className="badge success">Activity {sourceCounts.activity}</span>
          </div>
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Chronological Feed</span>
              <h3>Shift handover timeline</h3>
            </div>
          </div>
          <div className="timeline-list">
            {props.handoverRows.map((event) => (
              <div className="timeline-item" key={event.id}>
                <div className="timeline-meta">
                  <span className={`badge ${statusTone(event.source)}`}>{timelineSourceLabel(event.source)}</span>
                  <span className={`badge ${timelineSeverityTone(event.severity)}`}>{event.severity}</span>
                  {event.status ? <span className="badge neutral">{event.status}</span> : null}
                </div>
                <strong>{event.title}</strong>
                <p>{event.description}</p>
                <small>
                  {formatDateTime(event.timestamp)}
                  {event.lineId ? ` · line ${event.lineId}` : ""}
                  {event.shiftId ? ` · shift ${event.shiftId}` : ""}
                  {event.actorId ? ` · actor ${event.actorId}` : ""}
                </small>
              </div>
            ))}
            {props.handoverRows.length === 0 ? (
              <p className="empty">No timeline events match the selected filters.</p>
            ) : null}
          </div>
        </article>
      </section>
    );
  }

  if (props.page === "sops") {
    const documentRows = props.state.documents.filter((document) =>
      containsValue(props.sopFilter, [document.title, document.category, document.id])
    );

    return (
      <section className="page-grid">
        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Document control</span>
              <h3>Published SOPs</h3>
            </div>
          </div>
          <label className="field search-field">
            Search SOP or document
            <input value={props.sopFilter} onChange={(event) => props.setSopFilter(event.target.value)} />
          </label>
          <div className="table">
            <div className="table-row table-head">
              <span>Title</span>
              <span>Version</span>
              <span>Category</span>
              <span>Duration</span>
              <span>Status</span>
            </div>
            {props.filteredSops.map((instruction) => (
              <div className="table-row" key={instruction.id}>
                <span>{instruction.title}</span>
                <span>v{instruction.version}</span>
                <span>{instruction.category}</span>
                <span>{instruction.estimatedMinutes} min</span>
                <span className={`badge ${statusTone(instruction.status)}`}>{instruction.status}</span>
              </div>
            ))}
            {props.filteredSops.length === 0 ? <p className="empty">No SOPs matched your search.</p> : null}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Document Upload</span>
              <h3>Create controlled document</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              Title
              <input
                value={props.documentDraft.title}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    title: event.target.value
                  }))
                }
                placeholder="Lockout Tagout Procedure"
              />
            </label>
            <label className="field">
              Category
              <input
                value={props.documentDraft.category}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    category: event.target.value
                  }))
                }
              />
            </label>
            <label className="field">
              Reference type
              <select
                value={props.documentDraft.referenceType}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    referenceType: event.target.value as DocumentDraft["referenceType"]
                  }))
                }
              >
                <option value="sop">sop</option>
                <option value="policy">policy</option>
                <option value="manual">manual</option>
              </select>
            </label>
            <label className="field">
              Status
              <select
                value={props.documentDraft.status}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    status: event.target.value as DocumentDraft["status"]
                  }))
                }
              >
                <option value="draft">draft</option>
                <option value="published">published</option>
              </select>
            </label>
            <label className="field">
              Owner
              <select
                value={props.documentDraft.ownerId}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    ownerId: event.target.value
                  }))
                }
              >
                {props.state.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.firstName} {user.lastName} ({user.role})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Line
              <select
                value={props.documentDraft.lineId}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    lineId: event.target.value
                  }))
                }
              >
                <option value="">All lines</option>
                {props.state.context?.lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Document URL (optional)
              <input
                value={props.documentDraft.url}
                onChange={(event) =>
                  props.setDocumentDraft((current) => ({
                    ...current,
                    url: event.target.value
                  }))
                }
                placeholder="https://smartline.demo/docs/example"
              />
            </label>
          </div>
          <div className="action-row">
            <button type="button" onClick={() => void props.submitDocument()}>
              Save Document
            </button>
          </div>
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Controlled Library</span>
              <h3>Documents</h3>
            </div>
          </div>
          <div className="table">
            <div className="table-row table-head">
              <span>Title</span>
              <span>Version</span>
              <span>Type</span>
              <span>Status</span>
              <span>Updated</span>
            </div>
            {documentRows.map((document) => (
              <div className="table-row" key={document.id}>
                <span>{document.title}</span>
                <span>v{document.version}</span>
                <span>{document.referenceType}</span>
                <span className={`badge ${statusTone(document.status)}`}>{document.status}</span>
                <span>{formatDateTime(document.updatedAt)}</span>
              </div>
            ))}
            {documentRows.length === 0 ? <p className="empty">No controlled documents matched your search.</p> : null}
          </div>
        </article>
      </section>
    );
  }

  if (props.page === "team") {
    return (
      <section className="page-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Shift coverage</span>
              <h3>Frontline team</h3>
            </div>
          </div>
          <div className="list">
            {props.state.users.map((user) => (
              <div className="list-item" key={user.id}>
                <div>
                  <strong>
                    {user.firstName} {user.lastName}
                  </strong>
                  <p>
                    {user.role} | {user.line}
                  </p>
                </div>
                <span className={`badge ${statusTone(user.status)}`}>{user.shift}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">Shift Comms</span>
              <h3>Team communication</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              Channel
              <select
                value={props.communicationDraft.channel}
                onChange={(event) =>
                  props.setCommunicationDraft((current) => ({
                    ...current,
                    channel: event.target.value as CommunicationDraft["channel"]
                  }))
                }
              >
                <option value="shift">shift</option>
                <option value="line">line</option>
                <option value="broadcast">broadcast</option>
              </select>
            </label>
            {props.communicationDraft.channel === "line" ? (
              <label className="field">
                Line
                <select
                  value={props.communicationDraft.lineId}
                  onChange={(event) =>
                    props.setCommunicationDraft((current) => ({
                      ...current,
                      lineId: event.target.value
                    }))
                  }
                >
                  {props.state.context?.lines.map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {props.communicationDraft.channel === "shift" ? (
              <label className="field">
                Shift
                <select
                  value={props.communicationDraft.shiftId}
                  onChange={(event) =>
                    props.setCommunicationDraft((current) => ({
                      ...current,
                      shiftId: event.target.value
                    }))
                  }
                >
                  {props.state.context?.shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="field">
              Severity
              <select
                value={props.communicationDraft.severity}
                onChange={(event) =>
                  props.setCommunicationDraft((current) => ({
                    ...current,
                    severity: event.target.value as CommunicationDraft["severity"]
                  }))
                }
              >
                <option value="info">info</option>
                <option value="warning">warning</option>
                <option value="critical">critical</option>
              </select>
            </label>
            <label className="field">
              Message
              <textarea
                value={props.communicationDraft.message}
                onChange={(event) =>
                  props.setCommunicationDraft((current) => ({
                    ...current,
                    message: event.target.value
                  }))
                }
                placeholder="Post shift handover notes, downtime updates, or safety alerts."
              />
            </label>
          </div>
          <div className="action-row">
            <button type="button" onClick={() => void props.submitCommunication()}>
              Post Message
            </button>
          </div>

          <hr className="section-divider" />

          <div className="list">
            {props.state.communications.slice(0, 10).map((message) => {
              const user = props.userById.get(message.postedBy);
              return (
                <div className="list-item" key={message.id}>
                  <div>
                    <strong>{message.message}</strong>
                    <p>
                      {message.channel}
                      {message.lineId ? ` · line ${message.lineId}` : ""}
                      {message.shiftId ? ` · shift ${message.shiftId}` : ""}
                    </p>
                    <small>
                      {user ? `${user.firstName} ${user.lastName}` : message.postedBy} ·{" "}
                      {formatDateTime(message.postedAt)}
                    </small>
                  </div>
                  <span className={`badge ${timelineSeverityTone(message.severity)}`}>{message.severity}</span>
                </div>
              );
            })}
            {props.state.communications.length === 0 ? (
              <p className="empty">No shift communications available.</p>
            ) : null}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <span className="kicker">My profile</span>
              <h3>User details</h3>
            </div>
          </div>
          <div className="form-grid single">
            <label className="field">
              First name
              <input
                value={props.profileDraft.firstName}
                onChange={(event) =>
                  props.setProfileDraft((current) => ({
                    ...current,
                    firstName: event.target.value
                  }))
                }
              />
            </label>
            <label className="field">
              Last name
              <input
                value={props.profileDraft.lastName}
                onChange={(event) =>
                  props.setProfileDraft((current) => ({
                    ...current,
                    lastName: event.target.value
                  }))
                }
              />
            </label>
            <label className="field">
              Line
              <input
                value={props.profileDraft.line}
                onChange={(event) =>
                  props.setProfileDraft((current) => ({
                    ...current,
                    line: event.target.value
                  }))
                }
              />
            </label>
            <label className="field">
              Shift
              <input
                value={props.profileDraft.shift}
                onChange={(event) =>
                  props.setProfileDraft((current) => ({
                    ...current,
                    shift: event.target.value
                  }))
                }
              />
            </label>
          </div>
          <div className="action-row">
            <button
              type="button"
              disabled={props.busyOrganizationAction === "profile"}
              onClick={() => void props.submitProfileUpdate()}
            >
              Save Profile
            </button>
          </div>
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Organization settings</span>
              <h3>Workspace configuration</h3>
            </div>
          </div>
          <div className="form-grid organization-grid">
            <label className="field">
              Organization name
              <input
                value={props.organizationDraft.name}
                onChange={(event) =>
                  props.setOrganizationDraft((current) => ({
                    ...current,
                    name: event.target.value
                  }))
                }
                disabled={!props.canManageOrganization}
              />
            </label>
            <label className="field">
              Site name
              <input
                value={props.organizationDraft.siteName}
                onChange={(event) =>
                  props.setOrganizationDraft((current) => ({
                    ...current,
                    siteName: event.target.value
                  }))
                }
                disabled={!props.canManageOrganization}
              />
            </label>
            <label className="field">
              Timezone
              <input
                value={props.organizationDraft.timezone}
                onChange={(event) =>
                  props.setOrganizationDraft((current) => ({
                    ...current,
                    timezone: event.target.value
                  }))
                }
                disabled={!props.canManageOrganization}
              />
            </label>
          </div>
          <div className="action-row">
            <button
              type="button"
              disabled={!props.canManageOrganization || props.busyOrganizationAction === "organization"}
              onClick={() => void props.submitOrganizationUpdate()}
            >
              Update Organization
            </button>
          </div>
          {!props.canManageOrganization ? (
            <p className="empty">Supervisor, site admin, org admin, or plant manager role required.</p>
          ) : null}

          <hr className="section-divider" />

          <div className="card-head">
            <div>
              <span className="kicker">Structure setup</span>
              <h3>Sites, lines, and shifts</h3>
            </div>
          </div>
          <div className="org-form-cluster">
            <section className="org-form-block">
              <h4>Create site</h4>
              <div className="form-grid">
                <label className="field">
                  Name
                  <input
                    value={props.siteDraft.name}
                    onChange={(event) =>
                      props.setSiteDraft((current) => ({
                        ...current,
                        name: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Code
                  <input
                    value={props.siteDraft.code}
                    onChange={(event) =>
                      props.setSiteDraft((current) => ({
                        ...current,
                        code: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Status
                  <select
                    value={props.siteDraft.status}
                    onChange={(event) =>
                      props.setSiteDraft((current) => ({
                        ...current,
                        status: event.target.value as SiteDraft["status"]
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  >
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                  </select>
                </label>
              </div>
              <div className="action-row">
                <button
                  type="button"
                  disabled={!props.canManageOrganization || props.busyOrganizationAction === "site"}
                  onClick={() => void props.submitSiteCreate()}
                >
                  Create Site
                </button>
              </div>
            </section>

            <section className="org-form-block">
              <h4>Create line</h4>
              <div className="form-grid">
                <label className="field">
                  Site
                  <select
                    value={props.lineDraft.siteId}
                    onChange={(event) =>
                      props.setLineDraft((current) => ({
                        ...current,
                        siteId: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  >
                    {props.state.context?.sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.name} ({site.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Name
                  <input
                    value={props.lineDraft.name}
                    onChange={(event) =>
                      props.setLineDraft((current) => ({
                        ...current,
                        name: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Status
                  <select
                    value={props.lineDraft.status}
                    onChange={(event) =>
                      props.setLineDraft((current) => ({
                        ...current,
                        status: event.target.value as LineDraft["status"]
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  >
                    <option value="running">running</option>
                    <option value="idle">idle</option>
                    <option value="maintenance">maintenance</option>
                    <option value="down">down</option>
                  </select>
                </label>
              </div>
              <div className="action-row">
                <button
                  type="button"
                  disabled={!props.canManageOrganization || props.busyOrganizationAction === "line"}
                  onClick={() => void props.submitLineCreate()}
                >
                  Create Line
                </button>
              </div>
            </section>

            <section className="org-form-block">
              <h4>Create shift</h4>
              <div className="form-grid">
                <label className="field">
                  Site
                  <select
                    value={props.shiftDraft.siteId}
                    onChange={(event) =>
                      props.setShiftDraft((current) => ({
                        ...current,
                        siteId: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  >
                    {props.state.context?.sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.name} ({site.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Name
                  <input
                    value={props.shiftDraft.name}
                    onChange={(event) =>
                      props.setShiftDraft((current) => ({
                        ...current,
                        name: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Starts at
                  <input
                    type="datetime-local"
                    value={props.shiftDraft.startsAt}
                    onChange={(event) =>
                      props.setShiftDraft((current) => ({
                        ...current,
                        startsAt: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Ends at
                  <input
                    type="datetime-local"
                    value={props.shiftDraft.endsAt}
                    onChange={(event) =>
                      props.setShiftDraft((current) => ({
                        ...current,
                        endsAt: event.target.value
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  />
                </label>
                <label className="field">
                  Status
                  <select
                    value={props.shiftDraft.status}
                    onChange={(event) =>
                      props.setShiftDraft((current) => ({
                        ...current,
                        status: event.target.value as ShiftDraft["status"]
                      }))
                    }
                    disabled={!props.canManageOrganization}
                  >
                    <option value="scheduled">scheduled</option>
                    <option value="in_progress">in_progress</option>
                    <option value="completed">completed</option>
                  </select>
                </label>
              </div>
              <div className="action-row">
                <button
                  type="button"
                  disabled={!props.canManageOrganization || props.busyOrganizationAction === "shift"}
                  onClick={() => void props.submitShiftCreate()}
                >
                  Create Shift
                </button>
              </div>
            </section>
          </div>
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">User onboarding</span>
              <h3>Add organization user</h3>
            </div>
          </div>
          <div className="form-grid organization-grid">
            <label className="field">
              First name
              <input
                value={props.managedUserDraft.firstName}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    firstName: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
            <label className="field">
              Last name
              <input
                value={props.managedUserDraft.lastName}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    lastName: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
            <label className="field">
              Email
              <input
                value={props.managedUserDraft.email}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    email: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
            <label className="field">
              Password
              <input
                type="password"
                value={props.managedUserDraft.password}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    password: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
            <label className="field">
              Role
              <select
                value={props.managedUserDraft.role}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    role: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              >
                <option value="operator">operator</option>
                <option value="supervisor">supervisor</option>
                <option value="ehs_manager">ehs_manager</option>
                <option value="quality_inspector">quality_inspector</option>
                <option value="plant_manager">plant_manager</option>
                <option value="site_admin">site_admin</option>
                <option value="org_admin">org_admin</option>
              </select>
            </label>
            <label className="field">
              Line
              <input
                value={props.managedUserDraft.line}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    line: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
            <label className="field">
              Shift
              <input
                value={props.managedUserDraft.shift}
                onChange={(event) =>
                  props.setManagedUserDraft((current) => ({
                    ...current,
                    shift: event.target.value
                  }))
                }
                disabled={!props.canManageOrganizationUsers}
              />
            </label>
          </div>
          <div className="action-row">
            <button
              type="button"
              disabled={!props.canManageOrganizationUsers || props.busyOrganizationAction === "user"}
              onClick={() => void props.submitManagedUserCreate()}
            >
              Create User
            </button>
          </div>
          {!props.canManageOrganizationUsers ? (
            <p className="empty">Site admin, org admin, or plant manager role required.</p>
          ) : null}
        </article>

        <article className="card card-large">
          <div className="card-head">
            <div>
              <span className="kicker">Traceability</span>
              <h3>Recent activity</h3>
            </div>
          </div>
          <div className="table">
            <div className="table-row table-head">
              <span>Entity</span>
              <span>Action</span>
              <span>Actor</span>
              <span>Time</span>
            </div>
            {props.state.activityLog.slice(0, 12).map((entry) => (
              <div className="table-row" key={entry.id}>
                <span>{entry.entityType}</span>
                <span>{entry.action}</span>
                <span>{entry.actorId}</span>
                <span>{formatDateTime(entry.timestamp)}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    );
  }

  return (
    <section className="page-grid">
      <article className="card card-large">
        <p className="empty">Unknown page selection.</p>
      </article>
    </section>
  );
}

function AuthBootstrapScreen() {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <SmartLineLogo />
        <p className="auth-subtitle">Restoring your SmartLine session...</p>
      </section>
    </main>
  );
}

function AuthScreen(props: {
  mode: "login" | "signup";
  draft: AuthDraft;
  error: string | null;
  busy: boolean;
  onModeChange: Dispatch<SetStateAction<"login" | "signup">>;
  onDraftChange: Dispatch<SetStateAction<AuthDraft>>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <SmartLineLogo />
        <div className="auth-mode-toggle">
          <button
            type="button"
            className={props.mode === "login" ? "active" : ""}
            onClick={() => props.onModeChange("login")}
            disabled={props.busy}
          >
            Log In
          </button>
          <button
            type="button"
            className={props.mode === "signup" ? "active" : ""}
            onClick={() => props.onModeChange("signup")}
            disabled={props.busy}
          >
            Sign Up
          </button>
        </div>
        <form className="auth-form" onSubmit={(event) => void props.onSubmit(event)}>
          {props.mode === "signup" ? (
            <>
              <label className="field">
                First name
                <input
                  value={props.draft.firstName}
                  onChange={(event) =>
                    props.onDraftChange((current) => ({
                      ...current,
                      firstName: event.target.value
                    }))
                  }
                  autoComplete="given-name"
                />
              </label>
              <label className="field">
                Last name
                <input
                  value={props.draft.lastName}
                  onChange={(event) =>
                    props.onDraftChange((current) => ({
                      ...current,
                      lastName: event.target.value
                    }))
                  }
                  autoComplete="family-name"
                />
              </label>
            </>
          ) : null}
          <label className="field">
            Email
            <input
              type="email"
              value={props.draft.email}
              onChange={(event) =>
                props.onDraftChange((current) => ({
                  ...current,
                  email: event.target.value
                }))
              }
              autoComplete="email"
            />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              value={props.draft.password}
              onChange={(event) =>
                props.onDraftChange((current) => ({
                  ...current,
                  password: event.target.value
                }))
              }
              autoComplete={props.mode === "signup" ? "new-password" : "current-password"}
            />
          </label>
          {props.error ? <p className="auth-error">{props.error}</p> : null}
          <button type="submit" disabled={props.busy}>
            {props.busy ? "Please wait..." : props.mode === "login" ? "Log In" : "Create Account"}
          </button>
        </form>
        <p className="auth-hint">
          Demo login: <strong>jonah.reed@smartline.demo</strong> / <strong>SmartLine@123</strong>
        </p>
      </section>
    </main>
  );
}

function SmartLineLogo() {
  return (
    <div className="logo-shell">
      <svg viewBox="0 0 124 124" className="logo-icon" role="img" aria-label="SmartLine logo">
        <defs>
          <linearGradient id="smartline-track" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#ff8c42" />
            <stop offset="100%" stopColor="#13b0a5" />
          </linearGradient>
        </defs>
        <rect x="10" y="10" width="104" height="104" rx="28" fill="rgba(255,255,255,0.08)" />
        <path
          d="M28 35h35l10 12h23M28 62h28l10 11h30M28 89h65"
          stroke="url(#smartline-track)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="94" cy="47" r="7" fill="#13b0a5" />
        <circle cx="96" cy="73" r="7" fill="#ff8c42" />
      </svg>
      <div>
        <h1>SmartLine</h1>
        <p>Digital Manufacturing Workforce Solution</p>
      </div>
    </div>
  );
}

function MetricPill(props: { label: string; value: string; tone: "success" | "warning" | "danger" }) {
  return (
    <article className={`metric-pill ${props.tone}`}>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </article>
  );
}

function FloorModeToggles(props: {
  preferences: AccessibilityPreferences;
  onToggle: (mode: keyof AccessibilityPreferences) => void;
  compact?: boolean;
}) {
  return (
    <section className={`floor-mode-panel ${props.compact ? "compact" : ""}`}>
      <span className="floor-mode-title">Floor Modes</span>
      <div className="floor-mode-grid">
        <button
          type="button"
          className={`floor-mode-chip ${props.preferences.highContrast ? "active" : ""}`}
          aria-pressed={props.preferences.highContrast}
          onClick={() => props.onToggle("highContrast")}
        >
          High Contrast
        </button>
        <button
          type="button"
          className={`floor-mode-chip ${props.preferences.largeTouch ? "active" : ""}`}
          aria-pressed={props.preferences.largeTouch}
          onClick={() => props.onToggle("largeTouch")}
        >
          Large Touch
        </button>
        <button
          type="button"
          className={`floor-mode-chip ${props.preferences.reducedMotion ? "active" : ""}`}
          aria-pressed={props.preferences.reducedMotion}
          onClick={() => props.onToggle("reducedMotion")}
        >
          Reduced Motion
        </button>
      </div>
    </section>
  );
}

function SavedViewControls<T extends { id: string; name: string }>(props: {
  scope: SavedViewScope;
  title: string;
  views: T[];
  selectedId: string;
  draftName: string;
  onDraftNameChange: (value: string) => void;
  onSave: () => void;
  onApply: (viewId: string) => void;
  onDelete: (viewId: string) => void;
}) {
  return (
    <section className="saved-view-controls">
      <div className="saved-view-top">
        <label className="field">
          {props.title}
          <select
            value={props.selectedId}
            onChange={(event) => {
              const value = event.target.value;
              if (!value) {
                return;
              }
              props.onApply(value);
            }}
          >
            <option value="">Select saved view</option>
            {props.views.map((view) => (
              <option key={view.id} value={view.id}>
                {view.name}
              </option>
            ))}
          </select>
        </label>
        <div className="action-row saved-view-actions">
          <button
            type="button"
            disabled={!props.selectedId}
            onClick={() => (props.selectedId ? props.onApply(props.selectedId) : undefined)}
          >
            Apply
          </button>
          <button
            type="button"
            disabled={!props.selectedId}
            onClick={() => (props.selectedId ? props.onDelete(props.selectedId) : undefined)}
          >
            Delete
          </button>
        </div>
      </div>
      <div className="saved-view-bottom">
        <label className="field">
          Save current filters as
          <input
            value={props.draftName}
            onChange={(event) => props.onDraftNameChange(event.target.value)}
            placeholder={`New ${props.scope} view name`}
          />
        </label>
        <button type="button" onClick={props.onSave}>
          Save View
        </button>
      </div>
    </section>
  );
}

function LoadingState() {
  return (
    <section className="page-grid">
      <article className="card skeleton" />
      <article className="card skeleton" />
      <article className="card skeleton" />
      <article className="card skeleton" />
    </section>
  );
}

interface TaskSwimlane {
  id: string;
  title: string;
  summary: string;
  tasks: Task[];
}

interface TaskGuidance {
  nextTask?: Task;
  rationale: string;
  lanes: TaskSwimlane[];
}

function defaultPageForRole(role: string): PageId {
  return roleDefaultPage[role] ?? "overview";
}

function hasRole(role: string, allowedRoles: string[]) {
  return allowedRoles.includes(role);
}

function containsValue(query: string, values: string[]) {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return true;
  }

  return values.some((value) => value.toLowerCase().includes(normalized));
}

function isValidHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function readStoredString(key: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback;
  }

  return window.localStorage.getItem(key) ?? fallback;
}

function readStoredJson<T extends object>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  const raw = window.localStorage.getItem(key);

  if (!raw) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed === "object") {
      return { ...fallback, ...(parsed as Partial<T>) };
    }

    return fallback;
  } catch {
    return fallback;
  }
}

function statusTone(value?: string) {
  if (!value) {
    return "neutral";
  }

  if (["critical", "blocked", "canceled", "down"].includes(value)) {
    return "danger";
  }

  if (["warning", "medium"].includes(value)) {
    return "warning";
  }

  if (["healthy", "completed", "in_progress", "active"].includes(value)) {
    return "success";
  }

  return "neutral";
}

function severityTone(value?: string) {
  if (value === "critical" || value === "high") {
    return "danger";
  }

  if (value === "medium") {
    return "warning";
  }

  return "success";
}

function timelineSeverityTone(value: "info" | "warning" | "critical") {
  if (value === "critical") {
    return "danger";
  }

  if (value === "warning") {
    return "warning";
  }

  return "success";
}

function timelineSourceLabel(value: HandoverTimelineEvent["source"]) {
  if (value === "corrective_action") {
    return "corrective";
  }

  return value;
}

function buildTaskGuidance(
  tasks: Task[],
  activeUser: User | undefined,
  lineById: Map<string, LineContext>
): TaskGuidance {
  const actionableTasks = tasks.filter((task) => task.status !== "completed" && task.status !== "canceled");
  const sortedTasks = [...actionableTasks].sort(
    (first, second) =>
      scoreTaskForGuidance(second, activeUser, lineById) - scoreTaskForGuidance(first, activeUser, lineById)
  );
  const nextTask = sortedTasks[0];
  const userLineId = resolveUserLineId(activeUser, lineById);
  const role = activeUser?.role ?? "supervisor";
  const usedTaskIds = new Set<string>();
  const lanes: TaskSwimlane[] = [];

  const pickTasks = (matcher: (task: Task) => boolean, limit = 6) => {
    const picked: Task[] = [];

    for (const task of sortedTasks) {
      if (picked.length >= limit) {
        break;
      }

      if (usedTaskIds.has(task.id) || !matcher(task)) {
        continue;
      }

      usedTaskIds.add(task.id);
      picked.push(task);
    }

    return picked;
  };

  const hasLineRisk = (task: Task) => {
    const lineStatus = lineById.get(task.lineId)?.status;
    return lineStatus === "down" || lineStatus === "maintenance";
  };

  if (role === "operator") {
    lanes.push({
      id: "my-work-now",
      title: "My Work Now",
      summary: "Tasks assigned to me that are ready or in flight.",
      tasks: pickTasks(
        (task) => task.assigneeId === activeUser?.id && (task.status === "assigned" || task.status === "in_progress")
      )
    });
    lanes.push({
      id: "line-risks",
      title: "Line Risks",
      summary: "Current line blockers and high-impact tasks.",
      tasks: pickTasks(
        (task) =>
          (!userLineId || task.lineId === userLineId) &&
          (task.status === "blocked" || task.priority === "critical" || hasLineRisk(task))
      )
    });
    lanes.push({
      id: "up-next",
      title: "Up Next",
      summary: "Remaining assigned queue by urgency.",
      tasks: pickTasks((task) => task.status === "assigned" || task.status === "draft")
    });
  } else if (role === "ehs_manager" || role === "quality_inspector") {
    lanes.push({
      id: "risk-sensitive",
      title: "Risk-Sensitive",
      summary: "Critical, high-priority, or blocked execution points.",
      tasks: pickTasks((task) => task.status === "blocked" || task.priority === "critical" || task.priority === "high")
    });
    lanes.push({
      id: "verification-flow",
      title: "Verification Flow",
      summary: "Tasks currently in progress requiring follow-through.",
      tasks: pickTasks((task) => task.status === "in_progress")
    });
    lanes.push({
      id: "execution-backlog",
      title: "Execution Backlog",
      summary: "Assigned queue that should be reviewed this shift.",
      tasks: pickTasks((task) => task.status === "assigned" || task.status === "draft")
    });
  } else {
    lanes.push({
      id: "escalations",
      title: "Escalations",
      summary: "Blocked tasks, critical priority, and degraded line state.",
      tasks: pickTasks((task) => task.status === "blocked" || task.priority === "critical" || hasLineRisk(task))
    });
    lanes.push({
      id: "in-flight",
      title: "In Flight",
      summary: "Execution currently underway on the floor.",
      tasks: pickTasks((task) => task.status === "in_progress")
    });
    lanes.push({
      id: "ready-queue",
      title: "Ready Queue",
      summary: "Assigned or draft tasks awaiting dispatch/closure.",
      tasks: pickTasks((task) => task.status === "assigned" || task.status === "draft")
    });
  }

  if (usedTaskIds.size < sortedTasks.length) {
    lanes.push({
      id: "overflow",
      title: "Additional Queue",
      summary: "Remaining work items outside focused lanes.",
      tasks: pickTasks(() => true)
    });
  }

  return {
    nextTask,
    rationale: buildTaskGuidanceRationale(nextTask, lineById),
    lanes
  };
}

function scoreTaskForGuidance(task: Task, activeUser: User | undefined, lineById: Map<string, LineContext>) {
  const priorityScoreMap: Record<Task["priority"], number> = {
    low: 20,
    medium: 35,
    high: 55,
    critical: 80
  };
  const statusScoreMap: Record<Task["status"], number> = {
    draft: 18,
    assigned: 28,
    in_progress: 36,
    blocked: 52,
    completed: -100,
    canceled: -100
  };

  let score = priorityScoreMap[task.priority] + statusScoreMap[task.status];

  const lineStatus = lineById.get(task.lineId)?.status;
  if (lineStatus === "down") {
    score += 22;
  } else if (lineStatus === "maintenance") {
    score += 14;
  } else if (lineStatus === "idle") {
    score += 5;
  }

  const dueTimestamp = Date.parse(task.dueAt);
  if (!Number.isNaN(dueTimestamp)) {
    const minutesToDue = (dueTimestamp - Date.now()) / 60_000;

    if (minutesToDue < 0) {
      score += 28;
    } else if (minutesToDue <= 30) {
      score += 20;
    } else if (minutesToDue <= 120) {
      score += 12;
    } else if (minutesToDue <= 360) {
      score += 6;
    }
  }

  if (activeUser) {
    if (task.assigneeId === activeUser.id) {
      score += 24;
    }

    if (
      (activeUser.role === "supervisor" || activeUser.role === "plant_manager" || activeUser.role === "site_admin") &&
      task.status === "blocked"
    ) {
      score += 12;
    }

    if ((activeUser.role === "ehs_manager" || activeUser.role === "quality_inspector") && task.priority !== "low") {
      score += 8;
    }
  }

  return score;
}

function resolveUserLineId(activeUser: User | undefined, lineById: Map<string, LineContext>) {
  if (!activeUser) {
    return undefined;
  }

  const normalizedUserLine = activeUser.line.trim().toLowerCase();

  for (const line of lineById.values()) {
    if (line.name.trim().toLowerCase() === normalizedUserLine) {
      return line.id;
    }
  }

  return undefined;
}

function buildTaskGuidanceRationale(task: Task | undefined, lineById: Map<string, LineContext>) {
  if (!task) {
    return "No pending tasks match the current filters.";
  }

  const rationaleParts: string[] = [];
  const line = lineById.get(task.lineId);
  const dueTimestamp = Date.parse(task.dueAt);

  if (task.status === "blocked") {
    rationaleParts.push("blocked work item requires unblock action");
  } else if (task.status === "in_progress") {
    rationaleParts.push("active in-flight task should be closed quickly");
  } else if (task.status === "assigned") {
    rationaleParts.push("ready-to-start assignment");
  }

  if (task.priority === "critical" || task.priority === "high") {
    rationaleParts.push(`${task.priority} priority impact`);
  }

  if (line?.status === "down" || line?.status === "maintenance") {
    rationaleParts.push(`line is ${line.status}`);
  }

  if (!Number.isNaN(dueTimestamp)) {
    const minutesToDue = (dueTimestamp - Date.now()) / 60_000;
    if (minutesToDue < 0) {
      rationaleParts.push("task is overdue");
    } else if (minutesToDue <= 60) {
      rationaleParts.push("due within one hour");
    }
  }

  if (rationaleParts.length === 0) {
    rationaleParts.push("ranked highest by combined due-time and line-state urgency");
  }

  return rationaleParts.join(" · ");
}

function buildRolePresets(role: string, userId: string): {
  taskFilters: TaskFilters;
  incidentFilters: IncidentFilters;
  handoverFilters: HandoverFilters;
} {
  if (role === "operator") {
    return {
      taskFilters: {
        status: "assigned",
        lineId: "all",
        assigneeId: userId,
        query: ""
      },
      incidentFilters: {
        status: "open",
        severity: "all",
        lineId: "all",
        query: ""
      },
      handoverFilters: {
        source: "task",
        lineId: "all",
        shiftId: "all",
        query: ""
      }
    };
  }

  if (role === "ehs_manager") {
    return {
      taskFilters: {
        status: "blocked",
        lineId: "all",
        assigneeId: "all",
        query: ""
      },
      incidentFilters: {
        status: "under_review",
        severity: "high",
        lineId: "all",
        query: ""
      },
      handoverFilters: {
        source: "corrective_action",
        lineId: "all",
        shiftId: "all",
        query: ""
      }
    };
  }

  if (role === "quality_inspector") {
    return {
      taskFilters: {
        status: "in_progress",
        lineId: "all",
        assigneeId: "all",
        query: ""
      },
      incidentFilters: {
        status: "open",
        severity: "medium",
        lineId: "all",
        query: ""
      },
      handoverFilters: {
        source: "activity",
        lineId: "all",
        shiftId: "all",
        query: ""
      }
    };
  }

  if (role === "supervisor") {
    return {
      taskFilters: {
        status: "blocked",
        lineId: "all",
        assigneeId: "all",
        query: ""
      },
      incidentFilters: {
        status: "open",
        severity: "all",
        lineId: "all",
        query: ""
      },
      handoverFilters: {
        source: "incident",
        lineId: "all",
        shiftId: "all",
        query: ""
      }
    };
  }

  return {
    taskFilters: defaultTaskFilters,
    incidentFilters: {
      ...defaultIncidentFilters,
      status: "open"
    },
    handoverFilters: {
      ...defaultHandoverFilters,
      source: "corrective_action"
    }
  };
}

function mapSavedViewRecords(records: SavedViewRecord[]): PersonaSavedViews {
  const mapped: PersonaSavedViews = {
    tasks: [],
    incidents: [],
    handover: []
  };

  for (const record of records) {
    if (record.scope === "tasks") {
      mapped.tasks.push({
        id: record.id,
        name: record.name,
        filters: taskFiltersFromRecord(record.filters),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt
      });
      continue;
    }

    if (record.scope === "incidents") {
      mapped.incidents.push({
        id: record.id,
        name: record.name,
        filters: incidentFiltersFromRecord(record.filters),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt
      });
      continue;
    }

    mapped.handover.push({
      id: record.id,
      name: record.name,
      filters: handoverFiltersFromRecord(record.filters),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    });
  }

  return mapped;
}

function upsertSavedViewRecord(current: PersonaSavedViews, record: SavedViewRecord): PersonaSavedViews {
  if (record.scope === "tasks") {
    const nextView: SavedFilterView<TaskFilters> = {
      id: record.id,
      name: record.name,
      filters: taskFiltersFromRecord(record.filters),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };

    return {
      ...current,
      tasks: [nextView, ...current.tasks.filter((view) => view.id !== record.id)]
    };
  }

  if (record.scope === "incidents") {
    const nextView: SavedFilterView<IncidentFilters> = {
      id: record.id,
      name: record.name,
      filters: incidentFiltersFromRecord(record.filters),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };

    return {
      ...current,
      incidents: [nextView, ...current.incidents.filter((view) => view.id !== record.id)]
    };
  }

  const nextView: SavedFilterView<HandoverFilters> = {
    id: record.id,
    name: record.name,
    filters: handoverFiltersFromRecord(record.filters),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };

  return {
    ...current,
    handover: [nextView, ...current.handover.filter((view) => view.id !== record.id)]
  };
}

function normalizeSavedViewFilters(
  scope: SavedViewScope,
  filters: TaskFilters | IncidentFilters | HandoverFilters
): Record<string, string> {
  if (scope === "tasks") {
    const taskFilters = filters as TaskFilters;
    return {
      status: taskFilters.status,
      lineId: taskFilters.lineId,
      assigneeId: taskFilters.assigneeId,
      query: taskFilters.query
    };
  }

  if (scope === "incidents") {
    const incidentFilters = filters as IncidentFilters;
    return {
      status: incidentFilters.status,
      severity: incidentFilters.severity,
      lineId: incidentFilters.lineId,
      query: incidentFilters.query
    };
  }

  const handoverFilters = filters as HandoverFilters;
  return {
    source: handoverFilters.source,
    lineId: handoverFilters.lineId,
    shiftId: handoverFilters.shiftId,
    query: handoverFilters.query
  };
}

function taskFiltersFromRecord(filters: Record<string, string>): TaskFilters {
  const status = filters.status;

  return {
    status:
      status === "all" ||
      status === "draft" ||
      status === "assigned" ||
      status === "in_progress" ||
      status === "blocked" ||
      status === "completed" ||
      status === "canceled"
        ? status
        : defaultTaskFilters.status,
    lineId: filters.lineId ?? defaultTaskFilters.lineId,
    assigneeId: filters.assigneeId ?? defaultTaskFilters.assigneeId,
    query: filters.query ?? defaultTaskFilters.query
  };
}

function incidentFiltersFromRecord(filters: Record<string, string>): IncidentFilters {
  const status = filters.status;
  const severity = filters.severity;

  return {
    status:
      status === "all" || status === "open" || status === "under_review" || status === "closed"
        ? status
        : defaultIncidentFilters.status,
    severity:
      severity === "all" || severity === "low" || severity === "medium" || severity === "high" || severity === "critical"
        ? severity
        : defaultIncidentFilters.severity,
    lineId: filters.lineId ?? defaultIncidentFilters.lineId,
    query: filters.query ?? defaultIncidentFilters.query
  };
}

function handoverFiltersFromRecord(filters: Record<string, string>): HandoverFilters {
  const source = filters.source;

  return {
    source:
      source === "all" ||
      source === "task" ||
      source === "incident" ||
      source === "corrective_action" ||
      source === "activity"
        ? source
        : defaultHandoverFilters.source,
    lineId: filters.lineId ?? defaultHandoverFilters.lineId,
    shiftId: filters.shiftId ?? defaultHandoverFilters.shiftId,
    query: filters.query ?? defaultHandoverFilters.query
  };
}

function getAccessibilityPreferencesForUser(
  preferencesByUser: AccessibilityPreferencesByUser,
  ownerId: string
): AccessibilityPreferences {
  const raw = preferencesByUser[ownerId];

  if (!raw) {
    return defaultAccessibilityPreferences;
  }

  return {
    highContrast: raw.highContrast === true,
    largeTouch: raw.largeTouch === true,
    reducedMotion: raw.reducedMotion === true
  };
}

function buildShellClassName(preferences: AccessibilityPreferences) {
  const classNames = ["shell"];

  if (preferences.highContrast) {
    classNames.push("floor-high-contrast");
  }

  if (preferences.largeTouch) {
    classNames.push("floor-large-touch");
  }

  if (preferences.reducedMotion) {
    classNames.push("floor-reduced-motion");
  }

  return classNames.join(" ");
}

function getSavedViewsForUser(savedViewsByUser: SavedViewsByUser, userId: string): PersonaSavedViews {
  if (!userId) {
    return emptySavedViews;
  }

  return savedViewsByUser[userId] ?? emptySavedViews;
}

function getCurrentFiltersByScope(
  scope: SavedViewScope,
  taskFilters: TaskFilters,
  incidentFilters: IncidentFilters,
  handoverFilters: HandoverFilters
): TaskFilters | IncidentFilters | HandoverFilters {
  if (scope === "tasks") {
    return taskFilters;
  }

  if (scope === "incidents") {
    return incidentFilters;
  }

  return handoverFilters;
}

function applyScopeFilters(
  scope: SavedViewScope,
  filters: TaskFilters | IncidentFilters | HandoverFilters,
  setTaskFilters: Dispatch<SetStateAction<TaskFilters>>,
  setIncidentFilters: Dispatch<SetStateAction<IncidentFilters>>,
  setHandoverFilters: Dispatch<SetStateAction<HandoverFilters>>
) {
  if (scope === "tasks") {
    setTaskFilters(filters as TaskFilters);
    return;
  }

  if (scope === "incidents") {
    setIncidentFilters(filters as IncidentFilters);
    return;
  }

  setHandoverFilters(filters as HandoverFilters);
}

function createLocalId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatTime(value?: string) {
  if (!value) {
    return "--";
  }

  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(value?: string) {
  if (!value) {
    return "--";
  }

  return new Date(value).toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "SmartLine could not complete this action.";
}

export default App;
