import { validateEnvironment } from "@/lib/env-guard";

export async function register() {
  // Run environment validation on server startup
  validateEnvironment();
  // OpenTelemetry — no-op when OTEL_EXPORTER_OTLP_ENDPOINT unset.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initOtel } = await import("@/lib/otel");
    const result = initOtel();
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ scope: "otel", ...result }));
  }
}
