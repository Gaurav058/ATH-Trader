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
import { getOrFetch, defaultTtl, peek, put } from "@/lib/market-data/cache";
import { isCreditBudgetExhausted, recordTwelveDataCall } from "@/lib/market-data/credit-budget";

type TwelveQuoteResponse = {
  symbol?: string;
  name?: string;
  exchange?: string;
  currency?: string;
  datetime?: string;
  timestamp?: number | string;
  last_quote_at?: number | string;
  open?: string;
  high?: string;
  low?: string;
  close?: string;
  previous_close?: string;
  change?: string;
  percent_change?: string;
  volume?: string;
  bid?: string;
  ask?: string;
  code?: number;
  status?: string;
  message?: string;
};

type TwelveTimeSeriesResponse = {
  meta?: {
    symbol?: string;
    interval?: string;
    exchange_timezone?: string;
  };
  values?: Array<{
    datetime: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume?: string;
  }>;
  code?: number;
  status?: string;
  message?: string;
};

type TwelveSymbolSearchResponse = {
  data?: Array<{
    symbol: string;
    instrument_name?: string;
    exchange?: string;
    instrument_type?: string;
    currency?: string;
    country?: string;
  }>;
  code?: number;
  status?: string;
  message?: string;
};

type TwelveRuntimeConfig = {
  baseUrl: string;
  staleAfterMs: number;
  requestTimeoutMs: number;
  defaultSymbols: string[];
  symbolAliases: Record<string, string>;
  probeSymbol: string;
  searchLimit: number;
  derivedSpreadBps: number;
};

const TWELVE_INTERVAL_MAP: Record<OHLCRequest["interval"], string> = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "1h": "1h",
  "4h": "4h",
  "1d": "1day",
  "1w": "1week",
};

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.map((entry) => String(entry).trim()).filter(Boolean) : [];
}

function asStringRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {} as Record<string, string>;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) => {
      if (typeof entry !== "string" || !entry.trim()) return [];
      return [[key.toUpperCase(), entry.trim()]];
    }),
  );
}

function toFiniteNumber(value: number | string | null | undefined, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function toNullableNumber(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function toCanonicalSymbol(value: string | null | undefined) {
  if (!value) return null;
  const normalized = value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return normalized || null;
}

function toIsoTimestamp(value: string | number | null | undefined) {
  if (typeof value === "number") return new Date(value * 1000).toISOString();
  if (!value) return new Date().toISOString();
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function readRuntimeConfig(runtime: MarketDataProviderRuntimeContext): TwelveRuntimeConfig {
  const config = runtime.runtimeConfig ?? {};
  return {
    baseUrl: typeof config.baseUrl === "string" && config.baseUrl.trim() ? config.baseUrl.trim() : "https://api.twelvedata.com",
    staleAfterMs: typeof config.staleAfterMs === "number" ? config.staleAfterMs : DEFAULT_STALE_AFTER_MS,
    requestTimeoutMs: typeof config.requestTimeoutMs === "number" ? config.requestTimeoutMs : 8_000,
    defaultSymbols: asStringArray(config.symbols ?? config.defaultSymbols),
    symbolAliases: asStringRecord(config.symbolAliases),
    probeSymbol: typeof config.probeSymbol === "string" && config.probeSymbol.trim() ? config.probeSymbol.trim() : "EUR/USD",
    searchLimit: typeof config.searchLimit === "number" ? Math.min(50, Math.max(1, config.searchLimit)) : 25,
    derivedSpreadBps: typeof config.derivedSpreadBps === "number" ? config.derivedSpreadBps : 2,
  };
}

async function resolveRequestedSymbols(symbols: string[] | null | undefined, runtime: MarketDataProviderRuntimeContext) {
  if (symbols?.length) return symbols;

  const config = readRuntimeConfig(runtime);
  if (config.defaultSymbols.length) return config.defaultSymbols;

  const quoteSymbols = await prisma.quote.findMany({
    orderBy: { symbol: "asc" },
    select: { symbol: true },
    take: 50,
  });

  if (quoteSymbols.length) return quoteSymbols.map((row) => row.symbol);

  const masterSymbols = await prisma.symbolMaster.findMany({
    orderBy: { code: "asc" },
    select: { code: true },
    take: 50,
  });

  return masterSymbols.map((row) => row.code);
}

function canonicalToTwelveSymbol(symbol: string, runtime: MarketDataProviderRuntimeContext) {
  const normalized = symbol.toUpperCase();
  const config = readRuntimeConfig(runtime);
  if (config.symbolAliases[normalized]) return config.symbolAliases[normalized];
  if (normalized.includes("/")) return normalized;
  if (/^[A-Z]{6}$/.test(normalized)) {
    return `${normalized.slice(0, 3)}/${normalized.slice(3)}`;
  }
  return normalized;
}

function deriveSpread(last: number, bps: number) {
  return Math.max(last * (bps / 10_000), 0.00001);
}

export class TwelveDataMarketDataAdapter implements MarketDataProviderAdapter {
  readonly key = "twelve-data";

  getCapabilities() {
    return {
      providerKey: this.key,
      label: "Twelve Data",
      supportsQuotes: true,
      supportsOHLC: true,
      supportsSymbolLookup: true,
      supportsHealthCheck: true,
      supportsStreaming: false,
      supportedIntervals: SUPPORTED_MARKET_DATA_INTERVALS,
    };
  }

  private async fetchJson<T>(runtime: MarketDataProviderRuntimeContext, path: string, params: Record<string, string | number | undefined>) {
    const config = readRuntimeConfig(runtime);
    if (!runtime.credentialValue) {
      throw new Error("Twelve Data credential reference is not configured");
    }

    const url = new URL(path, config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
    url.searchParams.set("apikey", runtime.credentialValue);

    const startedAt = Date.now();
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
    const latencyMs = Date.now() - startedAt;

    // Credit accounting: count one Twelve Data credit per HTTP request,
    // independent of how many symbols were batched into the query string.
    // (Twelve Data's billing model treats one /quote call as 1 credit
    // regardless of comma-separated symbol count.)
    void recordTwelveDataCall({
      tenantId: runtime.tenantId ?? null,
      endpoint: path,
      ok: response.ok,
    });

    if (!response.ok) {
      throw new Error(`Twelve Data request failed with HTTP ${response.status}`);
    }

    const data = await response.json() as T & { status?: string; message?: string };
    if (data && typeof data === "object" && "status" in data && data.status === "error") {
      throw new Error(data.message ?? "Twelve Data returned an error");
    }

    return { data, latencyMs, staleAfterMs: config.staleAfterMs };
  }

  /**
   * Normalize one Twelve Data quote response into our canonical shape.
   * Pulled out of `getLatestQuotes` so both the single- and multi-symbol
   * code paths can share it.
   */
  private normalizeQuoteResponse(args: {
    symbol: string;
    data: TwelveQuoteResponse;
    config: TwelveRuntimeConfig;
  }) {
    const { symbol, data, config } = args;
    const last = toNullableNumber(data.close) ?? toNullableNumber(data.previous_close) ?? toNullableNumber(data.bid) ?? toNullableNumber(data.ask) ?? 0;
    const spread = data.bid && data.ask
      ? Math.max(0, toFiniteNumber(data.ask) - toFiniteNumber(data.bid))
      : deriveSpread(last, config.derivedSpreadBps);
    // Prefer last_quote_at (live tick epoch). Fall back to timestamp
    // (session-open epoch); only use datetime as a last resort. For FX,
    // Twelve Data returns datetime as a date-only string ("2026-05-26")
    // which collapses to midnight UTC and looks 9-24h stale.
    const updatedAt = data.last_quote_at
      ? toIsoTimestamp(data.last_quote_at)
      : data.timestamp
        ? toIsoTimestamp(data.timestamp)
        : toIsoTimestamp(data.datetime ?? null);
    return normalizeQuoteSnapshot({
      providerKey: this.key,
      symbol,
      bid: data.bid ?? null,
      ask: data.ask ?? null,
      last,
      spread,
      dailyHigh: data.high ?? null,
      dailyLow: data.low ?? null,
      changePct: data.percent_change ?? null,
      volume24h: data.volume ?? null,
      updatedAt,
      sourceKind: "external",
      staleAfterMs: config.staleAfterMs,
    });
  }

  async getLatestQuotes(input: LatestQuotesRequest) {
    const symbols = await resolveRequestedSymbols(input.symbols, input.runtime);
    const config = readRuntimeConfig(input.runtime);

    // Build the canonical→provider symbol map and the inverse so we can
    // recover the canonical symbol from Twelve Data's response keys.
    const symbolMap = new Map<string, string>(); // canonical → provider
    const inverseMap = new Map<string, string>(); // provider → canonical
    for (const canonical of symbols) {
      const provider = canonicalToTwelveSymbol(canonical, input.runtime);
      symbolMap.set(canonical, provider);
      inverseMap.set(provider, canonical);
    }

    // Per-symbol cache lookup first (peek, no fetch). Symbols that hit the
    // cache skip the upstream entirely; misses are batched into ONE comma-
    // separated /quote call (Twelve Data accepts up to ~120 symbols per call).
    const cachedQuotes = new Map<string, ReturnType<typeof normalizeQuoteSnapshot>>();
    const missing: string[] = []; // canonical symbols missing from cache

    for (const canonical of symbols) {
      const provider = symbolMap.get(canonical)!;
      const hit = peek<TwelveQuoteResponse>({
        tenantId: input.runtime.tenantId ?? null,
        providerKey: this.key,
        kind: "quote",
        key: provider,
      });
      if (hit) {
        cachedQuotes.set(canonical, this.normalizeQuoteResponse({
          symbol: canonical,
          data: hit.value,
          config,
        }));
      } else {
        missing.push(canonical);
      }
    }

    let batchLatencyMs = 0;
    const rejectedSymbols: string[] = [];

    if (missing.length > 0) {
      // Batched upstream call: one HTTP request for all cache-missed symbols.
      const missingProviderSymbols = missing.map((c) => symbolMap.get(c)!);

      // Check if credit budget is exhausted. If so, fall back to stale cache.
      if (await isCreditBudgetExhausted()) {
        console.warn("[twelve-data] credit budget exhausted; serving stale cache", {
          kind: "quote",
          missingSymbols: missing.join(","),
          tenantId: input.runtime.tenantId ?? "-",
        });

        // Try to serve stale-cached entries for missing symbols.
        for (const canonical of missing) {
          const provider = symbolMap.get(canonical)!;
          const staleHit = peek<TwelveQuoteResponse>({
            tenantId: input.runtime.tenantId ?? null,
            providerKey: this.key,
            kind: "quote",
            key: provider,
          });
          if (staleHit) {
            cachedQuotes.set(canonical, this.normalizeQuoteResponse({
              symbol: canonical,
              data: staleHit.value,
              config,
            }));
          } else {
            rejectedSymbols.push(canonical);
          }
        }
      } else {
        try {
          const { data: raw, latencyMs } = await this.fetchJson<unknown>(
            input.runtime,
            "quote",
            { symbol: missingProviderSymbols.join(",") },
          );
          batchLatencyMs = latencyMs;

        // Twelve Data returns one of two shapes:
        //   • single symbol → flat TwelveQuoteResponse
        //   • N symbols     → { "EUR/USD": TwelveQuoteResponse, "GBP/USD": ... }
        const isMulti = missingProviderSymbols.length > 1;
        const map: Record<string, TwelveQuoteResponse> = isMulti
          ? ((raw ?? {}) as Record<string, TwelveQuoteResponse>)
          : { [missingProviderSymbols[0]]: raw as TwelveQuoteResponse };

        for (const provider of missingProviderSymbols) {
          const canonical = inverseMap.get(provider)!;
          const data = map[provider];
          if (!data || typeof data !== "object") {
            rejectedSymbols.push(canonical);
            continue;
          }
          // Seed per-symbol cache so subsequent callers (chart panel asking
          // for one symbol, while Market Watch asks for a batch) hit cache.
          put<TwelveQuoteResponse>(
            {
              tenantId: input.runtime.tenantId ?? null,
              providerKey: this.key,
              kind: "quote",
              key: provider,
            },
            data,
            defaultTtl("quote"),
          );
          cachedQuotes.set(canonical, this.normalizeQuoteResponse({ symbol: canonical, data, config }));
        }
        } catch {
          for (const canonical of missing) rejectedSymbols.push(canonical);
        }
      }
    }

    const quotes = symbols
      .map((c) => cachedQuotes.get(c))
      .filter((q): q is ReturnType<typeof normalizeQuoteSnapshot> => Boolean(q));

    const latencyMs = batchLatencyMs;
    const detail = rejectedSymbols.length
      ? `${rejectedSymbols.length} quote(s) missing in batch: ${rejectedSymbols.join(",")}`
      : quotes.length === 0
        ? "No Twelve Data quotes available"
        : undefined;

    return {
      provider: this.getCapabilities(),
      quotes,
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: latencyMs || null,
        staleAfterMs: config.staleAfterMs,
        degraded: quotes.length === 0 || rejectedSymbols.length > 0,
        detail,
      }),
    };
  }

  async getOHLC(input: OHLCRequest) {
    const providerSymbol = canonicalToTwelveSymbol(input.symbol, input.runtime);
    const cacheKey = `${providerSymbol}:${input.interval}:${input.limit}`;

    // Check credit budget before initiating fetch. If exhausted, rely on cache.
    const budgetExhausted = await isCreditBudgetExhausted();

    const { value, cached, stale } = await getOrFetch<{ data: TwelveTimeSeriesResponse; latencyMs: number; staleAfterMs: number }>(
      {
        tenantId: input.runtime.tenantId ?? null,
        providerKey: this.key,
        kind: "ohlc",
        key: cacheKey,
      },
      defaultTtl("ohlc", input.interval),
      async () => {
        if (budgetExhausted) {
          // Budget exhausted. Try to return stale cache; if none exists, throw error.
          const staleHit = peek<{ data: TwelveTimeSeriesResponse; latencyMs: number; staleAfterMs: number }>({
            tenantId: input.runtime.tenantId ?? null,
            providerKey: this.key,
            kind: "ohlc",
            key: cacheKey,
          });
          if (staleHit?.value) {
            console.warn("[twelve-data] credit budget exhausted; serving stale OHLC cache", {
              kind: "ohlc",
              symbol: input.symbol,
              interval: input.interval,
              tenantId: input.runtime.tenantId ?? "-",
            });
            return staleHit.value;
          }
          throw new Error(
            `Twelve Data credit budget exhausted and no cached OHLC available for ${input.symbol} ${input.interval}`,
          );
        }

        const { data, latencyMs, staleAfterMs } = await this.fetchJson<TwelveTimeSeriesResponse>(
          input.runtime,
          "time_series",
          {
            symbol: providerSymbol,
            interval: TWELVE_INTERVAL_MAP[input.interval],
            outputsize: input.limit,
            order: "ASC",
            timezone: "UTC",
          },
        );
        return { data, latencyMs, staleAfterMs };
      },
    );
    const { data, latencyMs, staleAfterMs } = value;

    const values = data.values ?? [];
    if (values.length === 0) {
      throw new Error(`No OHLC data returned for ${input.symbol}`);
    }

    return {
      provider: this.getCapabilities(),
      series: normalizeOHLCSeries({
        providerKey: this.key,
        symbol: input.symbol,
        interval: input.interval,
        bars: values.map((bar) => ({
          t: bar.datetime,
          o: bar.open,
          h: bar.high,
          l: bar.low,
          c: bar.close,
          v: bar.volume ?? 0,
        })),
        observedAt: values[values.length - 1]?.datetime ?? new Date(),
        sourceKind: "external",
        staleAfterMs,
      }),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: cached || stale ? 0 : latencyMs,
        staleAfterMs,
      }),
    };
  }

  async resolveSymbols(input: SymbolLookupRequest) {
    const config = readRuntimeConfig(input.runtime);

    if (input.symbols?.length) {
      const localSymbols = await prisma.symbolMaster.findMany({
        where: { code: { in: input.symbols.map((symbol) => symbol.toUpperCase()) } },
        select: { code: true, description: true },
      });
      const localMap = new Map(localSymbols.map((symbol) => [symbol.code, symbol]));
      const matches = input.symbols.map((symbol) => {
        const providerSymbol = canonicalToTwelveSymbol(symbol, input.runtime);
        const local = localMap.get(symbol.toUpperCase()) ?? null;
        return normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol,
          canonicalSymbol: local?.code ?? null,
          candidateCanonicalSymbol: toCanonicalSymbol(providerSymbol),
          reason: local ? "direct" : "alias",
          confidence: local ? 1 : 0.65,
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

    const query = input.query?.trim();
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

    // Symbol-lookup TTL is 1h — symbol metadata barely changes, and search
    // endpoints are billed per-call. Keying by (normalized query, limit).
    const lookupCacheKey = `${query.toLowerCase()}:${config.searchLimit}`;

    // Check credit budget before initiating fetch. If exhausted, rely on cache.
    const budgetExhausted = await isCreditBudgetExhausted();

    const { value: lookupValue, cached: lookupCached, stale: lookupStale } = await getOrFetch<{ data: TwelveSymbolSearchResponse; latencyMs: number; staleAfterMs: number }>(
      {
        tenantId: input.runtime.tenantId ?? null,
        providerKey: this.key,
        kind: "symbol",
        key: lookupCacheKey,
      },
      defaultTtl("symbol"),
      async () => {
        if (budgetExhausted) {
          // Budget exhausted. Try to return stale cache; if none exists, throw error.
          const staleHit = peek<{ data: TwelveSymbolSearchResponse; latencyMs: number; staleAfterMs: number }>({
            tenantId: input.runtime.tenantId ?? null,
            providerKey: this.key,
            kind: "symbol",
            key: lookupCacheKey,
          });
          if (staleHit?.value) {
            console.warn("[twelve-data] credit budget exhausted; serving stale symbol search cache", {
              kind: "symbol",
              query,
              tenantId: input.runtime.tenantId ?? "-",
            });
            return staleHit.value;
          }
          throw new Error(
            `Twelve Data credit budget exhausted and no cached symbol search available for "${query}"`,
          );
        }

        const out = await this.fetchJson<TwelveSymbolSearchResponse>(input.runtime, "symbol_search", {
          symbol: query,
          outputsize: config.searchLimit,
        });
        return { data: out.data, latencyMs: out.latencyMs, staleAfterMs: out.staleAfterMs };
      },
    );
    const { data, staleAfterMs } = lookupValue;
    const latencyMs = lookupCached || lookupStale ? 0 : lookupValue.latencyMs;

    const candidateCodes = (data.data ?? [])
      .map((entry) => toCanonicalSymbol(entry.symbol))
      .filter((entry): entry is string => Boolean(entry));
    const localSymbols = candidateCodes.length
      ? await prisma.symbolMaster.findMany({ where: { code: { in: candidateCodes } }, select: { code: true } })
      : [];
    const localSet = new Set(localSymbols.map((symbol) => symbol.code));

    return {
      provider: this.getCapabilities(),
      matches: (data.data ?? []).map((entry) => {
        const candidateCanonicalSymbol = toCanonicalSymbol(entry.symbol);
        const matchedCode = candidateCanonicalSymbol && localSet.has(candidateCanonicalSymbol) ? candidateCanonicalSymbol : null;
        return normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol: entry.symbol,
          canonicalSymbol: matchedCode,
          candidateCanonicalSymbol,
          reason: matchedCode ? "search" : "unmapped",
          confidence: matchedCode ? 0.9 : 0.45,
          displayName: entry.instrument_name ?? null,
          exchange: entry.exchange ?? null,
          instrumentType: entry.instrument_type ?? null,
          currency: entry.currency ?? null,
        });
      }),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
      }),
    };
  }

  async healthCheck(input: HealthCheckRequest) {
    const config = readRuntimeConfig(input.runtime);
    const probeSymbol = input.probeSymbol ?? config.probeSymbol;
    try {
      const { data, latencyMs, staleAfterMs } = await this.fetchJson<TwelveQuoteResponse>(input.runtime, "quote", {
        symbol: probeSymbol,
      });
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
        degraded: !data.symbol,
        detail: data.symbol ? `Quote probe succeeded for ${probeSymbol}` : `Probe returned no symbol for ${probeSymbol}`,
      });
    } catch (error) {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: error instanceof Error ? error.message : "Twelve Data health check failed",
      });
    }
  }
}