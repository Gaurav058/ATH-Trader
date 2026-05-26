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
import { DEFAULT_STALE_AFTER_MS } from "@/lib/market-data/types";

/**
 * IQFeed (DTN) market-data adapter.
 *
 * Talks to a bridge service running on the same Windows host as
 * `IQConnect.exe`. The bridge contract is documented at
 * `docs/IQFEED_BRIDGE_CONTRACT.md` and the bridge MUST implement it exactly.
 *
 * Configuration sources (resolved in order):
 *   1. FeedProvider.runtimeConfig.baseUrl  (DB-driven, preferred)
 *   2. process.env.IQFEED_BRIDGE_BASE_URL  (env fallback)
 *
 *   1. FeedProvider.credentialSecret (AES-256-GCM) → credentialRef
 *   2. process.env.IQFEED_BRIDGE_TOKEN
 *
 * Trial scope: FORex only. The free-trial entitlement does not authorize
 * non-FX symbols (equities, futures, etc.). This adapter enforces a hard
 * FX-only symbol allow-list at the request-validation step BEFORE making
 * a bridge call. Defense in depth: the bridge also returns 422 for
 * out-of-scope symbols. An out-of-scope request throws
 * `IqFeedSymbolOutOfTrialScopeError`, which route handlers translate to
 * a 422 to the caller.
 *
 * If neither base URL nor token resolves, the adapter is "config-blocked":
 * data calls throw and healthCheck returns down with an honest detail
 * string. No silent fallback.
 */

export const IQFEED_PROVIDER_KEY = "iqfeed";

/**
 * Hard-coded FX symbol allow-list for the trial entitlement.
 *
 * This is a CODE-LEVEL invariant, not a config knob. Expanding it requires
 * a deliberate code change so the trial scope is reviewed in PRs, not
 * accidentally widened by an operator typo in runtimeConfig.
 *
 * XAUUSD / XAGUSD are included as spot metals that DTN typically ships
 * with FX trial entitlements; the bridge will still 422 if the trial in
 * fact excludes them.
 */
const IQFEED_FX_ALLOWLIST: ReadonlySet<string> = new Set([
  // Major USD pairs
  "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD",
  // Spot metals (subject to DTN entitlement)
  "XAUUSD", "XAGUSD",
  // Major crosses
  "EURGBP", "EURJPY", "GBPJPY", "AUDJPY", "EURAUD", "EURCAD", "EURCHF",
  "EURNZD", "GBPAUD", "GBPCAD", "GBPCHF", "GBPNZD",
  // Cross pairs
  "AUDCAD", "AUDCHF", "AUDNZD", "CADCHF", "CADJPY", "CHFJPY",
  "NZDCAD", "NZDCHF", "NZDJPY",
]);

/**
 * IQFeed bridge supports these intervals. `1w` is intentionally omitted —
 * the bridge contract does not expose weekly bars for the trial.
 */
const IQFEED_INTERVAL_MAP: Partial<Record<OHLCRequest["interval"], string>> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1h": "1h",
  "4h": "4h",
  "1d": "1d",
};

const IQFEED_SUPPORTED_INTERVALS = Object.keys(IQFEED_INTERVAL_MAP) as OHLCRequest["interval"][];

type IqFeedQuoteResponse = {
  symbol?: string;
  bid?: number | string;
  ask?: number | string;
  last?: number | string | null;
  dailyHigh?: number | string | null;
  dailyLow?: number | string | null;
  changePct?: number | string | null;
  volume24h?: number | string | null;
  tsUtc?: string;
  source?: string;
  freshness?: "fresh" | "stale";
};

type IqFeedBarResponse = {
  tsUtc: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  volume?: number | string | null;
};

type IqFeedOhlcResponse = {
  symbol?: string;
  interval?: string;
  bars?: IqFeedBarResponse[];
  source?: string;
};

type IqFeedSymbolEntry = {
  symbol: string;
  description?: string | null;
  group?: string | null;
  digits?: number | null;
  pipSize?: number | null;
  tradable?: boolean | null;
};

type IqFeedSymbolSearchResponse = {
  symbols?: IqFeedSymbolEntry[];
  scope?: "FX_ONLY" | string;
  source?: string;
};

type IqFeedHealthResponse = {
  ok?: boolean;
  iqconnectConnected?: boolean;
  lastTickAtUtc?: string | null;
  uptimeSeconds?: number | null;
  queuedRequests?: number | null;
  version?: string | null;
  scope?: "FX_ONLY" | string;
};

type IqFeedBridgeError = {
  error?: string;
  message?: string;
};

type IqFeedRuntimeConfig = {
  baseUrl: string | null;
  staleAfterMs: number;
  requestTimeoutMs: number;
  defaultSymbols: string[];
  probeSymbol: string;
  searchLimit: number;
  derivedSpreadBps: number;
  scope: "FX_ONLY";
};

export class IqFeedConfigBlockedError extends Error {
  public readonly missing: Array<"baseUrl" | "token">;
  constructor(missing: Array<"baseUrl" | "token">) {
    super(`IQFeed bridge is config-blocked (missing: ${missing.join(", ")})`);
    this.name = "IqFeedConfigBlockedError";
    this.missing = missing;
  }
}

export class IqFeedSymbolOutOfTrialScopeError extends Error {
  public readonly symbol: string;
  constructor(symbol: string) {
    super(`Symbol ${symbol} is outside the IQFeed forex-only trial scope`);
    this.name = "IqFeedSymbolOutOfTrialScopeError";
    this.symbol = symbol;
  }
}

export class IqFeedUnsupportedIntervalError extends Error {
  public readonly interval: string;
  constructor(interval: string) {
    super(`Interval ${interval} is not supported by the IQFeed trial bridge`);
    this.name = "IqFeedUnsupportedIntervalError";
    this.interval = interval;
  }
}

function isFxSymbol(symbol: string): boolean {
  return IQFEED_FX_ALLOWLIST.has(symbol.toUpperCase().replace(/[^A-Z0-9]/g, ""));
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.map((entry) => String(entry).trim()).filter(Boolean) : [];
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
    return value > 9_999_999_999 ? new Date(value).toISOString() : new Date(value * 1000).toISOString();
  }
  if (!value) return new Date().toISOString();
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function readRuntimeConfig(runtime: MarketDataProviderRuntimeContext): IqFeedRuntimeConfig {
  const config = runtime.runtimeConfig ?? {};
  const configuredBaseUrl =
    typeof config.baseUrl === "string" && config.baseUrl.trim() ? config.baseUrl.trim() : null;
  const envBaseUrl =
    typeof process.env.IQFEED_BRIDGE_BASE_URL === "string" && process.env.IQFEED_BRIDGE_BASE_URL.trim()
      ? process.env.IQFEED_BRIDGE_BASE_URL.trim()
      : null;
  return {
    baseUrl: configuredBaseUrl ?? envBaseUrl,
    staleAfterMs: typeof config.staleAfterMs === "number" ? config.staleAfterMs : DEFAULT_STALE_AFTER_MS,
    requestTimeoutMs: typeof config.requestTimeoutMs === "number" ? config.requestTimeoutMs : 4_000,
    defaultSymbols: asStringArray(config.symbols ?? config.defaultSymbols),
    probeSymbol:
      typeof config.probeSymbol === "string" && config.probeSymbol.trim() ? config.probeSymbol.trim() : "EURUSD",
    searchLimit: typeof config.searchLimit === "number" ? Math.min(50, Math.max(1, config.searchLimit)) : 25,
    derivedSpreadBps: typeof config.derivedSpreadBps === "number" ? config.derivedSpreadBps : 2,
    // scope is a marker — operator cannot widen the trial via runtimeConfig.
    scope: "FX_ONLY",
  };
}

function resolveToken(runtime: MarketDataProviderRuntimeContext): string | null {
  if (runtime.credentialValue && runtime.credentialValue.trim()) return runtime.credentialValue.trim();
  const envToken = process.env.IQFEED_BRIDGE_TOKEN;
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

function deriveSpread(last: number, bps: number) {
  return Math.max(last * (bps / 10_000), 0.00001);
}

async function resolveRequestedSymbols(symbols: string[] | null | undefined, runtime: MarketDataProviderRuntimeContext) {
  // Caller-supplied symbols take precedence (but will still be FX-filtered downstream).
  if (symbols?.length) return symbols.map((s) => s.toUpperCase());

  const config = readRuntimeConfig(runtime);
  if (config.defaultSymbols.length) {
    return config.defaultSymbols.map((s) => s.toUpperCase());
  }

  // Fall back to FX symbols in the symbol master, which already have group=FX.
  const masterSymbols = await prisma.symbolMaster.findMany({
    where: { group: "FX" },
    orderBy: { code: "asc" },
    select: { code: true },
    take: 50,
  });
  if (masterSymbols.length) return masterSymbols.map((row) => row.code);

  // Last resort: a small set of the most common FX pairs.
  return ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "XAUUSD"];
}

export class IqFeedMarketDataAdapter implements MarketDataProviderAdapter {
  readonly key = IQFEED_PROVIDER_KEY;

  getCapabilities() {
    return {
      providerKey: this.key,
      label: "IQFeed (DTN) — FX trial",
      supportsQuotes: true,
      supportsOHLC: true,
      supportsSymbolLookup: true,
      supportsHealthCheck: true,
      supportsStreaming: false,
      supportedIntervals: IQFEED_SUPPORTED_INTERVALS,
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
      throw new IqFeedConfigBlockedError(missing);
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

    if (response.status === 422) {
      // Bridge enforces FX scope too. Translate to a typed error so the
      // route layer can render a 422 with the right reason code.
      const body = (await response.json().catch(() => ({}))) as IqFeedBridgeError;
      const symbol = String(params.symbol ?? "<unknown>");
      if (body.error === "symbol_out_of_trial_scope") {
        throw new IqFeedSymbolOutOfTrialScopeError(symbol);
      }
      throw new Error(`IQFeed bridge rejected request: ${body.error ?? "unprocessable"} (${body.message ?? "no detail"})`);
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as IqFeedBridgeError;
      throw new Error(`IQFeed bridge request failed with HTTP ${response.status} (${body.error ?? "no error code"})`);
    }

    const data = (await response.json()) as T;
    return { data, latencyMs, staleAfterMs: config.staleAfterMs };
  }

  async getLatestQuotes(input: LatestQuotesRequest) {
    const config = readRuntimeConfig(input.runtime);
    const requested = await resolveRequestedSymbols(input.symbols, input.runtime);

    // FX-only filter at the adapter layer. Non-FX symbols are dropped from
    // the request and surfaced as a "skipped" count in the health detail.
    const fxSymbols = requested.filter(isFxSymbol);
    const droppedNonFx = requested.length - fxSymbols.length;

    const results = await Promise.allSettled(
      fxSymbols.map(async (symbol) => {
        const { data, latencyMs } = await this.fetchJson<IqFeedQuoteResponse>(input.runtime, "quote", {
          symbol,
        });
        const last =
          toNullableNumber(data.last) ??
          toNullableNumber(data.bid) ??
          toNullableNumber(data.ask) ??
          0;
        const spread =
          data.bid != null && data.ask != null
            ? Math.max(0, toFiniteNumber(data.ask) - toFiniteNumber(data.bid))
            : deriveSpread(last, config.derivedSpreadBps);
        const updatedAt = toIsoTimestamp(data.tsUtc ?? null);
        return {
          latencyMs,
          quote: normalizeQuoteSnapshot({
            providerKey: this.key,
            symbol,
            bid: data.bid ?? null,
            ask: data.ask ?? null,
            last,
            spread,
            dailyHigh: data.dailyHigh ?? null,
            dailyLow: data.dailyLow ?? null,
            changePct: data.changePct ?? null,
            volume24h: data.volume24h ?? null,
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
    const configBlocked = rejected.some((result) => result.reason instanceof IqFeedConfigBlockedError);

    const detailParts: string[] = [];
    if (droppedNonFx > 0) detailParts.push(`${droppedNonFx} non-FX symbol(s) skipped (trial scope: FX only)`);
    if (configBlocked) detailParts.push("IQFeed bridge config-blocked (missing baseUrl/token)");
    if (rejected.length && !configBlocked) detailParts.push(`${rejected.length} quote request(s) failed`);
    if (fulfilled.length === 0 && !configBlocked && !droppedNonFx) detailParts.push("No IQFeed quotes available");
    const detail = detailParts.length ? detailParts.join("; ") : undefined;

    return {
      provider: this.getCapabilities(),
      quotes: fulfilled.map((result) => result.value.quote),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs: config.staleAfterMs,
        degraded: fulfilled.length === 0 || rejected.length > 0 || droppedNonFx > 0,
        down: configBlocked,
        detail,
      }),
    };
  }

  async getOHLC(input: OHLCRequest) {
    // Trial-scope guard first — fail fast on out-of-scope symbol or interval.
    if (!isFxSymbol(input.symbol)) {
      throw new IqFeedSymbolOutOfTrialScopeError(input.symbol);
    }
    const bridgeInterval = IQFEED_INTERVAL_MAP[input.interval];
    if (!bridgeInterval) {
      throw new IqFeedUnsupportedIntervalError(input.interval);
    }

    const { data, latencyMs, staleAfterMs } = await this.fetchJson<IqFeedOhlcResponse>(input.runtime, "ohlc", {
      symbol: input.symbol.toUpperCase(),
      interval: bridgeInterval,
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
          t: bar.tsUtc,
          o: bar.open,
          h: bar.high,
          l: bar.low,
          c: bar.close,
          v: bar.volume ?? 0,
        })),
        observedAt: new Date(bars[bars.length - 1]?.tsUtc ?? Date.now()),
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
      // Direct lookup. FX-only filter applied at the adapter; non-FX symbols
      // come back as "unmapped" with reason="out-of-scope".
      const localSymbols = await prisma.symbolMaster.findMany({
        where: { code: { in: input.symbols.map((symbol) => symbol.toUpperCase()) } },
        select: { code: true, description: true, group: true },
      });
      const localMap = new Map(localSymbols.map((symbol) => [symbol.code, symbol]));
      const matches = input.symbols.map((symbol) => {
        const upper = symbol.toUpperCase();
        const local = localMap.get(upper) ?? null;
        const inScope = isFxSymbol(upper);
        return normalizeSymbolResolution({
          providerKey: this.key,
          providerSymbol: upper,
          canonicalSymbol: inScope && local ? local.code : null,
          candidateCanonicalSymbol: toCanonicalSymbol(upper),
          reason: inScope ? (local ? "direct" : "alias") : "unmapped",
          confidence: inScope ? (local ? 1 : 0.65) : 0,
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

    const { data, latencyMs, staleAfterMs } = await this.fetchJson<IqFeedSymbolSearchResponse>(
      input.runtime,
      "symbols",
      { q: query, limit: config.searchLimit },
    );

    // Bridge-side scope must be FX_ONLY. If it ever reports otherwise we
    // surface that as a degraded health detail rather than silently widening.
    const scopeMismatch = data.scope && data.scope !== "FX_ONLY";

    const candidates = (data.symbols ?? []).filter((entry) => isFxSymbol(entry.symbol));
    const candidateCodes = candidates
      .map((entry) => toCanonicalSymbol(entry.symbol))
      .filter((entry): entry is string => Boolean(entry));
    const localSymbols = candidateCodes.length
      ? await prisma.symbolMaster.findMany({ where: { code: { in: candidateCodes } }, select: { code: true } })
      : [];
    const localSet = new Set(localSymbols.map((symbol) => symbol.code));

    return {
      provider: this.getCapabilities(),
      matches: candidates.map((entry) => {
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
          exchange: null,
          instrumentType: entry.group ?? "FX",
          currency: null,
        });
      }),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
        degraded: Boolean(scopeMismatch),
        detail: scopeMismatch ? `Bridge reported scope=${data.scope}; expected FX_ONLY` : undefined,
      }),
    };
  }

  async healthCheck(input: HealthCheckRequest) {
    const config = readRuntimeConfig(input.runtime);
    const configState = describeConfigState(input.runtime);
    if (configState.state === "config-blocked") {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: `IQFeed bridge config-blocked (missing: ${configState.missing.join(", ")})`,
      });
    }

    try {
      const { data, latencyMs, staleAfterMs } = await this.fetchJson<IqFeedHealthResponse>(input.runtime, "health", {});
      const bridgeOk = data.ok === true;
      const iqConnected = data.iqconnectConnected === true;
      const scopeMismatch = data.scope && data.scope !== "FX_ONLY";

      if (!bridgeOk) {
        return evaluateProviderHealth({
          providerKey: this.key,
          latencyMs,
          staleAfterMs,
          down: true,
          detail: `IQFeed bridge reported ok=false${data.version ? ` (v${data.version})` : ""}`,
        });
      }
      if (!iqConnected) {
        return evaluateProviderHealth({
          providerKey: this.key,
          latencyMs,
          staleAfterMs,
          degraded: true,
          detail: "IQConnect.exe socket disconnected — bridge alive, feed degraded",
        });
      }
      if (scopeMismatch) {
        return evaluateProviderHealth({
          providerKey: this.key,
          latencyMs,
          staleAfterMs,
          degraded: true,
          detail: `IQFeed bridge scope=${data.scope}; expected FX_ONLY`,
        });
      }
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs,
        staleAfterMs,
        detail: `IQFeed bridge healthy (uptime=${data.uptimeSeconds ?? "?"}s)`,
      });
    } catch (error) {
      return evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: config.staleAfterMs,
        down: true,
        detail: error instanceof Error ? error.message : "IQFeed health check failed",
      });
    }
  }
}
