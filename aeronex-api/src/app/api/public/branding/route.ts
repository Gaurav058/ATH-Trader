/**
 * GET /api/public/branding?host=foo.com
 * GET /api/public/branding?tenantId=BRK-1001
 * GET /api/public/branding?host=foo.com&portal=BROKER         (Phase 5E)
 * GET /api/public/branding?tenantId=BRK-1001&portal=CLIENT    (Phase 5E)
 *
 * UNAUTHENTICATED public read of a tenant's branding (name, subtitle,
 * primary colour, preset, logo data URI). Used by login pages on the
 * broker + client portals which need to render the tenant's logo BEFORE
 * the user has authenticated — the authenticated /api/config/branding
 * endpoint can't be reached at that point because there's no session.
 *
 * Phase 5E (2026-06-11) — portal-aware logo selection:
 *   • portal=BROKER → return brokerLogoUrl when set, else fall back to logoUrl.
 *   • portal=CLIENT → return logoUrl (broker override is ignored).
 *   • portal omitted → behave as CLIENT (the historical default — backwards
 *     compatible with mobile + client portal callers shipped in Phase 5D).
 *
 * Why this is safe to expose:
 *   • Branding fields are already broadcast on every page load of the
 *     authenticated portal (header logo, primary colour, name). They are
 *     not secrets — they're white-label marketing assets the tenant
 *     wants every visitor to see.
 *   • cssVariables is intentionally NOT returned to limit blast radius
 *     of any future stylesheet-injection bug.
 *   • Tenant resolution is bounded by Tenant.brokerPortalHost /
 *     Tenant.clientPortalHost matches, which are operator-configured
 *     and not user-supplied content.
 *
 * Caller pattern (broker/client login pages):
 *   fetch(`${API}/api/public/branding?host=${location.host}&portal=BROKER`)
 *     .then(r => r.json())
 *     .then(b => applyBranding(b))
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveTenantFromHost } from "@/lib/tenant-host-resolve";

const DEFAULT = {
  tenantId: null as string | null,
  name: "AVORA CAPITAL",
  subtitle: "Trading Terminal",
  primary: "#087BFF",
  logoUrl: null as string | null,
  preset: "DARK" as "DARK" | "LIGHT",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  // Edge cache for 60s — branding rarely changes intra-minute and this
  // endpoint will be hit by every login-page load.
  "Cache-Control": "public, max-age=60, s-maxage=60",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const tenantIdParam = url.searchParams.get("tenantId");
  const hostParam = url.searchParams.get("host");
  // portal selector — case-insensitive. Unknown values are coerced to
  // CLIENT (the historical default) so older callers continue to work.
  const portalParam = (url.searchParams.get("portal") ?? "").toUpperCase();
  const portal: "BROKER" | "CLIENT" = portalParam === "BROKER" ? "BROKER" : "CLIENT";

  let tenantId: string | null = tenantIdParam;
  if (!tenantId && hostParam) {
    const res = await resolveTenantFromHost(hostParam);
    if (res.ok) tenantId = res.tenantId;
  }
  if (!tenantId) {
    return NextResponse.json({ ...DEFAULT, portal }, { headers: CORS_HEADERS });
  }

  // Access the tenantBranding model defensively — older Prisma client
  // builds (pre-migration) may not have it. The wrapping read mirrors
  // the pattern in /api/config/branding/route.ts so we degrade
  // gracefully instead of crashing.
  const tenantBranding = (prisma as unknown as {
    tenantBranding?: { findUnique: (args: { where: { tenantId: string } }) => Promise<unknown> };
  }).tenantBranding;
  if (!tenantBranding?.findUnique) {
    return NextResponse.json({ ...DEFAULT, tenantId, portal }, { headers: CORS_HEADERS });
  }

  const row = (await tenantBranding.findUnique({ where: { tenantId } })) as {
    tenantId: string;
    name: string | null;
    subtitle: string | null;
    primary: string | null;
    logoUrl: string | null;
    // brokerLogoUrl may be missing from the row in databases where the
    // 2026-06-11 migration hasn't applied yet. Optional chain below
    // tolerates both shapes.
    brokerLogoUrl?: string | null;
    preset: "DARK" | "LIGHT" | null;
  } | null;

  if (!row) {
    return NextResponse.json({ ...DEFAULT, tenantId, portal }, { headers: CORS_HEADERS });
  }

  // Portal-aware logo selection:
  //   • BROKER prefers brokerLogoUrl, falls back to logoUrl when null.
  //   • CLIENT always returns logoUrl (broker override is invisible to
  //     consumer-facing surfaces by design).
  // We also report which logo source was chosen via `logoSource` so the
  // client can render a small badge in InfraOS previews if useful.
  const logoUrl =
    portal === "BROKER"
      ? (row.brokerLogoUrl ?? row.logoUrl ?? null)
      : (row.logoUrl ?? null);
  const logoSource: "broker-override" | "default" | "none" =
    !logoUrl
      ? "none"
      : portal === "BROKER" && row.brokerLogoUrl
        ? "broker-override"
        : "default";

  return NextResponse.json(
    {
      tenantId: row.tenantId,
      name: row.name ?? DEFAULT.name,
      subtitle: row.subtitle ?? DEFAULT.subtitle,
      primary: row.primary ?? DEFAULT.primary,
      logoUrl,
      logoSource,
      portal,
      preset: row.preset ?? DEFAULT.preset,
    },
    { headers: CORS_HEADERS },
  );
}
