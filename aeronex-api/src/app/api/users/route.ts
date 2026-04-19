import { authorize, json, BROKER_READ, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const where = ctx.realm === "BROKER" && ctx.tenantId ? { tenantId: ctx.tenantId } : {};
  const users = await prisma.user.findMany({
    where,
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, twoFactorEnabled: true, lastLoginAt: true, createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return json(users);
}
