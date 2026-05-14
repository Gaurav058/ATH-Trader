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

/**
 * In strict production, the only permitted live market-data providerKey is
 * `twelve-data`. The MT5 connector is additionally gated behind the
 * `mt5_connector_prod_eligible` SystemConfig switch (default OFF). Any other
 * provider — including `internal-simulated` — is rejected.
 *
 * NOTE: this function is async because the MT5 gate is DB-backed. Callers
 * that previously consumed the sync version must `await` accordingly.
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
  return false;
}
