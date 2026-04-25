import { authorize, json, json400, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * GET /api/agreement/status
 *
 * Returns the trader-agreement state for the signed-in user:
 *   - currentVersion:  Tenant.traderAgreementVersion (null if not configured)
 *   - acceptedVersion: User.acceptedTraderAgreementVersion (null if never accepted)
 *   - mustReAccept:    true iff currentVersion != null AND
 *                      (acceptedVersion == null OR acceptedVersion < currentVersion)
 *
 * Honest empty (mustReAccept=false) when the tenant has no version configured
 * — gating is opt-in per-broker.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: {
      acceptedTraderAgreementVersion: true,
      tenant: { select: { id: true, traderAgreementVersion: true } },
    },
  });

  const currentVersion = user?.tenant?.traderAgreementVersion ?? null;
  const acceptedVersion = user?.acceptedTraderAgreementVersion ?? null;
  const mustReAccept =
    currentVersion !== null &&
    (acceptedVersion === null || acceptedVersion < currentVersion);

  return json({
    tenantId: user?.tenant?.id ?? ctx.tenantId ?? null,
    currentVersion,
    acceptedVersion,
    mustReAccept,
  });
}

/**
 * POST /api/agreement/accept
 *
 * Body: { version: number }   (must match the tenant's currentVersion exactly)
 * Persists User.acceptedTraderAgreementVersion = version. Audited.
 */
const AcceptBody = z.object({
  version: z.number().int().positive(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const parsed = AcceptBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { version } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, tenant: { select: { id: true, traderAgreementVersion: true } } },
  });
  if (!user) return json400("User not found");

  const currentVersion = user.tenant?.traderAgreementVersion ?? null;
  if (currentVersion === null) {
    return json400("Tenant has no trader agreement configured");
  }
  if (version !== currentVersion) {
    return json400(`Version mismatch (expected ${currentVersion}, got ${version})`);
  }

  await prisma.user.update({
    where: { id: ctx.userId },
    data: { acceptedTraderAgreementVersion: version },
  });

  await audit({
    action: "TRADER_AGREEMENT_ACCEPTED",
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    targetType: "User",
    targetId: ctx.userId,
    tenantId: user.tenant?.id ?? null,
    severity: "INFO",
    payload: { version },
  });

  return json({ ok: true, acceptedVersion: version });
}
