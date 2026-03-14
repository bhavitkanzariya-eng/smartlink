import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

export type RealtimeResource =
  | "overview"
  | "tasks"
  | "incidents"
  | "correctiveActions"
  | "handoverTimeline"
  | "activityLog"
  | "workInstructions"
  | "documents"
  | "qualityChecklists"
  | "communications"
  | "systemContext";

export interface RealtimeUpdateEvent {
  id: string;
  eventType: string;
  entityType:
    | "task"
    | "incident"
    | "corrective_action"
    | "work_instruction"
    | "quality_checklist"
    | "communication"
    | "document"
    | "organization"
    | "site"
    | "line"
    | "shift"
    | "user";
  entityId: string;
  actorId?: string;
  resources: RealtimeResource[];
  message: string;
  occurredAt: string;
}

interface RealtimeClient {
  id: number;
  response: Response;
  heartbeatTimer: NodeJS.Timeout;
}

class SmartLineRealtimeHub {
  private readonly clients = new Map<number, RealtimeClient>();
  private nextClientId = 1;

  connect(_req: Request, res: Response): void {
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const clientId = this.nextClientId++;
    const heartbeatTimer = setInterval(() => {
      if (res.writableEnded) {
        return;
      }

      res.write(`event: heartbeat\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`);
    }, 25_000);

    this.clients.set(clientId, {
      id: clientId,
      response: res,
      heartbeatTimer
    });

    this.writeEvent(res, "smartline.connected", {
      connectionId: clientId,
      connectedAt: new Date().toISOString()
    });

    res.on("close", () => {
      const client = this.clients.get(clientId);
      if (client) {
        clearInterval(client.heartbeatTimer);
      }

      this.clients.delete(clientId);
    });
  }

  publish(event: Omit<RealtimeUpdateEvent, "id" | "occurredAt"> & Partial<Pick<RealtimeUpdateEvent, "id" | "occurredAt">>): void {
    const payload: RealtimeUpdateEvent = {
      id: event.id ?? randomUUID(),
      occurredAt: event.occurredAt ?? new Date().toISOString(),
      eventType: event.eventType,
      entityType: event.entityType,
      entityId: event.entityId,
      actorId: event.actorId,
      resources: event.resources,
      message: event.message
    };

    for (const client of this.clients.values()) {
      if (client.response.writableEnded) {
        clearInterval(client.heartbeatTimer);
        this.clients.delete(client.id);
        continue;
      }

      this.writeEvent(client.response, "smartline.update", payload);
    }
  }

  private writeEvent(response: Response, eventName: string, payload: unknown): void {
    response.write(`event: ${eventName}\n`);
    response.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

export const realtimeHub = new SmartLineRealtimeHub();
