import { describe, it, expect } from "vitest";
import {
  computeBbookExposure,
  isBbookTrade,
  BBOOK_LP_ID,
  type BbookTradeInput,
} from "@/lib/risk/bbook";

const T = (overrides: Partial<BbookTradeInput>): BbookTradeInput => ({
  symbol: "EURUSD",
  side: "BUY",
  volume: "1",
  openPrice: "1.1000",
  status: "OPEN",
  lp: null,
  ...overrides,
});

describe("isBbookTrade — routing predicate", () => {
  it("includes OPEN trades explicitly bound to INTERNAL_BBOOK regardless of tenant mode", () => {
    expect(isBbookTrade(T({ lp: BBOOK_LP_ID }), "A-book")).toBe(true);
    expect(isBbookTrade(T({ lp: BBOOK_LP_ID }), "B-book")).toBe(true);
  });

  it("includes OPEN trades with no LP tag when tenant.executionMode is B-book", () => {
    expect(isBbookTrade(T({ lp: null }), "B-book")).toBe(true);
  });

  it("excludes OPEN trades routed to an external LP even when tenant is B-book", () => {
    expect(isBbookTrade(T({ lp: "LP-02" }), "B-book")).toBe(false);
  });

  it("excludes any A-book tenant trade without an explicit B-book LP tag", () => {
    expect(isBbookTrade(T({ lp: null }), "A-book")).toBe(false);
    expect(isBbookTrade(T({ lp: "LP-04" }), "A-book")).toBe(false);
  });

  it("never counts CLOSED, PENDING or REJECTED trades", () => {
    expect(isBbookTrade(T({ lp: BBOOK_LP_ID, status: "CLOSED" }), "B-book")).toBe(false);
    expect(isBbookTrade(T({ lp: BBOOK_LP_ID, status: "PENDING" }), "B-book")).toBe(false);
    expect(isBbookTrade(T({ status: "REJECTED" }), "B-book")).toBe(false);
  });
});

describe("computeBbookExposure — aggregation", () => {
  it("returns empty summary when no eligible trades", () => {
    const out = computeBbookExposure([T({ lp: "LP-02" })], "A-book");
    expect(out.rows).toEqual([]);
    expect(out.totalNotional).toBe(0);
    expect(out.totalTrades).toBe(0);
    expect(out.topConcentrationPct).toBe(0);
  });

  it("aggregates buy/sell/net per symbol and computes USD notional", () => {
    const trades: BbookTradeInput[] = [
      T({ symbol: "EURUSD", side: "BUY",  volume: "1.0", openPrice: "1.1000", lp: BBOOK_LP_ID }),
      T({ symbol: "EURUSD", side: "SELL", volume: "0.4", openPrice: "1.1000", lp: BBOOK_LP_ID }),
      T({ symbol: "XAUUSD", side: "BUY",  volume: "2.0", openPrice: "2400.00", lp: BBOOK_LP_ID }),
    ];
    const out = computeBbookExposure(trades, "A-book");
    const eur = out.rows.find(r => r.symbol === "EURUSD")!;
    const xau = out.rows.find(r => r.symbol === "XAUUSD")!;
    expect(eur.buyVol).toBeCloseTo(1.0);
    expect(eur.sellVol).toBeCloseTo(0.4);
    expect(eur.net).toBeCloseTo(0.6);
    expect(eur.trades).toBe(2);
    // EURUSD notional: (1.0 + 0.4) * 100000 * 1.10 = 154,000
    expect(eur.notional).toBeCloseTo(154_000, 0);
    // XAUUSD notional: 2.0 * 100 * 2400 = 480,000
    expect(xau.notional).toBeCloseTo(480_000, 0);
    expect(out.totalNotional).toBeCloseTo(634_000, 0);
    expect(out.totalTrades).toBe(3);
  });

  it("sorts rows by absolute notional descending and reports top concentration", () => {
    const trades: BbookTradeInput[] = [
      T({ symbol: "EURUSD", volume: "1", openPrice: "1.1000", lp: BBOOK_LP_ID }),
      T({ symbol: "XAUUSD", volume: "5", openPrice: "2400",   lp: BBOOK_LP_ID }),
      T({ symbol: "GBPUSD", volume: "1", openPrice: "1.2500", lp: BBOOK_LP_ID }),
    ];
    const out = computeBbookExposure(trades, "A-book");
    expect(out.rows[0].symbol).toBe("XAUUSD");
    expect(out.topConcentrationPct).toBeGreaterThan(80);
  });
});
