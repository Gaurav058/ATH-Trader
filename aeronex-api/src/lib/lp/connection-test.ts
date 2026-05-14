/**
 * LP connection-test helper.
 *
 * Mirrors `runProviderConnectionTest` in `@/lib/market-data/connection-test`
 * but for liquidity providers (FIX 4.4 / 5.0 / proprietary / REST bridges).
 *
 * Current scope:
 *   - Validates that the LP is enabled, has a credentialRef set, and that the
 *     credentialRef resolves to a non-empty value at runtime (env var, file mount,
 *     etc — see `resolveCredentialReferenceValue`).
 *   - Stamps `lastConnectionTestAt / Status / Detail` on the LP row.
 *
 * Out of scope (future):
 *   - Live FIX heartbeat probe (TestRequest / Heartbeat → Logon → Logout).
 *   - Live REST adapter ping.
 *   When a real LP adapter registry lands, drop in `adapter.healthCheck(runtime)`
 *   the same way `runProviderConnectionTest` does for feed providers.
 *
 * The result type intentionally matches `ProviderConnectionTestResult` so the
 * shared `CredentialPanel` UI can render either without branching.
 */
import { prisma } from "@/lib/prisma";
import { resolveCredentialReferenceValue } from "@/lib/market-data/runtime";

export type LpConnectionTestResult = {
  lpId: string;
  providerKey: string | null;
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed";
  detail: string;
  testedAt: string;
};

export async function runLpConnectionTest(lpId: string): Promise<LpConnectionTestResult> {
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id: lpId },
    include: { _count: { select: { bindings: true } } },
  });

  const now = () => new Date().toISOString();

  if (!lp) {
    return {
      lpId,
      providerKey: null,
      ok: false,
      status: "failed",
      detail: "Liquidity provider not found",
      testedAt: now(),
    };
  }

  const providerKey = lp.providerKey ?? null;
  const bindingCount = lp._count.bindings;
  let result: LpConnectionTestResult;

  if (!lp.enabled) {
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: `LP ${lp.name} is disabled`,
      testedAt: now(),
    };
  } else if (!lp.credentialRef) {
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: "Credential reference is not configured",
      testedAt: now(),
    };
  } else {
    const resolved = resolveCredentialReferenceValue(lp.credentialRef);
    if (!resolved) {
      result = {
        lpId,
        providerKey,
        ok: false,
        status: "misconfigured",
        detail: `Credential reference '${lp.credentialRef}' did not resolve to a value (check env var / file mount)`,
        testedAt: now(),
      };
    } else {
      // Credential resolves. We do not yet probe the live FIX/REST endpoint,
      // so the optimistic result is "ok" with a candid disclaimer in `detail`.
      // Replace this branch with a real adapter `.healthCheck(runtime)` once an
      // LP adapter registry exists.
      result = {
        lpId,
        providerKey,
        ok: true,
        status: "ok",
        detail: `Credential resolved. LP ${lp.name} (${lp.bridge}) state=${lp.state}; ${bindingCount} tenant binding(s). Live FIX/REST heartbeat probe not yet wired — reporting credential-resolution status only.`,
        testedAt: now(),
      };
    }
  }

  await prisma.liquidityProvider.update({
    where: { id: lpId },
    data: {
      lastConnectionTestAt: new Date(result.testedAt),
      lastConnectionTestStatus: result.status.toUpperCase(),
      lastConnectionTestDetail: result.detail,
    },
  });

  return result;
}
