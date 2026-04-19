import { authorize, json, json403, json404, BROKER_READ, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, twoFactorEnabled: true, lastLoginAt: true,
      clientAccountId: true, createdAt: true, updatedAt: true,
    },
  });
  if (!user) return json404("User not found");
  if (ctx.realm === "BROKER" && user.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  return json(user);
}
