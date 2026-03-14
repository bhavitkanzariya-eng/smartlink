import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Pool } from "pg";

import { config } from "./config.js";
import type {
  ActivityLogEntry,
  AuthAccount,
  AppData,
  CommunicationMessage,
  CorrectiveActionStatus,
  CorrectiveActionVerificationStatus,
  DashboardOverview,
  DocumentRecord,
  Equipment,
  IncidentCorrectiveAction,
  Organization,
  ProductionLine,
  QualityChecklist,
  QualityChecklistItemResult,
  SafetyIncident,
  SavedViewScope,
  Shift,
  Site,
  Task,
  UserSavedView,
  User,
  WorkInstruction
} from "./types.js";

export interface SmartLineRepository {
  getData(): Promise<AppData>;
  getDashboardOverview(): Promise<DashboardOverview>;
  findAuthAccountByEmail(email: string): Promise<AuthAccount | null>;
  findAuthAccountByUserId(userId: string): Promise<AuthAccount | null>;
  upsertAuthAccount(input: { userId: string; email: string; passwordHash: string }): Promise<AuthAccount>;
  createUser(input: Omit<User, "id" | "status"> & { status?: User["status"] }): Promise<User>;
  updateUserProfile(
    userId: string,
    updates: Partial<Pick<User, "firstName" | "lastName" | "line" | "shift">>
  ): Promise<User | null>;
  updateOrganization(
    updates: Partial<Pick<Organization, "name" | "siteName" | "timezone">>
  ): Promise<Organization>;
  createSite(input: Omit<Site, "id">): Promise<Site>;
  createLine(input: Omit<ProductionLine, "id">): Promise<ProductionLine>;
  createShift(input: Omit<Shift, "id">): Promise<Shift>;
  listUserSavedViews(userId: string): Promise<UserSavedView[]>;
  upsertUserSavedView(input: {
    id: string;
    userId: string;
    scope: SavedViewScope;
    name: string;
    filters: Record<string, string>;
  }): Promise<UserSavedView>;
  deleteUserSavedView(userId: string, viewId: string): Promise<boolean>;
  createTask(
    input: Omit<Task, "id" | "status"> & { status?: Task["status"] },
    actorId: string
  ): Promise<Task>;
  completeTask(
    taskId: string,
    result: "pass" | "fail",
    notes: string | undefined,
    actorId: string
  ): Promise<{
    taskId: string;
    status: Task["status"];
    completedAt: string;
    result: "pass" | "fail";
    notes?: string;
  } | null>;
  transitionTaskStatus(
    taskId: string,
    nextStatus: Task["status"],
    reason: string | undefined,
    actorId: string
  ): Promise<{
    taskId: string;
    status: Task["status"];
    updatedAt: string;
    reason?: string;
  } | null>;
  createSafetyIncident(input: Omit<SafetyIncident, "id" | "status" | "reportedAt">, actorId: string): Promise<SafetyIncident>;
  transitionIncidentStatus(
    incidentId: string,
    nextStatus: SafetyIncident["status"],
    note: string | undefined,
    actorId: string
  ): Promise<{
    incidentId: string;
    status: SafetyIncident["status"];
    updatedAt: string;
    note?: string;
  } | null>;
  createIncidentCorrectiveAction(
    input: Omit<
      IncidentCorrectiveAction,
      "id" | "status" | "verificationStatus" | "completedAt" | "verifiedAt" | "createdAt" | "updatedAt"
    >,
    actorId: string
  ): Promise<IncidentCorrectiveAction>;
  updateIncidentCorrectiveAction(
    actionId: string,
    updates: {
      status?: CorrectiveActionStatus;
      verificationStatus?: CorrectiveActionVerificationStatus;
      note?: string;
    },
    actorId: string
  ): Promise<IncidentCorrectiveAction | null>;
  createWorkInstruction(
    input: Omit<WorkInstruction, "id" | "status" | "version"> & { status?: WorkInstruction["status"] },
    actorId: string
  ): Promise<WorkInstruction>;
  createCommunicationMessage(
    input: Omit<CommunicationMessage, "id" | "postedAt">,
    actorId: string
  ): Promise<CommunicationMessage>;
  createQualityChecklist(
    input: {
      title: string;
      template: string;
      lineId: string;
      shiftId: string;
      ownerId: string;
      notes?: string;
      items: Array<{
        label: string;
        result?: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist>;
  completeQualityChecklist(
    checklistId: string,
    input: {
      overallResult: "pass" | "fail";
      notes?: string;
      itemResults?: Array<{
        itemId: string;
        result: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist | null>;
  createDocument(
    input: Omit<DocumentRecord, "id" | "version" | "updatedAt"> & { version?: number },
    actorId: string
  ): Promise<DocumentRecord>;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataFilePath = path.resolve(__dirname, "../../../data/smartline-seed.json");
const savedViewsFilePath = path.resolve(__dirname, "../../../data/user-saved-views.json");
const authAccountsFilePath = path.resolve(__dirname, "../../../data/auth-accounts.json");

function createId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

class FileRepository implements SmartLineRepository {
  private async readData(): Promise<AppData> {
    const raw = await readFile(dataFilePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<AppData>;

    return {
      organization: parsed.organization ?? {
        id: "org_smartline_demo",
        name: "SmartLine Demo Manufacturing",
        siteName: "Plant 1 - Houston",
        timezone: "America/Chicago"
      },
      sites: parsed.sites ?? [],
      lines: parsed.lines ?? [],
      shifts: parsed.shifts ?? [],
      users: parsed.users ?? [],
      equipment: parsed.equipment ?? [],
      workInstructions: parsed.workInstructions ?? [],
      documents: parsed.documents ?? [],
      tasks: parsed.tasks ?? [],
      safetyIncidents: parsed.safetyIncidents ?? [],
      incidentCorrectiveActions: parsed.incidentCorrectiveActions ?? [],
      qualityChecklists: parsed.qualityChecklists ?? [],
      communications: parsed.communications ?? [],
      activityLog: parsed.activityLog ?? []
    };
  }

  private async writeData(data: AppData) {
    await writeFile(dataFilePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  }

  private async readAuthAccounts(): Promise<AuthAccount[]> {
    try {
      const raw = await readFile(authAccountsFilePath, "utf8");
      return JSON.parse(raw) as AuthAccount[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }

      throw error;
    }
  }

  private async writeAuthAccounts(accounts: AuthAccount[]) {
    await writeFile(authAccountsFilePath, `${JSON.stringify(accounts, null, 2)}\n`, "utf8");
  }

  private async readSavedViews(): Promise<UserSavedView[]> {
    try {
      const raw = await readFile(savedViewsFilePath, "utf8");
      return JSON.parse(raw) as UserSavedView[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }

      throw error;
    }
  }

  private async writeSavedViews(savedViews: UserSavedView[]) {
    await writeFile(savedViewsFilePath, `${JSON.stringify(savedViews, null, 2)}\n`, "utf8");
  }

  private appendActivity(data: AppData, entry: Omit<ActivityLogEntry, "id" | "timestamp">) {
    data.activityLog.unshift({
      id: createId("act"),
      timestamp: new Date().toISOString(),
      ...entry
    });
  }

  async getData() {
    return this.readData();
  }

  async getDashboardOverview(): Promise<DashboardOverview> {
    const data = await this.readData();
    return buildDashboardOverview(data);
  }

  async findAuthAccountByEmail(email: string): Promise<AuthAccount | null> {
    const accounts = await this.readAuthAccounts();
    const normalizedEmail = email.trim().toLowerCase();

    return accounts.find((account) => account.email.trim().toLowerCase() === normalizedEmail) ?? null;
  }

  async findAuthAccountByUserId(userId: string): Promise<AuthAccount | null> {
    const accounts = await this.readAuthAccounts();
    return accounts.find((account) => account.userId === userId) ?? null;
  }

  async upsertAuthAccount(input: { userId: string; email: string; passwordHash: string }): Promise<AuthAccount> {
    const accounts = await this.readAuthAccounts();
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = new Date().toISOString();
    const index = accounts.findIndex((account) => account.userId === input.userId);
    const conflicting = accounts.find(
      (account) => account.userId !== input.userId && account.email.trim().toLowerCase() === normalizedEmail
    );

    if (conflicting) {
      throw new Error("Auth account email already exists.");
    }

    if (index >= 0) {
      const nextAccount: AuthAccount = {
        ...accounts[index],
        email: normalizedEmail,
        passwordHash: input.passwordHash,
        updatedAt: now
      };
      accounts[index] = nextAccount;
      await this.writeAuthAccounts(accounts);
      return nextAccount;
    }

    const nextAccount: AuthAccount = {
      userId: input.userId,
      email: normalizedEmail,
      passwordHash: input.passwordHash,
      createdAt: now,
      updatedAt: now
    };

    accounts.unshift(nextAccount);
    await this.writeAuthAccounts(accounts);
    return nextAccount;
  }

  async createUser(input: Omit<User, "id" | "status"> & { status?: User["status"] }): Promise<User> {
    const data = await this.readData();
    const user: User = {
      id: createId("usr"),
      status: input.status ?? "active",
      ...input
    };

    data.users.push(user);
    await this.writeData(data);
    return user;
  }

  async updateUserProfile(
    userId: string,
    updates: Partial<Pick<User, "firstName" | "lastName" | "line" | "shift">>
  ): Promise<User | null> {
    const data = await this.readData();
    const user = data.users.find((entry) => entry.id === userId);

    if (!user) {
      return null;
    }

    if (updates.firstName !== undefined) {
      user.firstName = updates.firstName;
    }

    if (updates.lastName !== undefined) {
      user.lastName = updates.lastName;
    }

    if (updates.line !== undefined) {
      user.line = updates.line;
    }

    if (updates.shift !== undefined) {
      user.shift = updates.shift;
    }

    await this.writeData(data);
    return user;
  }

  async updateOrganization(
    updates: Partial<Pick<Organization, "name" | "siteName" | "timezone">>
  ): Promise<Organization> {
    const data = await this.readData();

    if (updates.name !== undefined) {
      data.organization.name = updates.name;
    }

    if (updates.siteName !== undefined) {
      data.organization.siteName = updates.siteName;
    }

    if (updates.timezone !== undefined) {
      data.organization.timezone = updates.timezone;
    }

    await this.writeData(data);
    return data.organization;
  }

  async createSite(input: Omit<Site, "id">): Promise<Site> {
    const data = await this.readData();
    const site: Site = {
      id: createId("site"),
      ...input
    };

    data.sites.push(site);
    await this.writeData(data);
    return site;
  }

  async createLine(input: Omit<ProductionLine, "id">): Promise<ProductionLine> {
    const data = await this.readData();
    const line: ProductionLine = {
      id: createId("line"),
      ...input
    };

    data.lines.push(line);
    await this.writeData(data);
    return line;
  }

  async createShift(input: Omit<Shift, "id">): Promise<Shift> {
    const data = await this.readData();
    const shift: Shift = {
      id: createId("shift"),
      ...input
    };

    data.shifts.push(shift);
    await this.writeData(data);
    return shift;
  }

  async listUserSavedViews(userId: string): Promise<UserSavedView[]> {
    const savedViews = await this.readSavedViews();

    return savedViews
      .filter((view) => view.userId === userId)
      .sort((first, second) => Date.parse(second.updatedAt) - Date.parse(first.updatedAt));
  }

  async upsertUserSavedView(input: {
    id: string;
    userId: string;
    scope: SavedViewScope;
    name: string;
    filters: Record<string, string>;
  }): Promise<UserSavedView> {
    const savedViews = await this.readSavedViews();
    const existingIndex = savedViews.findIndex((view) => view.userId === input.userId && view.id === input.id);
    const timestamp = new Date().toISOString();

    if (existingIndex >= 0) {
      const nextValue: UserSavedView = {
        ...savedViews[existingIndex],
        scope: input.scope,
        name: input.name,
        filters: input.filters,
        updatedAt: timestamp
      };

      savedViews[existingIndex] = nextValue;
      await this.writeSavedViews(savedViews);
      return nextValue;
    }

    const nextValue: UserSavedView = {
      id: input.id,
      userId: input.userId,
      scope: input.scope,
      name: input.name,
      filters: input.filters,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    savedViews.unshift(nextValue);
    await this.writeSavedViews(savedViews);
    return nextValue;
  }

  async deleteUserSavedView(userId: string, viewId: string): Promise<boolean> {
    const savedViews = await this.readSavedViews();
    const nextViews = savedViews.filter((view) => !(view.userId === userId && view.id === viewId));

    if (nextViews.length === savedViews.length) {
      return false;
    }

    await this.writeSavedViews(nextViews);
    return true;
  }

  async createTask(input: Omit<Task, "id" | "status"> & { status?: Task["status"] }, actorId: string) {
    const data = await this.readData();
    const task: Task = {
      id: createId("tsk"),
      status: input.status ?? "assigned",
      ...input
    };

    data.tasks.unshift(task);
    this.appendActivity(data, {
      entityType: "task",
      entityId: task.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return task;
  }

  async completeTask(taskId: string, result: "pass" | "fail", notes: string | undefined, actorId: string) {
    const data = await this.readData();
    const task = data.tasks.find((item) => item.id === taskId);

    if (!task) {
      return null;
    }

    task.status = "completed";
    this.appendActivity(data, {
      entityType: "task",
      entityId: task.id,
      action: `completed:${result}${notes ? ":with_notes" : ""}`,
      actorId
    });
    await this.writeData(data);

    return {
      taskId: task.id,
      status: task.status,
      completedAt: new Date().toISOString(),
      result,
      notes
    };
  }

  async transitionTaskStatus(taskId: string, nextStatus: Task["status"], reason: string | undefined, actorId: string) {
    const data = await this.readData();
    const task = data.tasks.find((item) => item.id === taskId);

    if (!task) {
      return null;
    }

    const previousStatus = task.status;
    task.status = nextStatus;
    this.appendActivity(data, {
      entityType: "task",
      entityId: task.id,
      action: `status_changed:${previousStatus}->${nextStatus}${reason ? ":with_reason" : ""}`,
      actorId
    });
    await this.writeData(data);

    return {
      taskId: task.id,
      status: task.status,
      updatedAt: new Date().toISOString(),
      reason
    };
  }

  async createSafetyIncident(input: Omit<SafetyIncident, "id" | "status" | "reportedAt">, actorId: string) {
    const data = await this.readData();
    const incident: SafetyIncident = {
      id: createId("inc"),
      status: "open",
      reportedAt: new Date().toISOString(),
      ...input
    };

    data.safetyIncidents.unshift(incident);
    this.appendActivity(data, {
      entityType: "incident",
      entityId: incident.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return incident;
  }

  async transitionIncidentStatus(
    incidentId: string,
    nextStatus: SafetyIncident["status"],
    note: string | undefined,
    actorId: string
  ) {
    const data = await this.readData();
    const incident = data.safetyIncidents.find((item) => item.id === incidentId);

    if (!incident) {
      return null;
    }

    const previousStatus = incident.status;
    incident.status = nextStatus;
    this.appendActivity(data, {
      entityType: "incident",
      entityId: incident.id,
      action: `status_changed:${previousStatus}->${nextStatus}${note ? ":with_note" : ""}`,
      actorId
    });
    await this.writeData(data);

    return {
      incidentId: incident.id,
      status: incident.status,
      updatedAt: new Date().toISOString(),
      note
    };
  }

  async createIncidentCorrectiveAction(
    input: Omit<
      IncidentCorrectiveAction,
      "id" | "status" | "verificationStatus" | "completedAt" | "verifiedAt" | "createdAt" | "updatedAt"
    >,
    actorId: string
  ): Promise<IncidentCorrectiveAction> {
    const data = await this.readData();
    const timestamp = new Date().toISOString();
    const action: IncidentCorrectiveAction = {
      id: createId("ca"),
      status: "open",
      verificationStatus: "pending",
      createdAt: timestamp,
      updatedAt: timestamp,
      ...input
    };

    data.incidentCorrectiveActions.unshift(action);
    this.appendActivity(data, {
      entityType: "corrective_action",
      entityId: action.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return action;
  }

  async updateIncidentCorrectiveAction(
    actionId: string,
    updates: { status?: CorrectiveActionStatus; verificationStatus?: CorrectiveActionVerificationStatus; note?: string },
    actorId: string
  ): Promise<IncidentCorrectiveAction | null> {
    const data = await this.readData();
    const action = data.incidentCorrectiveActions.find((item) => item.id === actionId);

    if (!action) {
      return null;
    }

    const timestamp = new Date().toISOString();
    const activityParts: string[] = ["updated"];

    if (updates.status) {
      activityParts.push(`status_${action.status}->${updates.status}`);
      action.status = updates.status;

      if (updates.status === "completed") {
        action.completedAt = timestamp;
      }
    }

    if (updates.verificationStatus) {
      activityParts.push(`verification_${action.verificationStatus}->${updates.verificationStatus}`);
      action.verificationStatus = updates.verificationStatus;

      if (updates.verificationStatus === "verified") {
        action.verifiedAt = timestamp;
      }
    }

    action.updatedAt = timestamp;

    this.appendActivity(data, {
      entityType: "corrective_action",
      entityId: action.id,
      action: `${activityParts.join(":")}${updates.note ? ":with_note" : ""}`,
      actorId
    });
    await this.writeData(data);
    return action;
  }

  async createWorkInstruction(
    input: Omit<WorkInstruction, "id" | "status" | "version"> & { status?: WorkInstruction["status"] },
    actorId: string
  ) {
    const data = await this.readData();
    const nextVersion =
      Math.max(
        0,
        ...data.workInstructions
          .filter((instruction) => instruction.title === input.title)
          .map((instruction) => instruction.version)
      ) + 1;

    const instruction: WorkInstruction = {
      id: createId("wi"),
      version: nextVersion,
      status: input.status ?? "draft",
      ...input
    };

    data.workInstructions.unshift(instruction);
    this.appendActivity(data, {
      entityType: "work_instruction",
      entityId: instruction.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return instruction;
  }

  async createCommunicationMessage(
    input: Omit<CommunicationMessage, "id" | "postedAt">,
    actorId: string
  ): Promise<CommunicationMessage> {
    const data = await this.readData();
    const message: CommunicationMessage = {
      id: createId("msg"),
      postedAt: new Date().toISOString(),
      ...input
    };

    data.communications.unshift(message);
    this.appendActivity(data, {
      entityType: "communication",
      entityId: message.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return message;
  }

  async createQualityChecklist(
    input: {
      title: string;
      template: string;
      lineId: string;
      shiftId: string;
      ownerId: string;
      notes?: string;
      items: Array<{
        label: string;
        result?: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist> {
    const data = await this.readData();
    const createdAt = new Date().toISOString();
    const checklist: QualityChecklist = {
      id: createId("qck"),
      title: input.title,
      template: input.template,
      lineId: input.lineId,
      shiftId: input.shiftId,
      ownerId: input.ownerId,
      status: "open",
      overallResult: "pending",
      items: input.items.map((item) => ({
        id: createId("qci"),
        label: item.label,
        result: item.result ?? "pending",
        note: item.note
      })),
      notes: input.notes,
      createdAt
    };

    data.qualityChecklists.unshift(checklist);
    this.appendActivity(data, {
      entityType: "quality_checklist",
      entityId: checklist.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return checklist;
  }

  async completeQualityChecklist(
    checklistId: string,
    input: {
      overallResult: "pass" | "fail";
      notes?: string;
      itemResults?: Array<{
        itemId: string;
        result: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist | null> {
    const data = await this.readData();
    const checklist = data.qualityChecklists.find((entry) => entry.id === checklistId);

    if (!checklist) {
      return null;
    }

    const completedAt = new Date().toISOString();
    checklist.status = "completed";
    checklist.overallResult = input.overallResult;
    checklist.completedAt = completedAt;
    checklist.notes = input.notes ?? checklist.notes;

    if (input.itemResults && input.itemResults.length > 0) {
      const resultsById = new Map(input.itemResults.map((entry) => [entry.itemId, entry]));
      checklist.items = checklist.items.map((item) => {
        const next = resultsById.get(item.id);

        if (!next) {
          return item;
        }

        return {
          ...item,
          result: next.result,
          note: next.note ?? item.note
        };
      });
    }

    this.appendActivity(data, {
      entityType: "quality_checklist",
      entityId: checklist.id,
      action: `completed:${input.overallResult}${input.notes ? ":with_notes" : ""}`,
      actorId
    });
    await this.writeData(data);
    return checklist;
  }

  async createDocument(
    input: Omit<DocumentRecord, "id" | "version" | "updatedAt"> & { version?: number },
    actorId: string
  ): Promise<DocumentRecord> {
    const data = await this.readData();
    const nextVersion =
      input.version ??
      Math.max(
        0,
        ...data.documents
          .filter((document) => document.title === input.title)
          .map((document) => document.version)
      ) + 1;
    const document: DocumentRecord = {
      id: createId("doc"),
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      ...input
    };

    data.documents.unshift(document);
    this.appendActivity(data, {
      entityType: "document",
      entityId: document.id,
      action: "created",
      actorId
    });
    await this.writeData(data);
    return document;
  }
}

class PostgresRepository implements SmartLineRepository {
  private readonly pool: Pool;

  constructor(
    databaseUrl: string,
    options?: {
      sslMode?: string;
      sslRejectUnauthorized?: boolean;
    }
  ) {
    const useSsl = options?.sslMode === "require";

    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: useSsl ? { rejectUnauthorized: options?.sslRejectUnauthorized ?? false } : undefined
    });
  }

  async getData(): Promise<AppData> {
    const [
      organizationResult,
      sitesResult,
      linesResult,
      shiftsResult,
      usersResult,
      equipmentResult,
      workInstructionsResult,
      documentsResult,
      tasksResult,
      incidentsResult,
      correctiveActionsResult,
      qualityChecklistsResult,
      communicationsResult,
      activityLogResult
    ] = await Promise.all([
      this.pool.query<Organization>(
        'select id, name, site_name as "siteName", timezone from organizations order by name limit 1'
      ),
      this.pool.query<Site>('select id, name, code, status from sites order by name'),
      this.pool.query<ProductionLine>(
        'select id, site_id as "siteId", name, status from production_lines order by name'
      ),
      this.pool.query<Shift>(
        'select id, site_id as "siteId", name, starts_at as "startsAt", ends_at as "endsAt", status from shifts order by starts_at desc'
      ),
      this.pool.query<User>(
        'select id, first_name as "firstName", last_name as "lastName", role, line, shift, status from users order by first_name, last_name'
      ),
      this.pool.query<Equipment>(
        'select id, asset_tag as "assetTag", name, line, line_id as "lineId", status, health_state as "healthState", last_updated as "lastUpdated" from equipment order by name'
      ),
      this.pool.query<WorkInstruction>(
        'select id, title, version, category, equipment_id as "equipmentId", estimated_minutes as "estimatedMinutes", status from work_instructions order by title, version desc'
      ),
      this.pool.query<DocumentRecord>(
        `select
          id,
          title,
          category,
          reference_type as "referenceType",
          version,
          status,
          owner_id as "ownerId",
          line_id as "lineId",
          updated_at as "updatedAt",
          url
        from documents
        order by updated_at desc`
      ),
      this.pool.query<Task>(
        'select id, title, description, status, priority, assignee_id as "assigneeId", equipment_id as "equipmentId", line_id as "lineId", shift_id as "shiftId", work_instruction_id as "workInstructionId", due_at as "dueAt", estimated_minutes as "estimatedMinutes" from tasks order by due_at asc'
      ),
      this.pool.query<SafetyIncident>(
        'select id, type, severity, status, line, line_id as "lineId", reported_by as "reportedBy", description, reported_at as "reportedAt" from safety_incidents order by reported_at desc'
      ),
      this.pool.query<IncidentCorrectiveAction>(
        `select
          id,
          incident_id as "incidentId",
          owner_id as "ownerId",
          title,
          coalesce(description, '') as description,
          coalesce(due_at, now()) as "dueAt",
          coalesce(
            status,
            case
              when completed_at is null then 'open'
              else 'completed'
            end
          ) as status,
          coalesce(verification_status, 'pending') as "verificationStatus",
          completed_at as "completedAt",
          verified_at as "verifiedAt",
          created_at as "createdAt",
          updated_at as "updatedAt"
        from incident_corrective_actions
        order by due_at asc nulls last, created_at desc`
      ),
      this.pool.query<QualityChecklist>(
        `select
          id,
          title,
          template,
          line_id as "lineId",
          shift_id as "shiftId",
          owner_id as "ownerId",
          status,
          overall_result as "overallResult",
          items_json as "items",
          notes,
          created_at as "createdAt",
          completed_at as "completedAt"
        from quality_checklists
        order by created_at desc`
      ),
      this.pool.query<CommunicationMessage>(
        `select
          id,
          channel,
          line_id as "lineId",
          shift_id as "shiftId",
          severity,
          message,
          posted_by as "postedBy",
          posted_at as "postedAt"
        from communications
        order by posted_at desc`
      ),
      this.pool.query<ActivityLogEntry>(
        'select id, entity_type as "entityType", entity_id as "entityId", action, timestamp, actor_id as "actorId" from activity_log order by timestamp desc'
      )
    ]);

    const organization = organizationResult.rows[0];

    if (!organization) {
      throw new Error("No organization record found in PostgreSQL storage.");
    }

    return {
      organization,
      sites: sitesResult.rows,
      lines: linesResult.rows,
      shifts: shiftsResult.rows,
      users: usersResult.rows,
      equipment: equipmentResult.rows,
      workInstructions: workInstructionsResult.rows,
      documents: documentsResult.rows,
      tasks: tasksResult.rows,
      safetyIncidents: incidentsResult.rows,
      incidentCorrectiveActions: correctiveActionsResult.rows,
      qualityChecklists: qualityChecklistsResult.rows,
      communications: communicationsResult.rows,
      activityLog: activityLogResult.rows
    };
  }

  async getDashboardOverview(): Promise<DashboardOverview> {
    const data = await this.getData();
    return buildDashboardOverview(data);
  }

  async findAuthAccountByEmail(email: string): Promise<AuthAccount | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await this.pool.query<AuthAccount>(
      `select
        user_id as "userId",
        email,
        password_hash as "passwordHash",
        created_at as "createdAt",
        updated_at as "updatedAt"
      from auth_accounts
      where lower(email) = $1
      limit 1`,
      [normalizedEmail]
    );

    return result.rows[0] ?? null;
  }

  async findAuthAccountByUserId(userId: string): Promise<AuthAccount | null> {
    const result = await this.pool.query<AuthAccount>(
      `select
        user_id as "userId",
        email,
        password_hash as "passwordHash",
        created_at as "createdAt",
        updated_at as "updatedAt"
      from auth_accounts
      where user_id = $1
      limit 1`,
      [userId]
    );

    return result.rows[0] ?? null;
  }

  async upsertAuthAccount(input: { userId: string; email: string; passwordHash: string }): Promise<AuthAccount> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = new Date().toISOString();
    const result = await this.pool.query<AuthAccount>(
      `insert into auth_accounts (
        user_id,
        email,
        password_hash,
        created_at,
        updated_at
      ) values ($1,$2,$3,$4,$5)
      on conflict (user_id) do update
        set email = excluded.email,
            password_hash = excluded.password_hash,
            updated_at = excluded.updated_at
      returning
        user_id as "userId",
        email,
        password_hash as "passwordHash",
        created_at as "createdAt",
        updated_at as "updatedAt"`,
      [input.userId, normalizedEmail, input.passwordHash, now, now]
    );

    return result.rows[0];
  }

  async createUser(input: Omit<User, "id" | "status"> & { status?: User["status"] }): Promise<User> {
    const userId = createId("usr");
    const status = input.status ?? "active";
    const result = await this.pool.query<User>(
      `insert into users (
        id,
        first_name,
        last_name,
        role,
        line,
        shift,
        status
      ) values ($1,$2,$3,$4,$5,$6,$7)
      returning
        id,
        first_name as "firstName",
        last_name as "lastName",
        role,
        line,
        shift,
        status`,
      [userId, input.firstName, input.lastName, input.role, input.line, input.shift, status]
    );

    return result.rows[0];
  }

  async updateUserProfile(
    userId: string,
    updates: Partial<Pick<User, "firstName" | "lastName" | "line" | "shift">>
  ): Promise<User | null> {
    const currentResult = await this.pool.query<User>(
      `select
        id,
        first_name as "firstName",
        last_name as "lastName",
        role,
        line,
        shift,
        status
      from users
      where id = $1
      limit 1`,
      [userId]
    );

    const current = currentResult.rows[0];
    if (!current) {
      return null;
    }

    const result = await this.pool.query<User>(
      `update users
      set
        first_name = $2,
        last_name = $3,
        line = $4,
        shift = $5
      where id = $1
      returning
        id,
        first_name as "firstName",
        last_name as "lastName",
        role,
        line,
        shift,
        status`,
      [
        userId,
        updates.firstName ?? current.firstName,
        updates.lastName ?? current.lastName,
        updates.line ?? current.line,
        updates.shift ?? current.shift
      ]
    );

    return result.rows[0] ?? null;
  }

  async updateOrganization(
    updates: Partial<Pick<Organization, "name" | "siteName" | "timezone">>
  ): Promise<Organization> {
    const currentResult = await this.pool.query<Organization>(
      `select
        id,
        name,
        site_name as "siteName",
        timezone
      from organizations
      order by name
      limit 1`
    );

    const current = currentResult.rows[0];

    if (!current) {
      throw new Error("No organization record found in PostgreSQL storage.");
    }

    const result = await this.pool.query<Organization>(
      `update organizations
      set
        name = $2,
        site_name = $3,
        timezone = $4
      where id = $1
      returning
        id,
        name,
        site_name as "siteName",
        timezone`,
      [
        current.id,
        updates.name ?? current.name,
        updates.siteName ?? current.siteName,
        updates.timezone ?? current.timezone
      ]
    );

    return result.rows[0];
  }

  async createSite(input: Omit<Site, "id">): Promise<Site> {
    const siteId = createId("site");
    const result = await this.pool.query<Site>(
      `insert into sites (
        id,
        name,
        code,
        status
      ) values ($1,$2,$3,$4)
      returning id, name, code, status`,
      [siteId, input.name, input.code, input.status]
    );

    return result.rows[0];
  }

  async createLine(input: Omit<ProductionLine, "id">): Promise<ProductionLine> {
    const lineId = createId("line");
    const result = await this.pool.query<ProductionLine>(
      `insert into production_lines (
        id,
        site_id,
        name,
        status
      ) values ($1,$2,$3,$4)
      returning
        id,
        site_id as "siteId",
        name,
        status`,
      [lineId, input.siteId, input.name, input.status]
    );

    return result.rows[0];
  }

  async createShift(input: Omit<Shift, "id">): Promise<Shift> {
    const shiftId = createId("shift");
    const result = await this.pool.query<Shift>(
      `insert into shifts (
        id,
        site_id,
        name,
        starts_at,
        ends_at,
        status
      ) values ($1,$2,$3,$4,$5,$6)
      returning
        id,
        site_id as "siteId",
        name,
        starts_at as "startsAt",
        ends_at as "endsAt",
        status`,
      [shiftId, input.siteId, input.name, input.startsAt, input.endsAt, input.status]
    );

    return result.rows[0];
  }

  async listUserSavedViews(userId: string): Promise<UserSavedView[]> {
    const result = await this.pool.query<{
      id: string;
      userId: string;
      scope: SavedViewScope;
      name: string;
      filters: Record<string, string>;
      createdAt: string;
      updatedAt: string;
    }>(
      `select
        id,
        user_id as "userId",
        scope,
        name,
        filters_json as "filters",
        created_at as "createdAt",
        updated_at as "updatedAt"
      from user_saved_views
      where user_id = $1
      order by updated_at desc`,
      [userId]
    );

    return result.rows;
  }

  async upsertUserSavedView(input: {
    id: string;
    userId: string;
    scope: SavedViewScope;
    name: string;
    filters: Record<string, string>;
  }): Promise<UserSavedView> {
    const timestamp = new Date().toISOString();

    const result = await this.pool.query<UserSavedView>(
      `insert into user_saved_views (
        id,
        user_id,
        scope,
        name,
        filters_json,
        created_at,
        updated_at
      ) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (user_id, id) do update
        set scope = excluded.scope,
            name = excluded.name,
            filters_json = excluded.filters_json,
            updated_at = excluded.updated_at
      returning
        id,
        user_id as "userId",
        scope,
        name,
        filters_json as "filters",
        created_at as "createdAt",
        updated_at as "updatedAt"`,
      [input.id, input.userId, input.scope, input.name, JSON.stringify(input.filters), timestamp, timestamp]
    );

    return result.rows[0];
  }

  async deleteUserSavedView(userId: string, viewId: string): Promise<boolean> {
    const result = await this.pool.query(
      "delete from user_saved_views where user_id = $1 and id = $2",
      [userId, viewId]
    );

    return (result.rowCount ?? 0) > 0;
  }

  async createTask(input: Omit<Task, "id" | "status"> & { status?: Task["status"] }, actorId: string) {
    const id = createId("tsk");
    const status = input.status ?? "assigned";

    await this.pool.query(
      `insert into tasks (
        id, title, description, status, priority, assignee_id, equipment_id, line_id, shift_id, work_instruction_id, due_at, estimated_minutes
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        input.title,
        input.description,
        status,
        input.priority,
        input.assigneeId,
        input.equipmentId,
        input.lineId,
        input.shiftId,
        input.workInstructionId,
        input.dueAt,
        input.estimatedMinutes
      ]
    );

    await this.appendActivity({
      entityType: "task",
      entityId: id,
      action: "created",
      actorId
    });

    return { id, status, ...input };
  }

  async completeTask(taskId: string, result: "pass" | "fail", notes: string | undefined, actorId: string) {
    const updated = await this.pool.query<{ id: string; status: Task["status"]; assignee_id: string }>(
      "update tasks set status = 'completed' where id = $1 returning id, status, assignee_id",
      [taskId]
    );

    const task = updated.rows[0];

    if (!task) {
      return null;
    }

    await this.appendActivity({
      entityType: "task",
      entityId: task.id,
      action: `completed:${result}${notes ? ":with_notes" : ""}`,
      actorId
    });

    return {
      taskId: task.id,
      status: task.status,
      completedAt: new Date().toISOString(),
      result,
      notes
    };
  }

  async transitionTaskStatus(taskId: string, nextStatus: Task["status"], reason: string | undefined, actorId: string) {
    const updated = await this.pool.query<{ id: string; status: Task["status"] }>(
      "update tasks set status = $2 where id = $1 returning id, status",
      [taskId, nextStatus]
    );

    const task = updated.rows[0];

    if (!task) {
      return null;
    }

    await this.appendActivity({
      entityType: "task",
      entityId: task.id,
      action: `status_changed:to_${nextStatus}${reason ? ":with_reason" : ""}`,
      actorId
    });

    return {
      taskId: task.id,
      status: task.status,
      updatedAt: new Date().toISOString(),
      reason
    };
  }

  async createSafetyIncident(input: Omit<SafetyIncident, "id" | "status" | "reportedAt">, actorId: string) {
    const incident: SafetyIncident = {
      id: createId("inc"),
      status: "open",
      reportedAt: new Date().toISOString(),
      ...input
    };

    await this.pool.query(
      `insert into safety_incidents (
        id, type, severity, status, line, line_id, reported_by, description, reported_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        incident.id,
        incident.type,
        incident.severity,
        incident.status,
        incident.line,
        incident.lineId,
        incident.reportedBy,
        incident.description,
        incident.reportedAt
      ]
    );

    await this.appendActivity({
      entityType: "incident",
      entityId: incident.id,
      action: "created",
      actorId
    });

    return incident;
  }

  async transitionIncidentStatus(
    incidentId: string,
    nextStatus: SafetyIncident["status"],
    note: string | undefined,
    actorId: string
  ) {
    const updated = await this.pool.query<{ id: string; status: SafetyIncident["status"] }>(
      "update safety_incidents set status = $2 where id = $1 returning id, status",
      [incidentId, nextStatus]
    );

    const incident = updated.rows[0];

    if (!incident) {
      return null;
    }

    await this.appendActivity({
      entityType: "incident",
      entityId: incident.id,
      action: `status_changed:to_${nextStatus}${note ? ":with_note" : ""}`,
      actorId
    });

    return {
      incidentId: incident.id,
      status: incident.status,
      updatedAt: new Date().toISOString(),
      note
    };
  }

  async createIncidentCorrectiveAction(
    input: Omit<
      IncidentCorrectiveAction,
      "id" | "status" | "verificationStatus" | "completedAt" | "verifiedAt" | "createdAt" | "updatedAt"
    >,
    actorId: string
  ): Promise<IncidentCorrectiveAction> {
    const id = createId("ca");
    const now = new Date().toISOString();

    await this.pool.query(
      `insert into incident_corrective_actions (
        id, incident_id, owner_id, title, description, due_at, status, verification_status, completed_at, verified_at, created_at, updated_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [id, input.incidentId, input.ownerId, input.title, input.description, input.dueAt, "open", "pending", null, null, now, now]
    );

    await this.appendActivity({
      entityType: "corrective_action",
      entityId: id,
      action: "created",
      actorId
    });

    return {
      id,
      incidentId: input.incidentId,
      ownerId: input.ownerId,
      title: input.title,
      description: input.description,
      dueAt: input.dueAt,
      status: "open",
      verificationStatus: "pending",
      createdAt: now,
      updatedAt: now
    };
  }

  async updateIncidentCorrectiveAction(
    actionId: string,
    updates: { status?: CorrectiveActionStatus; verificationStatus?: CorrectiveActionVerificationStatus; note?: string },
    actorId: string
  ): Promise<IncidentCorrectiveAction | null> {
    const currentResult = await this.pool.query<{
      id: string;
      incident_id: string;
      owner_id: string;
      title: string;
      description: string | null;
      due_at: string;
      status: CorrectiveActionStatus;
      verification_status: CorrectiveActionVerificationStatus;
      completed_at: string | null;
      verified_at: string | null;
      created_at: string;
      updated_at: string;
    }>(
      "select id, incident_id, owner_id, title, description, due_at, status, verification_status, completed_at, verified_at, created_at, updated_at from incident_corrective_actions where id = $1",
      [actionId]
    );

    const current = currentResult.rows[0];

    if (!current) {
      return null;
    }

    const now = new Date().toISOString();
    const nextStatus = updates.status ?? current.status;
    const nextVerificationStatus = updates.verificationStatus ?? current.verification_status;
    const completedAt = nextStatus === "completed" ? (current.completed_at ?? now) : null;
    const verifiedAt = nextVerificationStatus === "verified" ? (current.verified_at ?? now) : null;

    await this.pool.query(
      "update incident_corrective_actions set status = $2, verification_status = $3, completed_at = $4, verified_at = $5, updated_at = $6 where id = $1",
      [actionId, nextStatus, nextVerificationStatus, completedAt, verifiedAt, now]
    );

    await this.appendActivity({
      entityType: "corrective_action",
      entityId: actionId,
      action: `updated${updates.note ? ":with_note" : ""}`,
      actorId
    });

    return {
      id: current.id,
      incidentId: current.incident_id,
      ownerId: current.owner_id,
      title: current.title,
      description: current.description ?? "",
      dueAt: current.due_at,
      status: nextStatus,
      verificationStatus: nextVerificationStatus,
      completedAt: completedAt ?? undefined,
      verifiedAt: verifiedAt ?? undefined,
      createdAt: current.created_at,
      updatedAt: now
    };
  }

  async createWorkInstruction(
    input: Omit<WorkInstruction, "id" | "status" | "version"> & { status?: WorkInstruction["status"] },
    actorId: string
  ) {
    const versionResult = await this.pool.query<{ version: number }>(
      "select coalesce(max(version), 0) + 1 as version from work_instructions where title = $1",
      [input.title]
    );

    const instruction: WorkInstruction = {
      id: createId("wi"),
      version: versionResult.rows[0]?.version ?? 1,
      status: input.status ?? "draft",
      ...input
    };

    await this.pool.query(
      `insert into work_instructions (
        id, title, version, category, equipment_id, estimated_minutes, status
      ) values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        instruction.id,
        instruction.title,
        instruction.version,
        instruction.category,
        instruction.equipmentId,
        instruction.estimatedMinutes,
        instruction.status
      ]
    );

    await this.appendActivity({
      entityType: "work_instruction",
      entityId: instruction.id,
      action: "created",
      actorId
    });

    return instruction;
  }

  async createCommunicationMessage(
    input: Omit<CommunicationMessage, "id" | "postedAt">,
    actorId: string
  ): Promise<CommunicationMessage> {
    const message: CommunicationMessage = {
      id: createId("msg"),
      postedAt: new Date().toISOString(),
      ...input
    };

    await this.pool.query(
      `insert into communications (
        id,
        channel,
        line_id,
        shift_id,
        severity,
        message,
        posted_by,
        posted_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        message.id,
        message.channel,
        message.lineId ?? null,
        message.shiftId ?? null,
        message.severity,
        message.message,
        message.postedBy,
        message.postedAt
      ]
    );

    await this.appendActivity({
      entityType: "communication",
      entityId: message.id,
      action: "created",
      actorId
    });

    return message;
  }

  async createQualityChecklist(
    input: {
      title: string;
      template: string;
      lineId: string;
      shiftId: string;
      ownerId: string;
      notes?: string;
      items: Array<{
        label: string;
        result?: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist> {
    const checklist: QualityChecklist = {
      id: createId("qck"),
      title: input.title,
      template: input.template,
      lineId: input.lineId,
      shiftId: input.shiftId,
      ownerId: input.ownerId,
      status: "open",
      overallResult: "pending",
      items: input.items.map((item) => ({
        id: createId("qci"),
        label: item.label,
        result: item.result ?? "pending",
        note: item.note
      })),
      notes: input.notes,
      createdAt: new Date().toISOString()
    };

    await this.pool.query(
      `insert into quality_checklists (
        id,
        title,
        template,
        line_id,
        shift_id,
        owner_id,
        status,
        overall_result,
        items_json,
        notes,
        created_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        checklist.id,
        checklist.title,
        checklist.template,
        checklist.lineId,
        checklist.shiftId,
        checklist.ownerId,
        checklist.status,
        checklist.overallResult,
        JSON.stringify(checklist.items),
        checklist.notes ?? null,
        checklist.createdAt
      ]
    );

    await this.appendActivity({
      entityType: "quality_checklist",
      entityId: checklist.id,
      action: "created",
      actorId
    });

    return checklist;
  }

  async completeQualityChecklist(
    checklistId: string,
    input: {
      overallResult: "pass" | "fail";
      notes?: string;
      itemResults?: Array<{
        itemId: string;
        result: QualityChecklistItemResult;
        note?: string;
      }>;
    },
    actorId: string
  ): Promise<QualityChecklist | null> {
    const currentResult = await this.pool.query<{
      id: string;
      title: string;
      template: string;
      line_id: string;
      shift_id: string;
      owner_id: string;
      status: "open" | "in_progress" | "completed";
      overall_result: "pending" | "pass" | "fail";
      items_json: QualityChecklist["items"];
      notes: string | null;
      created_at: string;
      completed_at: string | null;
    }>(
      `select
        id,
        title,
        template,
        line_id,
        shift_id,
        owner_id,
        status,
        overall_result,
        items_json,
        notes,
        created_at,
        completed_at
      from quality_checklists
      where id = $1
      limit 1`,
      [checklistId]
    );

    const current = currentResult.rows[0];

    if (!current) {
      return null;
    }

    const resultsById = new Map(input.itemResults?.map((entry) => [entry.itemId, entry]) ?? []);
    const nextItems = (current.items_json ?? []).map((item) => {
      const next = resultsById.get(item.id);

      if (!next) {
        return item;
      }

      return {
        ...item,
        result: next.result,
        note: next.note ?? item.note
      };
    });

    const completedAt = new Date().toISOString();
    const nextNotes = input.notes ?? current.notes ?? undefined;

    await this.pool.query(
      `update quality_checklists
      set
        status = 'completed',
        overall_result = $2,
        items_json = $3,
        notes = $4,
        completed_at = $5
      where id = $1`,
      [checklistId, input.overallResult, JSON.stringify(nextItems), nextNotes ?? null, completedAt]
    );

    await this.appendActivity({
      entityType: "quality_checklist",
      entityId: checklistId,
      action: `completed:${input.overallResult}${input.notes ? ":with_notes" : ""}`,
      actorId
    });

    return {
      id: current.id,
      title: current.title,
      template: current.template,
      lineId: current.line_id,
      shiftId: current.shift_id,
      ownerId: current.owner_id,
      status: "completed",
      overallResult: input.overallResult,
      items: nextItems,
      notes: nextNotes,
      createdAt: current.created_at,
      completedAt
    };
  }

  async createDocument(
    input: Omit<DocumentRecord, "id" | "version" | "updatedAt"> & { version?: number },
    actorId: string
  ): Promise<DocumentRecord> {
    const versionResult = await this.pool.query<{ version: number }>(
      "select coalesce(max(version), 0) + 1 as version from documents where title = $1",
      [input.title]
    );
    const document: DocumentRecord = {
      id: createId("doc"),
      version: input.version ?? (versionResult.rows[0]?.version ?? 1),
      updatedAt: new Date().toISOString(),
      ...input
    };

    await this.pool.query(
      `insert into documents (
        id,
        title,
        category,
        reference_type,
        version,
        status,
        owner_id,
        line_id,
        updated_at,
        url
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        document.id,
        document.title,
        document.category,
        document.referenceType,
        document.version,
        document.status,
        document.ownerId,
        document.lineId ?? null,
        document.updatedAt,
        document.url ?? null
      ]
    );

    await this.appendActivity({
      entityType: "document",
      entityId: document.id,
      action: "created",
      actorId
    });

    return document;
  }

  private async appendActivity(entry: Omit<ActivityLogEntry, "id" | "timestamp">) {
    await this.pool.query(
      "insert into activity_log (id, entity_type, entity_id, action, timestamp, actor_id) values ($1,$2,$3,$4,$5,$6)",
      [createId("act"), entry.entityType, entry.entityId, entry.action, new Date().toISOString(), entry.actorId]
    );
  }
}

function buildDashboardOverview(data: AppData): DashboardOverview {
  const openTasks = data.tasks.filter((task) => !["completed", "canceled"].includes(task.status)).length;
  const blockedTasks = data.tasks.filter((task) => task.status === "blocked").length;
  const openIncidents = data.safetyIncidents.filter((incident) => incident.status !== "closed").length;
  const taskCompletionRate =
    data.tasks.length === 0
      ? 0
      : data.tasks.filter((task) => task.status === "completed").length / data.tasks.length;

  return {
    site: data.organization.siteName,
    shift: data.shifts[0]?.name ?? "Unscheduled",
    taskCompletionRate,
    openTasks,
    blockedTasks,
    openIncidents,
    downtimeMinutes: 18,
    recommendations: [
      "Reassign one cross-trained operator to Packaging Line 2 to absorb blocker fallout.",
      "Inspect feeder motor vibration trend within the next 45 minutes.",
      "Close the open spill incident before shift handover to avoid compliance carry-forward."
    ]
  };
}

function createRepository(): SmartLineRepository {
  if (config.storageBackend === "postgres") {
    if (!config.databaseUrl) {
      throw new Error("STORAGE_BACKEND=postgres requires DATABASE_URL.");
    }

    return new PostgresRepository(config.databaseUrl, {
      sslMode: config.databaseSslMode,
      sslRejectUnauthorized: config.databaseSslRejectUnauthorized
    });
  }

  return new FileRepository();
}

export const repository = createRepository();
