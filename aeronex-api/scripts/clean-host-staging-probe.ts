/**
 * Clean-host staging probe.
 *
 * Purpose: simulate a fresh public-style production host (non-localhost
 * NEXTAUTH_URL, NODE_ENV=production, no dangerous flags set) and exercise
 * the service layer end-to-end to prove the hard lock behaves correctly:
 *
 *   A) validateEnvironment() passes when only required secrets are set
 *      and no mock/demo/seed-override flags are present.
 *   B) getCanonicalQuotes() for the only tenant that still has a PROD
 *      binding (BRK-1001 → FP-TD1 twelve-data) returns live quotes
 *      OR a ProviderNotAllowedInProdError for a reason consistent with
 *      the configured binding (e.g. credential-missing if TWELVE key
 *      is absent on the staging host).
 *   C) getCanonicalQuotes() for a tenant without any PROD binding
 *      throws ProviderNotAllowedInProdError(reason="no-binding").
 *
 * Run from aeronex-api/ with tsx.
 */
export {};
const env = process.env as Record<string, string | undefined>;
env.NODE_ENV = "production";
env.NEXTAUTH_URL = "https://staging.athtrader.local";
// Ensure all dangerous flags are unset for this clean-host simulation
delete env.NEXT_PUBLIC_DEMO_MODE;
delete env.DISABLE_2FA_FOR_LOCAL_TESTING;
delete env.NEXT_PUBLIC_ALLOW_MOCK;
delete env.SEED_ALLOW_INSECURE_DEFAULTS;

async function run() {
  const { isProdStrict } = await import("../src/lib/runtime-mode");
  console.log(JSON.stringify({ test: "isProdStrict() under clean staging env", pass: isProdStrict() === true }));

  // A) env-guard should NOT fatal-exit when dangerous flags are absent and
  //    required secrets are present (we don't assert exit here because
  //    secrets like SMTP_ENCRYPTION_KEY may vary per host; this is a smoke
  //    only — real pre-deploy gate is env-guard run at API boot).
  try {
    const { validateEnvironment } = await import("../src/lib/env-guard");
    // Capture exit just in case so we can report cleanly.
    let exited = false;
    const origExit = process.exit;
    (process as unknown as { exit: (c?: number) => void }).exit = ((c?: number) => {
      exited = true;
      throw new Error(`__EXIT__ ${c}`);
    }) as typeof process.exit;
    try {
      validateEnvironment();
    } catch (e) {
      if (!(e instanceof Error && e.message.startsWith("__EXIT__"))) throw e;
    }
    (process as unknown as { exit: typeof origExit }).exit = origExit;
    console.log(JSON.stringify({ test: "env-guard clean-host run", fatalExited: exited }));
  } catch (e) {
    console.log(JSON.stringify({ test: "env-guard clean-host run", error: (e as Error).message }));
  }

  // B) Exercise the runtime resolver for BRK-1001 (the only tenant with a
  //    Twelve PROD binding after normalisation).
  const { resolveConfiguredMarketDataRuntime, ProviderNotAllowedInProdError } =
    await import("../src/lib/market-data/runtime");
  try {
    const rt = await resolveConfiguredMarketDataRuntime({ tenantId: "BRK-1001", environment: "PROD" });
    console.log(JSON.stringify({ test: "BRK-1001 PROD runtime resolves", providerKey: rt.runtime.providerKey, credentialResolved: !!rt.runtime.credentialValue }));
  } catch (e) {
    if (e instanceof ProviderNotAllowedInProdError) {
      console.log(JSON.stringify({ test: "BRK-1001 PROD runtime resolves", blocked: true, reason: e.reason, providerKey: e.providerKey }));
    } else {
      console.log(JSON.stringify({ test: "BRK-1001 PROD runtime resolves", error: (e as Error).message }));
    }
  }

  // C) Tenant with no PROD binding must be rejected with reason="no-binding"
  //    (or non-twelve-provider if any ambient fallback). We use BRK-1004
  //    whose legacy non-Twelve PROD binding was just removed.
  try {
    await resolveConfiguredMarketDataRuntime({ tenantId: "BRK-1004", environment: "PROD" });
    console.log(JSON.stringify({ test: "BRK-1004 with no Twelve binding", pass: false, note: "should have thrown" }));
  } catch (e) {
    if (e instanceof ProviderNotAllowedInProdError) {
      console.log(JSON.stringify({ test: "BRK-1004 with no Twelve binding", pass: true, reason: e.reason, providerKey: e.providerKey }));
    } else {
      console.log(JSON.stringify({ test: "BRK-1004 with no Twelve binding", pass: false, error: (e as Error).message }));
    }
  }
}

run()
  .catch((e) => {
    console.error("CLEAN_HOST_PROBE_ERROR", e);
    process.exit(2);
  })
  .finally(async () => {
    try {
      const { PrismaClient } = await import("@prisma/client");
      await new PrismaClient().$disconnect();
    } catch {
      /* ignore */
    }
  });
