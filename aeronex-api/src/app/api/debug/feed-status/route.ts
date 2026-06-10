/**
 * GET /api/debug/feed-status
 *
 * One-stop view of why /api/quotes might be returning empty / simulated.
 * Returns:
 *   - Twelve Data API key configured?
 *   - Tenant feed binding for the caller
 *   - Symbol alias map
 *   - Credit budget used today (from SystemConfig)
 *   - Raw upstream probe: actually call Twelve Data for EUR/USD
 *   - Cache stats for the 8 watchlist symbols
 *
 * Auth: any logged-in user. Tenant-scoped.
 */
import { NextResponse } from "next/server";
import { authorize, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { _twelveDataKeyPoolSnapshot } from "@/lib/market-data/providers/twelve-data";

const PROBE_KEY = process.env.TWELVE_DATA_API_KEY ?? null;
const PROBE_KEY_2 = process.env.TWELVE_DATA_API_KEY_2 ?? null;
const PROBE_KEY_3 = process.env.TWELVE_DATA_API_KEY_3 ?? null;
const PROBE_SYMBOLS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "XAUUSD", "BTCUSD", "ETHUSD", "US30"];

export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const out: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    auth: {
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      realm: ctx.realm,
    },
    env: {
      TWELVE_DATA_API_KEY: PROBE_KEY ? `***${PROBE_KEY.slice(-4)}` : "MISSING",
      TWELVE_DATA_API_KEY_2: PROBE_KEY_2 ? `***${PROBE_KEY_2.slice(-4)}` : "(unset)",
      TWELVE_DATA_API_KEY_3: PROBE_KEY_3 ? `***${PROBE_KEY_3.slice(-4)}` : "(unset)",
      TWELVE_FEED_PROVIDER_ID: process.env.TWELVE_FEED_PROVIDER_ID ?? "(default FP-TWELVE)",
      NEXTAUTH_URL: process.env.NEXTAUTH_URL ?? "(unset)",
      AERONEX_ENV: process.env.AERONEX_ENV ?? "(unset)",
    },
    keyPool: {
      // Module-level snapshot of blown keys (keys we know hit credit cap today).
      // Empty `blown` = all keys believed healthy.
      ...(_twelveDataKeyPoolSnapshot()),
    },
  };

  // 1. Tenant feed binding
  try {
    const tfb = await prisma.tenantFeedBinding.findMany({
      where: { tenantId: ctx.tenantId ?? "_" },
      include: { provider: true },
    });
    out.tenantBindings = tfb.map((b) => ({
      providerId: b.providerId,
      providerKey: b.provider?.providerKey,
      isActive: b.isActive,
      isDefault: b.isDefault,
      disabledReason: b.disabledReason,
    }));
  } catch (e) {
    out.tenantBindings = { error: String(e) };
  }

  // 2. Credit budget (today)
  try {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const cfg = await prisma.systemConfig.findFirst({
      where: { tier: "ops", key: `twelve_data_credit_usage_${today}` },
    });
    out.creditBudget = cfg ? cfg.value : "no entry yet today (= 0 used)";
  } catch (e) {
    out.creditBudget = { error: String(e) };
  }

  // 3. Symbol aliases on FP-TWELVE
  try {
    const fp = await prisma.feedProvider.findFirst({ where: { id: "FP-TWELVE" } });
    out.providerConfig = fp
      ? {
          id: fp.id,
          providerKey: fp.providerKey,
          isEnabled: fp.enabled,
          runtimeConfig: fp.runtimeConfig,
        }
      : "FP-TWELVE not found";
  } catch (e) {
    out.providerConfig = { error: String(e) };
  }

  // 4. Cached Quote rows
  try {
    const quotes = await prisma.quote.findMany({
      where: { symbol: { in: PROBE_SYMBOLS } },
      orderBy: { symbol: "asc" },
      select: { symbol: true, bid: true, ask: true, updatedAt: true },
    });
    out.cachedQuotes = quotes.length > 0 ? quotes : "EMPTY — no Quote rows for these symbols";
  } catch (e) {
    out.cachedQuotes = { error: String(e) };
  }

  // 5. Direct upstream probe of Twelve Data — one probe per configured key so
  // the operator can see at a glance which keys are responding vs which are
  // dead/exhausted. Each probe burns 1 credit on its respective key.
  const probeKeys: Array<{ slot: string; key: string }> = [];
  if (PROBE_KEY) probeKeys.push({ slot: "TWELVE_DATA_API_KEY", key: PROBE_KEY });
  if (PROBE_KEY_2) probeKeys.push({ slot: "TWELVE_DATA_API_KEY_2", key: PROBE_KEY_2 });
  if (PROBE_KEY_3) probeKeys.push({ slot: "TWELVE_DATA_API_KEY_3", key: PROBE_KEY_3 });

  if (probeKeys.length === 0) {
    out.twelveDataProbe = "skipped — no TWELVE_DATA_API_KEY* env vars configured";
  } else {
    const probes: Array<Record<string, unknown>> = [];
    for (const { slot, key } of probeKeys) {
      try {
        const t0 = Date.now();
        const res = await fetch(`https://api.twelvedata.com/quote?symbol=EUR/USD&apikey=${key}`);
        const ms = Date.now() - t0;
        const body = await res.text();
        let parsed: unknown;
        try { parsed = JSON.parse(body); } catch { parsed = body.slice(0, 500); }
        // Detect credit-cap response (HTTP 200 with status: "error").
        const cap =
          parsed && typeof parsed === "object" && "status" in parsed && (parsed as { status?: string }).status === "error"
            ? (parsed as { message?: string }).message ?? "(unknown error)"
            : null;
        probes.push({
          slot,
          keyTail: `***${key.slice(-4)}`,
          httpStatus: res.status,
          latencyMs: ms,
          creditCapError: cap,
          ok: res.status === 200 && !cap,
          body: parsed,
        });
      } catch (e) {
        probes.push({
          slot,
          keyTail: `***${key.slice(-4)}`,
          error: String(e),
        });
      }
    }
    out.twelveDataProbe = probes;
  }

  return NextResponse.json(out, {
    headers: {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
