import { NextResponse } from "next/server";
import { ProviderNotAllowedInProdError } from "@/lib/market-data/runtime";

/**
 * Translates a ProviderNotAllowedInProdError (or any thrown market-data error
 * in strict-production mode) into a 503 response with operator-visible
 * provenance headers. Frontends read these headers to render a clear
 * "market data degraded" UX instead of showing fabricated ticks.
 */
export function marketDataDegradedResponse(error: unknown, fallbackMessage = "Market data unavailable"): NextResponse {
  if (error instanceof ProviderNotAllowedInProdError) {
    return NextResponse.json(
      {
        error: "market-data-unavailable",
        providerKey: error.providerKey,
        reason: error.reason,
        message: error.message,
      },
      {
        status: 503,
        headers: {
          "X-Provider-Provenance": "degraded",
          "X-Provider-Key": error.providerKey,
          "X-Provider-Reason": error.reason,
          "Retry-After": "15",
          "Cache-Control": "no-store",
        },
      },
    );
  }
  return NextResponse.json(
    {
      error: "market-data-unavailable",
      reason: "upstream-error",
      message: fallbackMessage,
    },
    {
      status: 503,
      headers: {
        "X-Provider-Provenance": "degraded",
        "X-Provider-Reason": "upstream-error",
        "Retry-After": "15",
        "Cache-Control": "no-store",
      },
    },
  );
}

/**
 * Adds provenance headers to a successful market-data response so operators
 * and dashboards can distinguish live Twelve vs. dev-only simulated data.
 */
export function withProvenanceHeaders(response: NextResponse, opts: { providerKey: string; fallback: boolean }): NextResponse {
  response.headers.set("X-Provider-Provenance", opts.fallback ? "simulated" : "external");
  response.headers.set("X-Provider-Key", opts.providerKey);
  return response;
}
