#!/usr/bin/env node
/**
 * v1.1.0 destructive data-reset + Zerith provisioning orchestrator.
 *
 * Spec: ALL_PORTALS / Increment E.
 * Behaviour:
 *   1. Inventory pre-state (tenants, users by realm, key tables, master registries).
 *   2. Run pg_dump -F c to FINAL_DELIVERY_v1.1.0_2026-04-25/pre-reset-backup.sql.
 *      Verify file exists & size > 0. Compute sha256.
 *   3. Single transaction: DELETE per spec, then INSERT Zerith tenant + 4 users +
 *      feed binding + LP binding. Rollback on any error.
 *   4. Inventory post-state.
 *   5. Write CREDENTIALS_HANDOVER.local.md (gitignored).
 *   6. Write DATA_RESET_REPORT.md (committable).
 *
 * Plaintext passwords NEVER touch chat/console/logs. They are only written
 * to the .local.md handover file.
 */

import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password-hash";
import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { writeFileSync, statSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..", "..");
const DELIVERY_DIR = path.join(ROOT, "FINAL_DELIVERY_v1.1.0_2026-04-25");
const BACKUP_PATH = path.join(DELIVERY_DIR, "pre-reset-backup.sql");
const CRED_PATH = path.join(DELIVERY_DIR, "CREDENTIALS_HANDOVER.local.md");
const REPORT_PATH = path.join(DELIVERY_DIR, "DATA_RESET_REPORT.md");

const PG_DUMP_CANDIDATES = [
  "pg_dump",
  "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe",
  "C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe",
  "C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe",
  "C:\\Program Files\\PostgreSQL\\15\\bin\\pg_dump.exe",
];

type ZerithUserSpec = {
  email: string;
  name: string;
  realm: "BROKER" | "CLIENT";
  role: "BROKER_ADMIN" | "BROKER_MANAGER" | "BROKER_RISK" | "TRADER";
  /** Schema does not yet have a COMPLIANCE role; BROKER_RISK used for compliance. */
  intentRoleLabel: string;
};

const ZERITH_USERS: ZerithUserSpec[] = [
  {
    email: "admin@zerithmarkets.com",
    name: "Zerith Admin",
    realm: "BROKER",
    role: "BROKER_ADMIN",
    intentRoleLabel: "BROKER_ADMIN",
  },
  {
    email: "ops@zerithmarkets.com",
    name: "Zerith Operations",
    realm: "BROKER",
    role: "BROKER_MANAGER",
    intentRoleLabel: "BROKER_MANAGER",
  },
  {
    email: "compliance@zerithmarkets.com",
    name: "Zerith Compliance",
    realm: "BROKER",
    role: "BROKER_RISK",
    intentRoleLabel: "COMPLIANCE (mapped to BROKER_RISK; schema has no COMPLIANCE role)",
  },
  {
    email: "uat-trader@zerithmarkets.com",
    name: "Zerith UAT Trader",
    realm: "CLIENT",
    role: "TRADER",
    intentRoleLabel: "TRADER",
  },
];

const ZERITH_TENANT_ID = "ZRT-2001";
const TWELVE_PROVIDER_KEY = "twelve-data";
const INTERNAL_BBOOK_LP = "INTERNAL_BBOOK";

function randomPassword(): string {
  // 24-char crypto-random, URL-safe alphabet w/ symbols mixed.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#%&*+";
  const bytes = randomBytes(24);
  let out = "";
  for (let i = 0; i < 24; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function sha256File(p: string): string {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}

async function ensurePgDump(): Promise<string> {
  for (const c of PG_DUMP_CANDIDATES) {
    const ok = await new Promise<boolean>((resolve) => {
      const proc = spawn(c, ["--version"], { shell: false });
      proc.on("error", () => resolve(false));
      proc.on("exit", (code) => resolve(code === 0));
    });
    if (ok) return c;
  }
  throw new Error("BACKUP_TOOLING_BLOCKED: pg_dump not found on PATH or standard PostgreSQL install dirs");
}

async function runPgDump(pgDumpBin: string, dbUrl: string, outPath: string): Promise<void> {
  if (!existsSync(DELIVERY_DIR)) mkdirSync(DELIVERY_DIR, { recursive: true });
  // Use -F c (custom, compressed). Pass DB URL via env to avoid leaking on cmdline.
  const u = new URL(dbUrl);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PGPASSWORD: decodeURIComponent(u.password),
  };
  const args = [
    "-h", u.hostname,
    "-p", u.port || "5432",
    "-U", decodeURIComponent(u.username),
    "-d", u.pathname.replace(/^\//, ""),
    "-F", "c",
    "-f", outPath,
  ];
  await new Promise<void>((resolve, reject) => {
    const proc = spawn(pgDumpBin, args, { env, shell: false });
    let stderr = "";
    proc.stderr.on("data", (d) => { stderr += d.toString(); });
    proc.on("error", reject);
    proc.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`pg_dump exited ${code}: ${stderr.slice(-500)}`));
    });
  });
}

type Counts = Record<string, number>;

async function inventory(prisma: PrismaClient): Promise<{
  counts: Counts;
  tenants: Array<{ id: string; name: string; createdAt: Date }>;
  usersByRealm: Counts;
  liquidityProviders: Array<{ id: string; name: string }>;
  feedProviders: Array<{ id: string; providerKey: string | null; state: string }>;
}> {
  const [
    tenantCount, userCount, tradeCount, depositCount, withdrawalCount,
    transferCount, transactionCount, kycCount, accountCount, clientCount,
    auditCount, sessionCount, loginEventCount, lpBindingCount, feedBindingCount,
    lpCount, feedCount,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.user.count(),
    prisma.trade.count(),
    prisma.deposit.count(),
    prisma.withdrawal.count(),
    prisma.internalTransfer.count(),
    prisma.transaction.count(),
    prisma.kycSubmission.count(),
    prisma.account.count(),
    prisma.client.count(),
    prisma.auditEntry.count(),
    prisma.session.count(),
    prisma.loginEvent.count(),
    prisma.tenantLPBinding.count(),
    prisma.tenantFeedBinding.count(),
    prisma.liquidityProvider.count(),
    prisma.feedProvider.count(),
  ]);

  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true, createdAt: true }, orderBy: { id: "asc" } });
  const usersGrouped = await prisma.user.groupBy({ by: ["realm"], _count: { _all: true } });
  const usersByRealm: Counts = { INFRAOS: 0, BROKER: 0, CLIENT: 0 };
  for (const g of usersGrouped) usersByRealm[g.realm] = g._count._all;

  const liquidityProviders = await prisma.liquidityProvider.findMany({ select: { id: true, name: true }, orderBy: { id: "asc" } });
  const feedProviders = await prisma.feedProvider.findMany({ select: { id: true, providerKey: true, state: true }, orderBy: { id: "asc" } });

  return {
    counts: {
      Tenant: tenantCount, User: userCount, Trade: tradeCount,
      Deposit: depositCount, Withdrawal: withdrawalCount,
      InternalTransfer: transferCount, Transaction: transactionCount,
      KycSubmission: kycCount, Account: accountCount, Client: clientCount,
      AuditEntry: auditCount, Session: sessionCount, LoginEvent: loginEventCount,
      TenantLPBinding: lpBindingCount, TenantFeedBinding: feedBindingCount,
      LiquidityProvider: lpCount, FeedProvider: feedCount,
    },
    tenants, usersByRealm, liquidityProviders, feedProviders,
  };
}

async function main() {
  // ── 0. Pre-flight ────────────────────────────────────────────────
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("DATABASE_URL is not set");

  const pgDumpBin = await ensurePgDump();
  console.log(`[ok] pg_dump: ${pgDumpBin}`);

  const prisma = new PrismaClient();

  // ── 1. Inventory pre-state ──────────────────────────────────────
  const pre = await inventory(prisma);
  console.log("[ok] pre-inventory captured");

  const twelve = pre.feedProviders.find(f => f.providerKey === TWELVE_PROVIDER_KEY);
  const internalBbook = pre.liquidityProviders.find(l => l.id === INTERNAL_BBOOK_LP);
  if (!twelve) throw new Error(`Pre-flight FAIL: feed provider with providerKey="${TWELVE_PROVIDER_KEY}" not found`);
  if (!internalBbook) throw new Error(`Pre-flight FAIL: liquidity provider "${INTERNAL_BBOOK_LP}" not found`);
  if (twelve.state !== "RUNNING") console.log(`[warn] twelve-data state is ${twelve.state}; continuing`);

  // ── 2. Backup ────────────────────────────────────────────────────
  await runPgDump(pgDumpBin, dbUrl, BACKUP_PATH);
  if (!existsSync(BACKUP_PATH)) throw new Error("Backup file missing post-pg_dump");
  const backupSize = statSync(BACKUP_PATH).size;
  if (backupSize <= 0) throw new Error("Backup file zero bytes");
  const backupSha = sha256File(BACKUP_PATH);
  console.log(`[ok] backup ${backupSize} bytes sha256=${backupSha.slice(0, 16)}…`);

  // ── 3. Generate Zerith credentials BEFORE the transaction ───────
  const credentials = ZERITH_USERS.map(u => ({ ...u, password: randomPassword() }));
  const credPayload = await Promise.all(credentials.map(async (c) => ({
    ...c,
    passwordHash: await hashPassword(c.password),
  })));

  // ── 4. Reset + provision in a single transaction ────────────────
  const created: { tenantId: string; users: Array<{ id: string; email: string; intentRoleLabel: string }>; feedBindingId: string; lpBindingId: string } = await prisma.$transaction(async (tx) => {
    // DELETES — order matters for FK constraints
    await tx.trade.deleteMany();
    await tx.deposit.deleteMany();
    await tx.withdrawal.deleteMany();
    await tx.internalTransfer.deleteMany();
    await tx.transaction.deleteMany();
    await tx.kycSubmission.deleteMany();
    // accounts before clients (account → client FK)
    await tx.account.deleteMany();
    await tx.client.deleteMany();

    await tx.loginEvent.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    });

    await tx.user.deleteMany({
      where: { realm: { in: ["CLIENT", "BROKER"] }, tenantId: { not: null } },
    });

    await tx.tenantLPBinding.deleteMany({ where: { tenantId: { not: ZERITH_TENANT_ID } } });
    await tx.tenantFeedBinding.deleteMany({ where: { tenantId: { not: ZERITH_TENANT_ID } } });
    await tx.tenant.deleteMany({ where: { id: { not: ZERITH_TENANT_ID } } });

    // INSERT Zerith
    const tenant = await tx.tenant.upsert({
      where: { id: ZERITH_TENANT_ID },
      update: {
        name: "Zerith Markets",
        legalEntity: "Zerith Markets Ltd.",
        region: "EMEA",
        environment: "PROD",
        executionMode: "B-book",
        traderAgreementVersion: 1,
        lifecycle: "LIVE",
      },
      create: {
        id: ZERITH_TENANT_ID,
        name: "Zerith Markets",
        legalEntity: "Zerith Markets Ltd.",
        region: "EMEA",
        environment: "PROD",
        executionMode: "B-book",
        traderAgreementVersion: 1,
        lifecycle: "LIVE",
      },
    });

    const feedProvider = await tx.feedProvider.findFirst({ where: { providerKey: TWELVE_PROVIDER_KEY } });
    if (!feedProvider) throw new Error("twelve-data feed provider missing inside tx");

    const feedBinding = await tx.tenantFeedBinding.upsert({
      where: { tenantId_providerId_environment: { tenantId: tenant.id, providerId: feedProvider.id, environment: "PROD" } },
      update: { isDefault: true },
      create: { tenantId: tenant.id, providerId: feedProvider.id, environment: "PROD", isDefault: true },
    });

    const lpBinding = await tx.tenantLPBinding.upsert({
      where: { tenantId_lpId: { tenantId: tenant.id, lpId: INTERNAL_BBOOK_LP } },
      update: { executionMode: "B-book", routePolicy: "B-book Internal" },
      create: { tenantId: tenant.id, lpId: INTERNAL_BBOOK_LP, executionMode: "B-book", routePolicy: "B-book Internal" },
    });

    const userRecords: Array<{ id: string; email: string; intentRoleLabel: string }> = [];
    for (const c of credPayload) {
      const u = await tx.user.upsert({
        where: { email: c.email },
        update: {
          name: c.name,
          passwordHash: c.passwordHash,
          realm: c.realm,
          role: c.role,
          tenantId: tenant.id,
          mustChangePassword: true,
          twoFactorEnabled: false,
          acceptedTraderAgreementVersion: 1,
        },
        create: {
          email: c.email,
          name: c.name,
          passwordHash: c.passwordHash,
          realm: c.realm,
          role: c.role,
          tenantId: tenant.id,
          mustChangePassword: true,
          twoFactorEnabled: false,
          acceptedTraderAgreementVersion: 1,
        },
      });
      userRecords.push({ id: u.id, email: u.email, intentRoleLabel: c.intentRoleLabel });
    }

    return {
      tenantId: tenant.id,
      users: userRecords,
      feedBindingId: feedBinding.id,
      lpBindingId: lpBinding.id,
    };
  }, { timeout: 60_000 });

  console.log(`[ok] reset + provision applied — tenant=${created.tenantId}, users=${created.users.length}`);

  // ── 5. Inventory post-state ─────────────────────────────────────
  const post = await inventory(prisma);

  // ── 6. Credentials handover (gitignored .local.md) ──────────────
  const credLines = [
    "# Zerith Markets — Credentials Handover (LOCAL ONLY)",
    "",
    "**This file is gitignored. Never commit. Never paste into chat or PRs.**",
    "",
    `Tenant: \`${ZERITH_TENANT_ID}\` — Zerith Markets`,
    `Generated: ${new Date().toISOString()}`,
    "",
    "| User ID | Email | Realm | Role | Initial Password |",
    "|---|---|---|---|---|",
    ...credentials.map((c, i) => {
      const id = created.users[i].id;
      return `| \`${id}\` | \`${c.email}\` | ${c.realm} | ${c.role} | \`${c.password}\` |`;
    }),
    "",
    "All users have `mustChangePassword=true` — they will be forced to change",
    "password on first login. 2FA enrollment is required at first BROKER login.",
    "",
    "Note: `compliance@zerithmarkets.com` was provisioned as `BROKER_RISK`",
    "because the current schema does not define a `COMPLIANCE` role.",
  ];
  writeFileSync(CRED_PATH, credLines.join("\n") + "\n", { encoding: "utf8" });

  // ── 7. Public report ─────────────────────────────────────────────
  const fmt = (counts: Counts) => Object.entries(counts).map(([k, v]) => `| ${k} | ${v.toLocaleString()} |`).join("\n");
  const usersFmt = (b: Counts) => Object.entries(b).map(([k, v]) => `| ${k} | ${v.toLocaleString()} |`).join("\n");

  const report = [
    "# DATA RESET REPORT — v1.1.0 (Increment E)",
    "",
    `Date: ${new Date().toISOString()}`,
    `Operator: Increment E orchestrator`,
    `Backup tool: pg_dump (${pgDumpBin})`,
    "",
    "## Backup",
    "",
    `- Path: \`FINAL_DELIVERY_v1.1.0_2026-04-25/pre-reset-backup.sql\``,
    `- Format: pg_dump custom (-F c)`,
    `- Size: ${backupSize.toLocaleString()} bytes`,
    `- SHA-256: \`${backupSha}\``,
    "",
    "## Pre-state — row counts",
    "",
    "| Table | Count |",
    "|---|---|",
    fmt(pre.counts),
    "",
    "### Pre-state — users by realm",
    "",
    "| Realm | Count |",
    "|---|---|",
    usersFmt(pre.usersByRealm),
    "",
    "### Pre-state — tenants",
    "",
    "| ID | Name | Created |",
    "|---|---|---|",
    pre.tenants.map(t => `| \`${t.id}\` | ${t.name} | ${t.createdAt.toISOString()} |`).join("\n"),
    "",
    "### Pre-state — master registries",
    "",
    "Liquidity Providers:",
    "",
    pre.liquidityProviders.map(l => `- \`${l.id}\` — ${l.name}`).join("\n"),
    "",
    "Feed Providers:",
    "",
    pre.feedProviders.map(f => `- \`${f.id}\` — providerKey=\`${f.providerKey ?? "(null)"}\` state=${f.state}`).join("\n"),
    "",
    "## Wipe scope (single transaction)",
    "",
    "DELETED: Trade, Account, Client, Deposit, Withdrawal, InternalTransfer,",
    "Transaction, KycSubmission; LoginEvent older than 7 days;",
    "User where realm IN (CLIENT,BROKER) AND tenantId IS NOT NULL;",
    `TenantLPBinding/TenantFeedBinding/Tenant where id != '${ZERITH_TENANT_ID}'.`,
    "",
    "PRESERVED: User where realm=INFRAOS; LiquidityProvider; FeedProvider;",
    "SystemConfig (4 v1.1.0 switches stay default OFF); AuditEntry; recent LoginEvent.",
    "",
    "## Zerith provisioning",
    "",
    `- Tenant: \`${ZERITH_TENANT_ID}\` — Zerith Markets — region=EMEA, executionMode=B-book, traderAgreementVersion=1, lifecycle=LIVE`,
    `- Feed binding: providerKey=twelve-data, environment=PROD, isDefault=true (id=\`${created.feedBindingId}\`)`,
    `- LP binding: lpId=INTERNAL_BBOOK, executionMode=B-book (id=\`${created.lpBindingId}\`)`,
    "",
    "Users created (passwords delivered ONCE via gitignored CREDENTIALS_HANDOVER.local.md):",
    "",
    "| User ID | Email | Realm | Schema Role | Intended Role |",
    "|---|---|---|---|---|",
    created.users.map((u, i) => {
      const c = credentials[i];
      return `| \`${u.id}\` | \`${c.email}\` | ${c.realm} | ${c.role} | ${u.intentRoleLabel} |`;
    }).join("\n"),
    "",
    "## Post-state — row counts",
    "",
    "| Table | Count |",
    "|---|---|",
    fmt(post.counts),
    "",
    "### Post-state — users by realm",
    "",
    "| Realm | Count |",
    "|---|---|",
    usersFmt(post.usersByRealm),
    "",
    "### Post-state — tenants",
    "",
    "| ID | Name | Created |",
    "|---|---|---|",
    post.tenants.map(t => `| \`${t.id}\` | ${t.name} | ${t.createdAt.toISOString()} |`).join("\n"),
    "",
    "## Validation invariants",
    "",
    `- [${post.counts.Tenant === 1 ? "✓" : "✗"}] Exactly 1 tenant remaining (${post.counts.Tenant})`,
    `- [${post.counts.Trade === 0 ? "✓" : "✗"}] Trade rows = 0 (${post.counts.Trade})`,
    `- [${post.counts.Account === 0 ? "✓" : "✗"}] Account rows = 0 (${post.counts.Account})`,
    `- [${post.counts.Client === 0 ? "✓" : "✗"}] Client rows = 0 (${post.counts.Client})`,
    `- [${post.counts.Deposit === 0 ? "✓" : "✗"}] Deposit rows = 0 (${post.counts.Deposit})`,
    `- [${post.counts.Withdrawal === 0 ? "✓" : "✗"}] Withdrawal rows = 0 (${post.counts.Withdrawal})`,
    `- [${post.counts.InternalTransfer === 0 ? "✓" : "✗"}] InternalTransfer rows = 0 (${post.counts.InternalTransfer})`,
    `- [${post.counts.Transaction === 0 ? "✓" : "✗"}] Transaction rows = 0 (${post.counts.Transaction})`,
    `- [${post.counts.KycSubmission === 0 ? "✓" : "✗"}] KycSubmission rows = 0 (${post.counts.KycSubmission})`,
    `- [${post.counts.User === 7 ? "✓" : "✗"}] User total = 7 (3 InfraOS preserved + 4 Zerith) — got ${post.counts.User}`,
    `- [${post.counts.LiquidityProvider === pre.counts.LiquidityProvider ? "✓" : "✗"}] LP master registry preserved (${pre.counts.LiquidityProvider} → ${post.counts.LiquidityProvider})`,
    `- [${post.counts.FeedProvider === pre.counts.FeedProvider ? "✓" : "✗"}] Feed master registry preserved (${pre.counts.FeedProvider} → ${post.counts.FeedProvider})`,
    `- [${post.counts.AuditEntry >= pre.counts.AuditEntry ? "✓" : "✗"}] AuditEntry preserved (${pre.counts.AuditEntry} → ${post.counts.AuditEntry})`,
    "",
    "Backup verified before any DELETE ran. Transaction was atomic.",
    "",
  ].join("\n");

  writeFileSync(REPORT_PATH, report, { encoding: "utf8" });

  console.log(`[ok] wrote credentials → ${path.relative(ROOT, CRED_PATH)}`);
  console.log(`[ok] wrote report      → ${path.relative(ROOT, REPORT_PATH)}`);
  console.log(`[done] post.tenant=${post.counts.Tenant} post.user=${post.counts.User}`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("[FAIL]", e instanceof Error ? e.message : e);
  process.exit(1);
});
