import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? undefined;
  const incidents = await prisma.incident.findMany({
    where: status ? { status: status as never } : {},
    orderBy: { startedAt: "desc" },
    take: 200,
  });
  return json(incidents);
}
