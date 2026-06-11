/**
 * GET /api/public/branding?host=foo.com
 * GET /api/public/branding?tenantId=BRK-1001
 *
 * UNAUTHENTICATED public read of a tenant's branding (name, subtitle,
 * primary colour, preset, logo data URI). Used by login pages on the
 * broker + client portals which need to render the tenant's logo BEFORE
 * the user has authenticated — the authenticated /api/config/branding
 * endpoint can't be reached at that point because there's no session.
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
 *   fetch(`${API}/api/public/branding?host=${location.host}`)
 *     .then(r => r.json())
 *     .then(b => applyBranding(b))
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveTenantFromHost } from "@/lib/tenant-host-resolve";

const DEFAULT = {
  tenantId: null as string | null,
  name: "AeroNex",
  subtitle: "Trading Terminal",
  primary: "#e02020",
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

  let tenantId: string | null = tenantIdParam;
  if (!tenantId && hostParam) {
    const res = await resolveTenantFromHost(hostParam);
    if (res.ok) tenantId = res.tenantId;
  }
  if (!tenantId) {
    return NextResponse.json(DEFAULT, { headers: CORS_HEADERS });
  }

  // Access the tenantBranding model defensively — older Prisma client
  // builds (pre-migration) may not have it. The wrapping read mirrors
  // the pattern in /api/config/branding/route.ts so we degrade
  // gracefully instead of crashing.
  const tenantBranding = (prisma as unknown as {
    tenantBranding?: { findUnique: (args: { where: { tenantId: string } }) => Promise<unknown> };
  }).tenantBranding;
  if (!tenantBranding?.findUnique) {
    return NextResponse.json({ ...DEFAULT, tenantId }, { headers: CORS_HEADERS });
  }

  const row = (await tenantBranding.findUnique({ where: { tenantId } })) as {
    tenantId: string;
    name: string | null;
    subtitle: string | null;
    primary: string | null;
    logoUrl: string | null;
    preset: "DARK" | "LIGHT" | null;
  } | null;

  if (!row) {
    return NextResponse.json({ ...DEFAULT, tenantId }, { headers: CORS_HEADERS });
  }

  return NextResponse.json(
    {
      tenantId: row.tenantId,
      name: row.name ?? DEFAULT.name,
      subtitle: row.subtitle ?? DEFAULT.subtitle,
      primary: row.primary ?? DEFAULT.primary,
      logoUrl: row.logoUrl,
      preset: row.preset ?? DEFAULT.preset,
    },
    { headers: CORS_HEADERS },
  );
}
