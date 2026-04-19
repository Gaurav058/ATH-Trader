import { authorize, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ, CLIENT_TRADER, INFRAOS_WRITE, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const acct = await prisma.account.findUnique({
    where: { id },
    include: { client: { select: { id: true, code: true, name: true, email: true } } },
  });
  if (!acct) return json404("Account not found");
  if (acct.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (ctx.realm === "CLIENT") {
    const u = await prisma.user.findUnique({ where: { id: ctx.userId } });
    if (!u || acct.client?.email !== u.email) return json403("Not your account");
  }
  return json(acct);
}

const PatchAccount = z.object({
  status: z.enum(["ACTIVE", "READ_ONLY", "FROZEN", "CLOSED"]).optional(),
  leverage: z.string().regex(/^1:\d{1,4}$/).optional(),
  server: z.string().optional(),
  restriction: z.string().nullable().optional(),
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
  const parsed = PatchAccount.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason, ...patch } = parsed.data;

  const prev = await prisma.account.findUnique({ where: { id } });
  if (!prev) return json404("Account not found");
  if (prev.tenantId !== ctx.tenantId) return json403("Out of tenant scope");

  const next = await prisma.account.update({ where: { id }, data: patch });

  const sev = patch.status === "FROZEN" || patch.status === "CLOSED" ? "CRIT" : "INFO";
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Account patched: ${Object.keys(patch).join(", ")}${reason ? ` · reason: ${reason}` : ""}`,
    targetType: "ACCOUNT", targetId: id, tenantId: ctx.tenantId!,
    severity: sev, payload: { prev, next, reason },
  });
  return json(next);
}
