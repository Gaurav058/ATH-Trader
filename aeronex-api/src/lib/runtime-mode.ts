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

/**
 * In strict production, the only permitted live market-data providerKey is
 * `twelve-data`. Internal-simulated must never serve quotes / OHLC.
 */
export function isProviderAllowedInProd(providerKey: string | null | undefined): boolean {
  return providerKey === TWELVE_ONLY_PROVIDER_KEY;
}
