import { authorize, json, json400, isCtx, BROKER_ADMIN, BROKER_READ } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_READ, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const groups = await prisma.accountGroup.findMany({
    where: { tenantId: ctx.tenantId! },
    include: { _count: { select: { accounts: true } } },
    orderBy: { name: "asc" },
  });
  return json(groups);
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const { name, description, policy, maxLeverage, restriction, allowedSymbols } = body as {
    name?: string; description?: string; policy?: string; maxLeverage?: string; restriction?: string;
    allowedSymbols?: unknown;
  };
  if (!name) return json400("name required");
  // G2 (Phase 2D) — normalise allowedSymbols to a clean string[] (trim,
  // uppercase, dedupe, drop blanks). An empty array means "all allowed".
  const normSymbols: string[] = Array.isArray(allowedSymbols)
    ? Array.from(new Set(
        allowedSymbols
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => s.length > 0),
      ))
    : [];
  const VALID_POLICIES = ["TRADE_ENABLED", "READ_ONLY", "TRADE_DISABLED", "MARGIN_ONLY"] as const;
  const resolvedPolicy = (typeof policy === "string" && VALID_POLICIES.includes(policy as typeof VALID_POLICIES[number]))
    ? (policy as typeof VALID_POLICIES[number])
    : "TRADE_ENABLED";
  const existing = await prisma.accountGroup.findFirst({ where: { tenantId: ctx.tenantId!, name } });
  if (existing) return json400(`Account group "${name}" already exists`);
  const g = await prisma.accountGroup.create({
    data: {
      tenantId: ctx.tenantId!,
      name,
      description: description ?? null,
      policy: resolvedPolicy,
      maxLeverage: typeof maxLeverage === "string" ? maxLeverage : null,
      restriction: typeof restriction === "string" ? restriction : null,
      allowedSymbols: normSymbols,
    },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "ACCOUNT_GROUP_CREATE", targetType: "AccountGroup", targetId: g.id,
    tenantId: ctx.tenantId!, severity: "INFO", payload: { name, policy: g.policy },
  });
  return json(g, { status: 201 });
}
