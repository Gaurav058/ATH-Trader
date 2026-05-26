/**
 * QA tenant bootstrap — provisions a single QA tenant inside the PROD database
 * so the team can exercise every portal flow against the real production
 * surface (real env vars, real Twelve Data feed, real auth, real HTTPS).
 *
 * SAFE TO RUN IN PRODUCTION (Neon) — mirrors the safety posture of
 * launch-grade-tenants-bootstrap.ts:
 *   • Touches ONLY the QA tenant row + its feed/lp bindings + (optionally) its
 *     three QA users.
 *   • Refuses to run with SEED_ALLOW_INSECURE_DEFAULTS=1 set.
 *   • Idempotent upsert + explicit field allow-list.
 *   • Never embeds passwords or TOTP secrets in source — they MUST come from
 *     env vars when QA_BOOTSTRAP_USERS=1 is set.
 *
 * Two modes:
 *
 *   1) Default — provisions tenant + feed binding + lp binding only.
 *      DATABASE_URL=... npx ts-node scripts/qa-tenant-bootstrap.ts
 *
 *   2) With users — also creates 3 QA users (one per realm). Operator MUST
 *      supply emails + passwords via env vars:
 *      DATABASE_URL=... \
 *      QA_BOOTSTRAP_USERS=1 \
 *      QA_ADMIN_EMAIL=...   QA_ADMIN_PASSWORD=...   \
 *      QA_BROKER_EMAIL=...  QA_BROKER_PASSWORD=...  \
 *      QA_CLIENT_EMAIL=...  QA_CLIENT_PASSWORD=...  \
 *      npx ts-node scripts/qa-tenant-bootstrap.ts
 *
 * --dry-run prints planned writes without touching the DB.
 *
 * The QA tenant is marked lifecycle=QA_REVIEW so the standard tenant directory
 * filters can hide it from public listings. To kill switch it instantly during
 * an incident: `UPDATE "Tenant" SET lifecycle='SUSPENDED' WHERE id='BRK-QA-001';`
 *
 * Output is line-delimited JSON for easy capture into the deploy log.
 */
import { PrismaClient, Realm, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const prisma = new PrismaClient();
const DRY_RUN = process.argv.includes("--dry-run");
const APEX = process.env.AERONEX_APEX_DOMAIN ?? "aeronex.com";

if (process.env.SEED_ALLOW_INSECURE_DEFAULTS === "1") {
  console.error(JSON.stringify({
    level: "fatal",
    msg: "Refusing to run qa-tenant-bootstrap while SEED_ALLOW_INSECURE_DEFAULTS=1 is set. " +
         "That flag belongs only to the dev seed.",
  }));
  process.exit(2);
}

// Single Twelve Data provider — same constant as launch-grade-tenants-bootstrap.
// In prod the FP-TWELVE row is created via InfraOS / the prod-bootstrap path.
// We refuse to bind if it isn't present rather than create it ourselves.
const TWELVE_PROVIDER_ID = process.env.TWELVE_FEED_PROVIDER_ID ?? "FP-TWELVE";

// Default LP — QA tenant gets the same demo LP as the launch tenants by default.
const DEFAULT_LP_ID = process.env.LAUNCH_DEFAULT_LP_ID ?? "LP-01";

// Single QA tenant. Hard-coded ID so re-runs are deterministic and the smoke
// test route can refer to it without an env lookup.
const QA_TENANT_ID = "BRK-QA-001";
const QA_TENANT_SUBDOMAIN = "qa";
const QA_TENANT_NAME = "AeroNex QA Tenant";

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));
}

async function ensureFeedProviderExists(): Promise<boolean> {
  const fp = await prisma.feedProvider.findUnique({ where: { id: TWELVE_PROVIDER_ID } });
  if (!fp) {
    log({ level: "warn", msg: `Twelve feed provider ${TWELVE_PROVIDER_ID} not found — skipping feed binding. Create it via InfraOS before re-running.` });
    return false;
  }
  if (fp.providerKey !== "twelve-data") {
    log({ level: "warn", msg: `Feed provider ${TWELVE_PROVIDER_ID} exists but providerKey='${fp.providerKey}' (expected 'twelve-data'). Skipping feed binding.` });
    return false;
  }
  return true;
}

async function ensureLpExists(): Promise<boolean> {
  const lp = await prisma.liquidityProvider.findUnique({ where: { id: DEFAULT_LP_ID } });
  if (!lp) {
    log({ level: "warn", msg: `Default LP ${DEFAULT_LP_ID} not found — skipping LP binding.` });
    return false;
  }
  return true;
}

async function upsertQaTenant() {
  const primaryDomain = `${QA_TENANT_SUBDOMAIN}.${APEX}`;
  const data = {
    id: QA_TENANT_ID,
    name: QA_TENANT_NAME,
    legalEntity: "AeroNex QA (internal)",
    region: "Global",
    primaryDomain,
    environment: "PROD" as const,
    // QA_REVIEW = visible to internal staff, hidden from public tenant directories.
    lifecycle: "QA_REVIEW" as const,
    plan: "ENTERPRISE" as const,
    payment: "PAID" as const,
    billingCycle: "ANNUAL" as const,
    compliance: "CONFIGURED" as const,
    security: "SAFE" as const,
    whiteLabel: "PARTIAL" as const,
  };

  if (DRY_RUN) {
    log({ level: "info", op: "tenant.upsert.dry-run", tenant: QA_TENANT_ID, primaryDomain });
    return;
  }

  await prisma.tenant.upsert({
    where: { id: QA_TENANT_ID },
    update: {
      name: data.name,
      legalEntity: data.legalEntity,
      region: data.region,
      primaryDomain: data.primaryDomain,
      environment: data.environment,
      lifecycle: data.lifecycle,
    },
    create: data,
  });
  log({ level: "info", op: "tenant.upsert", tenant: QA_TENANT_ID, primaryDomain });
}

async function bindFeed() {
  if (DRY_RUN) {
    log({ level: "info", op: "feed.bind.dry-run", tenant: QA_TENANT_ID, providerId: TWELVE_PROVIDER_ID });
    return;
  }
  await prisma.tenantFeedBinding.upsert({
    where: {
      tenantId_providerId_environment: {
        tenantId: QA_TENANT_ID, providerId: TWELVE_PROVIDER_ID, environment: "PROD",
      },
    },
    update: { isActive: true, disabledReason: null, isDefault: true },
    create: {
      tenantId: QA_TENANT_ID,
      providerId: TWELVE_PROVIDER_ID,
      environment: "PROD",
      isDefault: true,
      isActive: true,
    },
  });
  log({ level: "info", op: "feed.bind", tenant: QA_TENANT_ID, providerId: TWELVE_PROVIDER_ID });
}

async function bindLp() {
  if (DRY_RUN) {
    log({ level: "info", op: "lp.bind.dry-run", tenant: QA_TENANT_ID, lpId: DEFAULT_LP_ID });
    return;
  }
  await prisma.tenantLPBinding.upsert({
    where: { tenantId_lpId: { tenantId: QA_TENANT_ID, lpId: DEFAULT_LP_ID } },
    update: { isActive: true, disabledReason: null },
    create: {
      tenantId: QA_TENANT_ID,
      lpId: DEFAULT_LP_ID,
      routePolicy: "A-Book Pass-through",
      isActive: true,
    },
  });
  log({ level: "info", op: "lp.bind", tenant: QA_TENANT_ID, lpId: DEFAULT_LP_ID });
}

type QaUserSpec = {
  email: string;
  name: string;
  realm: Realm;
  role: Role;
  tenantId: string | null;
  passwordEnvKey: string;
};

function generateTotpSecret(): string {
  // 20 bytes = 160 bits, base32-encoded for RFC 4226/6238 compatibility.
  const buf = crypto.randomBytes(20);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

async function maybeBootstrapUsers() {
  if (process.env.QA_BOOTSTRAP_USERS !== "1") {
    log({ level: "info", msg: "qa-users.skip", reason: "QA_BOOTSTRAP_USERS != 1" });
    return;
  }

  const specs: QaUserSpec[] = [
    { email: process.env.QA_ADMIN_EMAIL  ?? "",  name: "QA Admin",  realm: "INFRAOS", role: "PROVIDER_ADMIN", tenantId: null,           passwordEnvKey: "QA_ADMIN_PASSWORD"  },
    { email: process.env.QA_BROKER_EMAIL ?? "",  name: "QA Broker", realm: "BROKER",  role: "BROKER_ADMIN",   tenantId: QA_TENANT_ID,   passwordEnvKey: "QA_BROKER_PASSWORD" },
    { email: process.env.QA_CLIENT_EMAIL ?? "",  name: "QA Client", realm: "CLIENT",  role: "TRADER",         tenantId: QA_TENANT_ID,   passwordEnvKey: "QA_CLIENT_PASSWORD" },
  ];

  // Validate inputs up front so we don't half-create users.
  const missing: string[] = [];
  for (const s of specs) {
    if (!s.email) missing.push(`${s.realm}_EMAIL`);
    const pw = process.env[s.passwordEnvKey];
    if (!pw) missing.push(s.passwordEnvKey);
    if (pw && pw.length < 12) {
      log({ level: "fatal", msg: `${s.passwordEnvKey} is shorter than 12 characters. Refusing to create user.` });
      process.exit(3);
    }
  }
  if (missing.length) {
    log({ level: "fatal", msg: "Missing env vars for QA user bootstrap", missing });
    process.exit(3);
  }

  for (const s of specs) {
    if (DRY_RUN) {
      log({ level: "info", op: "user.upsert.dry-run", email: s.email, realm: s.realm, role: s.role, tenantId: s.tenantId });
      continue;
    }
    const passwordHash = await bcrypt.hash(process.env[s.passwordEnvKey]!, 12);
    const totpSecret = generateTotpSecret();

    // R2 compound-unique key behaviour with nullable tenantId (Postgres treats
    // NULL as distinct), so we must findFirst rather than upsert by composite.
    const existing = await prisma.user.findFirst({
      where: { realm: s.realm, tenantId: s.tenantId, email: s.email },
    });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash,
          twoFactorEnabled: true,
          twoFactorSecret: totpSecret,
          twoFactorEnrolledAt: new Date(),
        },
      });
      log({ level: "info", op: "user.update", email: s.email, realm: s.realm, totpSecret });
    } else {
      await prisma.user.create({
        data: {
          email: s.email, name: s.name, realm: s.realm, role: s.role, tenantId: s.tenantId,
          passwordHash,
          twoFactorEnabled: true,
          twoFactorSecret: totpSecret,
          twoFactorEnrolledAt: new Date(),
        },
      });
      log({ level: "info", op: "user.create", email: s.email, realm: s.realm, totpSecret });
    }
    // NOTE: totpSecret is logged ONCE so the operator can enroll it in their
    // authenticator app. After this run it never appears in logs again.
  }
}

async function main() {
  log({ level: "info", msg: "qa-bootstrap.start", apex: APEX, dryRun: DRY_RUN, withUsers: process.env.QA_BOOTSTRAP_USERS === "1" });

  const feedOk = await ensureFeedProviderExists();
  const lpOk = await ensureLpExists();

  await upsertQaTenant();
  if (feedOk) await bindFeed();
  if (lpOk)   await bindLp();
  await maybeBootstrapUsers();

  const summary = await prisma.tenant.findUnique({
    where: { id: QA_TENANT_ID },
    select: {
      id: true, name: true, primaryDomain: true, environment: true, lifecycle: true,
      feedBindings: { select: { providerId: true, environment: true, isActive: true, isDefault: true } },
      lpBindings:   { select: { lpId: true, isActive: true, routePolicy: true } },
    },
  });
  log({ level: "info", op: "summary", tenant: summary });
  log({ level: "info", msg: "qa-bootstrap.done" });
}

main()
  .catch((err) => {
    log({ level: "fatal", err: (err as Error)?.message ?? String(err) });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
