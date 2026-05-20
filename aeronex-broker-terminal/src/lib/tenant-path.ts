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

/** Tenant slug from the current visible URL, e.g. "/toyota/login" → "toyota". */
export function useTenantSlug(): string {
  const pathname = usePathname();
  return pathname?.split("/")[1] ?? "";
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
