import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const url = new URL(req.url);
  const lifecycle = url.searchParams.get("lifecycle") ?? undefined;
  const q = url.searchParams.get("q") ?? "";
  const envHeader = req.headers.get("x-environment");
  const envFilter = envHeader && ["PROD", "STAGE", "DEV"].includes(envHeader) ? envHeader : undefined;
  const where = {
    ...(lifecycle ? { lifecycle: lifecycle as never } : {}),
    ...(envFilter ? { environment: envFilter as never } : {}),
    ...(q
      ? { OR: [
          { id: { contains: q, mode: "insensitive" as const } },
          { name: { contains: q, mode: "insensitive" as const } },
          { primaryDomain: { contains: q, mode: "insensitive" as const } },
        ] }
      : {}),
  };
  const tenants = await prisma.tenant.findMany({ where, orderBy: { lastActivity: "desc" } });
  return json(tenants);
}

const CreateTenant = z.object({
  id: z.string().regex(/^BRK-\d{4,}$/),
  name: z.string().min(2),
  legalEntity: z.string().min(2),
  region: z.string(),
  primaryDomain: z.string().optional(),
  plan: z.enum(["STANDARD","PRO","ENTERPRISE","CUSTOM"]).default("STANDARD"),
  billingCycle: z.enum(["MONTHLY","QUARTERLY","ANNUAL"]).default("MONTHLY"),
  environment: z.enum(["PROD","STAGE","DEV"]).default("STAGE"),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const parsed = CreateTenant.safeParse(body);
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const tenant = await prisma.tenant.create({
    data: { ...parsed.data, lifecycle: "ONBOARDING", launch: "PLANNED" },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant created: ${tenant.id}`, targetType: "TENANT", targetId: tenant.id,
    tenantId: tenant.id, severity: "INFO",
  });
  return json(tenant, { status: 201 });
}