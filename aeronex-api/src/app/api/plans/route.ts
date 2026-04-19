import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/** GET /api/plans — list all subscription plans. */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_READ,
  });
  if (!isCtx(ctx)) return ctx;

  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: { sortOrder: "asc" },
  });

  // If no plans exist yet, seed defaults from the previously hardcoded values
  if (plans.length === 0) {
    const defaults = [
      { code: "STANDARD",   name: "Standard",   monthlyPrice: 5200,  sortOrder: 1 },
      { code: "PRO",        name: "Professional", monthlyPrice: 9750,  sortOrder: 2 },
      { code: "ENTERPRISE", name: "Enterprise",  monthlyPrice: 38500, sortOrder: 3 },
      { code: "CUSTOM",     name: "Custom",      monthlyPrice: 15000, sortOrder: 4 },
    ];
    const seeded = await prisma.$transaction(
      defaults.map(d => prisma.subscriptionPlan.create({ data: d }))
    );
    return json(seeded);
  }

  return json(plans);
}

/** POST /api/plans — create a new subscription plan. */
const NewPlan = z.object({
  code:         z.string().min(1).max(50),
  name:         z.string().min(1).max(100),
  monthlyPrice: z.number().positive(),
  features:     z.record(z.unknown()).optional(),
  sortOrder:    z.number().int().default(0),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_WRITE,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = NewPlan.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.subscriptionPlan.findUnique({ where: { code: parsed.data.code } });
  if (existing) return json400(`Plan with code '${parsed.data.code}' already exists`);

  const plan = await prisma.subscriptionPlan.create({
    data: {
      ...parsed.data,
      features: parsed.data.features ? JSON.parse(JSON.stringify(parsed.data.features)) : undefined,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `Subscription plan created: ${plan.name} ($${plan.monthlyPrice}/mo)`,
    targetType: "SUBSCRIPTION_PLAN",
    targetId: plan.id,
    severity: "INFO",
  });

  return json(plan, { status: 201 });
}
