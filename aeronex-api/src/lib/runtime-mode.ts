/**
 * Runtime-mode classifier shared by all hard-lock guards.
 *
 * isProdStrict() = true  →  public-production host (enforce Twelve-only, no seed/mock, etc.)
 * isProdStrict() = false →  localhost or non-production (dev/test/staging rehearsal)
 *
 * A host is "strict production" when NODE_ENV === "production" AND
 * NEXTAUTH_URL is not bound to localhost / 127.0.0.1.
 */
export function isLocalhostAuthUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url);
}

export function isProdStrict(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  return !isLocalhostAuthUrl(process.env.NEXTAUTH_URL);
}

export const TWELVE_ONLY_PROVIDER_KEY = "twelve-data";
export const MT5_CONNECTOR_PROVIDER_KEY = "mt5-connector";
export const FASTFOREX_PROVIDER_KEY = "fastforex";
export const IQFEED_PROVIDER_KEY = "iqfeed";

/**
 * In strict production, the permitted live market-data providerKeys are:
 *   - `twelve-data`: always allowed (primary feed).
 *   - `mt5-connector`: gated behind `mt5_connector_prod_eligible` SystemConfig.
 *   - `fastforex`: gated behind `fastforex_prod_eligible` SystemConfig.
 *   - `iqfeed`: gated behind `iqfeed_prod_eligible` SystemConfig (FX-only trial).
 *
 * Any other provider — including `internal-simulated` — is rejected.
 *
 * NOTE: this function is async because the MT5/FastForex/IQFeed gates are
 * DB-backed. Callers must `await` accordingly.
 */
export async function isProviderAllowedInProd(
  providerKey: string | null | undefined,
): Promise<boolean> {
  if (providerKey === TWELVE_ONLY_PROVIDER_KEY) return true;
  if (providerKey === MT5_CONNECTOR_PROVIDER_KEY) {
    // Lazy import to avoid circulars (system-config -> prisma -> ... -> runtime-mode).
    const { getSystemConfigBool } = await import("@/lib/system-config");
    return getSystemConfigBool("mt5_connector_prod_eligible", false);
  }
  if (providerKey === FASTFOREX_PROVIDER_KEY) {
    const { getSystemConfigBool } = await import("@/lib/system-config");
    return getSystemConfigBool("fastforex_prod_eligible", false);
  }
  if (providerKey === IQFEED_PROVIDER_KEY) {
    const { getSystemConfigBool } = await import("@/lib/system-config");
    return getSystemConfigBool("iqfeed_prod_eligible", false);
  }
  return false;
}
