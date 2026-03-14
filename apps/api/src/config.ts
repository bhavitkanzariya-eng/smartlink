import dotenv from "dotenv";

dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  host: process.env.API_HOST ?? "127.0.0.1",
  port: Number(process.env.API_PORT ?? 4000),
  appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:5173",
  storageBackend: process.env.STORAGE_BACKEND ?? "file",
  databaseUrl: process.env.DATABASE_URL ?? "",
  databaseSslMode: process.env.DATABASE_SSL_MODE ?? "disable",
  databaseSslRejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "true",
  authJwtSecret: process.env.AUTH_JWT_SECRET ?? "smartline-dev-secret-change-in-production",
  authJwtTtlSeconds: Number(process.env.AUTH_JWT_TTL_SECONDS ?? 28800),
  authRateLimitWindowSeconds: Number(process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS ?? 60),
  authRateLimitMaxAttempts: Number(process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS ?? 12)
};
