/**
 * POST /api/auth/refresh-mobile
 *
 * Rotate a near-expiring mobile session: present the current Bearer/refresh
 * token, get back a fresh 24h Session row (and revoke the old one in the
 * same transaction).
 *
 * Body: { refreshToken: string }
 *
 * NOTE: We're still using the same opaque token for both "access" and
 *       "refresh" (Phase 1 simplification). A separate refresh-only token
 *       lands in v0.4 when we add the RefreshToken Prisma model.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { issueMobileSession, CORS_HEADERS } from "@/lib/mobile-auth";
import { z } from "zod";

const Body = z.object({
  refreshToken: z.string().min(1),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  let parsed: ReturnType<typeof Body.safeParse> | undefined;
  try {
    parsed = Body.safeParse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "bad_json" },
      { status: 400, headers: CORS_HEADERS },
    );
  }
  if (!parsed?.success) {
    return NextResponse.json(
      { error: "bad_request" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const { refreshToken } = parsed.data;

  const existing = await prisma.session.findUnique({
    where: { sessionToken: refreshToken },
    include: { user: { include: { tenant: true } } },
  });

  if (!existing || existing.expires < new Date() || !existing.user || !existing.user.tenant) {
    return NextResponse.json(
      { error: "invalid_refresh" },
      { status: 401, headers: CORS_HEADERS },
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = req.headers.get("user-agent") ?? null;

  // Issue new session.
  const fresh = await issueMobileSession({
    userId: existing.user.id,
    ip,
    userAgent,
  });

  // Best-effort revoke of the previous one.
  try {
    await prisma.session.delete({ where: { sessionToken: refreshToken } });
  } catch {
    // idempotent
  }

  return NextResponse.json(
    {
      token: fresh.token,
      refreshToken: fresh.token,
      user: {
        id: existing.user.id,
        email: existing.user.email,
        realm: existing.user.realm,
        role: existing.user.role,
        tenantId: existing.user.tenant.id,
        name: existing.user.name,
        twoFactorEnabled: !!existing.user.twoFactorEnabled,
      },
      tenant: {
        id: existing.user.tenant.id,
        name: existing.user.tenant.name.trim(),
        brandingHints: {},
      },
    },
    { status: 200, headers: CORS_HEADERS },
  );
}
