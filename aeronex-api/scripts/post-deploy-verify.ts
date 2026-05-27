/**
 * Post-deploy verification script: asserts that prod state matches cutover expectations.
 *
 * Run AFTER each deploy to validate:
 *   1. FP-TWELVE row exists, enabled, with correct providerKey
 *   2. FP-TWELVE.runtimeConfig has expected values (staleAfterMs, maxHz, probeSymbol, symbolAliases)
 *   3. BRK-1001 (live tenant) exists and is not SUSPENDED
 *   4. BRK-1001 has active TenantFeedBinding to FP-TWELVE with isDefault=true
 *   5. Legacy FP-TWELVEDATA binding to BRK-1001 is disabled
 *   6. All prod-eligibility flags (mt5, fastforex, iqfeed) are false or absent
 *
 * Exit codes:
 *   0  — all checks passed
 *   1  — one or more checks failed
 *   2  — fatal error (DB unreachable, etc.)
 *
 * Usage:
 *   npx tsx scripts/post-deploy-verify.ts
 *
 * When to run:
 *   • After each Vercel deploy (in CI/CD or manually post-deploy)
 *   • Before opening the next cutover gate
 *   • Anytime you suspect config drift
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

interface CheckResult {
  level: "info" | "warn" | "error" | "fatal";
  check: string;
  ok: boolean;
  expected?: unknown;
  actual?: unknown;
  reason?: string;
}

const results: CheckResult[] = [];

function logCheck(result: CheckResult) {
  results.push(result);
  console.log(JSON.stringify(result));
}

// Expected symbol aliases (subset of what's in set-fp-twelve-symbol-aliases.ts)
const EXPECTED_ALIASES: Record<string, string> = {
  XAUUSD: "XAU/USD",
  XAGUSD: "XAG/USD",
  WTI: "WTI/USD",
  USOIL: "WTI/USD",
  BRENT: "BRENT/USD",
  UKOIL: "BRENT/USD",
  BTCUSD: "BTC/USD",
  ETHUSD: "ETH/USD",
  XRPUSD: "XRP/USD",
  LTCUSD: "LTC/USD",
  SPX500: "SPX",
  US30: "DJI",
  NAS100: "IXIC",
};

async function main() {
  try {
    // ─────────────────────────────────────────────────────────────
    // CHECK 1: FP-TWELVE row exists and is enabled
    // ─────────────────────────────────────────────────────────────
    const fpTwelve = await prisma.feedProvider.findUnique({
      where: { id: "FP-TWELVE" },
      select: {
        id: true,
        enabled: true,
        providerKey: true,
        runtimeConfig: true,
      },
    });

    if (!fpTwelve) {
      logCheck({
        level: "fatal",
        check: "fp_twelve_exists",
        ok: false,
        reason: 'FeedProvider("FP-TWELVE") not found in database',
      });
      process.exit(2);
    }

    logCheck({
      level: "info",
      check: "fp_twelve_exists",
      ok: true,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 2: FP-TWELVE is enabled
    // ─────────────────────────────────────────────────────────────
    logCheck({
      level: fpTwelve.enabled ? "info" : "error",
      check: "fp_twelve_enabled",
      ok: fpTwelve.enabled === true,
      expected: true,
      actual: fpTwelve.enabled,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 3: FP-TWELVE.providerKey === "twelve-data"
    // ─────────────────────────────────────────────────────────────
    logCheck({
      level: fpTwelve.providerKey === "twelve-data" ? "info" : "error",
      check: "fp_twelve_provider_key",
      ok: fpTwelve.providerKey === "twelve-data",
      expected: "twelve-data",
      actual: fpTwelve.providerKey,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 4: FP-TWELVE.runtimeConfig.staleAfterMs === 90000
    // ─────────────────────────────────────────────────────────────
    const runtimeConfig = (fpTwelve.runtimeConfig ?? {}) as Record<
      string,
      unknown
    >;
    const staleAfterMs =
      typeof runtimeConfig.staleAfterMs === "number"
        ? runtimeConfig.staleAfterMs
        : null;
    logCheck({
      level: staleAfterMs === 90000 ? "info" : "error",
      check: "fp_twelve_stale_after_ms",
      ok: staleAfterMs === 90000,
      expected: 90000,
      actual: staleAfterMs,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 5: FP-TWELVE.runtimeConfig.maxHz === 1
    // ─────────────────────────────────────────────────────────────
    const maxHz =
      typeof runtimeConfig.maxHz === "number" ? runtimeConfig.maxHz : null;
    logCheck({
      level: maxHz === 1 ? "info" : "error",
      check: "fp_twelve_max_hz",
      ok: maxHz === 1,
      expected: 1,
      actual: maxHz,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 6: FP-TWELVE.runtimeConfig.probeSymbol === "EUR/USD"
    // ─────────────────────────────────────────────────────────────
    const probeSymbol =
      typeof runtimeConfig.probeSymbol === "string"
        ? runtimeConfig.probeSymbol
        : null;
    logCheck({
      level: probeSymbol === "EUR/USD" ? "info" : "error",
      check: "fp_twelve_probe_symbol",
      ok: probeSymbol === "EUR/USD",
      expected: "EUR/USD",
      actual: probeSymbol,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 7: FP-TWELVE.runtimeConfig.symbolAliases contains expected keys
    // ─────────────────────────────────────────────────────────────
    const symbolAliases = (runtimeConfig.symbolAliases ?? {}) as Record<
      string,
      unknown
    >;
    const aliasesOk =
      Object.entries(EXPECTED_ALIASES).every(
        ([key, expectedValue]) => symbolAliases[key] === expectedValue
      );

    const missingAliases = Object.keys(EXPECTED_ALIASES).filter(
      (key) => !symbolAliases[key]
    );

    logCheck({
      level: aliasesOk ? "info" : "error",
      check: "fp_twelve_symbol_aliases",
      ok: aliasesOk,
      expected: EXPECTED_ALIASES,
      actual: symbolAliases,
      reason:
        missingAliases.length > 0
          ? `Missing aliases: ${missingAliases.join(", ")}`
          : undefined,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 8: BRK-1001 tenant exists and is not SUSPENDED
    // ─────────────────────────────────────────────────────────────
    const brk1001 = await prisma.tenant.findUnique({
      where: { id: "BRK-1001" },
      select: { id: true, name: true, lifecycle: true },
    });

    if (!brk1001) {
      logCheck({
        level: "fatal",
        check: "brk1001_exists",
        ok: false,
        reason: 'Tenant("BRK-1001") not found in database',
      });
      process.exit(2);
    }

    logCheck({
      level: "info",
      check: "brk1001_exists",
      ok: true,
    });

    const brk1001Active =
      brk1001.lifecycle === "ONBOARDING" ||
      brk1001.lifecycle === "READY" ||
      brk1001.lifecycle === "LIVE";
    logCheck({
      level: brk1001Active ? "info" : "error",
      check: "brk1001_lifecycle",
      ok: brk1001Active,
      expected: "ONBOARDING, READY, or LIVE",
      actual: brk1001.lifecycle,
      reason:
        brk1001.lifecycle === "SUSPENDED"
          ? "Tenant is SUSPENDED — this is a kill-switch state"
          : undefined,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 9: BRK-1001 has active TenantFeedBinding to FP-TWELVE with isDefault=true
    // ─────────────────────────────────────────────────────────────
    const brk1001FpTwelveBinding = await prisma.tenantFeedBinding.findFirst({
      where: {
        tenantId: "BRK-1001",
        providerId: "FP-TWELVE",
        isActive: true,
      },
      select: { id: true, isDefault: true, isActive: true },
    });

    if (!brk1001FpTwelveBinding) {
      logCheck({
        level: "error",
        check: "brk1001_fp_twelve_binding_active",
        ok: false,
        reason:
          "No active TenantFeedBinding from BRK-1001 to FP-TWELVE found",
      });
    } else {
      logCheck({
        level: "info",
        check: "brk1001_fp_twelve_binding_active",
        ok: true,
      });
    }

    if (brk1001FpTwelveBinding && !brk1001FpTwelveBinding.isDefault) {
      logCheck({
        level: "error",
        check: "brk1001_fp_twelve_is_default",
        ok: false,
        expected: true,
        actual: brk1001FpTwelveBinding.isDefault,
        reason: "FP-TWELVE binding exists but isDefault=false",
      });
    } else if (brk1001FpTwelveBinding) {
      logCheck({
        level: "info",
        check: "brk1001_fp_twelve_is_default",
        ok: true,
      });
    }

    // ─────────────────────────────────────────────────────────────
    // CHECK 10: No active TenantFeedBinding from BRK-1001 to FP-TWELVEDATA
    // ─────────────────────────────────────────────────────────────
    const legacyBinding = await prisma.tenantFeedBinding.findFirst({
      where: {
        tenantId: "BRK-1001",
        providerId: "FP-TWELVEDATA",
        isActive: true,
      },
      select: { id: true, isActive: true, disabledReason: true },
    });

    logCheck({
      level: legacyBinding ? "error" : "info",
      check: "brk1001_fp_twelvedata_binding_disabled",
      ok: !legacyBinding,
      reason:
        legacyBinding && legacyBinding.disabledReason
          ? `Legacy binding still active. Disabled reason: ${legacyBinding.disabledReason}`
          : legacyBinding
            ? "Legacy binding still active (no reason recorded)"
            : undefined,
    });

    // ─────────────────────────────────────────────────────────────
    // CHECK 11–13: SystemConfig prod-eligibility flags are false or absent
    // ─────────────────────────────────────────────────────────────
    const flagsToCheck = [
      "mt5_connector_prod_eligible",
      "fastforex_prod_eligible",
      "iqfeed_prod_eligible",
    ];

    for (const flag of flagsToCheck) {
      const configRow = await prisma.systemConfig.findFirst({
        where: { key: flag, tenantId: null }, // platform-level config
        select: { key: true, value: true },
      });

      const isFalse = !configRow || configRow.value === "false";
      logCheck({
        level: isFalse ? "info" : "error",
        check: `systemconfig_${flag}`,
        ok: isFalse,
        expected: "false or absent",
        actual: configRow ? configRow.value : "absent",
      });
    }

    // ─────────────────────────────────────────────────────────────
    // SUMMARY
    // ─────────────────────────────────────────────────────────────
    const passed = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;
    const total = results.length;

    console.log(
      JSON.stringify({
        level: "info",
        summary: { passed, failed, total },
      })
    );

    if (failed > 0) {
      console.log(
        JSON.stringify({
          level: "fatal",
          op: "exit",
          reason: `${failed} check(s) failed`,
        })
      );
      process.exit(1);
    }
  } catch (err) {
    console.error("post-deploy-verify failed:", err);
    process.exit(2);
  } finally {
    await prisma.$disconnect();
  }
}

main();
