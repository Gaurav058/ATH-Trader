/**
 * LP runtime resolver — analogue of `@/lib/market-data/runtime`.
 *
 * Given an `lpId`, looks up the LP row, resolves its credential reference into
 * a real value via the shared `resolveCredentialReferenceValue` helper, and
 * returns the LP adapter (selected by `providerKey`) paired with a runtime
 * context the adapter can use to probe the bridge.
 */
import { prisma } from "@/lib/prisma";
import { resolveCredentialValue } from "@/lib/market-data/runtime";
import {
  getLpAdapter,
  hasLpAdapter,
  registerLpAdapter,
} from "@/lib/lp/registry";
import { buildDefaultFixAdapters, FIX_GENERIC_PROVIDER_KEY } from "@/lib/lp/providers/fix-generic";
import { RestGenericLpAdapter, REST_GENERIC_PROVIDER_KEY } from "@/lib/lp/providers/rest-generic";
import { ProprietaryStubLpAdapter, PROPRIETARY_STUB_PROVIDER_KEY } from "@/lib/lp/providers/proprietary-stub";
import { FastForexLpAdapter, FASTFOREX_PROVIDER_KEY } from "@/lib/lp/providers/fastforex";
import type { LpAdapter, LpProviderRuntimeContext } from "@/lib/lp/adapter";
import type { LpBridgeKind, LpRuntimeEnvironment } from "@/lib/lp/types";

let registryInitialized = false;

export function ensureLpRegistry() {
  if (registryInitialized) return;
  for (const adapter of buildDefaultFixAdapters()) {
    if (!hasLpAdapter(adapter.key)) registerLpAdapter(adapter);
  }
  if (!hasLpAdapter(REST_GENERIC_PROVIDER_KEY)) {
    registerLpAdapter(new RestGenericLpAdapter());
  }
  if (!hasLpAdapter(PROPRIETARY_STUB_PROVIDER_KEY)) {
    registerLpAdapter(new ProprietaryStubLpAdapter());
  }
  if (!hasLpAdapter(FASTFOREX_PROVIDER_KEY)) {
    registerLpAdapter(new FastForexLpAdapter());
  }
  registryInitialized = true;
}

/** Test hook — re-seed on next call. */
export function _resetLpRuntimeInitForTests() {
  registryInitialized = false;
}

function normalizeRuntimeConfig(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function pickAdapterKey(providerKey: string | null, bridge: LpBridgeKind): string {
  if (providerKey && hasLpAdapter(providerKey)) return providerKey;
  // Fallback: select a default by bridge kind so a freshly-created LP without
  // an explicit providerKey still gets a sensible adapter.
  if (bridge === "REST") return REST_GENERIC_PROVIDER_KEY;
  if (bridge === "PROPRIETARY") return PROPRIETARY_STUB_PROVIDER_KEY;
  return FIX_GENERIC_PROVIDER_KEY;
}

export type LpRuntimeResolution = {
  adapter: LpAdapter;
  runtime: LpProviderRuntimeContext;
  /** True when the resolver fell back to a bridge-default adapter (no providerKey on the LP row). */
  fallbackAdapter: boolean;
};

/**
 * Resolve the LP adapter + runtime context for `lpId`.
 *
 * Throws when:
 *   - LP not found
 *   - LP is disabled (caller should pre-check, but we double-guard here)
 *   - credentialRef missing OR fails to resolve to a value
 *   - providerKey points at a key with no registered adapter (and no
 *     bridge-default exists)
 */
export async function resolveConfiguredLpRuntime(args: {
  lpId: string;
  environment?: LpRuntimeEnvironment;
}): Promise<LpRuntimeResolution> {
  ensureLpRegistry();

  // We fetch the full row (no `select`) so credentialSecret is available even
  // in environments where `prisma generate` hasn't been re-run after the
  // 20260516120000 migration. The credentialSecret column is read via a
  // tolerant cast below — matches the pattern in lp/connection-test.ts.
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id: args.lpId },
  });
  if (!lp) throw new Error(`LP not found: ${args.lpId}`);
  if (!lp.enabled) throw new Error(`LP ${lp.id} is disabled`);

  const credentialSecretValue = ("credentialSecret" in lp
    ? ((lp as unknown as { credentialSecret?: string | null }).credentialSecret ?? null)
    : null);

  // Read order: credentialSecret (encrypted, set via InfraOS form) →
  // credentialRef (pointer to env/file/secret). The form-pasted secret takes
  // precedence so an operator can override a stale pointer without editing .env.
  const credentialValue = resolveCredentialValue({
    credentialSecret: credentialSecretValue,
    credentialRef: lp.credentialRef,
  });
  const hasCredentialInput = Boolean(credentialSecretValue || lp.credentialRef);
  if (hasCredentialInput && !credentialValue) {
    throw new Error(
      credentialSecretValue
        ? "Stored credential could not be decrypted (rotate AERONEX_CREDENTIAL_KEY or re-save the API key)."
        : `Credential reference '${lp.credentialRef}' did not resolve to a value`,
    );
  }

  const bridge = (lp.bridge ?? "FIX_4_4") as LpBridgeKind;
  const adapterKey = pickAdapterKey(lp.providerKey ?? null, bridge);
  const adapter = getLpAdapter(adapterKey);
  const fallbackAdapter = !lp.providerKey || lp.providerKey !== adapterKey;

  const environment = (args.environment ?? lp.environment ?? "PROD") as LpRuntimeEnvironment;

  const runtime: LpProviderRuntimeContext = {
    lpId: lp.id,
    providerKey: adapterKey,
    bridge,
    credentialRef: lp.credentialRef ?? null,
    credentialValue,
    runtimeConfig: normalizeRuntimeConfig(lp.runtimeConfig),
    environment,
  };

  return { adapter, runtime, fallbackAdapter };
}
