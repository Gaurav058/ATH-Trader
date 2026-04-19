import { authorize, json, json400, json403, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_ADMIN, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

// ─── Column readiness check ─────────────────────────────────
// Detects if `prisma db push` has been run to add new columns.
// Falls back gracefully if they don't exist yet.
let _columnsReady: boolean | null = null;
async function hasNewColumns(): Promise<boolean> {
  if (_columnsReady !== null) return _columnsReady;
  try {
    await prisma.$queryRawUnsafe(`SELECT "subject" FROM "SupportTicket" LIMIT 0`);
    _columnsReady = true;
  } catch {
    _columnsReady = false;
  }
  return _columnsReady;
}

// Check if the TicketStatus enum has been updated with APPROVED/DENIED
let _enumReady: boolean | null = null;
async function hasNewEnumValues(): Promise<boolean> {
  if (_enumReady !== null) return _enumReady;
  try {
    await prisma.$queryRawUnsafe(`SELECT 'APPROVED'::"TicketStatus"`);
    _enumReady = true;
  } catch {
    _enumReady = false;
  }
  return _enumReady;
}

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;
  const ticket = await prisma.supportTicket.findUnique({ where: { id } });
  if (!ticket) return json404("Ticket not found");
  if (ctx.realm === "BROKER" && ticket.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  return json(ticket);
}

const PatchTicket = z.object({
  status: z.enum(["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING", "RESOLVED", "APPROVED", "DENIED"]).optional(),
  assignee: z.string().nullable().optional(),
  priority: z.enum(["P1", "P2", "P3", "P4"]).optional(),
  sla: z.enum(["ON_TRACK", "DUE_SOON", "BREACHED"]).optional(),
  denyReason: z.string().optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = PatchTicket.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const prev = await prisma.supportTicket.findUnique({ where: { id } });
  if (!prev) return json404("Ticket not found");
  if (ctx.realm === "BROKER" && prev.tenantId !== ctx.tenantId) return json403("Out of tenant scope");

  const ready = await hasNewColumns();
  const enumReady = await hasNewEnumValues();

  // Build update payload
  const updateData: Record<string, unknown> = {};

  // Map APPROVED/DENIED to RESOLVED if enum hasn't been updated yet
  const requestedStatus = parsed.data.status;
  if (requestedStatus) {
    if ((requestedStatus === "APPROVED" || requestedStatus === "DENIED") && !enumReady) {
      // Fallback: use RESOLVED and store the actual decision in assignee field
      updateData.status = "RESOLVED";
      updateData.assignee = `[${requestedStatus}] ${ctx.email}`;
    } else {
      updateData.status = requestedStatus;
    }
  }
  if (parsed.data.assignee !== undefined && !updateData.assignee) updateData.assignee = parsed.data.assignee;
  if (parsed.data.priority) updateData.priority = parsed.data.priority;
  if (parsed.data.sla) updateData.sla = parsed.data.sla;

  // New columns — only set if they exist
  if (ready) {
    if (requestedStatus === "APPROVED" || requestedStatus === "DENIED") {
      updateData.resolvedBy = ctx.userId;
      updateData.resolvedAt = new Date();
    }
    if (parsed.data.denyReason) updateData.denyReason = parsed.data.denyReason;
  }

  // ─── Auto-create account on ACCOUNT_OPEN approval ───
  let createdAccountId: string | null = null;
  if (requestedStatus === "APPROVED" && prev.category === "ACCOUNT_OPEN") {
    // Resolve clientId and requestPayload
    let clientId: string | null = null;
    let payload: Record<string, string> = {};

    if (ready) {
      const prevAny = prev as any;
      clientId = prevAny.clientId;
      payload = (prevAny.requestPayload as Record<string, string>) ?? {};
    } else {
      // Fallback: parse from severity field (where POST stores extended data)
      try {
        const ext = JSON.parse(prev.severity)?.ext;
        if (ext) {
          clientId = ext.clientId;
          payload = ext.requestPayload ?? {};
        }
      } catch { /* not JSON-encoded — old ticket */ }
    }

    // If clientId is still null (demo mode, or user had no client profile),
    // try to find a client by the submitter email within the tenant
    if (!clientId) {
      let submitterEmail: string | null = null;
      if (ready) {
        submitterEmail = (prev as any).submitterEmail;
      } else {
        try { submitterEmail = JSON.parse(prev.severity)?.ext?.submitterEmail; } catch {}
      }

      if (submitterEmail) {
        const client = await prisma.client.findFirst({
          where: { tenantId: prev.tenantId, email: submitterEmail },
        });
        if (client) clientId = client.id;
      }

      // Last resort: use the first active client in the tenant (demo safety net)
      if (!clientId) {
        const fallbackClient = await prisma.client.findFirst({
          where: { tenantId: prev.tenantId, status: "ACTIVE" },
          orderBy: { createdAt: "asc" },
        });
        if (fallbackClient) clientId = fallbackClient.id;
      }
    }

    if (clientId) {
      // Explicit tenant boundary check — never trust clientId without verifying tenant
      const client = await prisma.client.findUnique({ where: { id: clientId } });
      if (!client || client.tenantId !== prev.tenantId) {
        return json400("Client does not belong to this ticket's tenant. Account creation blocked.");
      }

      const existingAccounts = await prisma.account.count({ where: { clientId } });
      const maxAccounts = (client as Record<string, unknown>)?.maxAccounts as number ?? 3;

      if (existingAccounts >= maxAccounts) {
        return json400(`Maximum trading accounts limit (${maxAccounts}) reached for this client`);
      }

      const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
      const account = await prisma.account.create({
        data: {
          id: `ACC-${randomStr}`,
          tenantId: prev.tenantId,
          clientId,
          type: (payload.type as "LIVE" | "DEMO" | "IB" | "PAMM" | "MAM") ?? "LIVE",
          server: payload.server ?? "PROD-01",
          currency: payload.currency ?? "USD",
          leverage: payload.leverage ?? "1:100",
          status: "ACTIVE",
        },
      });

      createdAccountId = account.id;

      if (ready) {
        updateData.responsePayload = {
          accountId: account.id,
          type: account.type,
          currency: account.currency,
          leverage: account.leverage,
          server: account.server,
        };
      }

      await audit({
        actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
        action: "ACCOUNT_CREATE_VIA_TICKET", targetType: "Account", targetId: account.id,
        tenantId: prev.tenantId, severity: "INFO",
        payload: { ticketId: id, clientId, type: account.type },
      });
    } else {
      return json400("No clients found in this tenant. Create a client first before approving account requests.");
    }
  }

  const next = await (prisma.supportTicket.update as any)({ where: { id }, data: updateData });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: `Ticket ${requestedStatus === "APPROVED" ? "approved" : requestedStatus === "DENIED" ? "denied" : "patched"}: ${Object.keys(parsed.data).join(", ")}`,
    targetType: "TICKET", targetId: id, tenantId: prev.tenantId,
  });

  // Enrich response for the UI
  const response = { ...(next as any) };
  if (requestedStatus === "APPROVED" || requestedStatus === "DENIED") {
    response.status = requestedStatus; // show the logical status regardless of DB enum
  }
  if (createdAccountId) {
    response.responsePayload = { accountId: createdAccountId };
  }

  return json(response);
}
