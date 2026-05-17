/**
 * POST /api/tenants/[id]/delete-confirm
 * ─────────────────────────────────────
 * Step 2 of the two-step tenant deletion flow.
 *
 * The signed link in the super-admin's email opens the InfraOS
 * /confirm-delete/[token] page, which authenticates the super-admin and
 * then POSTs the raw token here.
 *
 * Verification chain (each step also closes the door for the next):
 *   1. Caller is authenticated INFRAOS_WRITE (auth-token in cookie, not the
 *      delete token alone — the delete token is one factor, not the only one).
 *   2. The raw delete-token hashes to a TenantDeleteToken row.
 *   3. That row matches the tenantId in the URL (cross-link protection).
 *   4. The row is not consumed, not cancelled, and not expired.
 *
 * Deletion sequence:
 *   a. Mark the token consumed BEFORE deleting — ensures single-use even if
 *      the cascade fails partway through and the transaction rolls back the
 *      data deletion: the token still appears consumed in the audit trail
 *      until the row itself is garbage-collected. (We use a transaction so
 *      a successful consumedAt write is rolled back on cascade error — but
 *      we'd see the failure in audit either way.)
 *   b. Set tenantId = null on all AuditEntry rows for this tenant (preserves
 *      the audit history with the tenant ref nulled).
 *   c. Delete all User rows with this tenantId (broker staff + clients).
 *   d. Delete the Tenant. Prisma cascades through the configured relations
 *      (TenantBranding, SmtpConfig, Account, Trade, Invoice, SupportTicket,
 *      Notice, bindings, ...).
 */
import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import crypto from "node:crypto";

const Body = z.object({
  token: z.string().min(20, "Invalid token"),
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

  const tokenHash = hashToken(parsed.data.token);

  const row = await prisma.tenantDeleteToken.findUnique({ where: { tokenHash } });
  if (!row) return json400("Invalid or expired confirmation link");
  if (row.tenantId !== id) return json400("Token does not match this tenant");
  if (row.consumedAt) return json400("This confirmation link has already been used");
  if (row.cancelledAt) return json400("This confirmation request was cancelled — a newer one may exist");
  if (row.expiresAt.getTime() < Date.now()) return json400("This confirmation link has expired");

  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) {
    // Tenant gone but token still alive — mark consumed so it can't be reused.
    await prisma.tenantDeleteToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    return json404("Tenant not found");
  }

  // ── Pre-delete summary for audit ────────────────────────────────────────
  const [userCount, clientCount, accountCount, tradeCount, invoiceCount] = await Promise.all([
    prisma.user.count({ where: { tenantId: id } }),
    prisma.client.count({ where: { tenantId: id } }),
    prisma.account.count({ where: { tenantId: id } }),
    prisma.trade.count({ where: { tenantId: id } }),
    prisma.invoice.count({ where: { tenantId: id } }),
  ]);

  const snapshot = {
    id: tenant.id,
    name: tenant.name,
    legalEntity: tenant.legalEntity,
    region: tenant.region,
    environment: tenant.environment,
    lifecycle: tenant.lifecycle,
    plan: tenant.plan,
    counts: { users: userCount, clients: clientCount, accounts: accountCount, trades: tradeCount, invoices: invoiceCount },
    deletedBy: ctx.userId,
    deletedAt: new Date().toISOString(),
    requestedBy: row.requestedByLabel,
    reason: row.reason,
  };

  // ── Execute the deletion in a single transaction ────────────────────────
  // Order matters: token first (so it can't be re-used if the rest succeeds),
  // then audit-null, then users, then tenant (which cascades the rest).
  try {
    await prisma.$transaction(async (tx) => {
      await tx.tenantDeleteToken.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      // Preserve audit history — null the tenant ref so the FK doesn't block delete.
      await tx.auditEntry.updateMany({
        where: { tenantId: id },
        data: { tenantId: null },
      });
      // Hard-delete users with this tenantId (broker staff + clients).
      // INFRAOS users have tenantId=null and are unaffected.
      await tx.user.deleteMany({ where: { tenantId: id } });
      // Cascade-deletes branding, smtp, accounts, trades, invoices, tickets,
      // notices, bindings, features, etc.
      await tx.tenant.delete({ where: { id } });
    });
  } catch (err) {
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Tenant deletion FAILED for ${id}: ${(err as Error).message?.slice(0, 200) || "unknown"}`,
      targetType: "TENANT", targetId: id,
      severity: "CRIT",
      payload: { error: (err as Error).message, snapshot },
    }).catch(() => {});
    return json400(`Deletion failed: ${(err as Error).message || "transaction error"}`);
  }

  // Audit the successful delete. tenantId is set to null because the tenant
  // no longer exists — we don't want a dangling FK on this audit row either.
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant DELETED: ${tenant.id} (${tenant.name})`,
    targetType: "TENANT", targetId: tenant.id,
    severity: "CRIT",
    payload: snapshot,
  });

  return json({ ok: true, tenantId: id, snapshot });
}
