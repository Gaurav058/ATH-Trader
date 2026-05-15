/**
 * FastForex market-data adapter.
 *
 * Implements the `MarketDataProviderAdapter` interface against FastForex.io —
 * a REST FX-rates API. Counterpart to `@/lib/lp/providers/fastforex` (LP
 * execution side); they share the same provider key (`fastforex`) but live in
 * independent registries because execution and quoting use different surfaces.
 *
 * Endpoints used:
 *   - GET /fetch-multi?from=USD&to=EUR,GBP,JPY&api_key=…   (latest quotes)
 *   - GET /time-series?from=USD&to=EUR&interval=hourly&    (OHLC history)
 *         start=YYYY-MM-DD HH:mm:ss&end=…&api_key=…
 *   - GET /currencies?api_key=…                            (symbol universe)
 *   - GET /fetch-one?from=USD&to=EUR&api_key=…             (health probe)
 *
 * Symbol model: FastForex uses ISO currency codes (USD, EUR, …, XAU, XAG).
 * AeroNex symbols are 6-letter pairs (EURUSD, GBPJPY, XAUUSD). Splitting is
 * straightforward; symbols that don't parse as 6-letter ISO pairs are rejected
 * with a clear error so the chart UI can render a degraded state.
 *
 * Bid/ask: FastForex returns a single mid-rate per pair. We derive a synthetic
 * spread (default 2bps; overrideable via runtimeConfig.derivedSpreadBps) and
 * publish `bid = mid - spread/2`, `ask = mid + spread/2`. This is industry
 * standard for FX rate APIs that don't quote an L1 book.
 *
 * Runtime config (all optional):
 *   baseUrl              default https://api.fastforex.io
 *   staleAfterMs         default DEFAULT_STALE_AFTER_MS
 *   requestTimeoutMs     default 8000
 *   defaultSymbols       string[] used when caller doesn't pass a symbol filter
 *   symbolAliases        Record<string,string> override "EURUSD" -> "EUR/USD"
 *   probeSymbol          health-check pair, default "EURUSD"
 *   derivedSpreadBps     synthetic spread when no real bid/ask, default 2
 */
import { prisma } from "@/lib/prisma";
import type {
  HealthCheckRequest,
  LatestQuotesRequest,
  MarketDataProviderAdapter,
  MarketDataProviderRuntimeContext,
  OHLCRequest,
  SymbolLookupRequest,
} from "@/lib/market-data/adapter";
import { evaluateProviderHealth } from "@/lib/market-data/health";
import { normalizeOHLCSeries, normalizeQuoteSnapshot, normalizeSymbolResolution } from "@/lib/market-data/normalize";
import { DEFAULT_STALE_AFTER_MS, SUPPORTED_MARKET_DATA_INTERVALS } from "@/lib/market-data/types";

export const FASTFOREX_MD_PROVIDER_KEY = "fastforex";

type FastForexRuntimeConfig = {
  baseUrl: string;
  staleAfterMs: number;
  requestTimeoutMs: number;
  defaultSymbols: string[];
  symbolAliases: Record<string, string>;
  probeSymbol: string;
  derivedSpreadBps: number;
};

type FastForexMultiResponse = {
  base?: string;
  results?: Record<string, number>;
  updated?: string;
  ms?: number;
  // Error envelope
  error?: string;
  code?: number;
  message?: string;
};

type FastForexHistoryResponse = {
  base?: string;
  start?: string;
  end?: string;
  results?: Record<string, Record<string, { o: number; h: number; l: number; c: number }>>;
  ms?: number;
  error?: string;
  code?: number;
  message?: string;
};

type FastForexCurrenciesResponse = {
  currencies?: Record<string, string>;
  ms?: number;
  error?: string;
  code?: number;
  message?: string;
};

type FastForexFetchOneResponse = {
  base?: string;
  result?: Record<string, number>;
  updated?: string;
  ms?: number;
  error?: string;
  code?: number;
  message?: string;
};

// FastForex supported intervals; AeroNex's 5m/15m/4h/1w fall back to the
// nearest supported bucket, with a synthetic note in the OHLC envelope's
// observedAt timestamp.
const FASTFOREX_INTERVAL_MAP: Record<OHLCRequest["interval"], string> = {
  "1m": "minutely",
  "5m": "minutely",   // upstream: minutely; chart layer can bucket if needed
  "15m": "minutely",
  "1h": "hourly",
  "4h": "hourly",
  "1d": "daily",
  "1w": "daily",
};

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((entry) => String(entry).trim()).filter(Boolean) : [];
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) => {
      if (typeof entry !== "string" || !entry.trim()) return [];
      return [[key.toUpperCase(), entry.trim().toUpperCase()]];
    }),
  );
}

function readRuntimeConfig(runtime: MarketDataProviderRuntimeContext): FastForexRuntimeConfig {
  const config = runtime.runtimeConfig ?? {};
  return {
    baseUrl: typeof config.baseUrl === "string" && config.baseUrl.trim()
      ? config.baseUrl.trim().replace(/\/+$/, "")
      : "https://api.fastforex.io",
    staleAfterMs: typeof config.staleAfterMs === "number" ? config.staleAfterMs : DEFAULT_STALE_AFTER_MS,
    requestTimeoutMs: typeof config.requestTimeoutMs === "number" ? config.requestTimeoutMs : 8_000,
    defaultSymbols: asStringArray(config.symbols ?? config.defaultSymbols),
    symbolAliases: asStringRecord(config.symbolAliases),
    probeSymbol: typeof config.probeSymbol === "string" && config.probeSymbol.trim()
      ? config.probeSymbol.trim().toUpperCase()
      : "EURUSD",
    derivedSpreadBps: typeof config.derivedSpreadBps === "number" ? config.derivedSpreadBps : 2,
  };
}

/**
 * Split a 6-letter currency pair (EURUSD, XAUUSD) into FastForex's
 * from/to ISO-code shape. Returns null if the symbol isn't a recognisable
 * 6-letter pair — the adapter caller is expected to skip those.
 *
 * Honours `symbolAliases` for explicit overrides, e.g. { "BTCUSD": "BTC/USD" }
 * still expects ISO-style 3+3 codes.
 */
function splitPair(symbol: string, config: FastForexRuntimeConfig): { from: string; to: string } | null {
  const normalized = symbol.toUpperCase().replace(/[^A-Z]/g, "");
  const aliased = config.symbolAliases[normalized] ?? normalized;
  const stripped = aliased.replace(/[^A-Z]/g, "");
  if (stripped.length !== 6) return null;
  return { from: stripped.slice(0, 3), to: stripped.slice(3) };
}

async function resolveRequestedSymbols(symbols: string[] | null | undefined, runtime: MarketDataProviderRuntimeContext) {
  if (symbols?.length) return symbols;

  const config = readRuntimeConfig(runtime);
  if (config.defaultSymbols.length) return config.defaultSymbols;

  // Fall back to the canonical SymbolMaster — the same source twelve-data uses.
  const masterSymbols = await prisma.symbolMaster.findMany({
    where: { status: "ACTIVE" },
    select: { code: true },
    orderBy: { code: "asc" },
    take: 50,
  });
  return masterSymbols.map((row) => row.code);
}

function deriveSpread(mid: number, bps: number): number {
  return Math.max(mid * (bps / 10_000), 0.00001);
}

export class FastForexMarketDataAdapter implements MarketDataProviderAdapter {
  readonly key = FASTFOREX_MD_PROVIDER_KEY;

  getCapabilities() {
    return {
      providerKey: this.key,
      label: "FastForex",
      supportsQuotes: true,
      supportsOHLC: true,
      supportsSymbolLookup: true,
      supportsHealthCheck: true,
      supportsStreaming: false,
      supportedIntervals: SUPPORTED_MARKET_DATA_INTERVALS,
    };
  }

  /**
   * Low-level GET helper. Appends api_key as a query param (never logged),
   * enforces request timeout, surfaces non-2xx and `error` envelope responses
   * as thrown errors so adapter methods can map them uniformly.
   */
  private async fetchJson<T extends { error?: string; code?: number; message?: string }>(
    runtime: MarketDataProviderRuntimeContext,
    path: string,
    params: Record<string, string | number | undefined>,
  ): Promise<{ data: T; latencyMs: number; staleAfterMs: number }> {
    const config = readRuntimeConfig(runtime);
    if (!runtime.credentialValue) {
      throw new Error("FastForex credential is not configured");
    }

    const baseUrl = config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`;
    const url = new URL(path.replace(/^\//, ""), baseUrl);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
    url.searchParams.set("api_key", runtime.credentialValue);

    const startedAt = Date.now();
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      throw new Error(`FastForex request failed with HTTP ${response.status}`);
    }

    const data = await response.json() as T;
    if (data && typeof data === "object" && (data.error || data.code === 401 || data.code === 403)) {
      throw new Error(data.message ?? data.error ?? "FastForex returned an error");
    }
    return { data, latencyMs, staleAfterMs: config.staleAfterMs };
  }

  async getLatestQuotes(input: LatestQuotesRequest) {
    const config = readRuntimeConfig(input.runtime);
    const symbols = await resolveRequestedSymbols(input.symbols, input.runtime);

    // Group requested pairs by their `from` currency so we can hit
    // /fetch-multi once per group instead of N times per symbol.
    const groups = new Map<string, { pair: string; to: string }[]>();
    const rejected: string[] = [];
    for (const pair of symbols) {
      const split = splitPair(pair, config);
      if (!split) {
        rejected.push(pair);
        continue;
      }
      const bucket = groups.get(split.from) ?? [];
      bucket.push({ pair, to: split.to });
      groups.set(split.from, bucket);
    }

    const results = await Promise.allSettled(Array.from(groups.entries()).map(async ([from, members]) => {
      const { data, latencyMs } = await this.fetchJson<FastForexMultiResponse>(input.runtime, "fetch-multi", {
        from,
        to: members.map((m) => m.to).join(","),
      });
      const updatedAt = data.updated ?? new Date().toISOString();
      return members.map((member) => {
        const mid = data.results?.[member.to];
        if (typeof mid !== "number" || !Number.isFinite(mid)) return null;
        const spread = deriveSpread(mid, config.derivedSpreadBps);
        return {
          latencyMs,
          quote: normalizeQuoteSnapshot({
            providerKey: this.key,
            symbol: member.pair.toUpperCase(),
            bid: mid - spread / 2,
            ask: mid + spread / 2,
            last: mid,
            spread,
            dailyHigh: null,
            dailyLow: null,
            changePct: null,
            volume24h: null,
            updatedAt,
            sourceKind: "external",
            staleAfterMs: config.staleAfterMs,
          }),
        };
      }).filter((entry): entry is NonNullable<typeof entry> => entry != null);
    }));

    const fulfilled = results
      .filter((r): r is PromiseFulfilledResult<{ latencyMs: number; quote: ReturnType<typeof normalizeQuoteSnapshot> }[]> => r.status === "fulfilled")
      .flatMap((r) => r.value);
    const failed = results.filter((r) => r.status === "rejected");
    const latencyMs = fulfilled.length ? Math.max(...fulfilled.map((entry) => entry.latencyMs)) : null;
    const detail = failed.length
      ? `${failed.length} FastForex group request(s) failed`
      : rejected.length
        ? `${rejected.length} symbol(s) skipped (not 6-letter ISO pair): ${rejected.slice(0, 5).join(", ")}`
        : fulfilled.length === 0
          ? "No FastForex quotes returned"
          : undefined;

    return {
      provider: this.getCapabilities(),
      quotes: fulfilled.map((entry) => entry.quote),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs: config.staleAfterMs,
        degraded: fulfilled.length === 0 || failed.length > 0,
        detail,
      }),
    };
  }

  async getOHLC(input: OHLCRequest) {
    const config = readRuntimeConfig(input.runtime);
    const split = splitPair(input.symbol, config);
    if (!split) {
      throw new Error(`FastForex cannot resolve symbol ${input.symbol} (expected 6-letter ISO pair, e.g. EURUSD)`);
    }

    const interval = FASTFOREX_INTERVAL_MAP[input.interval];
    // Bucket sizes (in ms) for each AeroNex interval — used to size the
    // time-series window so we ask for roughly `limit` bars worth of data.
    const bucketMs: Record<OHLCRequest["interval"], number> = {
      "1m": 60_000,
      "5m": 5 * 60_000,
      "15m": 15 * 60_000,
      "1h": 60 * 60_000,
      "4h": 4 * 60 * 60_000,
      "1d": 24 * 60 * 60_000,
      "1w": 7 * 24 * 60 * 60_000,
    };
    const end = new Date();
    const start = new Date(end.getTime() - bucketMs[input.interval] * input.limit);

    // FastForex's time-series wants "YYYY-MM-DD HH:mm:ss" UTC strings.
    const fmt = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

    const { data, latencyMs, staleAfterMs } = await this.fetchJson<FastForexHistoryResponse>(input.runtime, "time-series", {
      from: split.from,
      to: split.to,
      interval,
      start: fmt(start),
      end: fmt(end),
    });

    const bucketed = data.results?.[split.to] ?? {};
    const entries = Object.entries(bucketed).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length === 0) {
      throw new Error(`No FastForex OHLC data for ${input.symbol} (${interval})`);
    }
    // If chart asked for 5m/15m/4h/1w, we received the nearest finer bucket.
    // We surface the raw bars and let the chart's smoothing layer aggregate;
    // explicit re-bucketing here would require server-side timezone math
    // that's better done in the renderer.
    const bars = entries.slice(-input.limit).map(([t, ohlc]) => ({
      t,
      o: ohlc.o,
      h: ohlc.h,
      l: ohlc.l,
      c: ohlc.c,
      v: 0,
    }));

    return {
      provider: this.getCapabilities(),
      series: normalizeOHLCSeries({
        providerKey: this.key,
        symbol: input.symbol.toUpperCase(),
        interval: input.interval,
        bars,
        observedAt: entries[entries.length - 1]?.[0] ?? new Date(),
        sourceKind: "external",
        staleAfterMs,
      }),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
      }),
    };
  }

  async resolveSymbols(input: SymbolLookupRequest) {
    const config = readRuntimeConfig(input.runtime);

    // Explicit-symbol path — same shape as Twelve Data's. We only validate
    // the pair locally; no FastForex round-trip needed because /currencies is
    // a flat ISO-code list.
    if (input.symbols?.length) {
      const codes = input.symbols.map((s) => s.toUpperCase());
      const localSymbols = await prisma.symbolMaster.findMany({
        where: { code: { in: codes } },
        select: { code: true, description: true },
      });
      const localMap = new Map(localSymbols.map((row) => [row.code, row]));
      const matches = codes.map((symbol) => {
        const split = splitPair(symbol, config);
        const local = localMap.get(symbol) ?? null;
        return normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol: split ? `${split.from}/${split.to}` : symbol,
          canonicalSymbol: local?.code ?? null,
          candidateCanonicalSymbol: split ? `${split.from}${split.to}` : null,
          reason: local ? "direct" : split ? "alias" : "unmapped",
          confidence: local ? 1 : split ? 0.7 : 0.2,
          displayName: local?.description ?? null,
        });
      });
      return {
        provider: this.getCapabilities(),
        matches,
        health: evaluateProviderHealth({
          providerKey: this.key,
          latencyMs: null,
          staleAfterMs: config.staleAfterMs,
        }),
      };
    }

    const query = input.query?.trim().toUpperCase();
    if (!query) {
      return {
        provider: this.getCapabilities(),
        matches: [],
        health: evaluateProviderHealth({
          providerKey: this.key,
          latencyMs: null,
          staleAfterMs: config.staleAfterMs,
          degraded: true,
          detail: "No symbol query supplied",
        }),
      };
    }

    const { data, latencyMs, staleAfterMs } = await this.fetchJson<FastForexCurrenciesResponse>(input.runtime, "currencies", {});
    const currencies = data.currencies ?? {};

    // Two match shapes:
    //   1. query is exactly a 6-letter pair → check both legs exist
    //   2. query is a substring → return ISO codes that match
    const matches = [] as ReturnType<typeof normalizeSymbolResolution>[];
    if (/^[A-Z]{6}$/.test(query)) {
      const from = query.slice(0, 3);
      const to = query.slice(3);
      const valid = Boolean(currencies[from] && currencies[to]);
      if (valid) {
        const local = await prisma.symbolMaster.findUnique({ where: { code: query }, select: { code: true, description: true } });
        matches.push(normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol: `${from}/${to}`,
          canonicalSymbol: local?.code ?? null,
          candidateCanonicalSymbol: query,
          reason: local ? "direct" : "search",
          confidence: local ? 1 : 0.85,
          displayName: local?.description ?? `${currencies[from]} → ${currencies[to]}`,
          currency: to,
        }));
      }
    } else {
      // Substring search — surface ISO codes containing the query as
      // single-leg matches. Pair matches require an explicit pair query.
      for (const [code, name] of Object.entries(currencies)) {
        if (code.includes(query) || name.toUpperCase().includes(query)) {
          matches.push(normalizeSymbolResolution({
            providerKey: this.key,
            providerSymbol: code,
            canonicalSymbol: null,
            candidateCanonicalSymbol: null,
            reason: "search",
            confidence: 0.4,
            displayName: name,
            currency: code,
          }));
          if (matches.length >= 25) break;
        }
      }
    }

    return {
      provider: this.getCapabilities(),
      matches,
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
      }),
    };
  }

  async healthCheck(input: HealthCheckRequest) {
    const config = readRuntimeConfig(input.runtime);
    const probeSymbol = (input.probeSymbol ?? config.probeSymbol).toUpperCase();
    const split = splitPair(probeSymbol, config);
    if (!split) {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: `FastForex probe symbol ${probeSymbol} is not a 6-letter ISO pair`,
      });
    }
    try {
      const { data, latencyMs, staleAfterMs } = await this.fetchJson<FastForexFetchOneResponse>(input.runtime, "fetch-one", {
        from: split.from,
        to: split.to,
      });
      const rate = data.result?.[split.to];
      const ok = typeof rate === "number" && Number.isFinite(rate);
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
        degraded: !ok,
        detail: ok ? `FastForex probe succeeded ${split.from}->${split.to} = ${rate}` : `FastForex probe returned no rate for ${probeSymbol}`,
      });
    } catch (error) {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: error instanceof Error ? error.message : "FastForex health check failed",
      });
    }
  }
}
