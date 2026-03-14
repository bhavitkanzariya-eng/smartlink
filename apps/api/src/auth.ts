import type { NextFunction, Request, Response } from "express";

import { config } from "./config.js";
import { repository } from "./repository.js";
import { verifyAuthToken } from "./security.js";
import type { RoleCode, User } from "./types.js";

export interface RequestContext {
  user: User;
  authEmail?: string;
}

declare global {
  namespace Express {
    interface Request {
      context?: RequestContext;
    }
  }
}

async function resolveUser(request: Request): Promise<User | null> {
  const data = await repository.getData();
  const authorizationHeader = request.header("authorization");
  const queryToken = typeof request.query.token === "string" ? request.query.token : "";
  const bearerToken = authorizationHeader?.startsWith("Bearer ")
    ? authorizationHeader.slice("Bearer ".length).trim()
    : queryToken;

  if (bearerToken) {
    const payload = verifyAuthToken(bearerToken, config.authJwtSecret);

    if (payload) {
      return data.users.find((user) => user.id === payload.sub) ?? null;
    }
  }

  const headerUserId = request.header("x-user-id");

  if (headerUserId) {
    return data.users.find((user) => user.id === headerUserId) ?? null;
  }

  if (config.nodeEnv === "development" || process.env.DEMO_AUTH_BYPASS === "true") {
    return data.users[0] ?? null;
  }

  return null;
}

export async function attachRequestContext(req: Request, res: Response, next: NextFunction) {
  if (req.path === "/api/health" || req.method === "OPTIONS") {
    next();
    return;
  }

  if (
    req.path === "/api/v1/auth/login" ||
    req.path === "/api/v1/auth/signup"
  ) {
    next();
    return;
  }

  try {
    const user = await resolveUser(req);

    if (!user) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    req.context = { user };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(allowedRoles: RoleCode[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.context?.user;

    if (!user) {
      res.status(401).json({
        code: "unauthorized",
        message: "A valid SmartLine user context is required."
      });
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        code: "forbidden",
        message: `Role ${user.role} cannot perform this action.`
      });
      return;
    }

    next();
  };
}
