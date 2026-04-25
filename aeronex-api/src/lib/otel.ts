/**
 * OpenTelemetry bootstrap — no-op when OTEL_EXPORTER_OTLP_ENDPOINT is unset.
 *
 * Imported by Next.js `instrumentation.ts` once at process start. Adds
 * traceId/spanId enrichment to console JSON logs via `withTraceContext`.
 *
 * Honest note: full @opentelemetry/sdk-node initialization is gated behind
 * the env var so dev/local stacks without an OTLP collector pay zero cost.
 */

let _initialized = false;

export function initOtel(): { enabled: boolean; reason: string } {
  if (_initialized) return { enabled: true, reason: "already-initialized" };
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint || endpoint.length === 0) {
    return { enabled: false, reason: "OTEL_EXPORTER_OTLP_ENDPOINT not set — no-op" };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NodeSDK } = require("@opentelemetry/sdk-node");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-http");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getNodeAutoInstrumentations } = require("@opentelemetry/auto-instrumentations-node");
    const sdk = new NodeSDK({
      traceExporter: new OTLPTraceExporter({ url: endpoint }),
      instrumentations: [getNodeAutoInstrumentations()],
      serviceName: process.env.OTEL_SERVICE_NAME || "aeronex-api",
    });
    sdk.start();
    _initialized = true;
    return { enabled: true, reason: `OTLP exporter → ${endpoint}` };
  } catch (e) {
    return { enabled: false, reason: `init error: ${(e as Error).message}` };
  }
}

/** Returns the current trace and span ID if an OTel context is active. */
export function getTraceContext(): { traceId?: string; spanId?: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const api = require("@opentelemetry/api");
    const span = api.trace.getActiveSpan?.();
    const ctx = span?.spanContext?.();
    if (ctx) return { traceId: ctx.traceId, spanId: ctx.spanId };
  } catch {
    // @opentelemetry/api not installed → no-op
  }
  return {};
}
