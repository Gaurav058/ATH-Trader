/**
 * POST /api/auth/logout-mobile
 *
 * Idempotent: always returns 200 regardless of whether the token was valid.
 * Don't leak existence of tokens to unauthenticated callers.
 *
 * Body:  { token?: string } — optional; if missing, also tries the Authorization
 *        header Bearer value so mobile can just include the header.
 *
 * Consumer: aeronex-mobile-v2 / src/lib/api-client.ts -> logout()
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CORS_HEADERS } from "@/lib/mobile-auth";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  let bodyToken: string | undefined;
  try {
    const body = await req.json();
    if (body && typeof body.token === "string") bodyToken = body.token;
  } catch {
    // empty body is fine — fall back to header
  }

  const authz = req.headers.get("authorization");
  const headerToken =
    authz && authz.startsWith("Bearer ") ? authz.slice(7).trim() : undefined;

  const token = bodyToken || headerToken;

  if (token) {
    try {
      await prisma.session.delete({ where: { sessionToken: token } });
    } catch {
      // unknown / already-deleted token — idempotent
    }
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: CORS_HEADERS });
}
