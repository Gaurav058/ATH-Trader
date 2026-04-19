import { authorize, isCtx, json, INFRAOS_READ } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import type { LoginOutcome, Realm } from "@prisma/client";

/**
 * GET /api/login-events?outcome=&realm=&email=&limit=
 * Platform-wide login audit view — INFRAOS SECURITY role + admins.
 * Filters: outcome (SUCCESS / BAD_PASSWORD / TOTP_FAILED / …), realm, email substring.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ, requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const outcome = url.searchParams.get("outcome") as LoginOutcome | null;
  const realm = url.searchParams.get("realm") as Realm | null;
  const emailFrag = url.searchParams.get("email");
  const limitRaw = Number(url.searchParams.get("limit") ?? "100");
  const limit = Math.min(500, Math.max(1, isFinite(limitRaw) ? limitRaw : 100));

  const rows = await prisma.loginEvent.findMany({
    where: {
      ...(outcome ? { outcome } : {}),
      ...(realm ? { realm } : {}),
      ...(emailFrag ? { email: { contains: emailFrag.toLowerCase() } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true, email: true, realm: true, outcome: true,
      ip: true, userAgent: true, geoHint: true, createdAt: true, userId: true,
    },
  });
  return json(rows);
}
