/**
 * Launch-grade tenant bootstrap for the 5 licensed brokers (Path D).
 *
 * SAFE TO RUN IN PRODUCTION (Neon) — unlike prisma/seed.ts which embeds a
 * shared TOTP secret and default password, this script:
 *   • Touches ONLY tenant / feed-binding / lp-binding rows for the 5 brokers.
 *   • Never creates users, never sets passwords, never seeds TOTP secrets.
 *   • Refuses to run with the legacy seed insecure defaults set.
 *   • Is idempotent — upsert + explicit field allow-list.
 *
 * Usage:
 *   DATABASE_URL=... npx ts-node scripts/launch-grade-tenants-bootstrap.ts
 *   # add --dry-run to preview without writing
 *
 * Output is line-delimited JSON for easy capture into the deploy log.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DRY_RUN = process.argv.includes("--dry-run");
const APEX = process.env.AERONEX_APEX_DOMAIN ?? "aeronex.com";

// Sanity: if anyone has SEED_ALLOW_INSECURE_DEFAULTS in the env, fail loud.
if (process.env.SEED_ALLOW_INSECURE_DEFAULTS === "1") {
  console.error(
    JSON.stringify({
      level: "fatal",
      msg: "Refusing to bootstrap launch tenants while SEED_ALLOW_INSECURE_DEFAULTS=1 is set. " +
           "That flag belongs only to the dev seed.",
    }),
  );
  process.exit(2);
}

// Twelve Data is the only provider permitted in PROD per the Twelve-only law.
const TWELVE_PROVIDER_ID = process.env.TWELVE_FEED_PROVIDER_ID ?? "FP-TWELVE";

// Default LP per launch broker. Override at runtime if real LP IDs differ.
const DEFAULT_LP_ID = process.env.LAUNCH_DEFAULT_LP_ID ?? "LP-01";

type LaunchTenant = {
  id: string;
  subdomain: string;
  name: string;
  legalEntity: string;
  region: string;
};

const LAUNCH_TENANTS: ReadonlyArray<LaunchTenant> = Object.freeze([
  { id: "BRK-1001", subdomain: "broker1", name: "Halcyon Markets",   legalEntity: "Halcyon Markets Ltd",     region: "MEA"   },
  { id: "BRK-1002", subdomain: "broker2", name: "NovaTrust FX",      legalEntity: "NovaTrust Holdings BVI",  region: "APAC"  },
  { id: "BRK-1003", subdomain: "broker3", name: "Meridian Capital",  legalEntity: "Meridian Capital PLC",    region: "EU"    },
  { id: "BRK-1004", subdomain: "broker4", name: "Coastline Prime",   legalEntity: "Coastline Prime Ltd",     region: "LATAM" },
  { id: "BRK-1005", subdomain: "broker5", name: "Aegis Global",      legalEntity: "Aegis Global Holdings",   region: "MEA"   },
]);

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));
}

async function ensureFeedProviderExists() {
  const fp = await prisma.feedProvider.findUnique({ where: { id: TWELVE_PROVIDER_ID } });
  if (!fp) {
    log({ level: "warn", msg: `Twelve feed provider ${TWELVE_PROVIDER_ID} not found — skipping feed bindings.` });
    return false;
  }
  if (fp.providerKey !== "twelve-data") {
    log({ level: "warn", msg: `Feed provider ${TWELVE_PROVIDER_ID} exists but providerKey='${fp.providerKey}' (expected 'twelve-data'). Skipping feed bindings.` });
    return false;
  }
  return true;
}

async function ensureLpExists() {
  const lp = await prisma.liquidityProvider.findUnique({ where: { id: DEFAULT_LP_ID } });
  if (!lp) {
    log({ level: "warn", msg: `Default LP ${DEFAULT_LP_ID} not found — skipping LP bindings.` });
    return false;
  }
  return true;
}

async function upsertTenant(t: LaunchTenant) {
  const primaryDomain = `${t.subdomain}.${APEX}`;
  const data = {
    id: t.id,
    name: t.name,
    legalEntity: t.legalEntity,
    region: t.region,
    primaryDomain,
    environment: "PROD" as const,
    lifecycle: "LIVE"  as const,
    launch: "LIVE",
    plan: "STANDARD"   as const,
    payment: "PAID"    as const,
    billingCycle: "MONTHLY" as const,
    compliance: "CONFIGURED" as const,
    security: "SAFE"   as const,
    whiteLabel: "LIVE" as const,
  };

  if (DRY_RUN) {
    log({ level: "info", op: "tenant.upsert.dry-run", tenant: t.id, primaryDomain });
    return;
  }

  await prisma.tenant.upsert({
    where: { id: t.id },
    // Update only the launch-critical columns. Anything an InfraOS user has
    // already customised in production (branding, risk thresholds, etc.) is
    // left alone.
    update: {
      name: data.name,
      legalEntity: data.legalEntity,
      region: data.region,
      primaryDomain: data.primaryDomain,
      environment: data.environment,
      lifecycle: data.lifecycle,
      launch: data.launch,
    },
    create: data,
  });
  log({ level: "info", op: "tenant.upsert", tenant: t.id, primaryDomain });
}

async function bindFeed(t: LaunchTenant) {
  if (DRY_RUN) {
    log({ level: "info", op: "feed.bind.dry-run", tenant: t.id, providerId: TWELVE_PROVIDER_ID });
    return;
  }
  await prisma.tenantFeedBinding.upsert({
    where: {
      tenantId_providerId_environment: {
        tenantId: t.id, providerId: TWELVE_PROVIDER_ID, environment: "PROD",
      },
    },
    update: {
      isActive: true,
      disabledReason: null,
      isDefault: true,
    },
    create: {
      tenantId: t.id,
      providerId: TWELVE_PROVIDER_ID,
      environment: "PROD",
      isDefault: true,
      isActive: true,
    },
  });
  log({ level: "info", op: "feed.bind", tenant: t.id, providerId: TWELVE_PROVIDER_ID });
}

async function bindLp(t: LaunchTenant) {
  if (DRY_RUN) {
    log({ level: "info", op: "lp.bind.dry-run", tenant: t.id, lpId: DEFAULT_LP_ID });
    return;
  }
  await prisma.tenantLPBinding.upsert({
    where: { tenantId_lpId: { tenantId: t.id, lpId: DEFAULT_LP_ID } },
    update: { isActive: true, disabledReason: null },
    create: {
      tenantId: t.id,
      lpId: DEFAULT_LP_ID,
      routePolicy: "A-Book Pass-through",
      isActive: true,
    },
  });
  log({ level: "info", op: "lp.bind", tenant: t.id, lpId: DEFAULT_LP_ID });
}

async function main() {
  log({ level: "info", msg: "launch-bootstrap.start", apex: APEX, dryRun: DRY_RUN });

  const feedOk = await ensureFeedProviderExists();
  const lpOk = await ensureLpExists();

  for (const t of LAUNCH_TENANTS) {
    await upsertTenant(t);
    if (feedOk) await bindFeed(t);
    if (lpOk)   await bindLp(t);
  }

  // Summary
  const tenants = await prisma.tenant.findMany({
    where: { id: { in: LAUNCH_TENANTS.map((t) => t.id) } },
    select: {
      id: true, primaryDomain: true, environment: true, lifecycle: true,
      feedBindings: { select: { providerId: true, environment: true, isActive: true, isDefault: true } },
      lpBindings:   { select: { lpId: true, isActive: true, routePolicy: true } },
    },
    orderBy: { id: "asc" },
  });
  for (const t of tenants) {
    log({ level: "info", op: "summary", tenant: t });
  }

  log({ level: "info", msg: "launch-bootstrap.done", count: tenants.length });
}

main()
  .catch((err) => {
    log({ level: "fatal", err: (err as Error)?.message ?? String(err) });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
