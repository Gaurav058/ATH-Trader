/**
 * Pure decision helper for the trader-agreement gate.
 *
 * Extracted from middleware so it is unit-testable without booting Next.js.
 */
export interface AgreementGateInput {
  path: string;
  /** Backend status: tenant version vs. user-accepted version */
  mustReAccept: boolean;
  /** Value of the `agreement-ok` short-lived hint cookie (or undefined) */
  agreementOkCookie: string | undefined;
}

const ALWAYS_ALLOW_PREFIXES = [
  "/agreement",
  "/login",
  "/logout",
  "/api",
  "/_next",
  "/favicon",
  "/public",
  "/static",
];

const PROTECTED_PREFIXES = [
  "/",            // home/dashboard
  "/dashboard",
  "/trade",
  "/trading",
  "/wallet",
  "/positions",
  "/orders",
  "/account",
  "/portfolio",
];

export function isAlwaysAllowedPath(path: string): boolean {
  if (ALWAYS_ALLOW_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) return true;
  return false;
}

export function isProtectedPath(path: string): boolean {
  if (path === "/") return true;
  return PROTECTED_PREFIXES.some((p) => p !== "/" && (path === p || path.startsWith(p + "/")));
}

/**
 * Decision: should the request be redirected to /agreement/re-accept ?
 *
 * Returns true iff:
 *   - path is not on the always-allow list (login, agreement page, api, …)
 *   - path is on the protected list
 *   - the optimistic "agreement-ok" cookie is not set
 *   - backend says mustReAccept === true
 *
 * The cookie is an optimistic short-circuit so the middleware does not need
 * to call the API on every request. It is set after a successful POST to
 * /api/agreement (acceptance) and cleared by the API when the tenant version
 * is bumped (handled separately).
 */
export function shouldRedirectToAgreement(input: AgreementGateInput): boolean {
  if (isAlwaysAllowedPath(input.path)) return false;
  if (!isProtectedPath(input.path)) return false;
  if (input.agreementOkCookie === "1") return false;
  return input.mustReAccept;
}
