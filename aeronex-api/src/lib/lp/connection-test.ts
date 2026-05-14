/**
 * LP connection-test helper.
 *
 * Mirrors `runProviderConnectionTest` in `@/lib/market-data/connection-test`.
 *
 * Pipeline:
 *   1. Look up the LP row. Not found → `failed`.
 *   2. If `!enabled` → `misconfigured` (UI surfaces this without a probe).
 *   3. If no `credentialRef` → `misconfigured`.
 *   4. Resolve credentialRef via `resolveCredentialReferenceValue`. If the ref
 *      is set but does not resolve to a value → `misconfigured`.
 *   5. Resolve the LP adapter + runtime context via `resolveConfiguredLpRuntime`,
 *      then call `adapter.healthCheck({ runtime })` for a live probe.
 *      - `healthy`  → status="ok"     ok=true
 *      - `degraded` → status="failed" ok=false (visible to operator)
 *      - `down`     → status="failed" ok=false
 *      - `unknown`  → status="unsupported" ok=false  (proprietary stub etc.)
 *   6. Stamp `lastConnectionTestAt / Status / Detail` on the LP row.
 */
import { prisma } from "@/lib/prisma";
import { resolveCredentialReferenceValue } from "@/lib/market-data/runtime";
import { resolveConfiguredLpRuntime } from "@/lib/lp/runtime";

export type LpConnectionTestResult = {
  lpId: string;
  providerKey: string | null;
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed";
  detail: string;
  testedAt: string;
  /** Optional adapter-level diagnostics — host/port, FIX MsgType, REST status. */
  protocolDetail?: Record<string, unknown> | null;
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
  } else if (!resolveCredentialReferenceValue(lp.credentialRef)) {
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: `Credential reference '${lp.credentialRef}' did not resolve to a value (check env var / file mount)`,
      testedAt: now(),
    };
  } else {
    try {
      const { adapter, runtime, fallbackAdapter } = await resolveConfiguredLpRuntime({ lpId });
      const health = await adapter.healthCheck({ runtime });

      const status: LpConnectionTestResult["status"] =
        health.status === "healthy" ? "ok" :
        health.status === "unknown" ? "unsupported" :
        "failed";

      const ok = status === "ok";

      const detailPrefix = fallbackAdapter
        ? `[adapter=${runtime.providerKey} (bridge-default)] `
        : `[adapter=${runtime.providerKey}] `;

      result = {
        lpId,
        providerKey: runtime.providerKey,
        ok,
        status,
        detail: `${detailPrefix}${health.detail ?? `LP health=${health.status}`}`,
        testedAt: health.checkedAt,
        protocolDetail: health.protocolDetail ?? null,
      };
    } catch (error) {
      result = {
        lpId,
        providerKey,
        ok: false,
        status: "unsupported",
        detail: error instanceof Error ? error.message : "LP adapter unavailable",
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
