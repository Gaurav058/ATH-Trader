/**
 * CSRF Protection — Utility functions for the Double-Submit Cookie pattern.
 *
 * NOTE: The primary CSRF enforcement is in middleware.ts. These utilities
 * are exported for use by any route handler that needs to validate CSRF
 * tokens independently, or for testing.
 *
 * How it works:
 * 1. On every response, we set a `csrf-token` cookie with a random value.
 * 2. Frontends read the cookie and send it back as `X-CSRF-Token` header.
 * 3. On state-changing requests (POST/PUT/PATCH/DELETE), the middleware
 *    compares the header value to the cookie value. If they don't match → 403.
 *
 * Why this works: A cross-site attacker cannot read cookies set by our domain
 * (same-origin policy), so they can't forge the header. Combined with
 * SameSite=Lax cookies, this provides robust CSRF protection.
 *
 * Note: NextAuth's own CSRF protection handles its specific routes.
 * This covers all other API routes.
 */

import crypto from "crypto";

export const CSRF_COOKIE_NAME = "csrf-token";
export const CSRF_HEADER_NAME = "x-csrf-token";

/** Generate a 32-byte hex CSRF token. */
export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Validate CSRF: compare cookie value with header value.
 * Returns true if they match, false otherwise.
 */
export function validateCsrf(cookieValue: string | undefined, headerValue: string | null): boolean {
  if (!cookieValue || !headerValue) return false;
  if (cookieValue.length !== headerValue.length) return false;
  // Constant-time comparison to prevent timing attacks
  return crypto.timingSafeEqual(Buffer.from(cookieValue), Buffer.from(headerValue));
}

/** Routes that are exempt from CSRF validation. */
const CSRF_EXEMPT_PATHS = [
  "/api/auth/", // NextAuth handles its own CSRF
];

export function isCsrfExempt(pathname: string): boolean {
  return CSRF_EXEMPT_PATHS.some((p) => pathname.startsWith(p));
}

/** HTTP methods that require CSRF validation. */
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function requiresCsrf(method: string): boolean {
  return STATE_CHANGING_METHODS.has(method.toUpperCase());
}
