/**
 * CSRF Protection — Constants for the Double-Submit Cookie pattern.
 *
 * NOTE: The primary CSRF enforcement is in middleware.ts which implements
 * its own isCsrfExempt / requiresCsrf / validateCsrf logic inline.
 * These constants are kept for any future route-level CSRF checks.
 *
 * Dead exports removed: generateCsrfToken, validateCsrf, isCsrfExempt, requiresCsrf
 * (all duplicated by middleware.ts — single source of truth is middleware)
 */

export const CSRF_COOKIE_NAME = "csrf-token";
export const CSRF_HEADER_NAME = "x-csrf-token";
