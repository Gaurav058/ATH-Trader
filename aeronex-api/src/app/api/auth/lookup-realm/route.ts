/**
 * POST /api/auth/lookup-realm
 *
 * Step 1 of the mobile login flow. Public endpoint (no auth required).
 *
 * Given an email, returns the realm, tenant id, tenant display name,
 * branding hints, and whether 2FA is required — so the mobile client
 * can render a branded password step.
 *
 * Consumer: aeronex-mobile-v2 / src/lib/api-client.ts -> lookupRealm()
 *
 * Privacy:
 *   - Only CLIENT-realm users return 200. BROKER/INFRAOS lookups return
 *     404 so a client-mobile caller can't enumerate broker accounts.
 *   - Same opacity for "wrong email" and "wrong realm" — both → 404.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const Body = z.object({
  email: z.string().email().max(200),
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Id",
  "Access-Control-Max-Age": "600",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  let parsed: ReturnType<typeof Body.safeParse> | undefined;
  try {
    const body = await req.json();
    parsed = Body.safeParse(body);
  } catch {
    return NextResponse.json(
      { error: "bad_json" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  if (!parsed || !parsed.success) {
    return NextResponse.json(
      { error: "invalid_email" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const email = parsed.data.email.trim().toLowerCase();

  try {
    // Schema enforces (realm, tenantId, email) uniqueness so the same
    // email CAN appear across realms / brokers. For the mobile client
    // we ONLY surface CLIENT users — pick the first match deterministically
    // (oldest tenant) if the trader happens to be in more than one broker.
    const user = await prisma.user.findFirst({
      where: { email, realm: "CLIENT" },
      include: { tenant: true },
      orderBy: { createdAt: "asc" },
    });

    if (!user || !user.tenant) {
      return NextResponse.json(
        { error: "no_account_with_email" },
        { status: 404, headers: CORS_HEADERS },
      );
    }

    // Per CLAUDE.md: Tenant.name on BRK-1001 has a trailing space
    // ("Rahmah Box ") — trim before exposing to mobile UI.
    return NextResponse.json(
      {
        realm: user.realm,
        tenantId: user.tenant.id,
        tenantName: user.tenant.name.trim(),
        // brandingHints is not yet on the Tenant model. Return an empty
        // object so the mobile client falls back to default brand colors.
        // When tenant branding is added to the schema, update this shape.
        brandingHints: {},
        requires2FA: !!user.twoFactorEnabled,
        accountStatus: "ACTIVE",
      },
      { status: 200, headers: CORS_HEADERS },
    );
  } catch (err) {
    console.error("[lookup-realm] error", err);
    return NextResponse.json(
      { error: "server_error" },
      { status: 500, headers: CORS_HEADERS },
    );
  }
}
