import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from "./security.js";

test("password hashing produces verifiable digest", () => {
  const hash = hashPassword("SmartLine@123");

  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(verifyPassword("SmartLine@123", hash), true);
  assert.equal(verifyPassword("WrongPassword@123", hash), false);
});

test("auth token signature verifies with matching secret", () => {
  const token = signAuthToken(
    {
      userId: "usr_test",
      email: "test@smartline.demo",
      role: "operator"
    },
    "unit-test-secret",
    60
  );

  const payload = verifyAuthToken(token, "unit-test-secret");

  assert.ok(payload);
  assert.equal(payload?.sub, "usr_test");
  assert.equal(payload?.email, "test@smartline.demo");
  assert.equal(payload?.role, "operator");
});

test("auth token verification fails with wrong secret", () => {
  const token = signAuthToken(
    {
      userId: "usr_test",
      email: "test@smartline.demo",
      role: "operator"
    },
    "unit-test-secret",
    60
  );

  const payload = verifyAuthToken(token, "incorrect-secret");

  assert.equal(payload, null);
});
