-- Phase 2C migration — hardening sprint
--
-- Patch 13 (INFRA-P1-03): Four-eyes / separation-of-duties enforcement.
-- A CHECK constraint that forbids the same user from being both the
-- submitter and the reviewer/approver of the same money-movement
-- operation. Applies to Withdrawal and InternalTransfer. Deposits are
-- inbound and do not have a submitter-vs-approver split.
--
-- Patch 17 (M19): A column on AuditEntry to mark rows that have been
-- pruned by the retention-policy cron, so we can still surface a
-- header-only audit trail to regulators while having removed the bulky
-- payload after the retention window.
--
-- Patch 19 (INFRA-P1-02): TenantBrandingVersion — an append-only history
-- of branding snapshots so an operator can revert if a launch goes wrong.
--
-- Patch 20 (FIN-P1-02): SwapApplication — receipts for the nightly swap
-- (overnight financing) job, so re-runs are idempotent on (date, tradeId).
--
-- Patch 16 (M20): ReleaseNote — append-only release notes shown in InfraOS
-- + emitted to brokers + clients.
--
-- Patch 25: PushSubscription — Web Push subscriptions per user.

-- ── Patch 13 — Four-eyes CHECK constraints ──────────────────
ALTER TABLE "Withdrawal"
    ADD CONSTRAINT "Withdrawal_four_eyes_chk"
    CHECK ("submittedBy" IS NULL
        OR "reviewedBy"  IS NULL
        OR "submittedBy" <> "reviewedBy");

ALTER TABLE "InternalTransfer"
    ADD CONSTRAINT "InternalTransfer_four_eyes_chk"
    CHECK ("submittedBy" IS NULL
        OR "reviewedBy"  IS NULL
        OR "submittedBy" <> "reviewedBy");

-- ── Patch 17 (M19) — Retention purge marker on AuditEntry ─────
ALTER TABLE "AuditEntry"
    ADD COLUMN "purgedAt" TIMESTAMP(3);

CREATE INDEX "AuditEntry_purgedAt_idx" ON "AuditEntry"("purgedAt");

-- ── Patch 19 (INFRA-P1-02) — TenantBrandingVersion ────────────
CREATE TABLE "TenantBrandingVersion" (
    "id"           TEXT NOT NULL,
    "tenantId"     TEXT NOT NULL,
    "version"      INTEGER NOT NULL,
    "snapshot"     JSONB NOT NULL,
    "createdById"  TEXT,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note"         TEXT,

    CONSTRAINT "TenantBrandingVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantBrandingVersion_tenantId_version_key"
    ON "TenantBrandingVersion"("tenantId", "version");

CREATE INDEX "TenantBrandingVersion_tenantId_createdAt_idx"
    ON "TenantBrandingVersion"("tenantId", "createdAt");

ALTER TABLE "TenantBrandingVersion"
    ADD CONSTRAINT "TenantBrandingVersion_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Patch 20 (FIN-P1-02) — SwapApplication ─────────────────────
CREATE TABLE "SwapApplication" (
    "id"        TEXT NOT NULL,
    "tradeId"   TEXT NOT NULL,
    "tenantId"  TEXT NOT NULL,
    "date"      DATE NOT NULL,
    "swapRate"  DECIMAL(14, 6) NOT NULL,
    "swapAmt"   DECIMAL(18, 4) NOT NULL,
    "currency"  TEXT NOT NULL DEFAULT 'USD',
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SwapApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SwapApplication_tradeId_date_key"
    ON "SwapApplication"("tradeId", "date");

CREATE INDEX "SwapApplication_tenantId_date_idx"
    ON "SwapApplication"("tenantId", "date");

ALTER TABLE "SwapApplication"
    ADD CONSTRAINT "SwapApplication_tradeId_fkey"
    FOREIGN KEY ("tradeId") REFERENCES "Trade"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SwapApplication"
    ADD CONSTRAINT "SwapApplication_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Patch 16 (M20) — ReleaseNote ───────────────────────────────
CREATE TABLE "ReleaseNote" (
    "id"          TEXT NOT NULL,
    "version"     TEXT NOT NULL,
    "title"       TEXT NOT NULL,
    "body"        TEXT NOT NULL,
    "audience"    TEXT NOT NULL DEFAULT 'ALL',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "ReleaseNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReleaseNote_version_key" ON "ReleaseNote"("version");
CREATE INDEX "ReleaseNote_publishedAt_idx" ON "ReleaseNote"("publishedAt");

-- ── Patch 25 — PushSubscription ───────────────────────────────
CREATE TABLE "PushSubscription" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "tenantId"  TEXT,
    "endpoint"  TEXT NOT NULL,
    "p256dh"    TEXT NOT NULL,
    "auth"      TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

ALTER TABLE "PushSubscription"
    ADD CONSTRAINT "PushSubscription_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
