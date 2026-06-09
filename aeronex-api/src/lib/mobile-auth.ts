/**
 * Mobile auth helpers — shared between mobile auth endpoints.
 *
 * Strategy (Phase 1 simplest viable):
 *   - Reuse the existing `Session` Prisma model (already used by NextAuth web auth)
 *   - Bearer token = `Session.sessionToken` (opaque, unique, 32 bytes b64url)
 *   - 24h expiry — refresh comes in Phase 1.5 with a separate RefreshToken model
 *   - Mobile sends `Authorization: Bearer <sessionToken>` on every API call
 *   - Server validates by looking up Session row
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import type { NextRequest } from "next/server";

const ACCESS_TTL_MS = 24 * 60 * 60 * 1000; // 24h

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export type MobileSessionPayload = {
  token: string;
  expiresAt: Date;
};

export async function issueMobileSession(opts: {
  userId: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<MobileSessionPayload> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + ACCESS_TTL_MS);
  await prisma.session.create({
    data: {
      sessionToken: token,
      userId: opts.userId,
      expires: expiresAt,
      ip: opts.ip ?? undefined,
      userAgent: opts.userAgent ?? undefined,
    },
  });
  return { token, expiresAt };
}

export type MobileAuthContext = {
  userId: string;
  tenantId: string | null;
  realm: string;
};

/**
 * Read + validate a Bearer token from the Authorization header.
 * Returns the auth context if valid, or null if missing / expired / unknown.
 */
export async function readMobileAuth(req: NextRequest): Promise<MobileAuthContext | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { sessionToken: token },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expires < new Date()) return null;
  if (!session.user) return null;

  return {
    userId: session.user.id,
    tenantId: session.user.tenantId,
    realm: session.user.realm,
  };
}

export async function revokeMobileSession(token: string): Promise<void> {
  try {
    await prisma.session.delete({ where: { sessionToken: token } });
  } catch {
    // already revoked / not found — idempotent
  }
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Id",
  "Access-Control-Max-Age": "600",
};
