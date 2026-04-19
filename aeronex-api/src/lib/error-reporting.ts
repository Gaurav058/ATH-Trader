/**
 * AeroNex Error Reporting — Sentry integration wrapper.
 *
 * SETUP INSTRUCTIONS:
 * 1. Install Sentry:  npm install @sentry/nextjs
 * 2. Run setup:       npx @sentry/wizard@latest -i nextjs
 * 3. Set env vars:
 *    SENTRY_DSN=https://your-key@o123.ingest.sentry.io/456
 *    SENTRY_ORG=aeronex
 *    SENTRY_PROJECT=aeronex-api
 *    NEXT_PUBLIC_SENTRY_DSN=https://your-key@o123.ingest.sentry.io/456
 *
 * Until Sentry is installed, this module provides a no-op fallback
 * so the application runs without errors. All calls to captureException,
 * captureMessage, and setContext are safe even before Sentry is configured.
 */

let Sentry: {
  init: (opts: Record<string, unknown>) => void;
  captureException: (err: unknown, ctx?: Record<string, unknown>) => void;
  captureMessage: (msg: string, level?: string) => void;
  setUser: (user: Record<string, unknown> | null) => void;
  setContext: (name: string, ctx: Record<string, unknown> | null) => void;
  setTag: (key: string, value: string) => void;
} | null = null;

// Try to load Sentry if installed
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Sentry = require("@sentry/nextjs");
} catch {
  // @sentry/nextjs not installed — use no-op fallback
}

const DSN = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Initialize Sentry. Call once at app startup. */
export function initErrorReporting() {
  if (!Sentry || !DSN) {
    if (process.env.NODE_ENV === "production" && !DSN) {
      console.warn(
        "[ERROR REPORTING] SENTRY_DSN is not set. Error monitoring is DISABLED. " +
        "Set SENTRY_DSN in your environment to enable production error tracking."
      );
    }
    return;
  }

  Sentry.init({
    dsn: DSN,
    environment: process.env.NODE_ENV ?? "development",
    release: process.env.SENTRY_RELEASE ?? `aeronex-api@${process.env.npm_package_version ?? "0.0.0"}`,

    // Performance monitoring — sample 10% of transactions in production
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,

    // Don't send PII by default
    sendDefaultPii: false,

    // Ignore common non-actionable errors
    ignoreErrors: [
      "NEXT_NOT_FOUND",
      "NEXT_REDIRECT",
      "AbortError",
      "TypeError: Failed to fetch",
      "TypeError: NetworkError",
    ],
  });

  console.log("[ERROR REPORTING] Sentry initialized.");
}

/** Report an exception to Sentry (or console in dev). */
export function captureException(err: unknown, context?: Record<string, unknown>) {
  if (Sentry && DSN) {
    Sentry.captureException(err, context ? { extra: context } : undefined);
  } else {
    console.error("[ERROR]", err, context ?? "");
  }
}

/** Report a message to Sentry (or console in dev). */
export function captureMessage(msg: string, level: "info" | "warning" | "error" = "info") {
  if (Sentry && DSN) {
    Sentry.captureMessage(msg, level);
  } else {
    const fn = level === "error" ? console.error : level === "warning" ? console.warn : console.log;
    fn(`[${level.toUpperCase()}]`, msg);
  }
}

/** Set user context for error reports. */
export function setUser(user: { id: string; email: string; realm?: string } | null) {
  if (Sentry && DSN) {
    Sentry.setUser(user);
  }
}

/** Set arbitrary context for the current scope. */
export function setContext(name: string, ctx: Record<string, unknown> | null) {
  if (Sentry && DSN) {
    Sentry.setContext(name, ctx);
  }
}

/** Set a tag on the current scope. */
export function setTag(key: string, value: string) {
  if (Sentry && DSN) {
    Sentry.setTag(key, value);
  }
}

// Auto-initialize on import
initErrorReporting();
