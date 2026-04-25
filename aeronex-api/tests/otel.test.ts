import { describe, it, expect } from "vitest";
import { initOtel, getTraceContext } from "@/lib/otel";

describe("otel: no-op when env unset", () => {
  it("returns disabled when OTEL_EXPORTER_OTLP_ENDPOINT not set", () => {
    const orig = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    const r = initOtel();
    expect(r.enabled).toBe(false);
    expect(r.reason).toMatch(/no-op|not set/);
    if (orig) process.env.OTEL_EXPORTER_OTLP_ENDPOINT = orig;
  });

  it("getTraceContext returns empty object when no active span", () => {
    const ctx = getTraceContext();
    expect(typeof ctx).toBe("object");
    expect(ctx.traceId).toBeUndefined();
  });
});
