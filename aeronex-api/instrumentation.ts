// Next.js instrumentation hook. Called once when the server starts.
// Initialises Sentry for both Node (server) and Edge (middleware) runtimes.
// Falls cleanly to a no-op if SENTRY_DSN is unset OR @sentry/nextjs is not
// installed. The require()-in-try/catch pattern mirrors src/lib/otel.ts so
// observability stays an optional add-on, never a build-time hard dependency.
//
// Docs: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation

type SentryLikeEvent = {
  request?: { headers?: Record<string, string> };
};

type SentryLike = {
  init: (opts: {
    dsn: string;
    environment?: string;
    tracesSampleRate?: number;
    beforeSend?: (event: SentryLikeEvent) => SentryLikeEvent;
  }) => void;
};

function tryLoadSentry(): SentryLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@sentry/nextjs") as SentryLike;
  } catch {
    return null; // @sentry/nextjs not installed → silent no-op
  }
}

export async function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    return; // no-op in dev / when not configured
  }

  const Sentry = tryLoadSentry();
  if (!Sentry) {
    // DSN is set but the package isn't installed yet. This is intentional:
    // observability is an opt-in add-on — install with:
    //   npm --prefix aeronex-api install @sentry/nextjs
    if (process.env.NODE_ENV !== "production") {
      console.warn("[instrumentation] SENTRY_DSN is set but @sentry/nextjs is not installed — skipping Sentry init.");
    }
    return;
  }

  if (process.env.NEXT_RUNTIME === "nodejs") {
    Sentry.init({
      dsn,
      environment: process.env.SENTRY_ENVIRONMENT ?? process.env.AERONEX_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0.1"),
      // Scrub anything that looks like a token / secret in breadcrumbs.
      beforeSend(event) {
        if (event.request?.headers) {
          for (const key of Object.keys(event.request.headers)) {
            if (/authorization|cookie|x-csrf-token|x-stepup-token/i.test(key)) {
              event.request.headers[key] = "[redacted]";
            }
          }
        }
        return event;
      },
    });
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      environment: process.env.SENTRY_ENVIRONMENT ?? process.env.AERONEX_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0.1"),
    });
  }
}
