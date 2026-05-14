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

/**
 * MT5 Connector market-data adapter.
 *
 * Mirrors the shape of `twelve-data.ts` so the registry / runtime resolver can
 * route through it transparently. Server-side fetch only — never invoked from
 * a browser.
 *
 * Configuration sources (resolved in order):
 *   1. FeedProvider.runtimeConfig.baseUrl  (DB-driven, preferred)
 *   2. process.env.MT5_CONNECTOR_BASE_URL  (env fallback)
 *
 *   1. FeedProvider.credentialRef  → resolved via resolveCredentialReferenceValue
 *   2. process.env.MT5_CONNECTOR_TOKEN
 *
 * If neither URL nor token resolves, the adapter is in "config-blocked"
 * state: data calls throw and healthCheck returns down with an honest detail
 * string. The control plane is expected to surface this — no silent fallback.
 */

type Mt5QuoteResponse = {
  symbol?: string;
  bid?: number | string;
  ask?: number | string;
  last?: number | string;
  spread?: number | string;
  high?: number | string;
  low?: number | string;
  changePct?: number | string;
  volume?: number | string;
  timestamp?: string | number;
  status?: string;
  message?: string;
};

type Mt5BarResponse = {
  t: string | number;
  o: number | string;
  h: number | string;
  l: number | string;
  c: number | string;
  v?: number | string;
};

type Mt5OhlcResponse = {
  symbol?: string;
  interval?: string;
  bars?: Mt5BarResponse[];
  status?: string;
  message?: string;
};

type Mt5SymbolEntry = {
  symbol: string;
  description?: string | null;
  exchange?: string | null;
  instrumentType?: string | null;
  currency?: string | null;
};

type Mt5SymbolSearchResponse = {
  data?: Mt5SymbolEntry[];
  status?: string;
  message?: string;
};

type Mt5RuntimeConfig = {
  baseUrl: string | null;
  staleAfterMs: number;
  requestTimeoutMs: number;
  defaultSymbols: string[];
  symbolAliases: Record<string, string>;
  probeSymbol: string;
  searchLimit: number;
  derivedSpreadBps: number;
};

const MT5_INTERVAL_MAP: Record<OHLCRequest["interval"], string> = {
  "1m": "M1",
  "5m": "M5",
  "15m": "M15",
  "1h": "H1",
  "4h": "H4",
  "1d": "D1",
  "1w": "W1",
};

export const MT5_CONNECTOR_PROVIDER_KEY = "mt5-connector";

export class Mt5ConnectorConfigBlockedError extends Error {
  public readonly missing: Array<"baseUrl" | "token">;
  constructor(missing: Array<"baseUrl" | "token">) {
    super(`MT5 Connector is config-blocked (missing: ${missing.join(", ")})`);
    this.name = "Mt5ConnectorConfigBlockedError";
    this.missing = missing;
  }
}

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

function toNullableNumber(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function toFiniteNumber(value: number | string | null | undefined, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function toCanonicalSymbol(value: string | null | undefined) {
  if (!value) return null;
  const normalized = value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return normalized || null;
}

function toIsoTimestamp(value: string | number | null | undefined) {
  if (typeof value === "number") {
    // seconds vs ms heuristic identical to twelve-data adapter
    return value > 9_999_999_999 ? new Date(value).toISOString() : new Date(value * 1000).toISOString();
  }
  if (!value) return new Date().toISOString();
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function readRuntimeConfig(runtime: MarketDataProviderRuntimeContext): Mt5RuntimeConfig {
  const config = runtime.runtimeConfig ?? {};
  const configuredBaseUrl =
    typeof config.baseUrl === "string" && config.baseUrl.trim() ? config.baseUrl.trim() : null;
  const envBaseUrl =
    typeof process.env.MT5_CONNECTOR_BASE_URL === "string" && process.env.MT5_CONNECTOR_BASE_URL.trim()
      ? process.env.MT5_CONNECTOR_BASE_URL.trim()
      : null;
  return {
    baseUrl: configuredBaseUrl ?? envBaseUrl,
    staleAfterMs: typeof config.staleAfterMs === "number" ? config.staleAfterMs : DEFAULT_STALE_AFTER_MS,
    requestTimeoutMs: typeof config.requestTimeoutMs === "number" ? config.requestTimeoutMs : 8_000,
    defaultSymbols: asStringArray(config.symbols ?? config.defaultSymbols),
    symbolAliases: asStringRecord(config.symbolAliases),
    probeSymbol: typeof config.probeSymbol === "string" && config.probeSymbol.trim() ? config.probeSymbol.trim() : "EURUSD",
    searchLimit: typeof config.searchLimit === "number" ? Math.min(50, Math.max(1, config.searchLimit)) : 25,
    derivedSpreadBps: typeof config.derivedSpreadBps === "number" ? config.derivedSpreadBps : 2,
  };
}

function resolveToken(runtime: MarketDataProviderRuntimeContext): string | null {
  if (runtime.credentialValue && runtime.credentialValue.trim()) return runtime.credentialValue.trim();
  const envToken = process.env.MT5_CONNECTOR_TOKEN;
  return typeof envToken === "string" && envToken.trim() ? envToken.trim() : null;
}

export function describeConfigState(runtime: MarketDataProviderRuntimeContext): {
  state: "ready" | "config-blocked";
  missing: Array<"baseUrl" | "token">;
} {
  const config = readRuntimeConfig(runtime);
  const token = resolveToken(runtime);
  const missing: Array<"baseUrl" | "token"> = [];
  if (!config.baseUrl) missing.push("baseUrl");
  if (!token) missing.push("token");
  return { state: missing.length === 0 ? "ready" : "config-blocked", missing };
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

function canonicalToConnectorSymbol(symbol: string, runtime: MarketDataProviderRuntimeContext) {
  const normalized = symbol.toUpperCase();
  const config = readRuntimeConfig(runtime);
  if (config.symbolAliases[normalized]) return config.symbolAliases[normalized];
  // MT5 native symbols are already plain (e.g. EURUSD), strip any separator.
  return normalized.replace(/[^A-Z0-9]/g, "");
}

function deriveSpread(last: number, bps: number) {
  return Math.max(last * (bps / 10_000), 0.00001);
}

export class Mt5ConnectorMarketDataAdapter implements MarketDataProviderAdapter {
  readonly key = MT5_CONNECTOR_PROVIDER_KEY;

  getCapabilities() {
    return {
      providerKey: this.key,
      label: "MT5 Connector",
      supportsQuotes: true,
      supportsOHLC: true,
      supportsSymbolLookup: true,
      supportsHealthCheck: true,
      supportsStreaming: false,
      supportedIntervals: SUPPORTED_MARKET_DATA_INTERVALS,
    };
  }

  private async fetchJson<T>(
    runtime: MarketDataProviderRuntimeContext,
    path: string,
    params: Record<string, string | number | undefined>,
  ) {
    const config = readRuntimeConfig(runtime);
    const token = resolveToken(runtime);
    const missing: Array<"baseUrl" | "token"> = [];
    if (!config.baseUrl) missing.push("baseUrl");
    if (!token) missing.push("token");
    if (missing.length) {
      throw new Mt5ConnectorConfigBlockedError(missing);
    }

    const base = config.baseUrl as string;
    const url = new URL(path, base.endsWith("/") ? base : `${base}/`);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });

    const startedAt = Date.now();
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      throw new Error(`MT5 Connector request failed with HTTP ${response.status}`);
    }

    const data = (await response.json()) as T & { status?: string; message?: string };
    if (data && typeof data === "object" && "status" in data && data.status === "error") {
      throw new Error(data.message ?? "MT5 Connector returned an error");
    }

    return { data, latencyMs, staleAfterMs: config.staleAfterMs };
  }

  async getLatestQuotes(input: LatestQuotesRequest) {
    const config = readRuntimeConfig(input.runtime);
    const symbols = await resolveRequestedSymbols(input.symbols, input.runtime);

    const results = await Promise.allSettled(
      symbols.map(async (symbol) => {
        const providerSymbol = canonicalToConnectorSymbol(symbol, input.runtime);
        const { data, latencyMs } = await this.fetchJson<Mt5QuoteResponse>(input.runtime, "quote", {
          symbol: providerSymbol,
        });
        const last =
          toNullableNumber(data.last) ??
          toNullableNumber(data.bid) ??
          toNullableNumber(data.ask) ??
          0;
        const spread =
          toNullableNumber(data.spread) ??
          (data.bid != null && data.ask != null
            ? Math.max(0, toFiniteNumber(data.ask) - toFiniteNumber(data.bid))
            : deriveSpread(last, config.derivedSpreadBps));
        const updatedAt = toIsoTimestamp(data.timestamp ?? null);
        return {
          latencyMs,
          quote: normalizeQuoteSnapshot({
            providerKey: this.key,
            symbol,
            bid: data.bid ?? null,
            ask: data.ask ?? null,
            last,
            spread,
            dailyHigh: data.high ?? null,
            dailyLow: data.low ?? null,
            changePct: data.changePct ?? null,
            volume24h: data.volume ?? null,
            updatedAt,
            sourceKind: "external",
            staleAfterMs: config.staleAfterMs,
          }),
        };
      }),
    );

    const fulfilled = results.filter(
      (result): result is PromiseFulfilledResult<{ latencyMs: number; quote: ReturnType<typeof normalizeQuoteSnapshot> }> =>
        result.status === "fulfilled",
    );
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
    const latencyMs = fulfilled.length ? Math.max(...fulfilled.map((result) => result.value.latencyMs)) : null;
    const configBlocked = rejected.some((result) => result.reason instanceof Mt5ConnectorConfigBlockedError);
    const detail = configBlocked
      ? "MT5 Connector is config-blocked (missing baseUrl/token)"
      : rejected.length
        ? `${rejected.length} quote request(s) failed`
        : fulfilled.length === 0
          ? "No MT5 Connector quotes available"
          : undefined;

    return {
      provider: this.getCapabilities(),
      quotes: fulfilled.map((result) => result.value.quote),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs: config.staleAfterMs,
        degraded: fulfilled.length === 0 || rejected.length > 0,
        down: configBlocked,
        detail,
      }),
    };
  }

  async getOHLC(input: OHLCRequest) {
    const providerSymbol = canonicalToConnectorSymbol(input.symbol, input.runtime);
    const { data, latencyMs, staleAfterMs } = await this.fetchJson<Mt5OhlcResponse>(input.runtime, "ohlc", {
      symbol: providerSymbol,
      interval: MT5_INTERVAL_MAP[input.interval],
      limit: input.limit,
    });

    const bars = data.bars ?? [];
    if (bars.length === 0) {
      throw new Error(`No OHLC data returned for ${input.symbol}`);
    }

    return {
      provider: this.getCapabilities(),
      series: normalizeOHLCSeries({
        providerKey: this.key,
        symbol: input.symbol,
        interval: input.interval,
        bars: bars.map((bar) => ({
          t: bar.t,
          o: bar.o,
          h: bar.h,
          l: bar.l,
          c: bar.c,
          v: bar.v ?? 0,
        })),
        observedAt: new Date(bars[bars.length - 1]?.t ?? Date.now()),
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

    if (input.symbols?.length) {
      const localSymbols = await prisma.symbolMaster.findMany({
        where: { code: { in: input.symbols.map((symbol) => symbol.toUpperCase()) } },
        select: { code: true, description: true },
      });
      const localMap = new Map(localSymbols.map((symbol) => [symbol.code, symbol]));
      const matches = input.symbols.map((symbol) => {
        const providerSymbol = canonicalToConnectorSymbol(symbol, input.runtime);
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

    const { data, latencyMs, staleAfterMs } = await this.fetchJson<Mt5SymbolSearchResponse>(
      input.runtime,
      "symbols",
      { q: query, limit: config.searchLimit },
    );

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
        const matchedCode =
          candidateCanonicalSymbol && localSet.has(candidateCanonicalSymbol) ? candidateCanonicalSymbol : null;
        return normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol: entry.symbol,
          canonicalSymbol: matchedCode,
          candidateCanonicalSymbol,
          reason: matchedCode ? "search" : "unmapped",
          confidence: matchedCode ? 0.9 : 0.45,
          displayName: entry.description ?? null,
          exchange: entry.exchange ?? null,
          instrumentType: entry.instrumentType ?? null,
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
    const configState = describeConfigState(input.runtime);
    if (configState.state === "config-blocked") {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: `MT5 Connector config-blocked (missing: ${configState.missing.join(", ")})`,
      });
    }

    try {
      const { data, latencyMs, staleAfterMs } = await this.fetchJson<Mt5QuoteResponse>(input.runtime, "quote", {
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
        detail: error instanceof Error ? error.message : "MT5 Connector health check failed",
      });
    }
  }
}
