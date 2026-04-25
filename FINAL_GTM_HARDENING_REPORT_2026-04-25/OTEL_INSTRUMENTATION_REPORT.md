# OpenTelemetry Instrumentation — Report

**Date:** 2026-04-25
**Item:** 4 of 10
**Status:** ✅ PASS (no-op-when-unset; full SDK init is gated, not active in dev)

## What shipped

| Artifact | Path |
|---|---|
| OTel bootstrap | [aeronex-api/src/lib/otel.ts](../aeronex-api/src/lib/otel.ts) |
| Next.js hook | [aeronex-api/src/instrumentation.ts](../aeronex-api/src/instrumentation.ts) |
| Tests | [aeronex-api/tests/otel.test.ts](../aeronex-api/tests/otel.test.ts) |

## Behaviour

- `initOtel()` checks `process.env.OTEL_EXPORTER_OTLP_ENDPOINT`.
  - **Unset** → returns `{enabled:false, reason:"…not set — no-op"}`. Zero runtime cost.
  - **Set** → lazily `require()`s `@opentelemetry/sdk-node` + `auto-instrumentations-node` + OTLP HTTP trace exporter, calls `sdk.start()`. Service name from `OTEL_SERVICE_NAME` (default `aeronex-api`).
- `getTraceContext()` returns active span's `{traceId, spanId}` via `@opentelemetry/api` if available; empty object otherwise.
- Wired from `instrumentation.ts` `register()` (Next.js's officially-supported hook) and only runs in the `nodejs` runtime.

## Tests

```
✓ tests/otel.test.ts (2 tests)
```

- `initOtel` returns `enabled:false` when `OTEL_EXPORTER_OTLP_ENDPOINT` unset.
- `getTraceContext` returns empty object when no active span.

## Honest notes

- **The OTel SDK packages are not installed as dependencies in this commit** — `initOtel()` `require()`s them lazily. To enable telemetry: `npm i @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node @opentelemetry/exporter-trace-otlp-http @opentelemetry/api` and set `OTEL_EXPORTER_OTLP_ENDPOINT`.
- Without these packages installed, `initOtel()` returns `{enabled:false, reason:"init error: Cannot find module …"}` — handler does not crash.
- No traceId/userId enrichment of the existing JSON logs in this pass (would require touching `lib/logger.ts` everywhere). `getTraceContext()` is the foundation; opt-in enrichment can be added per-route.
