import { authorize, json, json400, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * GET /api/agreement
 *
 * Returns the trader-agreement state for the signed-in user:
 *   - currentVersion:  Tenant.traderAgreementVersion (null if not configured)
 *   - acceptedVersion: User.acceptedTraderAgreementVersion (null if never accepted)
 *   - mustReAccept:    true iff currentVersion != null AND
 *                      (acceptedVersion == null OR acceptedVersion < currentVersion)
 *   - history:         last 10 immutable acceptance receipts (Patch 11)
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

  // Patch 11 — return the user's own acceptance history so the client
  // page can show "you accepted v3 on 2026-04-12 from 203.0.113.42".
  //
  // NOTE: prisma cast to `any` here is the documented Phase-2B bridge —
  // once `prisma generate` runs against the new schema (post-deploy), the
  // generated client gains a strongly-typed `traderAgreementAcceptance`
  // delegate and this cast can be removed.
  const history = await (prisma as any).traderAgreementAcceptance.findMany({
    where: { userId: ctx.userId },
    orderBy: { acceptedAt: "desc" },
    take: 10,
    select: {
      id: true,
      version: true,
      acceptedAt: true,
      ip: true,
      userAgent: true,
    },
  });

  return json({
    tenantId: user?.tenant?.id ?? ctx.tenantId ?? null,
    currentVersion,
    acceptedVersion,
    mustReAccept,
    history,
  });
}

/**
 * POST /api/agreement
 *
 * Body: { version: number, agreementHash?: string }
 *   - version must match the tenant's currentVersion exactly
 *   - agreementHash is optional SHA-256 of the agreement text the user
 *     was shown at acceptance time. Lets compliance prove exact wording.
 *
 * Persists:
 *   1. User.acceptedTraderAgreementVersion = version   (current-state)
 *   2. A new TraderAgreementAcceptance row              (Patch 11 — immutable receipt)
 *
 * Both writes happen in a single transaction so we never have a stale
 * User.acceptedTraderAgreementVersion without a matching receipt row.
 * Re-accepting the same version is idempotent via @@unique([userId, version])
 * — the second POST returns the existing row instead of erroring.
 */
const AcceptBody = z.object({
  version: z.number().int().positive(),
  agreementHash: z.string().min(8).max(128).optional(),
});

function clientInfo(req: Request): { ip: string | null; ua: string | null } {
  const h = req.headers;
  const fwd = h.get("x-forwarded-for");
  const ip = (fwd?.split(",")[0]?.trim()) || h.get("x-real-ip") || null;
  const ua = h.get("user-agent") || null;
  return { ip, ua };
}

export async function POST(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const parsed = AcceptBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { version, agreementHash } = parsed.data;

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
  const tenantId = user.tenant?.id ?? null;
  if (!tenantId) {
    return json400("User is not bound to a tenant — cannot record acceptance");
  }

  const { ip, ua } = clientInfo(req);

  // Use upsert keyed on (userId, version) so re-clicking accept is idempotent.
  // Idempotency matters because a flaky network can cause double-submit,
  // and we never want to fabricate a second "fresh" acceptance receipt.
  //
  // Prisma cast: see GET handler comment above. Cast is the Phase-2B
  // bridge until `prisma generate` runs against the new schema.
  const pAny = prisma as any;
  const [, acceptance] = await prisma.$transaction([
    prisma.user.update({
      where: { id: ctx.userId },
      data: { acceptedTraderAgreementVersion: version },
    }),
    pAny.traderAgreementAcceptance.upsert({
      where: { userId_version: { userId: ctx.userId, version } },
      create: {
        userId: ctx.userId,
        tenantId,
        version,
        ip,
        userAgent: ua,
        agreementHash: agreementHash ?? null,
      },
      // On second-submit, do NOT overwrite the original IP/UA/timestamp —
      // the first acceptance is the legally-meaningful one.
      update: {},
    }),
  ]);

  await audit({
    action: "TRADER_AGREEMENT_ACCEPTED",
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    targetType: "User",
    targetId: ctx.userId,
    tenantId,
    severity: "INFO",
    payload: {
      version,
      acceptanceId: acceptance.id,
      ip,
      agreementHash: agreementHash ?? null,
    },
  });

  return json({
    ok: true,
    acceptedVersion: version,
    acceptance: {
      id: acceptance.id,
      acceptedAt: acceptance.acceptedAt,
      version: acceptance.version,
      ip: acceptance.ip,
    },
  });
}
