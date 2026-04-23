import { prisma } from "@/lib/prisma";
import type {
  HealthCheckRequest,
  MarketDataProviderAdapter,
  LatestQuotesRequest,
  OHLCRequest,
  SymbolLookupRequest,
} from "@/lib/market-data/adapter";
import {
  DEFAULT_STALE_AFTER_MS,
  SUPPORTED_MARKET_DATA_INTERVALS,
  type CanonicalOHLCBar,
} from "@/lib/market-data/types";
import { normalizeOHLCSeries, normalizeQuoteSnapshot, normalizeSymbolResolution } from "@/lib/market-data/normalize";
import { evaluateProviderHealth } from "@/lib/market-data/health";

const TF_SECONDS: Record<OHLCRequest["interval"], number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};

export class InternalSimulatedMarketDataAdapter implements MarketDataProviderAdapter {
  readonly key = "internal-simulated";

  getCapabilities() {
    return {
      providerKey: this.key,
      label: "Internal Simulated Feed",
      supportsQuotes: true,
      supportsOHLC: true,
      supportsSymbolLookup: true,
      supportsHealthCheck: true,
      supportsStreaming: false,
      supportedIntervals: SUPPORTED_MARKET_DATA_INTERVALS,
    };
  }

  async getLatestQuotes(input: LatestQuotesRequest) {
    const rows = await prisma.quote.findMany({
      where: input.symbols?.length ? { symbol: { in: input.symbols } } : {},
      orderBy: { symbol: "asc" },
    });

    const quotes = rows.map((row) => normalizeQuoteSnapshot({
      providerKey: this.key,
      symbol: row.symbol,
      bid: Number(row.bid),
      ask: Number(row.ask),
      last: Number(row.last),
      dailyHigh: row.dailyHigh == null ? null : Number(row.dailyHigh),
      dailyLow: row.dailyLow == null ? null : Number(row.dailyLow),
      changePct: Number(row.changePct),
      volume24h: row.volume24h == null ? null : Number(row.volume24h),
      updatedAt: row.updatedAt,
      sourceKind: "database",
      staleAfterMs: DEFAULT_STALE_AFTER_MS,
    }));

    return {
      provider: this.getCapabilities(),
      quotes,
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: DEFAULT_STALE_AFTER_MS,
        degraded: quotes.length === 0,
        detail: quotes.length === 0 ? "No quote snapshots available" : undefined,
      }),
    };
  }

  async getOHLC(input: OHLCRequest) {
    const q = await prisma.quote.findUnique({ where: { symbol: input.symbol } });
    if (!q) {
      throw new Error(`unknown symbol ${input.symbol}`);
    }

    const step = TF_SECONDS[input.interval];
    const base = Number(q.last);
    const scale = base > 100 ? 0.0008 : 0.00035;
    const seedBase = input.symbol.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const nowSec = Math.floor(Date.now() / 1000);
    const anchor = nowSec - (nowSec % step);

    const bars: CanonicalOHLCBar[] = [];
    let prevClose = base;
    for (let index = input.limit - 1; index >= 0; index--) {
      const t = anchor - index * step;
      const r1 = Math.sin((t + seedBase) / 97) * scale * base;
      const r2 = Math.cos((t + seedBase) / 131) * scale * base;
      const open = Number(prevClose.toFixed(5));
      const close = Number((prevClose + r1).toFixed(5));
      const high = Number((Math.max(open, close) + Math.abs(r2)).toFixed(5));
      const low = Number((Math.min(open, close) - Math.abs(r2)).toFixed(5));
      const v = Math.round(1000 + Math.abs(Math.sin((t + seedBase) / 211)) * 5000);
      bars.push({ t, o: open, h: high, l: low, c: close, v });
      prevClose = close;
    }

    return {
      provider: this.getCapabilities(),
      series: normalizeOHLCSeries({
        providerKey: this.key,
        symbol: input.symbol,
        interval: input.interval,
        bars,
        observedAt: q.updatedAt,
        sourceKind: "synthetic",
        staleAfterMs: DEFAULT_STALE_AFTER_MS,
      }),
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: DEFAULT_STALE_AFTER_MS,
      }),
    };
  }

  async resolveSymbols(input: SymbolLookupRequest) {
    const resolved = input.symbols?.length
      ? await prisma.symbolMaster.findMany({ where: { code: { in: input.symbols.map((symbol) => symbol.toUpperCase()) } } })
      : input.query
        ? await prisma.symbolMaster.findMany({
            where: {
              OR: [
                { code: { contains: input.query.toUpperCase() } },
                { description: { contains: input.query, mode: "insensitive" } },
              ],
            },
            take: 25,
          })
        : [];

    const matches = (input.symbols?.length ? input.symbols : resolved.map((row) => row.code)).map((providerSymbol) => {
      const canonical = resolved.find((row) => row.code === providerSymbol.toUpperCase());
      return normalizeSymbolResolution({
        providerKey: this.key,
        providerSymbol,
        canonicalSymbol: canonical?.code ?? null,
        reason: canonical ? "direct" : "unmapped",
        confidence: canonical ? 1 : 0,
      });
    });

    return {
      provider: this.getCapabilities(),
      matches,
      health: evaluateProviderHealth({
        providerKey: this.key,
        latencyMs: null,
        staleAfterMs: DEFAULT_STALE_AFTER_MS,
      }),
    };
  }

  async healthCheck(_input: HealthCheckRequest) {
    const count = await prisma.quote.count();
    return evaluateProviderHealth({
      providerKey: this.key,
      latencyMs: null,
      staleAfterMs: DEFAULT_STALE_AFTER_MS,
      degraded: count === 0,
      detail: count === 0 ? "Quote table is empty" : `Quote table contains ${count} symbols`,
    });
  }
}