import type { NextConfig } from "next";

const config: NextConfig = {
  // Keep OpenTelemetry SDK out of the Next.js bundler.
  //
  // Why: `@opentelemetry/auto-instrumentations-node` pulls in ~50
  // framework-specific instrumentations (winston, redis, mongo, pg, …),
  // each of which lazily `require()`s its underlying library. Next's
  // static analyzer walks every require and fails the build when any
  // transitive peer dep is missing (e.g. `@opentelemetry/winston-transport`).
  //
  // By listing these packages here, Next leaves them external — Node
  // resolves them at runtime from node_modules, which matches how the
  // otel SDK is actually designed to be loaded (and matches the
  // try/catch dynamic-require pattern already used in src/lib/otel.ts).
  serverExternalPackages: [
    "@opentelemetry/sdk-node",
    "@opentelemetry/auto-instrumentations-node",
    "@opentelemetry/exporter-trace-otlp-http",
    "@opentelemetry/api",
  ],
};

export default config;
