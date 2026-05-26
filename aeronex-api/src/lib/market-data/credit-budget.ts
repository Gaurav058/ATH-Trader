/**
 * Twelve Data daily credit-budget tracker.
 *
 * Why this exists
 * ───────────────
 * The basic plan ships 800 credits/day with hard cut-off at 00:00 UTC. On
 * 2026-05-26 a single 5-symbol Market Watch with no batching + no caching
 * burned 3,245 credits in a few hours and broke the live feed for the rest
 * of the day. This module gives us visibility BEFORE we hit the cliff and an
 * automatic soft-block at 95 % so cache continues to serve while we avoid
 * burning the rest of the budget.
 *
 * Storage
 * ───────
 * Counts are kept in `SystemConfig` rows keyed `twelve_data_credit_usage_YYYYMMDD`
 * so each UTC day has its own bucket. We round to UTC midnight because that's
 * what Twelve Data does. Writes are best-effort: if Prisma errors we just lose
 * one tick of accounting — the upstream rate-limiter is the real defence.
 *
 * The functions here NEVER throw and NEVER block the request path. All work
 * is fire-and-forget from the perspective of the caller.
 */
import { prisma } from "@/lib/prisma";

const DAILY_LIMIT_DEFAULT = 800;
const WARN_THRESHOLD = 0.7; // 70 %
const ERROR_THRESHOLD = 0.9; // 90 %
const BLOCK_THRESHOLD = 0.95; // 95 %

type CreditWindow = {
  dateKey: string; // YYYYMMDD UTC
  used: number;
  warned: boolean;
  errored: boolean;
  blocked: boolean;
};

// Process-local mirror of the SystemConfig row so we can read-fast and
// flush-slow. Refreshed lazily on day rollover.
let WINDOW: CreditWindow | null = null;

function utcDateKey(now = new Date()): string {
  return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
}

function configKeyFor(dateKey: string): string {
  return `twelve_data_credit_usage_${dateKey}`;
}

const CONFIG_TIER = "ops";

async function loadOrInitWindow(dateKey: string): Promise<CreditWindow> {
  try {
    const row = await prisma.systemConfig.findFirst({
      where: {
        tenantId: null,
        tier: CONFIG_TIER,
        key: configKeyFor(dateKey),
        region: null,
        environment: null,
      },
    });
    let usedFromDb = 0;
    if (row && typeof row.value === "string") {
      try {
        const parsed = JSON.parse(row.value) as { used?: number };
        usedFromDb = Number(parsed.used) || 0;
      } catch {
        // Corrupt row — treat as zero.
      }
    }
    return { dateKey, used: usedFromDb, warned: false, errored: false, blocked: false };
  } catch {
    return { dateKey, used: 0, warned: false, errored: false, blocked: false };
  }
}

async function ensureWindow(): Promise<CreditWindow> {
  const dateKey = utcDateKey();
  if (!WINDOW || WINDOW.dateKey !== dateKey) {
    WINDOW = await loadOrInitWindow(dateKey);
  }
  return WINDOW;
}

async function flushUsage(dateKey: string, used: number): Promise<void> {
  try {
    const serialized = JSON.stringify({ used, updatedAt: new Date().toISOString() });
    const existing = await prisma.systemConfig.findFirst({
      where: {
        tenantId: null,
        tier: CONFIG_TIER,
        key: configKeyFor(dateKey),
        region: null,
        environment: null,
      },
      select: { id: true },
    });
    if (existing) {
      await prisma.systemConfig.update({
        where: { id: existing.id },
        data: { value: serialized },
      });
    } else {
      await prisma.systemConfig.create({
        data: {
          tier: CONFIG_TIER,
          key: configKeyFor(dateKey),
          value: serialized,
        },
      });
    }
  } catch {
    // Best-effort; don't break the request path on accounting failure.
  }
}

function limitForRuntime(): number {
  const envLimit = Number(process.env.TWELVE_DATA_DAILY_CREDIT_LIMIT);
  return Number.isFinite(envLimit) && envLimit > 0 ? envLimit : DAILY_LIMIT_DEFAULT;
}

/**
 * recordTwelveDataCall — increment the day's credit counter.
 * Best-effort, never throws, never blocks.
 */
export async function recordTwelveDataCall(args: { tenantId: string | null; endpoint: string; ok: boolean }): Promise<void> {
  try {
    const w = await ensureWindow();
    w.used += 1;
    const limit = limitForRuntime();
    const ratio = w.used / limit;

    if (!w.warned && ratio >= WARN_THRESHOLD) {
      w.warned = true;
      console.warn(`[credit-budget] Twelve Data usage at ${(ratio * 100).toFixed(0)}% (${w.used}/${limit}) — tenant=${args.tenantId ?? "-"} endpoint=${args.endpoint}`);
    }
    if (!w.errored && ratio >= ERROR_THRESHOLD) {
      w.errored = true;
      console.error(`[credit-budget] Twelve Data usage at ${(ratio * 100).toFixed(0)}% (${w.used}/${limit}) — entering conservation mode`);
    }
    if (!w.blocked && ratio >= BLOCK_THRESHOLD) {
      w.blocked = true;
      console.error(`[credit-budget] Twelve Data usage at ${(ratio * 100).toFixed(0)}% (${w.used}/${limit}) — soft-blocking new upstream calls; cache still serves`);
    }

    // Flush every 10 calls or on threshold crossing — keeps DB writes cheap.
    if (w.used % 10 === 0 || w.warned || w.errored || w.blocked) {
      await flushUsage(w.dateKey, w.used);
    }
  } catch {
    // Swallow — credit accounting must never break the request path.
  }
}

/**
 * isCreditBudgetExhausted — soft-block predicate.
 *
 * Callers consult this before initiating a fresh upstream call. When true,
 * they should fall back to cache (even stale) instead of burning more
 * credits. Returns false when the budget is healthy or when we have no
 * accounting state yet (fail-open).
 */
export async function isCreditBudgetExhausted(): Promise<boolean> {
  try {
    const w = await ensureWindow();
    return w.blocked === true;
  } catch {
    return false;
  }
}

/**
 * getCreditBudgetSnapshot — for diagnostics endpoints / health checks.
 */
export async function getCreditBudgetSnapshot(): Promise<{
  dateKey: string;
  used: number;
  limit: number;
  ratio: number;
  warned: boolean;
  errored: boolean;
  blocked: boolean;
}> {
  const w = await ensureWindow();
  const limit = limitForRuntime();
  return {
    dateKey: w.dateKey,
    used: w.used,
    limit,
    ratio: w.used / limit,
    warned: w.warned,
    errored: w.errored,
    blocked: w.blocked,
  };
}
