import { prisma } from "@/lib/prisma";
import type { Environment } from "@prisma/client";

// ─── In-memory cache ─────────────────────────────────────────────────
// Why: `/api/quotes/stream` (SSE) ticks every 1s per open client and each
// tick calls resolveTenantFeedBinding → 2× tenantFeedBinding.findFirst
// (+ a feedProvider.findFirst fallback). With a small Supabase Transaction
// Pooler connection_limit (5–20) and N open terminal tabs, the pool
// saturates and unrelated queries (e.g. auth's user.findUnique) time out.
//
// Tenant→provider binding is config data — InfraOS admins change it
// rarely (hours/days), so a 60 s TTL is safe. Mutating routes can call
// `invalidateTenantFeedBindingCache(tenantId)` to clear immediately
// rather than wait for the TTL.
//
// Trade-off: up to TTL_MS seconds of stale binding after an admin edit.
// Acceptable for live-market routing — wrong adapter for ≤60 s, not
// security-sensitive.

const TTL_MS = 60_000;

type Loaded = Awaited<ReturnType<typeof loadBinding>>;

const cache = new Map<string, { value: Loaded; expiresAt: number }>();

function cacheKey(tenantId: string, environment: Environment): string {
  return `${tenantId}:${environment}`;
}

/** Clears cached binding for one tenant (or all tenants if omitted). */
export function invalidateTenantFeedBindingCache(tenantId?: string): void {
  if (!tenantId) {
    cache.clear();
    return;
  }
  const prefix = `${tenantId}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

async function loadBinding(args: { tenantId: string; environment: Environment }) {
  const exactDefault = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: args.tenantId, environment: args.environment, isDefault: true },
    include: { provider: true },
    orderBy: { createdAt: "desc" },
  });
  if (exactDefault) return exactDefault;

  const exactAny = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: args.tenantId, environment: args.environment },
    include: { provider: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  if (exactAny) return exactAny;

  return prisma.feedProvider.findFirst({
    where: { enabled: true, state: { in: ["RUNNING", "DEGRADED", "UNKNOWN"] } },
    orderBy: [{ mode: "asc" }, { name: "asc" }],
  });
}

export async function resolveTenantFeedBinding(args: { tenantId: string; environment?: Environment }) {
  const environment = args.environment ?? "PROD";
  const key = cacheKey(args.tenantId, environment);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }
  const value = await loadBinding({ tenantId: args.tenantId, environment });
  cache.set(key, { value, expiresAt: now + TTL_MS });
  return value;
}
