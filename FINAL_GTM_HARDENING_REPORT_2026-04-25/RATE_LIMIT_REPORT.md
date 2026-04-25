# Rate Limiter — Token Bucket + Adapter Pattern

**Date:** 2026-04-25
**Item:** 2 of 10
**Status:** ✅ PASS (memory adapter active; Redis adapter wired but not exercised — see honest note)

## Design

Token-bucket limiter shipped as a new module alongside the legacy sliding-window
limiter (the legacy module remains for backwards compatibility — its existing
exports are still consumed by route handlers).

| Layer | File |
|---|---|
| Bucket adapter API | [aeronex-api/src/lib/rate-limit-bucket.ts](../aeronex-api/src/lib/rate-limit-bucket.ts) |
| Edge middleware integration | [aeronex-api/src/middleware.ts](../aeronex-api/src/middleware.ts) |
| Tests | [aeronex-api/tests/rate-limit-bucket.test.ts](../aeronex-api/tests/rate-limit-bucket.test.ts) |

### Adapter contract

```ts
interface RateLimitAdapter {
  consume(key: string, rule: RateLimitRule, nowMs?: number): Promise<RateLimitResult>;
  reset(): Promise<void>;
  readonly kind: "memory" | "redis";
}
```

- `MemoryRateLimitAdapter` — in-process `Map<string, BucketState>`. Token-bucket
  refill computed on each `consume()` from elapsed wall-clock time.
- `RedisRateLimitAdapter` — uses `ioredis` (lazy-required). State stored as a
  JSON blob per key with `EX = refillSec * 2`.
- `getBucketLimiter()` factory returns Redis when `process.env.REDIS_URL` is set
  (and `ioredis` loads successfully), otherwise memory.

### Standard rules

| Rule | Capacity | Refill window | Applied at |
|---|---|---|---|
| `RULES.login` | 5 | 60 s | `/api/auth/callback`, `/api/auth/login` (via middleware) |
| `RULES.passwordReset` | 3 | 15 min | any path matching `/reset-password$` |
| `RULES.writeApi` | 60 | 60 s | any `/api/*` with method `POST/PUT/PATCH/DELETE` |

These run **on top of** the existing legacy sliding-window rules in
[aeronex-api/src/middleware.ts](../aeronex-api/src/middleware.ts) — token bucket
is the tighter, single-burst layer; sliding window is the longer-horizon layer.
A request must pass both.

The bucket layer is gated by `!RELAX_LOCAL_RATE_LIMITS` so localhost
multi-portal testing is not throttled.

## Tests

```
✓ tests/rate-limit-bucket.test.ts (16 tests) 14ms
```

16 tests across:
- Memory adapter: capacity exhaustion, refill over time, key isolation, reset, partial refill, retry-after, write-api rule.
- Redis adapter (with FakeRedis): allow→block, persistence, reset via SCAN/DEL.
- `ipKey` helper: x-forwarded-for first hop, x-real-ip fallback, unknown.
- Adapter conformance: capacity respected identically across both implementations.

## Honest notes

- **Redis adapter is wired in code but not exercised against a live Redis server in CI** — `REDIS_URL` is not set in the v1.0.0-gtm dev/local stack, and `ioredis` is not installed as a dependency in this commit (it is `require()`d lazily and the factory falls back to memory if the module is missing). To turn it on: `npm i ioredis` and set `REDIS_URL` in the environment.
- **Edge middleware uses an inline memory bucket** because Next.js Edge runtime cannot dynamically `require('ioredis')`. For Redis-backed bucket enforcement, route handlers (Node runtime) should call `getBucketLimiter()` directly via `withRateLimit(...)`.
- **Legacy `rate-limit.ts` not removed** — five existing limiters (`authLoginLimiter`, `passwordResetLimiter`, etc.) are still imported by route handlers. Removing them is a follow-up refactor; the new bucket layer was added without breaking changes.
