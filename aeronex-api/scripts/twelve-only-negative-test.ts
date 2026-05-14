/**
 * Negative tests for the Twelve-only hard lock.
 *
 * Runs with NODE_ENV=production and NEXTAUTH_URL=https://trade.example.com
 * to simulate a real production host, then asserts that:
 *   1. env-guard FATAL-exits when DEMO_MODE / DISABLE_2FA / ALLOW_MOCK /
 *      SEED_ALLOW_INSECURE_DEFAULTS are set.
 *   2. isProdStrict() returns true.
 *   3. isProviderAllowedInProd("internal-simulated") === false.
 *   4. isProviderAllowedInProd("twelve-data")       === true.
 *   5. getInternalSimulatedFallback() throws ProviderNotAllowedInProdError.
 *
 * Run from aeronex-api/ with tsx.
 */
export {};
(process.env as Record<string, string>).NODE_ENV = "production";
process.env.NEXTAUTH_URL = "https://trade.example.com";
process.env.NEXT_PUBLIC_DEMO_MODE = "1";
process.env.DISABLE_2FA_FOR_LOCAL_TESTING = "1";
process.env.NEXT_PUBLIC_ALLOW_MOCK = "1";
process.env.SEED_ALLOW_INSECURE_DEFAULTS = "1";

let exitCode: number | null = null;
const origExit = process.exit;
(process as unknown as { exit: (code?: number) => void }).exit = ((code?: number) => {
  exitCode = code ?? 0;
  throw new Error(`__PROCESS_EXIT_CAPTURED__ ${code}`);
}) as typeof process.exit;

async function run() {
  // 1. env-guard must fatal-exit under these flags
  const { validateEnvironment } = await import("../src/lib/env-guard");
  let guardExited = false;
  try {
    validateEnvironment();
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("__PROCESS_EXIT_CAPTURED__")) {
      guardExited = true;
    } else {
      throw e;
    }
  }
  console.log(JSON.stringify({
    test: "env-guard fatal on dangerous prod flags",
    pass: guardExited && exitCode === 1,
    exitCode,
  }));

  // Restore process.exit for the remaining tests
  (process as unknown as { exit: typeof origExit }).exit = origExit;

  // 2. runtime-mode classification
  const { isProdStrict, isProviderAllowedInProd } = await import("../src/lib/runtime-mode");
  console.log(JSON.stringify({ test: "isProdStrict() === true", pass: isProdStrict() === true }));
  console.log(JSON.stringify({ test: "isProviderAllowedInProd('internal-simulated') === false", pass: (await isProviderAllowedInProd("internal-simulated")) === false }));
  console.log(JSON.stringify({ test: "isProviderAllowedInProd('twelve-data') === true", pass: (await isProviderAllowedInProd("twelve-data")) === true }));
  console.log(JSON.stringify({ test: "isProviderAllowedInProd('mt5-connector') === false (switch OFF default)", pass: (await isProviderAllowedInProd("mt5-connector")) === false }));

  // 3. getInternalSimulatedFallback must throw ProviderNotAllowedInProdError
  const { getInternalSimulatedFallback, ProviderNotAllowedInProdError } = await import("../src/lib/market-data/runtime");
  let blocked = false;
  let reason = "";
  try {
    getInternalSimulatedFallback({});
  } catch (e) {
    if (e instanceof ProviderNotAllowedInProdError) {
      blocked = true;
      reason = e.reason;
    }
  }
  console.log(JSON.stringify({ test: "getInternalSimulatedFallback() blocked in prod", pass: blocked, reason }));
}

run().catch((e) => {
  console.error("NEGATIVE_TEST_ERROR", e);
  process.exit(2);
});
