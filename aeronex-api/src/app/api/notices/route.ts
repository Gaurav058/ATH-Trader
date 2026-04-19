import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, "TRADER"],
  });
  if (!isCtx(ctx)) return ctx;

  const where = ctx.realm === "INFRAOS" && !ctx.tenantId
    ? {}
    : ctx.tenantId
      ? { tenantId: ctx.tenantId }
      : {};
  const notices = await prisma.notice.findMany({
    where, orderBy: { publishedAt: "desc" }, take: 100,
    include: { tenant: { select: { id: true, name: true } } },
  });
  return json(notices);
}

const NewNotice = z.object({
  severity: z.enum(["INFO", "WARN", "CRIT"]).default("INFO"),
  title: z.string().min(1),
  body: z.string().min(1),
  tenantId: z.string().optional(), // INFRAOS can target any tenant
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewNotice.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { tenantId: bodyTenantId, ...rest } = parsed.data;
  const effectiveTenantId = ctx.realm === "BROKER"
    ? ctx.tenantId
    : (bodyTenantId ?? ctx.tenantId);
  if (!effectiveTenantId) return json400("tenantId required for platform-wide notices");

  const notice = await prisma.notice.create({
    data: { tenantId: effectiveTenantId, ...rest },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Notice published: ${notice.title}`,
    targetType: "NOTICE", targetId: notice.id, tenantId: effectiveTenantId,
    severity: parsed.data.severity === "CRIT" ? "CRIT" : parsed.data.severity === "WARN" ? "WARN" : "INFO",
  });
  return json(notice, { status: 201 });
}
