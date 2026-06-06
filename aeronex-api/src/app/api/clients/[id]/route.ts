import { authorize, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ, INFRAOS_WRITE, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const client = await prisma.client.findFirst({
    where: { OR: [{ id }, { code: id }] },
    include: { accounts: true },
  });
  if (!client) return json404("Client not found");
  if (client.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  return json(client);
}

const PatchClient = z.object({
  status: z.enum(["ACTIVE", "FROZEN", "CLOSED"]).optional(),
  risk: z.enum(["SAFE", "GUARDED", "ELEVATED", "HIGH_RISK", "CRITICAL"]).optional(),
  kyc: z.enum(["NONE", "BASIC", "FULL"]).optional(),
  maxAccounts: z.number().min(1).max(10).optional(),
  reason: z.string().optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = PatchClient.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason, ...patch } = parsed.data;

  const prev = await prisma.client.findFirst({ where: { OR: [{ id }, { code: id }] } });
  if (!prev) return json404("Client not found");
  if (prev.tenantId !== ctx.tenantId) return json403("Out of tenant scope");

  const next = await prisma.client.update({ where: { id: prev.id }, data: patch });

  const sev = patch.status === "FROZEN" || patch.status === "CLOSED" ? "CRIT" : "INFO";
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Client patched: ${Object.keys(patch).join(", ")}${reason ? ` · reason: ${reason}` : ""}`,
    targetType: "CLIENT", targetId: id, tenantId: ctx.tenantId!,
    severity: sev, payload: { prev, next, reason },
  });
  return json(next);
}
