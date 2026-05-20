/**
 * GET /api/cron/audit-retention-purge — Patch 17 (M19)
 *
 * Daily cron entry-point. Strips the `payload` JSON column from
 * AuditEntry rows older than AUDIT_RETENTION_DAYS (default 730 = ~2y)
 * and stamps `purgedAt` with the cron run timestamp. The header
 * (actor/action/target/severity/at) is retained forever so a
 * regulator can still see that an event occurred, while bulky JSON
 * payloads (request bodies, diffs, etc.) drop out of cold storage.
 *
 * Idempotency: re-running the cron the same day is a no-op because
 * we filter `purgedAt: null`. The query is keyed on `(at < cutoff
 * AND purgedAt IS NULL)` so newly inserted rows are never touched.
 *
 * Auth model mirrors /api/cron/renewal-drafts:
 *   - Vercel cron supplies header `Authorization: Bearer <CRON_SECRET>`
 *   - OR a logged-in INFRAOS_READ operator can trigger it manually.
 */
import { authorize, json, json401, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const DEFAULT_RETENTION_DAYS = 730; // ~ 2 years

function isCronAuth(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!isCronAuth(req)) {
    const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
    if (!isCtx(ctx)) return json401("Cron auth required");
  }

  const retentionDays = Number(process.env.AUDIT_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS);
  const now = new Date();
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);

  // updateMany returns { count } — Prisma's atomic UPDATE so we never
  // load thousands of rows into the API process.
  // `purgedAt` was added in the Phase-2C migration; Prisma types are stale
  // in this sandbox (binaries.prisma.sh is blocked, so `prisma generate`
  // can't run). Cast to bridge until the next generate.
  const result = await (prisma as any).auditEntry.updateMany({
    where: {
      at: { lt: cutoff },
      purgedAt: null,
    },
    data: {
      payload: undefined as any,
      purgedAt: now,
    },
  });

  // Prisma's updateMany cannot set payload to null in one go in some
  // 5.x versions; do a second pass that nulls the payload on rows
  // we just marked purged. Safe + idempotent.
  await prisma.$executeRawUnsafe(
    `UPDATE "AuditEntry" SET "payload" = NULL WHERE "purgedAt" IS NOT NULL AND "payload" IS NOT NULL`,
  );

  await audit({
    actorUserId: null,
    actorLabel: "CronJob",
    role: "PROVIDER_ADMIN",
    action: "AUDIT_RETENTION_PURGE",
    targetType: "AUDIT_ENTRY",
    targetId: "BULK",
    severity: "INFO",
    payload: {
      retentionDays,
      cutoff: cutoff.toISOString(),
      rowsPurged: result.count,
    },
  }).catch(() => {});

  return json({
    ran: now.toISOString(),
    retentionDays,
    cutoff: cutoff.toISOString(),
    rowsPurged: result.count,
  });
}
