/**
 * Internal smoke test for the market-data + trading-panel pipeline.
 *
 * Purpose
 * ────────
 * Exercises the full live-feed surface in production without leaving residual
 * state in customer-facing tables. Designed to run:
 *   • Manually with curl right after a deploy.
 *   • Periodically as a Vercel Cron Job (configure in vercel.json).
 *
 * What it checks
 * ──────────────
 *   1. DB connectivity (Neon round-trip).
 *   2. Bound feed provider for the target tenant (must be `twelve-data` in
 *      strict prod per runtime-mode.ts hard lock).
 *   3. Latest EURUSD quote — proves /api/quotes path.
 *   4. 1m OHLC bars for EURUSD — proves /api/ohlc path + chart pipeline.
 *   5. Symbol resolution for "EUR" — proves /api/symbols/lookup path.
 *
 * Each step records its duration and any error. The response includes a
 * top-level `ok` boolean that is true iff every step passed.
 *
 * Authentication
 * ──────────────
 * Requires Bearer token == process.env.INTERNAL_SMOKE_TEST_TOKEN. Returns 401
 * with no body detail if the token is missing or wrong. The token MUST be a
 * separate value from any operator credentials — it grants read-only access to
 * the market-data surface only.
 *
 * Not implemented: actual order placement against the QA tenant. The market-data
 * checks below cover the entire price-oracle path that the order engine uses
 * (orders read `prisma.quote` rows which are populated by the same adapter that
 * services `/api/quotes`). Exercising the full order-placement RBAC + session
 * flow from a tokenless endpoint would require a sessionless trade path, which
 * we deliberately do not expose. Verify trades manually as the QA broker/client
 * user via the BrokerOS / Client Terminal UI.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getCanonicalQuotes,
  getCanonicalOHLC,
  getCanonicalSymbolResolutions,
} from "@/lib/market-data/service";
import { resolveConfiguredMarketDataRuntime } from "@/lib/market-data/runtime";
import { isProdStrict } from "@/lib/runtime-mode";

// BRK-1001 is the first live tenant (Rahmah Box) and the canonical default
// for Gate-3+ smoke testing. The previous default was BRK-QA-001, which is
// our prod-safe carve-out tenant; keep it reachable via ?tenantId=BRK-QA-001
// for fallback testing. See CLAUDE.md → "Live-tenant users" for rationale.
const DEFAULT_TENANT_ID = "BRK-1001";
const PROBE_SYMBOL = "EURUSD";
const PROBE_INTERVAL = "1m" as const;
const PROBE_OHLC_LIMIT = 10;
const PROBE_SYMBOL_QUERY = "EUR";

type StepResult = {
  step: string;
  ok: boolean;
  durationMs: number;
  detail?: unknown;
  error?: string;
};

function unauthorized() {
  return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
}

function badRequest(message: string) {
  return NextResponse.json({ ok: false, error: "bad_request", message }, { status: 400 });
}

async function timed<T>(step: string, fn: () => Promise<T>): Promise<StepResult & { value?: T }> {
  const startedAt = Date.now();
  try {
    const value = await fn();
    return { step, ok: true, durationMs: Date.now() - startedAt, value };
  } catch (err) {
    return {
      step,
      ok: false,
      durationMs: Date.now() - startedAt,
      error: (err as Error)?.message ?? String(err),
    };
  }
}

export async function GET(req: Request) {
  const expectedToken = process.env.INTERNAL_SMOKE_TEST_TOKEN;
  if (!expectedToken) {
    return NextResponse.json(
      { ok: false, error: "not_configured", message: "INTERNAL_SMOKE_TEST_TOKEN is not set." },
      { status: 503 },
    );
  }

  // Constant-time compare on the auth header (length-tolerant).
  const auth = req.headers.get("authorization") ?? "";
  const presented = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : "";
  if (presented.length !== expectedToken.length) return unauthorized();
  let mismatch = 0;
  for (let i = 0; i < presented.length; i++) {
    mismatch |= presented.charCodeAt(i) ^ expectedToken.charCodeAt(i);
  }
  if (mismatch !== 0) return unauthorized();

  const url = new URL(req.url);
  const tenantId = url.searchParams.get("tenantId") ?? DEFAULT_TENANT_ID;
  if (!/^[A-Z0-9-]{3,32}$/.test(tenantId)) {
    return badRequest("tenantId must match /^[A-Z0-9-]{3,32}$/");
  }

  const overallStartedAt = Date.now();

  // 1) DB ping
  const dbPing = await timed("db.ping", async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  });

  // 2) Resolve bound provider for the QA tenant.
  const providerResolve = await timed("provider.resolve", async () => {
    const { runtime, configuredProvider } = await resolveConfiguredMarketDataRuntime({
      tenantId,
      allowFallback: false,
    });
    return {
      providerKey: runtime.providerKey,
      providerId: configuredProvider?.id ?? null,
      hasCredential: Boolean(runtime.credentialValue),
      strictProd: isProdStrict(),
    };
  });

  // 3) Latest quote
  const quote = await timed("market.quote.EURUSD", async () => {
    const envelope = await getCanonicalQuotes({ symbols: [PROBE_SYMBOL], tenantId });
    const eurusd = envelope?.quotes?.find((r) => r.symbol === PROBE_SYMBOL);
    if (!eurusd) throw new Error(`No quote returned for ${PROBE_SYMBOL}`);
    if (!(eurusd.bid > 0) || !(eurusd.ask > 0)) {
      throw new Error(`Invalid bid/ask for ${PROBE_SYMBOL}: bid=${eurusd.bid} ask=${eurusd.ask}`);
    }
    return {
      symbol: eurusd.symbol,
      bid: eurusd.bid,
      ask: eurusd.ask,
      last: eurusd.last,
      updatedAt: eurusd.updatedAt,
      providerKey: eurusd.providerKey,
      freshness: eurusd.freshness?.status,
    };
  });

  // 4) OHLC bars (chart pipeline)
  const ohlc = await timed("market.ohlc.EURUSD.1m", async () => {
    const envelope = await getCanonicalOHLC({
      symbol: PROBE_SYMBOL,
      interval: PROBE_INTERVAL,
      limit: PROBE_OHLC_LIMIT,
      tenantId,
    });
    const bars = envelope?.series?.bars ?? [];
    if (bars.length === 0) throw new Error("OHLC returned 0 bars");
    // Sanity: bars must be chronologically ordered.
    for (let i = 1; i < bars.length; i++) {
      if (bars[i].t < bars[i - 1].t) {
        throw new Error(`OHLC bars not in chronological order at index ${i}`);
      }
    }
    return {
      symbol: envelope.series.symbol,
      interval: envelope.series.interval,
      barCount: bars.length,
      firstTs: bars[0].t,
      lastTs: bars[bars.length - 1].t,
      providerKey: envelope.series.providerKey,
      freshness: envelope.series.freshness?.status,
    };
  });

  // 5) Symbol resolution / lookup
  const symbolLookup = await timed("market.symbols.lookup.EUR", async () => {
    const envelope = await getCanonicalSymbolResolutions({
      query: PROBE_SYMBOL_QUERY,
      tenantId,
    });
    const list = envelope?.matches ?? [];
    if (list.length === 0) throw new Error("Symbol lookup returned 0 results");
    return {
      resultCount: list.length,
      sample: list.slice(0, 5).map((s) => s.canonicalSymbol ?? s.providerSymbol),
    };
  });

  const steps: StepResult[] = [dbPing, providerResolve, quote, ohlc, symbolLookup];
  const ok = steps.every((s) => s.ok);

  const body = {
    ok,
    tenantId,
    overallDurationMs: Date.now() - overallStartedAt,
    timestamp: new Date().toISOString(),
    steps: steps.map((s) => {
      // Pull `value` out for the response detail (where it exists) and discard
      // the rest. Keep error messages intact for the failing steps.
      const value = (s as StepResult & { value?: unknown }).value;
      const out: StepResult = {
        step: s.step,
        ok: s.ok,
        durationMs: s.durationMs,
      };
      if (value !== undefined) out.detail = value;
      if (s.error) out.error = s.error;
      return out;
    }),
  };

  return NextResponse.json(body, { status: ok ? 200 : 503 });
}
