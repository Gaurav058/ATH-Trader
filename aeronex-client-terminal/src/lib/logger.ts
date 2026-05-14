import pino from "pino";

const SERVICE = "aeronex-client-terminal";

export const logger = pino({
  name: SERVICE,
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  base: {
    service: SERVICE,
    env: process.env.NODE_ENV,
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      "password",
      "*.password",
      "token",
      "*.token",
      "authorization",
      "headers.authorization",
      "headers.cookie",
      "headers['x-csrf-token']",
      "headers['x-stepup-token']",
    ],
    censor: "[redacted]",
  },
});

export type Logger = typeof logger;

export function childLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}
