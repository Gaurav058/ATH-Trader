import { NextResponse } from "next/server";
import { authorize, json, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { applySyntheticQuoteMovement, getCanonicalQuotes } from "@/lib/market-data/service";
import { marketDataDegradedResponse } from "@/lib/market-data/response";
import { synthesizeQuotes } from "@/lib/market-data/synthesize";

/**
 * GET /api/quotes
 * Returns market quotes from the Quote model. Adds a small deterministic-ish
 * jitter so the UI can tick in near-real-time without a real feed.
 *   ?symbols=EURUSD,XAUUSD    optional filter
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const symbolsParam = url.searchParams.get("symbols");
  const symbols = symbolsParam
    ? symbolsParam.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
    : null;

  const envelope = await getCanonicalQuotes({ symbols, tenantId: ctx.tenantId }).catch((e) => e);
  if (envelope instanceof Error) {
    // Provider blew up — fall back to synthesis IF symbols were requested,
    // otherwise return the degraded envelope so the caller can act on it.
    if (symbols && symbols.length > 0) {
      console.warn("[/api/quotes] canonical provider error, falling back to synth", {
        error: String(envelope),
        symbols: symbols.join(","),
      });
      return synthResponse(symbols, "provider-error");
    }
    return marketDataDegradedResponse(envelope);
  }

  let canonicalQuotes = applySyntheticQuoteMovement(envelope.quotes);

  // Fallback: if upstream returned nothing (credit budget exhausted, symbols
  // not seeded yet, etc.) AND the caller asked for specific symbols, fill in
  // with the synthesized walker so the UI ticks instead of showing empty.
  // Mark the response with X-Provider-Provenance so clients can flag it.
  if (canonicalQuotes.length === 0 && symbols && symbols.length > 0) {
    console.warn("[/api/quotes] canonical returned empty, synthesizing", {
      symbols: symbols.join(","),
      tenantId: ctx.tenantId ?? "-",
    });
    return synthResponse(symbols, "provider-empty");
  }

  // Top up any missing symbols (partial coverage — provider had EURUSD but
  // not BTCUSD, etc.).
  if (symbols && symbols.length > 0) {
    const have = new Set(canonicalQuotes.map((q) => q.symbol.toUpperCase()));
    const missing = symbols.filter((s) => !have.has(s));
    if (missing.length > 0) {
      const synth = synthesizeQuotes(missing).map((q) => ({ ...q, providerKey: "synthesized" }));
      canonicalQuotes = [...canonicalQuotes, ...synth];
    }
  }

  const out = canonicalQuotes.map((quote) => ({
    symbol: quote.symbol,
    bid: quote.bid,
    ask: quote.ask,
    last: quote.last,
    dailyHigh: quote.dailyHigh,
    dailyLow: quote.dailyLow,
    changePct: quote.changePct,
    volume24h: quote.volume24h,
    updatedAt: quote.updatedAt,
    provenance: (quote as { providerKey?: string }).providerKey === "synthesized" ? "simulated" : "live",
  }));
  return json(out);
}

function synthResponse(symbols: string[], reason: string) {
  const out = synthesizeQuotes(symbols).map((quote) => ({
    symbol: quote.symbol,
    bid: quote.bid,
    ask: quote.ask,
    last: quote.last,
    dailyHigh: quote.dailyHigh,
    dailyLow: quote.dailyLow,
    changePct: quote.changePct,
    volume24h: quote.volume24h,
    updatedAt: quote.updatedAt,
    provenance: "simulated",
  }));
  return NextResponse.json(out, {
    headers: {
      "X-Provider-Provenance": "simulated",
      "X-Provider-Fallback-Reason": reason,
      "Cache-Control": "no-store",
    },
  });
}
