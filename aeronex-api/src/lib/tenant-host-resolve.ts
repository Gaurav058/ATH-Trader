/**
 * R3 — Tenant resolution from the request's Host header.
 *
 * The broker/client terminals forward their incoming Host as
 * `x-tenant-host`. We look it up against Tenant.brokerPortalHost or
 * Tenant.clientPortalHost (depending on which portal we expect) and
 * return the matching tenant. Callers then merge this with the
 * session-derived tenant; in normal operation they must match.
 *
 * Defence-in-depth: if the session says tenant X but the Host says
 * tenant Y, we treat that as evidence of session-cookie smuggling and
 * the caller (see /api/me) is expected to reject the request.
 *
 * For local dev (host = localhost:port) this resolver returns null and
 * leaves the session-derived tenant authoritative.
 */
import { prisma } from "@/lib/prisma";

export type HostResolution =
  | { ok: true; tenantId: string; portalKind: "BROKER_PORTAL" | "CLIENT_PORTAL"; pathSlug: string | null }
  | { ok: false; reason: "no-host" | "localhost" | "unknown-host" };

export async function resolveTenantFromHost(host: string | null | undefined): Promise<HostResolution> {
  if (!host) return { ok: false, reason: "no-host" };

  const bare = host.split(":")[0].toLowerCase().trim();
  if (bare === "localhost" || bare === "127.0.0.1" || bare.endsWith(".localhost")) {
    return { ok: false, reason: "localhost" };
  }

  // Try broker portal first, then client portal.
  const tenant = await prisma.tenant.findFirst({
    where: {
      OR: [
        { brokerPortalHost: bare },
        { clientPortalHost: bare },
      ],
    },
    select: {
      id: true,
      brokerPortalHost: true,
      brokerPortalPath: true,
      clientPortalHost: true,
      clientPortalPath: true,
    },
  });
  if (!tenant) return { ok: false, reason: "unknown-host" };

  if (tenant.brokerPortalHost === bare) {
    return {
      ok: true,
      tenantId: tenant.id,
      portalKind: "BROKER_PORTAL",
      pathSlug: tenant.brokerPortalPath,
    };
  }
  return {
    ok: true,
    tenantId: tenant.id,
    portalKind: "CLIENT_PORTAL",
    pathSlug: tenant.clientPortalPath,
  };
}
