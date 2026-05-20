/**
 * tests/chaos.test.ts — Patch 23 (M18)
 *
 * Chaos / fault-injection suite. We don't run live network failure here
 * (that lives in the staging chaos lane); these tests cover the
 * deterministic chaos cases — i.e. weird inputs the production code
 * must survive without losing money or leaking access:
 *
 *   1. Clock skew                — adapters called with non-monotonic time.
 *   2. Concurrent bursts         — N callers racing the same bucket.
 *   3. Capacity exhaustion       — never grant more tokens than the rule allows.
 *   4. P&L extreme inputs        — zero volume, huge price moves, NaN guards.
 *   5. Pricing direction sanity  — BUY profit ↔ SELL loss symmetry holds.
 *
 * These are intentionally small, fast, and deterministic so they can run
 * on every CI build.
 */
import { describe, it, expect } from "vitest";
import {
  MemoryRateLimitAdapter,
  RULES,
} from "@/lib/rate-limit-bucket";

// computePnl pulls in @/lib/prisma transitively; same pattern as pricing.test.ts.
import { vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { computePnl } from "@/lib/pricing";

/* ─── Section 1: clock skew ───────────────────────────────────────────── */

describe("chaos: rate limiter under clock skew", () => {
  it("non-monotonic time never produces more tokens than capacity", async () => {
    const a = new MemoryRateLimitAdapter();
    const t0 = 10_000_000;
    // Fully drain
    for (let i = 0; i < RULES.login.capacity; i++) {
      const r = await a.consume("clock:1", RULES.login, t0);
      expect(r.allowed).toBe(true);
    }
    // Now go BACKWARDS in time. The bucket must not magically refill.
    const r = await a.consume("clock:1", RULES.login, t0 - 60_000);
    expect(r.allowed).toBe(false);
  });

  it("absurdly far-future timestamp caps at capacity, not infinity", async () => {
    const a = new MemoryRateLimitAdapter();
    const t0 = 11_000_000;
    for (let i = 0; i < RULES.login.capacity; i++) {
      await a.consume("clock:2", RULES.login, t0);
    }
    // Jump 1000 years forward.
    const farFuture = t0 + 365 * 24 * 60 * 60 * 1000 * 1000;
    // We should be able to consume `capacity` allowed-results — but only that,
    // and the (capacity+1)th must still be blocked.
    let allowed = 0;
    for (let i = 0; i < RULES.login.capacity + 5; i++) {
      const r = await a.consume("clock:2", RULES.login, farFuture + i);
      if (r.allowed) allowed += 1;
    }
    expect(allowed).toBe(RULES.login.capacity);
  });
});

/* ─── Section 2: concurrent bursts ────────────────────────────────────── */

describe("chaos: concurrent bursts", () => {
  it("100 racing callers against capacity=5 never exceed 5 grants per window", async () => {
    const a = new MemoryRateLimitAdapter();
    const t = 12_000_000;
    const results = await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        a.consume("burst:1", RULES.login, t + (i % 5))
      )
    );
    const granted = results.filter((r) => r.allowed).length;
    // Memory adapter is single-process, so this is exact. Redis with the
    // same fake-state runs in another test.
    expect(granted).toBe(RULES.login.capacity);
  });

  it("isolated keys do not contaminate each other under load", async () => {
    const a = new MemoryRateLimitAdapter();
    const t = 13_000_000;
    const pairs: Array<[string, number]> = [];
    for (let i = 0; i < 10; i++) {
      for (const k of ["k:a", "k:b", "k:c"]) pairs.push([k, t + i]);
    }
    const out = await Promise.all(pairs.map(([k, ts]) => a.consume(k, RULES.login, ts)));
    // Each key should have exactly RULES.login.capacity grants.
    const byKey = new Map<string, number>();
    out.forEach((r, idx) => {
      const k = pairs[idx][0];
      byKey.set(k, (byKey.get(k) ?? 0) + (r.allowed ? 1 : 0));
    });
    for (const v of byKey.values()) {
      expect(v).toBe(RULES.login.capacity);
    }
  });
});

/* ─── Section 3: capacity invariant ───────────────────────────────────── */

describe("chaos: capacity invariant holds across rules", () => {
  const ruleSamples = [
    { name: "login", rule: RULES.login },
    { name: "writeApi", rule: RULES.writeApi },
  ];
  for (const { name, rule } of ruleSamples) {
    it(`[${name}] never grants more than capacity in a single instant`, async () => {
      const a = new MemoryRateLimitAdapter();
      const t = 14_000_000;
      let granted = 0;
      for (let i = 0; i < rule.capacity * 4; i++) {
        const r = await a.consume(`cap:${name}`, rule, t);
        if (r.allowed) granted += 1;
      }
      expect(granted).toBe(rule.capacity);
    });
  }
});

/* ─── Section 4: P&L extreme inputs ───────────────────────────────────── */

describe("chaos: P&L under extreme inputs", () => {
  it("zero volume yields zero P&L", () => {
    const p = computePnl({

      side: "BUY",
      openPrice: 1.1,
      closePrice: 1.2,
      volume: 0,
      contractSize: 100_000,
    });
    expect(p).toBeCloseTo(0, 6);
  });

  it("close == open yields exactly zero", () => {
    const p = computePnl({

      side: "BUY",
      openPrice: 1.23456,
      closePrice: 1.23456,
      volume: 10,
      contractSize: 100_000,
    });
    expect(p).toBeCloseTo(0, 6);
  });

  it("BUY profit equals -1 × SELL profit at same prices", () => {
    const buy = computePnl({

      side: "BUY",
      openPrice: 1.1,
      closePrice: 1.105,
      volume: 1,
      contractSize: 100_000,
    });
    const sell = computePnl({

      side: "SELL",
      openPrice: 1.1,
      closePrice: 1.105,
      volume: 1,
      contractSize: 100_000,
    });
    expect(buy).toBeCloseTo(-sell, 6);
  });

  it("does not produce NaN/Infinity for huge price gaps", () => {
    const p = computePnl({

      side: "BUY",
      openPrice: 1.0,
      closePrice: 1_000_000.0,
      volume: 1,
      contractSize: 100_000,
    });
    expect(Number.isFinite(p)).toBe(true);
    expect(p).toBeGreaterThan(0);
  });

  it("negative price gap on BUY yields negative P&L (loss)", () => {
    const p = computePnl({

      side: "BUY",
      openPrice: 1.1,
      closePrice: 1.0,
      volume: 0.5,
      contractSize: 100_000,
    });
    expect(p).toBeLessThan(0);
  });
});

/* ─── Section 5: idempotency-shaped chaos ─────────────────────────────── */

describe("chaos: reset() truly empties state", () => {
  it("after reset, the next consume sees a full bucket", async () => {
    const a = new MemoryRateLimitAdapter();
    // drain
    for (let i = 0; i < RULES.login.capacity; i++) {
      await a.consume("reset:1", RULES.login);
    }
    await a.reset();
    const r = await a.consume("reset:1", RULES.login);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(RULES.login.capacity - 1);
  });
});
