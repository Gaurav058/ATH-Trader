import { describe, it, expect } from "vitest";
import {
  type ProspectiveOrder,
  type RiskPolicy,
  type AccountSimSnapshot,
  checkPositiveVolume,
  checkPositivePrice,
  checkMaxNotional,
  checkMaxLeverage,
  checkSymbolAllowDeny,
  checkSessionWindow,
  checkNewsBlackout,
  checkMarginUtilisation,
  runPreTradeChecks,
  isOrderAllowed,
  simulateAccountState,
  RiskBlockedError,
} from "@/lib/risk-engine";

const baseOrder = (overrides: Partial<ProspectiveOrder> = {}): ProspectiveOrder => ({
  symbol: "EURUSD",
  side: "BUY",
  volume: 1,
  price: 1.0,
  leverage: 100,
  accountEquity: 10_000,
  submittedAt: new Date("2026-04-20T12:00:00Z"), // Monday noon UTC
  ...overrides,
});

const basePolicy = (overrides: Partial<RiskPolicy> = {}): RiskPolicy => ({
  maxNotionalPerOrder: 1_000_000,
  maxLeverage: 500,
  symbolAllowList: [],
  symbolDenyList: [],
  sessions: [],
  newsBlackouts: [],
  maxMarginUtilisation: 0.9,
  currentUsedMargin: 0,
  ...overrides,
});

describe("risk-engine: checkPositiveVolume", () => {
  it("allows positive volume", () => {
    expect(checkPositiveVolume(baseOrder({ volume: 1 })).allowed).toBe(true);
  });
  it("blocks zero volume", () => {
    expect(checkPositiveVolume(baseOrder({ volume: 0 })).allowed).toBe(false);
  });
  it("blocks negative volume", () => {
    expect(checkPositiveVolume(baseOrder({ volume: -1 })).allowed).toBe(false);
  });
  it("blocks NaN volume", () => {
    expect(checkPositiveVolume(baseOrder({ volume: NaN })).allowed).toBe(false);
  });
});

describe("risk-engine: checkPositivePrice", () => {
  it("allows positive price", () => {
    expect(checkPositivePrice(baseOrder({ price: 1.234 })).allowed).toBe(true);
  });
  it("blocks zero price", () => {
    expect(checkPositivePrice(baseOrder({ price: 0 })).allowed).toBe(false);
  });
  it("blocks negative price", () => {
    expect(checkPositivePrice(baseOrder({ price: -0.01 })).allowed).toBe(false);
  });
  it("blocks Infinity price", () => {
    expect(checkPositivePrice(baseOrder({ price: Infinity })).allowed).toBe(false);
  });
});

describe("risk-engine: checkMaxNotional", () => {
  it("allows notional below limit", () => {
    expect(checkMaxNotional(baseOrder({ volume: 10, price: 100 }), basePolicy()).allowed).toBe(true);
  });
  it("allows notional exactly at limit", () => {
    expect(checkMaxNotional(baseOrder({ volume: 1000, price: 1000 }), basePolicy({ maxNotionalPerOrder: 1_000_000 })).allowed).toBe(true);
  });
  it("blocks notional above limit", () => {
    expect(checkMaxNotional(baseOrder({ volume: 1001, price: 1000 }), basePolicy({ maxNotionalPerOrder: 1_000_000 })).allowed).toBe(false);
  });
  it("returns notional in detail", () => {
    const r = checkMaxNotional(baseOrder({ volume: 5, price: 200 }), basePolicy());
    expect(r.detail?.notional).toBe(1000);
  });
});

describe("risk-engine: checkMaxLeverage", () => {
  it("allows leverage equal to limit", () => {
    expect(checkMaxLeverage(baseOrder({ leverage: 500 }), basePolicy({ maxLeverage: 500 })).allowed).toBe(true);
  });
  it("blocks leverage above limit", () => {
    expect(checkMaxLeverage(baseOrder({ leverage: 501 }), basePolicy({ maxLeverage: 500 })).allowed).toBe(false);
  });
  it("allows leverage below limit", () => {
    expect(checkMaxLeverage(baseOrder({ leverage: 100 }), basePolicy({ maxLeverage: 500 })).allowed).toBe(true);
  });
});

describe("risk-engine: checkSymbolAllowDeny", () => {
  it("allows when both lists empty", () => {
    expect(checkSymbolAllowDeny(baseOrder(), basePolicy()).allowed).toBe(true);
  });
  it("denies symbol in deny-list (case-insensitive)", () => {
    expect(checkSymbolAllowDeny(baseOrder({ symbol: "btcusd" }), basePolicy({ symbolDenyList: ["BTCUSD"] })).allowed).toBe(false);
  });
  it("allows symbol in allow-list", () => {
    expect(checkSymbolAllowDeny(baseOrder({ symbol: "EURUSD" }), basePolicy({ symbolAllowList: ["EURUSD", "GBPUSD"] })).allowed).toBe(true);
  });
  it("blocks symbol not in non-empty allow-list", () => {
    expect(checkSymbolAllowDeny(baseOrder({ symbol: "XAUUSD" }), basePolicy({ symbolAllowList: ["EURUSD"] })).allowed).toBe(false);
  });
  it("deny-list overrides allow-list", () => {
    const r = checkSymbolAllowDeny(
      baseOrder({ symbol: "EURUSD" }),
      basePolicy({ symbolAllowList: ["EURUSD"], symbolDenyList: ["EURUSD"] }),
    );
    expect(r.allowed).toBe(false);
    expect(r.rule).toBe("symbol_deny");
  });
});

describe("risk-engine: checkSessionWindow", () => {
  const monNoon = new Date("2026-04-20T12:00:00Z"); // Mon
  const sunNoon = new Date("2026-04-19T12:00:00Z"); // Sun
  it("allows when no sessions configured", () => {
    expect(checkSessionWindow(baseOrder({ submittedAt: monNoon }), basePolicy()).allowed).toBe(true);
  });
  it("allows inside Mon-Fri 09-17 window", () => {
    const r = checkSessionWindow(
      baseOrder({ submittedAt: monNoon }),
      basePolicy({ sessions: [{ daysOfWeek: [1, 2, 3, 4, 5], startUtc: "09:00", endUtc: "17:00" }] }),
    );
    expect(r.allowed).toBe(true);
  });
  it("blocks weekend", () => {
    const r = checkSessionWindow(
      baseOrder({ submittedAt: sunNoon }),
      basePolicy({ sessions: [{ daysOfWeek: [1, 2, 3, 4, 5], startUtc: "09:00", endUtc: "17:00" }] }),
    );
    expect(r.allowed).toBe(false);
  });
  it("blocks before session start", () => {
    const earlyMon = new Date("2026-04-20T08:30:00Z");
    const r = checkSessionWindow(
      baseOrder({ submittedAt: earlyMon }),
      basePolicy({ sessions: [{ daysOfWeek: [1], startUtc: "09:00", endUtc: "17:00" }] }),
    );
    expect(r.allowed).toBe(false);
  });
  it("blocks at session end (exclusive)", () => {
    const at5pm = new Date("2026-04-20T17:00:00Z");
    const r = checkSessionWindow(
      baseOrder({ submittedAt: at5pm }),
      basePolicy({ sessions: [{ daysOfWeek: [1], startUtc: "09:00", endUtc: "17:00" }] }),
    );
    expect(r.allowed).toBe(false);
  });
});

describe("risk-engine: checkNewsBlackout", () => {
  const t = new Date("2026-04-20T12:00:00Z");
  it("allows when no blackouts", () => {
    expect(checkNewsBlackout(baseOrder({ submittedAt: t }), basePolicy()).allowed).toBe(true);
  });
  it("blocks inside a blackout window", () => {
    const r = checkNewsBlackout(
      baseOrder({ submittedAt: t }),
      basePolicy({
        newsBlackouts: [
          { startUtc: new Date("2026-04-20T11:55:00Z"), endUtc: new Date("2026-04-20T12:05:00Z"), reason: "NFP" },
        ],
      }),
    );
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain("NFP");
  });
  it("allows just before blackout start", () => {
    const r = checkNewsBlackout(
      baseOrder({ submittedAt: new Date("2026-04-20T11:54:59Z") }),
      basePolicy({
        newsBlackouts: [{ startUtc: new Date("2026-04-20T11:55:00Z"), endUtc: new Date("2026-04-20T12:05:00Z") }],
      }),
    );
    expect(r.allowed).toBe(true);
  });
  it("allows at blackout end (exclusive)", () => {
    const r = checkNewsBlackout(
      baseOrder({ submittedAt: new Date("2026-04-20T12:05:00Z") }),
      basePolicy({
        newsBlackouts: [{ startUtc: new Date("2026-04-20T11:55:00Z"), endUtc: new Date("2026-04-20T12:05:00Z") }],
      }),
    );
    expect(r.allowed).toBe(true);
  });
});

describe("risk-engine: checkMarginUtilisation", () => {
  it("allows projected utilisation below limit", () => {
    const r = checkMarginUtilisation(
      baseOrder({ volume: 10, price: 1, leverage: 100, accountEquity: 1000 }),
      basePolicy({ maxMarginUtilisation: 0.9, currentUsedMargin: 0 }),
    );
    expect(r.allowed).toBe(true);
  });
  it("blocks projected utilisation above limit", () => {
    const r = checkMarginUtilisation(
      baseOrder({ volume: 100_000, price: 1, leverage: 1, accountEquity: 1000 }),
      basePolicy({ maxMarginUtilisation: 0.9, currentUsedMargin: 0 }),
    );
    expect(r.allowed).toBe(false);
  });
  it("blocks when account equity is zero", () => {
    const r = checkMarginUtilisation(
      baseOrder({ accountEquity: 0 }),
      basePolicy(),
    );
    expect(r.allowed).toBe(false);
  });
  it("includes current used margin in projection", () => {
    // accountEquity = 1000; orderMargin = 100; current = 850 → projected = 0.95 > 0.9 ⇒ block
    const r = checkMarginUtilisation(
      baseOrder({ volume: 100, price: 1, leverage: 1, accountEquity: 1000 }),
      basePolicy({ maxMarginUtilisation: 0.9, currentUsedMargin: 850 }),
    );
    expect(r.allowed).toBe(false);
  });
});

describe("risk-engine: runPreTradeChecks composition", () => {
  it("runs all 8 checks", () => {
    const checks = runPreTradeChecks(baseOrder(), basePolicy());
    expect(checks).toHaveLength(8);
  });
  it("isOrderAllowed=true on a safe order", () => {
    expect(isOrderAllowed(baseOrder(), basePolicy())).toBe(true);
  });
  it("isOrderAllowed=false when any single check fails", () => {
    expect(isOrderAllowed(baseOrder({ volume: 0 }), basePolicy())).toBe(false);
  });
  it("RiskBlockedError aggregates rule names", () => {
    const checks = runPreTradeChecks(
      baseOrder({ volume: -1, price: 0 }),
      basePolicy(),
    );
    const blocked = checks.filter((c) => !c.allowed);
    const err = new RiskBlockedError(blocked);
    expect(err.message).toContain("positive_volume");
    expect(err.message).toContain("positive_price");
    expect(err.checks).toHaveLength(blocked.length);
  });
});

describe("risk-engine: simulateAccountState", () => {
  const base: AccountSimSnapshot = {
    balance: 10_000,
    floatingPnl: 0,
    usedMargin: 1000,
    stopOutLevelPct: 50,
    marginCallLevelPct: 80,
  };
  it("returns OK when no open positions", () => {
    const r = simulateAccountState({ ...base, usedMargin: 0 });
    expect(r.state).toBe("OK");
    expect(r.marginLevelPct).toBeNull();
  });
  it("returns OK when margin level above call threshold", () => {
    const r = simulateAccountState(base); // ML = 1000%
    expect(r.state).toBe("OK");
  });
  it("returns MARGIN_CALL when between stop-out and call thresholds", () => {
    // equity = 700, used = 1000 → ML = 70% (< 80%, > 50%)
    const r = simulateAccountState({ ...base, balance: 700, floatingPnl: 0 });
    expect(r.state).toBe("MARGIN_CALL");
  });
  it("returns STOP_OUT when below stop-out threshold", () => {
    // equity = 400, used = 1000 → ML = 40% (< 50%)
    const r = simulateAccountState({ ...base, balance: 400, floatingPnl: 0 });
    expect(r.state).toBe("STOP_OUT");
  });
  it("uses balance + floatingPnl for equity", () => {
    const r = simulateAccountState({ ...base, balance: 1000, floatingPnl: -600, usedMargin: 1000 });
    expect(r.equity).toBe(400);
    expect(r.marginLevelPct).toBe(40);
    expect(r.state).toBe("STOP_OUT");
  });
  it("borderline: ML exactly at marginCallLevelPct stays OK (strict less-than)", () => {
    // equity = 800, used = 1000 → ML = 80% exactly → not < 80% → OK
    const r = simulateAccountState({ ...base, balance: 800, floatingPnl: 0 });
    expect(r.state).toBe("OK");
  });
  it("borderline: ML exactly at stopOutLevelPct stays MARGIN_CALL", () => {
    // equity = 500, used = 1000 → ML = 50% exactly → not < 50% → falls through to call check (< 80%) → MARGIN_CALL
    const r = simulateAccountState({ ...base, balance: 500, floatingPnl: 0 });
    expect(r.state).toBe("MARGIN_CALL");
  });
});

describe("risk-engine: realistic compound scenarios", () => {
  it("blocks high-leverage symbol-denied order on a weekend with insufficient equity (multiple violations)", () => {
    const checks = runPreTradeChecks(
      baseOrder({
        symbol: "BTCUSD",
        leverage: 1000,
        volume: 100,
        price: 50_000,
        accountEquity: 100,
        submittedAt: new Date("2026-04-19T12:00:00Z"), // Sunday
      }),
      basePolicy({
        maxLeverage: 500,
        maxNotionalPerOrder: 100_000,
        symbolDenyList: ["BTCUSD"],
        sessions: [{ daysOfWeek: [1, 2, 3, 4, 5], startUtc: "00:00", endUtc: "23:59" }],
        maxMarginUtilisation: 0.5,
      }),
    );
    const blockedRules = checks.filter((c) => !c.allowed).map((c) => c.rule);
    expect(blockedRules).toContain("max_leverage");
    expect(blockedRules).toContain("max_notional");
    expect(blockedRules).toContain("symbol_deny");
    expect(blockedRules).toContain("session_window");
    expect(blockedRules).toContain("margin_utilisation");
  });

  it("permits a clean order during session, no blackout, allow-listed symbol, low utilisation", () => {
    const ok = isOrderAllowed(
      baseOrder({
        symbol: "EURUSD",
        leverage: 100,
        volume: 0.1,
        price: 1.05,
        accountEquity: 10_000,
        submittedAt: new Date("2026-04-20T12:00:00Z"), // Mon noon
      }),
      basePolicy({
        symbolAllowList: ["EURUSD", "GBPUSD"],
        sessions: [{ daysOfWeek: [1, 2, 3, 4, 5], startUtc: "08:00", endUtc: "20:00" }],
        newsBlackouts: [{ startUtc: new Date("2026-04-20T13:00:00Z"), endUtc: new Date("2026-04-20T13:30:00Z") }],
        maxMarginUtilisation: 0.5,
        currentUsedMargin: 100,
      }),
    );
    expect(ok).toBe(true);
  });
});
