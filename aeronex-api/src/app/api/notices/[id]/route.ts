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
  const notice = await prisma.notice.findUnique({ where: { id } });
  if (!notice) return json404("Notice not found");
  if (notice.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  return json(notice);
}
