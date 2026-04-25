import { describe, it, expect, beforeEach } from "vitest";
import {
  MemoryRateLimitAdapter,
  RedisRateLimitAdapter,
  RULES,
  ipKey,
  type RateLimitAdapter,
} from "@/lib/rate-limit-bucket";

/* ─── Memory adapter tests ─────────────────────────────────────────────── */

describe("rate-limit-bucket: MemoryRateLimitAdapter", () => {
  let adapter: MemoryRateLimitAdapter;
  beforeEach(() => {
    adapter = new MemoryRateLimitAdapter();
  });

  it("allows the first request when bucket is full", async () => {
    const r = await adapter.consume("user:1", RULES.login);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(4);
  });

  it("blocks once capacity is exhausted", async () => {
    const t = 1_000_000;
    // capacity = 5
    for (let i = 0; i < 5; i++) {
      const r = await adapter.consume("user:2", RULES.login, t + i);
      expect(r.allowed).toBe(true);
    }
    const blocked = await adapter.consume("user:2", RULES.login, t + 5);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("refills over time", async () => {
    const t = 2_000_000;
    for (let i = 0; i < 5; i++) await adapter.consume("user:3", RULES.login, t + i);
    // Should be fully refilled after refillSec
    const after = await adapter.consume("user:3", RULES.login, t + RULES.login.refillSec * 1000 + 100);
    expect(after.allowed).toBe(true);
  });

  it("isolates different keys", async () => {
    for (let i = 0; i < 5; i++) await adapter.consume("a", RULES.login);
    const b = await adapter.consume("b", RULES.login);
    expect(b.allowed).toBe(true);
  });

  it("reset() clears all buckets", async () => {
    for (let i = 0; i < 5; i++) await adapter.consume("c", RULES.login);
    await adapter.reset();
    const r = await adapter.consume("c", RULES.login);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(4);
  });

  it("partial refill: 1 token returns after refillSec/capacity", async () => {
    const t = 3_000_000;
    for (let i = 0; i < 5; i++) await adapter.consume("user:4", RULES.login, t);
    // After 1/5 of the refill window, exactly 1 token should be available
    const dt = (RULES.login.refillSec * 1000) / RULES.login.capacity + 5;
    const r = await adapter.consume("user:4", RULES.login, t + dt);
    expect(r.allowed).toBe(true);
  });

  it("Retry-After is reasonable when blocked", async () => {
    const t = 4_000_000;
    for (let i = 0; i < 5; i++) await adapter.consume("user:5", RULES.login, t);
    const r = await adapter.consume("user:5", RULES.login, t + 100);
    expect(r.allowed).toBe(false);
    // Refill rate = 5 tokens / 60s → 1 token / 12s. Retry after ≤ 12s.
    expect(r.retryAfterSec).toBeLessThanOrEqual(12);
  });

  it("works for the writeApi rule (60/min)", async () => {
    const t = 5_000_000;
    for (let i = 0; i < 60; i++) {
      const r = await adapter.consume("user:6", RULES.writeApi, t + i);
      expect(r.allowed).toBe(true);
    }
    const blocked = await adapter.consume("user:6", RULES.writeApi, t + 60);
    expect(blocked.allowed).toBe(false);
  });
});

/* ─── Redis adapter tests via in-memory fake ───────────────────────────── */

class FakeRedis {
  store = new Map<string, string>();
  async get(k: string) {
    return this.store.has(k) ? (this.store.get(k) as string) : null;
  }
  async set(k: string, v: string) {
    this.store.set(k, v);
    return "OK";
  }
  async del(...keys: string[]) {
    for (const k of keys) this.store.delete(k);
    return keys.length;
  }
  async scan(_cursor: string, _match: string, pattern: string, _count: string, _n: number) {
    // Match prefix from "rl:*"
    const prefix = pattern.replace("*", "");
    const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix));
    return ["0", keys];
  }
}

describe("rate-limit-bucket: RedisRateLimitAdapter (with fake client)", () => {
  let adapter: RedisRateLimitAdapter;
  let fake: FakeRedis;
  beforeEach(() => {
    fake = new FakeRedis();
    adapter = new RedisRateLimitAdapter(fake);
  });

  it("allows then blocks like the memory adapter", async () => {
    const t = 6_000_000;
    for (let i = 0; i < 5; i++) {
      const r = await adapter.consume("user:r1", RULES.login, t + i);
      expect(r.allowed).toBe(true);
    }
    const blocked = await adapter.consume("user:r1", RULES.login, t + 5);
    expect(blocked.allowed).toBe(false);
  });

  it("persists state across calls (uses fake.store)", async () => {
    await adapter.consume("user:r2", RULES.login);
    expect(fake.store.size).toBeGreaterThan(0);
  });

  it("reset() clears keys via scan/del", async () => {
    await adapter.consume("user:r3", RULES.login);
    expect(fake.store.size).toBe(1);
    await adapter.reset();
    expect(fake.store.size).toBe(0);
  });
});

/* ─── Helpers ──────────────────────────────────────────────────────────── */

describe("rate-limit-bucket: ipKey", () => {
  it("derives from x-forwarded-for first hop", () => {
    const req = new Request("http://x", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(ipKey(req, "login")).toBe("login:1.2.3.4");
  });
  it("falls back to x-real-ip", () => {
    const req = new Request("http://x", { headers: { "x-real-ip": "9.9.9.9" } });
    expect(ipKey(req, "login")).toBe("login:9.9.9.9");
  });
  it("uses 'unknown' when no header", () => {
    const req = new Request("http://x");
    expect(ipKey(req, "login")).toBe("login:unknown");
  });
});

/* ─── Adapter conformance: same behavior across implementations ────────── */

describe("rate-limit-bucket: adapter conformance", () => {
  const adapters: Array<{ name: string; make: () => RateLimitAdapter }> = [
    { name: "memory", make: () => new MemoryRateLimitAdapter() },
    { name: "redis(fake)", make: () => new RedisRateLimitAdapter(new FakeRedis()) },
  ];
  for (const { name, make } of adapters) {
    it(`[${name}] respects capacity`, async () => {
      const a = make();
      const rule = { capacity: 3, refillSec: 60 };
      let allowed = 0;
      for (let i = 0; i < 10; i++) {
        const r = await a.consume("k", rule, 1_000_000 + i);
        if (r.allowed) allowed += 1;
      }
      expect(allowed).toBe(3);
    });
  }
});
