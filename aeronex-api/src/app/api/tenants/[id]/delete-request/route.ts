/**
 * POST /api/tenants/[id]/delete-request
 * ─────────────────────────────────────
 * Step 1 of the two-step tenant deletion flow.
 *
 * An InfraOS operator (INFRAOS_WRITE) submits a free-text reason for why
 * they want to delete this tenant. We:
 *   1. Validate the operator and tenant exist.
 *   2. Generate a 24-byte URL-safe random token.
 *   3. Store sha256(token) in TenantDeleteToken with TTL = 30 minutes.
 *   4. Email the signed confirm link to PLATFORM_SUPERADMIN_EMAIL.
 *   5. Audit the request (CRIT — destructive intent).
 *
 * The tenant is NOT deleted by this endpoint. Only super-admin clicking the
 * confirm link and authenticating triggers the actual deletion.
 *
 * Failure semantics:
 *   - If the email send fails, we still return 200 and audit the suppression
 *     so the operator can request again. The token row is created either way.
 *   - We deliberately surface mail-config failures (INFRAOS_PORTAL_URL etc.)
 *     to the operator response — unlike password-reset where we hide them
 *     for anti-enumeration reasons. Operators NEED to know if the flow is broken.
 */
import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { sendDeleteConfirmation } from "@/lib/emails/tenant-delete-confirmation";
import { z } from "zod";
import crypto from "node:crypto";

const TOKEN_TTL_MINUTES = 30;

const Body = z.object({
  reason: z.string().min(8, "Reason must be at least 8 characters").max(500),
});

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason } = parsed.data;

  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");

  // Invalidate any prior pending tokens for this tenant — last request wins.
  // We cancel rather than delete so the audit history of attempted deletions
  // remains intact.
  await prisma.tenantDeleteToken.updateMany({
    where: {
      tenantId: id,
      consumedAt: null,
      cancelledAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { cancelledAt: new Date() },
  });

  const rawToken = crypto.randomBytes(24).toString("base64url"); // ~192 bits
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);

  // Resolve the operator's email/name for the email body. Don't fail if it's
  // missing — fall back to userId.
  const operator = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { email: true, name: true },
  });
  const operatorLabel = operator
    ? `${operator.name} <${operator.email}>`
    : `Operator ${ctx.userId}`;

  await prisma.tenantDeleteToken.create({
    data: {
      tenantId: id,
      tokenHash,
      requestedByUserId: ctx.userId,
      requestedByLabel: operatorLabel,
      reason,
      expiresAt,
    },
  });

  // Audit BEFORE sending email — we want the request recorded even if the
  // mailer crashes.
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant deletion REQUESTED: ${tenant.id} (${tenant.name})`,
    targetType: "TENANT", targetId: tenant.id, tenantId: tenant.id,
    severity: "CRIT",
    payload: { reason, expiresAt: expiresAt.toISOString() },
  });

  const result = await sendDeleteConfirmation({
    tenant: {
      id: tenant.id,
      name: tenant.name,
      legalEntity: tenant.legalEntity,
      region: tenant.region,
      environment: tenant.environment,
      lifecycle: tenant.lifecycle,
      primaryDomain: tenant.primaryDomain,
    },
    requestedBy: { userId: ctx.userId, label: operatorLabel },
    reason,
    rawToken,
    expiresAt,
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: result.sent
      ? `Delete-confirmation email sent to ${result.to}`
      : `Delete-confirmation email FAILED: ${result.reason}`,
    targetType: "TENANT", targetId: tenant.id, tenantId: tenant.id,
    severity: result.sent ? "WARN" : "CRIT",
    payload: result,
  }).catch(() => {});

  return json({
    ok: result.sent,
    tenantId: tenant.id,
    expiresAt: expiresAt.toISOString(),
    deliveredTo: result.sent ? result.to : null,
    error: result.sent ? null : result.reason,
  });
}
