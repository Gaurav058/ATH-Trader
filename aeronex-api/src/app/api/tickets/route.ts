import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, BROKER_ADMIN, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

// ─── IMPORTANT ───────────────────────────────────────────────
// New columns were added to SupportTicket in schema.prisma:
//   subject, description, requestPayload, responsePayload,
//   submittedBy, submitterEmail, clientId, resolvedBy, resolvedAt, denyReason
//
// To activate them, run once on your machine:
//   cd aeronex-api && npx prisma db push && npx prisma generate
//
// Until that migration runs, the code below falls back to
// storing extended data inside the existing `severity` field as JSON.
// ──────────────────────────────────────────────────────────────

/** Returns true once the new columns exist in the DB */
let _columnsReady: boolean | null = null;
async function hasNewColumns(): Promise<boolean> {
  if (_columnsReady !== null) return _columnsReady;
  try {
    // Attempt a tiny query that references one of the new columns
    await prisma.$queryRawUnsafe(`SELECT "subject" FROM "SupportTicket" LIMIT 0`);
    _columnsReady = true;
  } catch {
    _columnsReady = false;
  }
  return _columnsReady;
}

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;

  const ready = await hasNewColumns();

  const where: Record<string, unknown> = {};
  if (ctx.realm === "CLIENT") {
    where.tenantId = ctx.tenantId;
    // Use submittedBy if columns exist, but also include tickets
    // submitted by this user's email (demo-mode fallback)
    if (ready) {
      // Show tickets created by this userId OR matching their email
      where.OR = [
        { submittedBy: ctx.userId },
        ...(ctx.email ? [{ submitterEmail: ctx.email }] : []),
      ];
    }
  } else if (ctx.realm === "BROKER") {
    where.tenantId = ctx.tenantId;
  }

  const tickets = await prisma.supportTicket.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { tenant: { select: { id: true, name: true } } },
  });

  // Enrich tickets when using fallback mode (extended data encoded in severity)
  const enriched = tickets.map((t) => {
    const ticket = { ...t } as Record<string, unknown>;
    if (!ready) {
      try {
        const parsed = JSON.parse(t.severity);
        if (parsed?.ext) {
          ticket.subject = parsed.ext.subject ?? "";
          ticket.description = parsed.ext.description ?? "";
          ticket.requestPayload = parsed.ext.requestPayload ?? null;
          ticket.submitterEmail = parsed.ext.submitterEmail ?? null;
          ticket.clientId = parsed.ext.clientId ?? null;
          ticket.severity = parsed.sev ?? "MED";
        }
      } catch { /* not JSON — old ticket, leave as-is */ }
    }
    // Also enrich the logical status from assignee field (fallback for APPROVED/DENIED)
    if (t.status === "RESOLVED" && t.assignee) {
      if (t.assignee.startsWith("[APPROVED]")) ticket.status = "APPROVED";
      if (t.assignee.startsWith("[DENIED]")) ticket.status = "DENIED";
    }
    return ticket;
  });

  return json(enriched);
}

const NewTicket = z.object({
  category: z.string().min(1),
  module: z.string().min(1),
  subject: z.string().max(200).optional(),
  description: z.string().max(2000).optional(),
  priority: z.enum(["P1", "P2", "P3", "P4"]).default("P3"),
  severity: z.string().default("MED"),
  requestPayload: z.record(z.unknown()).optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewTicket.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const ready = await hasNewColumns();

  // For CLIENT realm, resolve their clientId
  let clientId: string | null = null;
  let submitterEmail = ctx.email;
  if (ctx.realm === "CLIENT" && ctx.tenantId) {
    // Try DB user first
    const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
    const emailToSearch = user?.email ?? ctx.email;
    if (emailToSearch) submitterEmail = emailToSearch;

    // Find client by email within the tenant
    const client = await prisma.client.findFirst({
      where: { tenantId: ctx.tenantId, email: emailToSearch },
    });
    if (client) {
      clientId = client.id;
    } else {
      // Last resort: pick the first active client in the tenant (demo-mode safety net)
      const fallbackClient = await prisma.client.findFirst({
        where: { tenantId: ctx.tenantId, status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
      });
      if (fallbackClient) clientId = fallbackClient.id;
    }
  }

  // Build the data payload based on which columns are available
  const baseData: Record<string, unknown> = {
    tenantId: ctx.tenantId!,
    category: parsed.data.category,
    module: parsed.data.module,
    priority: parsed.data.priority,
    severity: parsed.data.severity,
  };

  if (ready) {
    // New columns exist — use them
    baseData.subject = parsed.data.subject ?? "";
    baseData.description = parsed.data.description ?? "";
    baseData.requestPayload = parsed.data.requestPayload ?? undefined;
    baseData.submittedBy = ctx.userId;
    baseData.submitterEmail = submitterEmail;
    baseData.clientId = clientId;
  } else {
    // Fallback: encode extended data in the module field as a hint
    // and pack the JSON into severity (which is a plain String)
    const extended = {
      subject: parsed.data.subject ?? "",
      description: parsed.data.description ?? "",
      requestPayload: parsed.data.requestPayload,
      submittedBy: ctx.userId,
      submitterEmail,
      clientId,
    };
    baseData.module = `${parsed.data.module} [${parsed.data.subject ?? parsed.data.category}]`;
    // Store serialized extended data — will be queryable once migration runs
    baseData.severity = JSON.stringify({ sev: parsed.data.severity, ext: extended });
  }

  const ticket = await (prisma.supportTicket.create as any)({ data: baseData });

  await audit({
    actorUserId: ctx.userId, actorLabel: submitterEmail ?? ctx.realm, role: ctx.role,
    action: `Ticket created: ${parsed.data.category} · ${parsed.data.subject || parsed.data.module} · ${parsed.data.priority}`,
    targetType: "TICKET", targetId: ticket.id, tenantId: ctx.tenantId!,
  });

  // If we used the fallback, enrich the response so the UI still sees the right shape
  if (!ready) {
    (ticket as any).subject = parsed.data.subject ?? "";
    (ticket as any).description = parsed.data.description ?? "";
    (ticket as any).requestPayload = parsed.data.requestPayload ?? null;
    (ticket as any).submitterEmail = submitterEmail;
    (ticket as any).clientId = clientId;
  }

  return json(ticket, { status: 201 });
}
