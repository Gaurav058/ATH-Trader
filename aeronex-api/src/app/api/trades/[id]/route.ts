import { authorize, json, json400, json403, json404, BROKER_READ, CLIENT_TRADER, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(_req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(_req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const trade = await prisma.trade.findUnique({
    where: { id },
    include: {
      account: { include: { client: { select: { id: true, code: true, name: true, email: true } } } },
    },
  });
  if (!trade) return json404("Trade not found");
  if (trade.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (ctx.realm === "CLIENT") {
    if (trade.account.client?.email !== ctx.email) return json403("Not your trade");
  }
  return json(trade);
}

const PatchTrade = z.object({
  sl: z.number().nullable().optional(),
  tp: z.number().nullable().optional(),
  status: z.enum(["CANCELED"]).optional(),
});

async function loadAndGuard(id: string, tenantId: string | null, realm: string, email: string) {
  const trade = await prisma.trade.findUnique({
    where: { id },
    include: { account: { include: { client: { select: { email: true } } } } },
  });
  if (!trade) return { trade: null as never, err: json404("Trade not found") };
  if (trade.tenantId !== tenantId) return { trade: null as never, err: json403("Out of tenant scope") };
  if (realm === "CLIENT") {
    if (trade.account.client?.email !== email) return { trade: null as never, err: json403("Not your trade") };
  }
  return { trade, err: null as never };
}

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = PatchTrade.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { trade, err } = await loadAndGuard(id, ctx.tenantId, ctx.realm, ctx.email);
  if (err) return err;

  // Pending-order cancel path
  if (parsed.data.status === "CANCELED") {
    if (trade.status !== "PENDING") return json400("Only pending orders can be canceled");
    const canceled = await prisma.trade.update({
      where: { id },
      data: { status: "CANCELED", closedAt: new Date() },
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: "Pending order canceled",
      targetType: "TRADE", targetId: id, tenantId: ctx.tenantId!,
    });
    return json(canceled);
  }

  if (trade.status !== "OPEN") return json400("Trade not open");

  const next = await prisma.trade.update({
    where: { id },
    data: { sl: parsed.data.sl ?? null, tp: parsed.data.tp ?? null },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Trade SL/TP modified: sl=${parsed.data.sl ?? "—"} tp=${parsed.data.tp ?? "—"}`,
    targetType: "TRADE", targetId: id, tenantId: ctx.tenantId!,
  });
  return json(next);
}
