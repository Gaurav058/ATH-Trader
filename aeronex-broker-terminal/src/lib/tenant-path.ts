"use client";

import { usePathname } from "next/navigation";

/**
 * Tenant-aware path helpers for the broker portal.
 *
 * Broker URLs are slug-prefixed in the browser (e.g. /toyota/login) but the
 * middleware rewrites them to bare routes internally (/login). The browser's
 * visible URL retains the slug, so usePathname() returns "/toyota/login" — we
 * use that to source the slug and construct correct redirect/link targets
 * that the middleware will accept.
 */

/**
 * Known top-level Broker Terminal route segments. When a tenant has NO
 * `brokerPortalPath` slug configured (flat URLs like `/login`, `/accounts`),
 * these segments appear as `pathname.split("/")[1]` and must NOT be
 * mistaken for a tenant slug — otherwise `slugPath("/")` on `/login`
 * returns `"/login/"` and creates a login redirect loop.
 */
const APP_ROUTE_SEGMENTS = new Set([
  "account-groups",
  "accounts",
  "activity",
  "ai-console",
  "alerts",
  "api",
  "change-password",
  "clients",
  "forgot-password",
  "governance",
  "integrations",
  "login",
  "money",
  "reports",
  "reset-password",
  "risk",
  "support",
  "trades",
]);

/** Tenant slug from the current visible URL, e.g. "/toyota/login" → "toyota". */
export function useTenantSlug(): string {
  const pathname = usePathname();
  const first = pathname?.split("/")[1] ?? "";
  if (!first || APP_ROUTE_SEGMENTS.has(first)) return "";
  return first;
}

/** Prepend the current tenant slug to a sub-path. "/login" → "/toyota/login". */
export function useSlugPath(): (subPath: string) => string {
  const slug = useTenantSlug();
  return (subPath: string) => (slug ? `/${slug}${subPath}` : subPath);
}

/** True when the current visible path ends with one of the given sub-paths. */
export function useMatchesSubPath(): (subPath: string) => boolean {
  const pathname = usePathname();
  return (subPath: string) => pathname?.endsWith(subPath) ?? false;
}
