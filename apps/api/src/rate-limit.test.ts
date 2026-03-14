import assert from "node:assert/strict";
import test from "node:test";

import type { Request, Response } from "express";

import { createInMemoryRateLimiter } from "./rate-limit.js";

function createMockResponse() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let body: unknown;

  const response = {
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    }
  } as unknown as Response;

  return {
    response,
    getStatus: () => statusCode,
    getBody: () => body,
    getHeader: (name: string) => headers.get(name.toLowerCase())
  };
}

function createMockRequest(email: string): Request {
  return {
    path: "/api/v1/auth/login",
    ip: "127.0.0.1",
    body: { email }
  } as Request;
}

test("rate limiter blocks after max attempts for same key", () => {
  const limiter = createInMemoryRateLimiter({
    windowSeconds: 60,
    maxAttempts: 2,
    keyGenerator(request) {
      return `${request.path}:${request.ip}:${String(request.body?.email ?? "").toLowerCase()}`;
    }
  });

  let nextCalls = 0;

  const firstResponse = createMockResponse();
  limiter(createMockRequest("a@smartline.demo"), firstResponse.response, () => {
    nextCalls += 1;
  });
  assert.equal(nextCalls, 1);
  assert.equal(firstResponse.getStatus(), 200);
  assert.equal(firstResponse.getHeader("x-ratelimit-remaining"), "1");

  const secondResponse = createMockResponse();
  limiter(createMockRequest("a@smartline.demo"), secondResponse.response, () => {
    nextCalls += 1;
  });
  assert.equal(nextCalls, 2);
  assert.equal(secondResponse.getStatus(), 200);
  assert.equal(secondResponse.getHeader("x-ratelimit-remaining"), "0");

  const blockedResponse = createMockResponse();
  limiter(createMockRequest("a@smartline.demo"), blockedResponse.response, () => {
    nextCalls += 1;
  });
  assert.equal(nextCalls, 2);
  assert.equal(blockedResponse.getStatus(), 429);
  assert.deepEqual(blockedResponse.getBody(), {
    code: "rate_limited",
    message: "Too many requests. Please retry later."
  });
  assert.ok(Number(blockedResponse.getHeader("retry-after")) >= 1);
});

test("rate limiter uses key generator to isolate identities", () => {
  const limiter = createInMemoryRateLimiter({
    windowSeconds: 60,
    maxAttempts: 1,
    keyGenerator(request) {
      return `${request.path}:${request.ip}:${String(request.body?.email ?? "").toLowerCase()}`;
    }
  });

  let nextCalls = 0;

  const firstIdentity = createMockResponse();
  limiter(createMockRequest("first@smartline.demo"), firstIdentity.response, () => {
    nextCalls += 1;
  });
  assert.equal(firstIdentity.getStatus(), 200);

  const secondIdentity = createMockResponse();
  limiter(createMockRequest("second@smartline.demo"), secondIdentity.response, () => {
    nextCalls += 1;
  });
  assert.equal(secondIdentity.getStatus(), 200);
  assert.equal(nextCalls, 2);
});
