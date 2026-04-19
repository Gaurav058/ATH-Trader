import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const incident = await prisma.incident.findUnique({ where: { id } });
  if (!incident) return json404("Incident not found");
  return json(incident);
}

const PatchIncident = z.object({
  status: z.enum(["INVESTIGATING", "IDENTIFIED", "MITIGATED", "RESOLVED"]).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const parsed = PatchIncident.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const incident = await prisma.incident.findUnique({ where: { id } });
  if (!incident) return json404("Incident not found");

  const updated = await prisma.incident.update({
    where: { id },
    data: {
      ...parsed.data,
      resolvedAt: parsed.data.status === "RESOLVED" ? new Date() : undefined,
    },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Incident ${id} updated: ${parsed.data.status}`,
    targetType: "INCIDENT", targetId: id,
    severity: parsed.data.status === "RESOLVED" ? "INFO" : "WARN",
  });

  return json(updated);
}
