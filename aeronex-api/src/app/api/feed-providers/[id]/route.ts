import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const provider = await prisma.feedProvider.findUnique({
    where: { id },
    include: {
      bindings: {
        include: { tenant: { select: { id: true, name: true, region: true } } },
        orderBy: { tenantId: "asc" },
      },
    },
  });
  if (!provider) return json404("Feed provider not found");
  return json(provider);
}

const PatchFeed = z.object({
  state: z.enum(["RUNNING", "DEGRADED", "DOWN", "FAILOVER_ACTIVE", "UNKNOWN"]).optional(),
  action: z.enum(["failover"]).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const parsed = PatchFeed.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const provider = await prisma.feedProvider.findUnique({ where: { id } });
  if (!provider) return json404("Feed provider not found");

  if (parsed.data.action === "failover") {
    // Find a standby/backup provider to activate
    const backup = await prisma.feedProvider.findFirst({
      where: { id: { not: id }, mode: { in: ["STANDBY", "BACKUP"] } },
    });
    if (backup) {
      await prisma.feedProvider.update({ where: { id: backup.id }, data: { state: "RUNNING" } });
    }
    await prisma.feedProvider.update({ where: { id }, data: { state: "FAILOVER_ACTIVE" } });

    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Feed failover triggered: ${id} → ${backup?.id ?? "none"}`,
      targetType: "FEED", targetId: id,
      severity: "CRIT",
    });

    return json({ ok: true, message: `Failover: ${provider.name} → ${backup?.name ?? "no backup available"}` });
  }

  if (parsed.data.state) {
    await prisma.feedProvider.update({ where: { id }, data: { state: parsed.data.state } });
  }

  return json({ ok: true });
}
