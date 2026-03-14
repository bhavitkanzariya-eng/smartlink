import { config } from "../config.js";
import { repository } from "../repository.js";
import { hashPassword, signAuthToken, verifyPassword } from "../security.js";
import type { RoleCode } from "../types.js";
import { ServiceError } from "./service-error.js";

export const authService = {
  async login(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    const account = await repository.findAuthAccountByEmail(email);

    if (!account) {
      throw new ServiceError(401, "invalid_credentials", "Email or password is incorrect.");
    }

    const passwordValid = verifyPassword(input.password, account.passwordHash);
    if (!passwordValid) {
      throw new ServiceError(401, "invalid_credentials", "Email or password is incorrect.");
    }

    const data = await repository.getData();
    const user = data.users.find((entry) => entry.id === account.userId);

    if (!user || user.status !== "active") {
      throw new ServiceError(403, "inactive_user", "This account is inactive.");
    }

    const token = signAuthToken(
      {
        userId: user.id,
        email: account.email,
        role: user.role
      },
      config.authJwtSecret,
      config.authJwtTtlSeconds
    );

    return {
      token,
      expiresInSeconds: config.authJwtTtlSeconds,
      user,
      email: account.email
    };
  },

  async signup(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role?: RoleCode;
    line?: string;
    shift?: string;
  }) {
    const email = input.email.trim().toLowerCase();
    const existingAccount = await repository.findAuthAccountByEmail(email);

    if (existingAccount) {
      throw new ServiceError(409, "email_in_use", "An account with this email already exists.");
    }

    const data = await repository.getData();
    const fallbackLine = data.lines[0]?.name ?? "Unassigned";
    const fallbackShift = data.shifts[0]?.name ?? "Unscheduled";
    const normalizedRole: RoleCode = input.role ?? "operator";
    const user = await repository.createUser({
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      role: normalizedRole,
      line: input.line?.trim() || fallbackLine,
      shift: input.shift?.trim() || fallbackShift,
      status: "active"
    });

    const passwordHash = hashPassword(input.password);
    const account = await repository.upsertAuthAccount({
      userId: user.id,
      email,
      passwordHash
    });

    const token = signAuthToken(
      {
        userId: user.id,
        email: account.email,
        role: user.role
      },
      config.authJwtSecret,
      config.authJwtTtlSeconds
    );

    return {
      token,
      expiresInSeconds: config.authJwtTtlSeconds,
      user,
      email: account.email
    };
  },

  async getAuthProfile(userId: string) {
    return repository.findAuthAccountByUserId(userId);
  },

  async updateProfile(
    userId: string,
    updates: {
      firstName?: string;
      lastName?: string;
      line?: string;
      shift?: string;
    }
  ) {
    const user = await repository.updateUserProfile(userId, updates);

    if (!user) {
      throw new ServiceError(404, "user_not_found", `User ${userId} was not found.`);
    }

    const account = await repository.findAuthAccountByUserId(user.id);

    return {
      user,
      email: account?.email ?? null
    };
  }
};
