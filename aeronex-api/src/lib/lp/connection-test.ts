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
 *   6. Stamp `lastConnectionTestAt / Status / Detail` on the LP row, AND
 *      append a row to LpConnectionTestRun for the history timeline.
 */
import { prisma } from "@/lib/prisma";
import { resolveCredentialValue } from "@/lib/market-data/runtime";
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

/**
 * Optional metadata attached to a probe run when the caller knows who/why.
 * Routes that have an `authorize()` context pass the actor; background jobs
 * (none today, but reserved for future scheduled health-checks) leave them off.
 */
export type RunLpConnectionTestOpts = {
  actorUserId?: string | null;
  actorLabel?: string | null;
};

/**
 * Localized Prisma delegate shim for the new LpConnectionTestRun model.
 *
 * The model lives in `prisma/schema.prisma` and is created by the migration
 * `20260516000000_lp_connection_test_history`. Once `prisma generate` is run
 * the delegate becomes a real property on PrismaClient and this cast is a
 * no-op; we keep the shim so this file compiles in environments that haven't
 * yet regenerated the client.
 */
type LpConnectionTestRunCreate = {
  data: {
    lpId: string;
    testedAt: Date;
    status: string;
    ok: boolean;
    detail: string;
    providerKey?: string | null;
    protocolDetail?: Record<string, unknown> | null;
    actorUserId?: string | null;
    actorLabel?: string | null;
  };
};
type PrismaWithLpCT = typeof prisma & {
  lpConnectionTestRun: {
    create: (args: LpConnectionTestRunCreate) => Promise<unknown>;
  };
};

export async function runLpConnectionTest(
  lpId: string,
  opts: RunLpConnectionTestOpts = {},
): Promise<LpConnectionTestResult> {
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id: lpId },
    include: { _count: { select: { bindings: true } } },
  });
  // credentialSecret is also selected via the include above (full row). Pull
  // it out explicitly here for readability — both inline secret and the
  // pointer route through resolveCredentialValue().
  const credentialSecretValue = (lp && "credentialSecret" in lp ? (lp.credentialSecret as string | null) : null);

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

  const hasAnyCredentialInput = Boolean(credentialSecretValue || lp.credentialRef);

  if (!lp.enabled) {
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: `LP ${lp.name} is disabled`,
      testedAt: now(),
    };
  } else if (!hasAnyCredentialInput) {
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: "Credential is not configured — paste an API key or set a reference (env: / secret:// / file://)",
      testedAt: now(),
    };
  } else if (!resolveCredentialValue({ credentialSecret: credentialSecretValue, credentialRef: lp.credentialRef })) {
    // Either the inline secret failed to decrypt (wrong key) or the pointer
    // failed to resolve (missing env var / file). Disambiguate the detail so
    // the operator knows which path is broken.
    const detail = credentialSecretValue
      ? "Stored API key could not be decrypted (AERONEX_CREDENTIAL_KEY may have rotated — re-save the API key)."
      : `Credential reference '${lp.credentialRef}' did not resolve to a value (check env var / file mount)`;
    result = {
      lpId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail,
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

  const testedAt = new Date(result.testedAt);
  const statusUpper = result.status.toUpperCase();

  // Stamp the latest result on the LP row (existing "current state" UI) AND
  // append to the history table. Both writes are best-effort sequential — if
  // the history insert fails we still want the LP row to reflect the probe so
  // operator UX is not blocked on the timeline table.
  await prisma.liquidityProvider.update({
    where: { id: lpId },
    data: {
      lastConnectionTestAt: testedAt,
      lastConnectionTestStatus: statusUpper,
      lastConnectionTestDetail: result.detail,
    },
  });

  try {
    await (prisma as PrismaWithLpCT).lpConnectionTestRun.create({
      data: {
        lpId,
        testedAt,
        status: statusUpper,
        ok: result.ok,
        detail: result.detail,
        providerKey: result.providerKey ?? null,
        protocolDetail: result.protocolDetail ?? null,
        actorUserId: opts.actorUserId ?? null,
        actorLabel: opts.actorLabel ?? null,
      },
    });
  } catch (err) {
    // Swallow history-write failures — the live result is what callers care
    // about, and a missing history row is recoverable (re-run the test).
    // Logged via console so it shows up in platform logs without crashing
    // the probe response path.
    // eslint-disable-next-line no-console
    console.warn(`[lp-connection-test] history insert failed for ${lpId}:`, err);
  }

  return result;
}
