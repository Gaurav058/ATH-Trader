/**
 * Patch 15 — P&L unit tests
 *
 * Covers the pure-math `computePnl` and verifies it matches MT5 / industry
 * convention across the four contract-class shapes AeroNex trades:
 *   - FX           : 100 000 contract size, price moves in pips
 *   - METALS       :     100 oz   (XAU/XAG)
 *   - INDICES      :       1     (CFD index)
 *   - CRYPTO       :       1     (BTC, ETH)
 *
 * Notes:
 *  - All assertions are at 2-decimal precision (matches Decimal(18,2)).
 *  - Direction is verified for both BUY and SELL sides.
 *  - Zero-volume and zero-move cases verify the function does not return NaN.
 */
import { describe, it, expect, vi } from "vitest";

// pricing.ts transitively imports @/lib/prisma which constructs a
// PrismaClient at module-load time and looks for a native query-engine
// binary that may not exist in CI. We're testing the pure-math
// `computePnl` only, so stub out the prisma import to avoid that.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { computePnl } from "@/lib/pricing";

describe("computePnl — FX (100 000 contract size)", () => {
  it("BUY EURUSD 1 lot, +50 pips = +500.00 USD", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 1.10000,
      closePrice: 1.10500,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(500.00, 2);
  });

  it("SELL EURUSD 1 lot, -50 pips = +500.00 USD (sell wins on drop)", () => {
    const pnl = computePnl({
      side: "SELL",
      volume: 1,
      openPrice: 1.10500,
      closePrice: 1.10000,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(500.00, 2);
  });

  it("BUY EURUSD 1 lot, price drops = negative P&L", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 1.10500,
      closePrice: 1.10000,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(-500.00, 2);
  });

  it("BUY EURUSD 2.5 lots, +30 pips = +750.00 USD", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 2.5,
      openPrice: 1.10000,
      closePrice: 1.10300,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(750.00, 2);
  });

  it("BUY EURUSD 0.01 lot (micro), +100 pips = +10.00 USD", () => {
    // 0.01 lot × (1.11000 − 1.10000) × 100_000 = 10.00
    const pnl = computePnl({
      side: "BUY",
      volume: 0.01,
      openPrice: 1.10000,
      closePrice: 1.11000,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(10.00, 2);
  });
});

describe("computePnl — METALS (100 oz contract size, XAU/XAG)", () => {
  it("BUY XAUUSD 1 lot, +$10/oz = +1 000.00 USD", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 1900.00,
      closePrice: 1910.00,
      contractSize: 100,
    });
    expect(pnl).toBeCloseTo(1_000.00, 2);
  });

  it("SELL XAUUSD 0.5 lot, -$10/oz = +500.00 USD", () => {
    const pnl = computePnl({
      side: "SELL",
      volume: 0.5,
      openPrice: 1910.00,
      closePrice: 1900.00,
      contractSize: 100,
    });
    expect(pnl).toBeCloseTo(500.00, 2);
  });
});

describe("computePnl — INDICES (1x contract size, CFD)", () => {
  it("BUY US500 1 lot, +25 points = +25.00 USD", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 4500,
      closePrice: 4525,
      contractSize: 1,
    });
    expect(pnl).toBeCloseTo(25.00, 2);
  });

  it("SELL NAS100 2 lots, +100 points = -200.00 USD", () => {
    const pnl = computePnl({
      side: "SELL",
      volume: 2,
      openPrice: 15_000,
      closePrice: 15_100,
      contractSize: 1,
    });
    expect(pnl).toBeCloseTo(-200.00, 2);
  });
});

describe("computePnl — CRYPTO (1x contract size)", () => {
  it("BUY BTCUSD 0.1 lot, +$500 = +50.00 USD", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 0.1,
      openPrice: 60_000,
      closePrice: 60_500,
      contractSize: 1,
    });
    expect(pnl).toBeCloseTo(50.00, 2);
  });

  it("SELL ETHUSD 1 lot, +$100 = -100.00 USD", () => {
    const pnl = computePnl({
      side: "SELL",
      volume: 1,
      openPrice: 3_000,
      closePrice: 3_100,
      contractSize: 1,
    });
    expect(pnl).toBeCloseTo(-100.00, 2);
  });
});

describe("computePnl — edge cases", () => {
  it("zero price move = 0.00 (BUY)", () => {
    const pnl = computePnl({
      side: "BUY", volume: 1, openPrice: 1.10000, closePrice: 1.10000, contractSize: 100_000,
    });
    expect(pnl).toBe(0);
  });

  it("zero price move = 0.00 (SELL)", () => {
    const pnl = computePnl({
      side: "SELL", volume: 1, openPrice: 1.10000, closePrice: 1.10000, contractSize: 100_000,
    });
    expect(pnl).toBe(0);
  });

  it("zero volume = 0.00", () => {
    const pnl = computePnl({
      side: "BUY", volume: 0, openPrice: 1.10000, closePrice: 1.11000, contractSize: 100_000,
    });
    expect(pnl).toBe(0);
  });

  it("result is rounded to 2 decimal places (no float drift)", () => {
    // 1.234567 - 1.234560 = 0.000007 * 100000 = 0.70 USD; ensure no 0.69999...
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 1.234560,
      closePrice: 1.234567,
      contractSize: 100_000,
    });
    expect(pnl).toBe(0.70);
  });

  it("never returns NaN even for unusual inputs", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1e-9,
      openPrice: 1,
      closePrice: 1,
      contractSize: 100_000,
    });
    expect(Number.isNaN(pnl)).toBe(false);
  });

  it("BUY direction is +(close - open)", () => {
    const up = computePnl({ side: "BUY", volume: 1, openPrice: 100, closePrice: 110, contractSize: 1 });
    const dn = computePnl({ side: "BUY", volume: 1, openPrice: 110, closePrice: 100, contractSize: 1 });
    expect(up).toBeGreaterThan(0);
    expect(dn).toBeLessThan(0);
    expect(up).toBe(-dn);
  });

  it("SELL direction is -(close - open)", () => {
    const up = computePnl({ side: "SELL", volume: 1, openPrice: 100, closePrice: 110, contractSize: 1 });
    const dn = computePnl({ side: "SELL", volume: 1, openPrice: 110, closePrice: 100, contractSize: 1 });
    expect(up).toBeLessThan(0);
    expect(dn).toBeGreaterThan(0);
    expect(up).toBe(-dn);
  });

  it("symmetry: BUY P&L = - SELL P&L for same prices/volume", () => {
    const args = { volume: 1.7, openPrice: 1.2345, closePrice: 1.2400, contractSize: 100_000 };
    const buy = computePnl({ side: "BUY", ...args });
    const sell = computePnl({ side: "SELL", ...args });
    expect(buy).toBeCloseTo(-sell, 2);
  });
});

/**
 * G10 (Phase 2D) — Cross-currency P&L tests.
 *
 * `computePnl` returns the price-move P&L in the QUOTE currency of the pair
 * (the second symbol). For an account denominated in something other than
 * the quote currency, a downstream FX conversion is required before the
 * number is posted to the ledger. These tests pin that contract so any
 * regression that silently mixes quote-currency and account-currency math
 * fails loudly.
 *
 *   Pair      Base   Quote   computePnl returns in:
 *   ────────  ─────  ─────   ──────────────────────
 *   EURUSD    EUR    USD     USD
 *   USDJPY    USD    JPY     JPY
 *   GBPJPY    GBP    JPY     JPY
 *   AUDCAD    AUD    CAD     CAD
 *   XAUUSD    XAU    USD     USD  (per-oz, contract size 100)
 *   BTCUSD    BTC    USD     USD  (contract size 1)
 */
describe("computePnl — cross-currency P&L (G10)", () => {
  it("USDJPY 1 lot, +100 pips returns +100_000 JPY (NOT yet converted to USD)", () => {
    // 100 pips on a JPY pair = 1.000 yen move on a 100 000 contract = 100 000 JPY.
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 150.000,
      closePrice: 151.000,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(100_000.00, 2);
  });

  it("USDJPY 0.5 lot, -50 pips returns -25_000 JPY (BUY side)", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 0.5,
      openPrice: 150.000,
      closePrice: 149.500,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(-25_000.00, 2);
  });

  it("GBPJPY 1 lot, +100 pips returns +100_000 JPY", () => {
    // Cross pair where neither leg is USD. Still returns in QUOTE currency.
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 185.000,
      closePrice: 186.000,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(100_000.00, 2);
  });

  it("AUDCAD 1 lot, +50 pips returns +500 CAD (BUY side)", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 0.90000,
      closePrice: 0.90500,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(500.00, 2);
  });

  it("AUDCAD 1 lot, +50 pips on SELL returns -500 CAD", () => {
    const pnl = computePnl({
      side: "SELL",
      volume: 1,
      openPrice: 0.90000,
      closePrice: 0.90500,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(-500.00, 2);
  });

  it("EURJPY 2 lots, +75 pips returns +150_000 JPY (volume scales linearly)", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 2,
      openPrice: 162.500,
      closePrice: 163.250,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(150_000.00, 2);
  });

  it("documents the conversion contract: applying a JPY→USD FX rate yields the USD P&L", () => {
    // 100 000 JPY raw P&L * (1 USD / 150 JPY) ≈ 666.67 USD.
    // The conversion itself is NOT done by computePnl — the ledger-posting
    // layer is responsible. This test pins the unit so any change to
    // computePnl's return shape (e.g. accidentally returning account-currency
    // numbers) breaks the suite.
    const pnlQuote = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 150.000,
      closePrice: 151.000,
      contractSize: 100_000,
    });
    const jpyPerUsd = 150;
    const pnlAccountUSD = +(pnlQuote / jpyPerUsd).toFixed(2);
    expect(pnlQuote).toBe(100_000.00);   // raw, JPY
    expect(pnlAccountUSD).toBeCloseTo(666.67, 2); // after conversion
  });

  it("XAUUSD is already USD-quoted, so no conversion is required", () => {
    // Sanity check: when QUOTE === account currency, computePnl is the
    // post-conversion number directly.
    const pnl = computePnl({
      side: "BUY",
      volume: 1,
      openPrice: 1900.00,
      closePrice: 1910.00,
      contractSize: 100,
    });
    expect(pnl).toBeCloseTo(1_000.00, 2);
  });

  it("BTCUSD is already USD-quoted, so no conversion is required", () => {
    const pnl = computePnl({
      side: "BUY",
      volume: 0.1,
      openPrice: 60_000,
      closePrice: 61_000,
      contractSize: 1,
    });
    expect(pnl).toBeCloseTo(100.00, 2);
  });

  it("rounding: small JPY-pair pip move still returns clean Decimal(18,2)", () => {
    // 0.001 move (1 pip in old MT5 JPY convention) on 0.1 lot
    // = 0.001 × 0.1 × 100_000 = 10 JPY
    const pnl = computePnl({
      side: "BUY",
      volume: 0.1,
      openPrice: 150.000,
      closePrice: 150.001,
      contractSize: 100_000,
    });
    expect(pnl).toBeCloseTo(10.00, 2);
    expect(Number.isFinite(pnl)).toBe(true);
  });
});
