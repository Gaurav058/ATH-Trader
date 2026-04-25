import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

// Default configuration values seeded on first GET if table is empty
const DEFAULTS = [
  { tier: "GLOBAL", key: "risk.marginCallPct", value: "80" },
  { tier: "GLOBAL", key: "risk.stopOutPct", value: "40" },
  { tier: "GLOBAL", key: "money.maxDeposit", value: "100000" },
  { tier: "GLOBAL", key: "trading.maxLeverage", value: "500" },
  { tier: "GLOBAL", key: "notifications.emailQueue", value: "256" },
  { tier: "GLOBAL", key: "feature.WITHDRAWALS", value: "ENABLED" },
];

/**
 * GET /api/config/system?key=...&tenantId=...
 * Returns all system configs. Optional filters by key and tenantId.
 * Auto-seeds defaults on first GET if table is empty.
 * INFRAOS_READ authorized.
 * Returns array with effective resolution (higher tier wins).
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_READ,
  });
  if (!isCtx(ctx)) return ctx;

  // Parse query params
  const url = new URL(req.url);
  const keyFilter = url.searchParams.get("key");
  const tenantIdFilter = url.searchParams.get("tenantId");

  // Check if table is empty and seed defaults
  const count = await prisma.systemConfig.count();
  if (count === 0) {
    await prisma.systemConfig.createMany({
      data: DEFAULTS.map((d) => ({
        ...d,
        tenantId: null,
        region: null,
        environment: null,
        expiresAt: null,
        updatedById: null,
      })),
    });
  }

  // Build where clause
  const where: Record<string, unknown> = {};
  if (keyFilter) where.key = keyFilter;
  if (tenantIdFilter) where.tenantId = tenantIdFilter;

  const configs = await prisma.systemConfig.findMany({
    where,
    orderBy: [{ key: "asc" }, { tier: "asc" }],
  });

  // Compute effective values: for each unique key, find the highest-tier value
  interface ConfigEntry {
    id: string;
    tier: string;
    key: string;
    value: string;
    tenantId: string | null;
    region: string | null;
    environment: string | null;
    expiresAt: Date | null;
    updatedById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }

  interface GroupedByKey {
    [key: string]: ConfigEntry[];
  }

  const grouped = configs.reduce((acc: GroupedByKey, cfg: ConfigEntry) => {
    if (!acc[cfg.key]) acc[cfg.key] = [];
    acc[cfg.key].push(cfg);
    return acc;
  }, {});

  // Tier priority: higher number = higher priority
  const tierPriority: Record<string, number> = {
    GLOBAL: 1,
    REGION: 2,
    TENANT: 3,
    ENVIRONMENT: 4,
    EMERGENCY: 5,
  };

  const effective = Object.entries(grouped).map(([key, entries]) => {
    // Sort by tier priority (descending)
    const sorted = entries.sort((a, b) => {
      const aPrio = tierPriority[a.tier] || 0;
      const bPrio = tierPriority[b.tier] || 0;
      return bPrio - aPrio;
    });
    const winner = sorted[0];
    return {
      key,
      effectiveValue: winner.value,
      effectiveTier: winner.tier,
      allTiers: entries.map((e) => ({
        tier: e.tier,
        value: e.value,
        tenantId: e.tenantId,
        region: e.region,
        environment: e.environment,
        id: e.id,
      })),
    };
  });

  return json(effective);
}

/**
 * POST /api/config/system
 * Upsert a config entry (create or update).
 * Body: { tier, key, value, tenantId?, region?, environment?, expiresAt? }
 * INFRAOS_WRITE authorized.
 * Audit logged with before/after values.
 */
const SystemConfigUpsert = z.object({
  tier: z.enum(["GLOBAL", "REGION", "TENANT", "ENVIRONMENT", "EMERGENCY"]),
  key: z.string().min(1).max(100),
  value: z.string().min(1).max(10000),
  tenantId: z.string().optional().nullable(),
  region: z.string().optional().nullable(),
  environment: z.string().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(), // ISO timestamp
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_WRITE,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = SystemConfigUpsert.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { tier, key, value, tenantId, region, environment, expiresAt } = parsed.data;

  // Validate tenantId if provided
  if (tenantId) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) return json400(`Tenant ${tenantId} not found`);
  }

  // Find existing entry to capture before state
  // Use findFirst because nullable fields in composite unique keys
  // cannot be passed as null to findUnique/upsert in Prisma
  const compositeFilter = {
    tenantId: tenantId ?? null,
    tier,
    key,
    region: region ?? null,
    environment: environment ?? null,
  };

  const existing = await prisma.systemConfig.findFirst({
    where: compositeFilter,
  });

  let config;
  if (existing) {
    config = await prisma.systemConfig.update({
      where: { id: existing.id },
      data: {
        value,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        updatedById: ctx.userId,
        updatedAt: new Date(),
      },
    });
  } else {
    config = await prisma.systemConfig.create({
      data: {
        tier,
        key,
        value,
        tenantId: tenantId ?? null,
        region: region ?? null,
        environment: environment ?? null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        updatedById: ctx.userId,
      },
    });
  }

  // Audit the change
  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `SystemConfig ${existing ? "updated" : "created"}: ${tier}/${key}`,
    targetType: "SYSTEM_CONFIG",
    targetId: config.id,
    tenantId: tenantId || undefined,
    severity: tier === "EMERGENCY" ? "WARN" : "INFO",
    payload: {
      before: existing ? { value: existing.value, expiresAt: existing.expiresAt } : null,
      after: { value: config.value, expiresAt: config.expiresAt },
      tier,
      key,
    },
  });

  return json(config, { status: existing ? 200 : 201 });
}

/**
 * DELETE /api/config/system
 * Remove a config override by id.
 * Body: { id }
 * INFRAOS_WRITE authorized.
 * Audit logged.
 */
const SystemConfigDelete = z.object({
  id: z.string().min(1),
});

export async function DELETE(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_WRITE,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = SystemConfigDelete.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { id } = parsed.data;

  const existing = await prisma.systemConfig.findUnique({
    where: { id },
  });
  if (!existing) return json404("Config entry not found");

  await prisma.systemConfig.delete({
    where: { id },
  });

  // Audit the deletion
  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `SystemConfig deleted: ${existing.tier}/${existing.key}`,
    targetType: "SYSTEM_CONFIG",
    targetId: id,
    tenantId: existing.tenantId || undefined,
    severity: existing.tier === "EMERGENCY" ? "WARN" : "INFO",
    payload: {
      deleted: { tier: existing.tier, key: existing.key, value: existing.value },
    },
  });

  return json({ ok: true });
}
