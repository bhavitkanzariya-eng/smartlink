import assert from "node:assert/strict";
import test from "node:test";

import { authService } from "./auth-service.js";
import { ServiceError } from "./service-error.js";

test("auth service logs in seeded user with valid credentials", async () => {
  const session = await authService.login({
    email: "jonah.reed@smartline.demo",
    password: "SmartLine@123"
  });

  assert.equal(typeof session.token, "string");
  assert.equal(session.user.id, "usr_jonah");
  assert.equal(session.email, "jonah.reed@smartline.demo");
  assert.ok(session.expiresInSeconds > 0);
});

test("auth service rejects invalid credentials", async () => {
  await assert.rejects(
    () =>
      authService.login({
        email: "jonah.reed@smartline.demo",
        password: "WrongPassword@123"
      }),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 401 &&
      error.code === "invalid_credentials"
  );
});

test("auth service rejects signup with existing email", async () => {
  await assert.rejects(
    () =>
      authService.signup({
        firstName: "Existing",
        lastName: "User",
        email: "jonah.reed@smartline.demo",
        password: "SmartLine@123",
        role: "operator"
      }),
    (error: unknown) =>
      error instanceof ServiceError &&
      error.statusCode === 409 &&
      error.code === "email_in_use"
  );
});

test("auth profile lookup returns seeded email mapping", async () => {
  const profile = await authService.getAuthProfile("usr_jonah");

  assert.equal(profile?.email, "jonah.reed@smartline.demo");
  assert.equal(profile?.userId, "usr_jonah");
});
