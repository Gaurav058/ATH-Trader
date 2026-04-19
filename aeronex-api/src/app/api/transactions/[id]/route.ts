import { authorize, json, json403, json404, BROKER_READ, CLIENT_TRADER, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const tx = await prisma.transaction.findUnique({
    where: { id },
    include: { account: { include: { client: { select: { id: true, code: true, name: true, email: true } } } } },
  });
  if (!tx) return json404("Transaction not found");
  if (tx.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (ctx.realm === "CLIENT") {
    const u = await prisma.user.findUnique({ where: { id: ctx.userId } });
    if (!u || tx.account.client?.email !== u.email) return json403("Not your transaction");
  }
  return json(tx);
}
