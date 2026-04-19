import { prisma } from "@/lib/prisma";
import type { AuditSeverity } from "@prisma/client";

export async function audit(params: {
  actorUserId?: string | null;
  actorLabel: string;
  role: string;
  action: string;
  targetType: string;
  targetId: string;
  tenantId?: string | null;
  severity?: AuditSeverity;
  payload?: unknown;
}) {
  // Validate actorUserId exists before inserting (demo-mode fake IDs would violate FK)
  let validUserId: string | null = params.actorUserId ?? null;
  if (validUserId) {
    const exists = await prisma.user.findUnique({ where: { id: validUserId }, select: { id: true } });
    if (!exists) validUserId = null;
  }

  await prisma.auditEntry.create({
    data: {
      actorUserId: validUserId,
      actorLabel: params.actorLabel,
      role: params.role,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      tenantId: params.tenantId ?? null,
      severity: params.severity ?? "INFO",
      payload: params.payload ? JSON.stringify(params.payload) : undefined,
    },
  });
}