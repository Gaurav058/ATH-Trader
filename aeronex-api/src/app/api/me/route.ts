import { authorize, json, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  // Try DB lookup first; fall back to auth-context for demo/synthetic users
  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    include: { tenant: true },
  });

  if (!user) {
    // Demo-mode synthetic user: return context-derived profile
    return json({
      id: ctx.userId, email: ctx.email, name: ctx.email.split("@")[0],
      realm: ctx.realm, role: ctx.role,
      mustChangePassword: false,
      tenantId: ctx.tenantId, tenant: null,
    });
  }

  return json({
    id: user.id, email: user.email, name: user.name,
    realm: user.realm, role: user.role,
    mustChangePassword: user.mustChangePassword,
    tenantId: user.tenantId, tenant: user.tenant
      ? { id: user.tenant.id, name: user.tenant.name, environment: user.tenant.environment, lifecycle: user.tenant.lifecycle }
      : null,
  });
}
