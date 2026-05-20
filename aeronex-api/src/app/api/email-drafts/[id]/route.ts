/**
 * GET   /api/email-drafts/:id           — fetch a single draft (preview + copy body).
 * PATCH /api/email-drafts/:id           — flip status to SENT | ARCHIVED | back to PENDING.
 *
 * Body for PATCH:
 *   { action: "send" | "archive" | "reopen", note?: string }
 *
 * Semantics:
 *   - send    → status=SENT,     sentAt=now, sentBy=actor.
 *   - archive → status=ARCHIVED.  We don't persist a separate "archivedAt" column;
 *               the audit log captures the operator + timestamp.
 *   - reopen  → status=PENDING; clears sentAt/sentBy so the row is back in queue.
 *
 * Every status change is audited (INFO severity). `note` is optional operator
 * justification and is captured in the audit payload only — the EmailDraft
 * row itself has no operator-note column.
 */
import {
  authorize, json, json400, json404,
  INFRAOS_READ, INFRAOS_WRITE, isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const draft = await prisma.emailDraft.findUnique({ where: { id } });
  if (!draft) return json404("Draft not found");
  return json(draft);
}

const PatchBody = z.object({
  action: z.enum(["send", "archive", "reopen"]),
  note:   z.string().max(500).optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { action, note } = parsed.data;

  const prev = await prisma.emailDraft.findUnique({ where: { id } });
  if (!prev) return json404("Draft not found");

  const now = new Date();
  let data: Record<string, unknown>;
  let actionLabel: string;

  switch (action) {
    case "send":
      if (prev.status === "SENT") return json400("Draft already marked as sent");
      data = { status: "SENT", sentAt: now, sentBy: ctx.userId };
      actionLabel = "Email draft marked SENT";
      break;
    case "archive":
      if (prev.status === "ARCHIVED") return json400("Draft already archived");
      data = { status: "ARCHIVED" };
      actionLabel = "Email draft archived";
      break;
    case "reopen":
      if (prev.status === "PENDING") return json400("Draft is already pending");
      data = { status: "PENDING", sentAt: null, sentBy: null };
      actionLabel = "Email draft reopened to PENDING";
      break;
  }

  const updated = await prisma.emailDraft.update({ where: { id }, data });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `${actionLabel} — ${prev.kind} → ${prev.toEmail}`,
    targetType: "EMAIL_DRAFT",
    targetId: id,
    tenantId: prev.tenantId ?? undefined,
    severity: "INFO",
    payload: {
      kind: prev.kind,
      prevStatus: prev.status,
      nextStatus: updated.status,
      toEmail: prev.toEmail,
      note: note ?? null,
    },
  }).catch(() => {});

  return json(updated);
}
