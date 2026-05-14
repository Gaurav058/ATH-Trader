// Structured logger. Pino is fast (~5x faster than winston) and produces
// JSON Lines on stdout — ideal for Railway/Fly log aggregation and
// downstream ingestion by Better Stack / Axiom / Datadog.
//
// Use:
//   import { logger } from "@/lib/logger";
//   logger.info({ tenantId, route: "/api/quotes" }, "quotes served");
//   logger.error({ err, tenantId }, "trade rejected");
//
// Do NOT log raw request bodies, passwords, tokens, or secrets. Use the
// `redact` paths below as a safety net but assume they will not save you.

import pino from "pino";

const SERVICE = "aeronex-api";

export const logger = pino({
  name: SERVICE,
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  base: {
    service: SERVICE,
    env: process.env.AERONEX_ENV ?? process.env.NODE_ENV,
    commit: process.env.GIT_COMMIT ?? process.env.RAILWAY_GIT_COMMIT_SHA ?? null,
  },
  // ISO-8601 timestamps make Better Stack / Axiom / Datadog ingest cleaner.
  timestamp: pino.stdTimeFunctions.isoTime,
  // Redact common high-risk paths. Add more if you stuff sensitive data into a logged object.
  redact: {
    paths: [
      "password",
      "*.password",
      "secret",
      "*.secret",
      "token",
      "*.token",
      "authorization",
      "headers.authorization",
      "headers.cookie",
      "headers['x-csrf-token']",
      "headers['x-stepup-token']",
      "req.headers.authorization",
      "req.headers.cookie",
      "credentialValue",
      "*.credentialValue",
      "apiKey",
      "*.apiKey",
    ],
    censor: "[redacted]",
  },
});

export type Logger = typeof logger;

/** Child logger tagged with a route or sub-system label. */
export function childLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}
