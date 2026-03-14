import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

interface AuthTokenPayload {
  sub: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

function toBase64Url(value: Buffer | string): string {
  const buffer = typeof value === "string" ? Buffer.from(value, "utf8") : value;
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Buffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLength), "base64");
}

function signValue(secret: string, payload: string): string {
  return toBase64Url(createHmac("sha256", secret).update(payload).digest());
}

export function signAuthToken(
  input: {
    userId: string;
    email: string;
    role: string;
  },
  secret: string,
  ttlSeconds: number
): string {
  const header = {
    alg: "HS256",
    typ: "JWT"
  };
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: AuthTokenPayload = {
    sub: input.userId,
    email: input.email,
    role: input.role,
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds
  };
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = signValue(secret, `${encodedHeader}.${encodedPayload}`);

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, providedSignature] = parts;
  const expectedSignature = signValue(secret, `${encodedHeader}.${encodedPayload}`);

  const expectedBuffer = Buffer.from(expectedSignature);
  const providedBuffer = Buffer.from(providedSignature);

  if (expectedBuffer.length !== providedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(expectedBuffer, providedBuffer)) {
    return null;
  }

  try {
    const parsedPayload = JSON.parse(fromBase64Url(encodedPayload).toString("utf8")) as AuthTokenPayload;

    if (!parsedPayload.sub || !parsedPayload.exp || parsedPayload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return parsedPayload;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export function verifyPassword(password: string, encodedHash: string): boolean {
  const [algorithm, encodedSalt, encodedDigest] = encodedHash.split("$");

  if (algorithm !== "scrypt" || !encodedSalt || !encodedDigest) {
    return false;
  }

  const salt = fromBase64Url(encodedSalt);
  const expectedDigest = fromBase64Url(encodedDigest);
  const computedDigest = scryptSync(password, salt, expectedDigest.length);

  if (expectedDigest.length !== computedDigest.length) {
    return false;
  }

  return timingSafeEqual(expectedDigest, computedDigest);
}
