-- R2 + R3 + R4 + R5 — Cross-broker identity isolation, per-broker custom
-- domains, payment history, and operator-managed email drafts.
-- ───────────────────────────────────────────────────────────────────────
-- PRE-FLIGHT REQUIREMENT: run scripts/reset-all-brokers.ts --yes first.
-- This migration drops User.email's global unique constraint, which would
-- fail if there were currently duplicate (realm,tenantId,email) rows.

BEGIN;

-- ── R2: User email uniqueness becomes tenant-scoped ───────────────────
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_key";
DROP INDEX IF EXISTS "User_email_key";
CREATE UNIQUE INDEX "User_realm_tenantId_email_key"
  ON "User" ("realm", "tenantId", "email");

-- Postgres treats NULL as distinct in unique indexes, so INFRAOS users
-- (tenantId NULL) get a partial unique index to preserve uniqueness.
CREATE UNIQUE INDEX "User_infraos_email_unique"
  ON "User" ("email")
  WHERE "realm" = 'INFRAOS';

-- ── R2: Client identity columns + tenant-scoped unique indexes ────────
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "dob" TIMESTAMP(3);
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "kycDocumentHash" TEXT;

-- email was not previously unique on Client (we keyed by code).
-- Now enforce (tenantId, email) within a broker.
CREATE UNIQUE INDEX IF NOT EXISTS "Client_tenantId_email_key"
  ON "Client" ("tenantId", "email");

-- Full identity tuple — null-tolerant. With dob OR kycDocumentHash null
-- Postgres won't enforce uniqueness on those rows, which matches our
-- intent (client may register before uploading KYC docs).
CREATE UNIQUE INDEX IF NOT EXISTS "Client_tenant_identity_key"
  ON "Client" ("tenantId", "email", "dob", "kycDocumentHash");

-- ── R3: Tenant custom-domain columns ──────────────────────────────────
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brokerPortalHost"   TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brokerPortalPath"   TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "clientPortalHost"   TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "clientPortalPath"   TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brokerSupportEmail" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "domainVerifiedAt"   TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Tenant_brokerPortalHost_key" ON "Tenant" ("brokerPortalHost");
CREATE UNIQUE INDEX IF NOT EXISTS "Tenant_clientPortalHost_key" ON "Tenant" ("clientPortalHost");

DO $$ BEGIN
  CREATE TYPE "DomainOwnership" AS ENUM ('BROKER_OWNED','AERONEX_REGISTERED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DomainStatus" AS ENUM ('PENDING_DNS','VERIFYING','LIVE','FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "domainOwnership" "DomainOwnership" NOT NULL DEFAULT 'BROKER_OWNED';
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "domainStatus"    "DomainStatus"    NOT NULL DEFAULT 'PENDING_DNS';

-- ── R3: DomainBinding table ───────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "DomainKind" AS ENUM ('BROKER_PORTAL','CLIENT_PORTAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "DomainBinding" (
  "id"                  TEXT PRIMARY KEY,
  "tenantId"            TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "kind"                "DomainKind" NOT NULL,
  "host"                TEXT NOT NULL UNIQUE,
  "vercelProjectId"     TEXT,
  "verificationRecord"  JSONB,
  "status"              "DomainStatus" NOT NULL DEFAULT 'PENDING_DNS',
  "lastVerifyAttemptAt" TIMESTAMP(3),
  "lastVerifyError"     TEXT,
  "verifiedAt"          TIMESTAMP(3),
  "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "DomainBinding_tenantId_kind_idx" ON "DomainBinding" ("tenantId","kind");

-- ── R4: TenantPayment table ───────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER','WIRE','CARD','CRYPTO','CASH','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "TenantPayment" (
  "id"           TEXT PRIMARY KEY,
  "tenantId"     TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "amount"       DECIMAL(14,2) NOT NULL,
  "currency"     TEXT NOT NULL DEFAULT 'USD',
  "method"       "PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
  "reference"    TEXT,
  "uploadedById" TEXT,
  "uploadedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "periodStart"  TIMESTAMP(3) NOT NULL,
  "periodEnd"    TIMESTAMP(3) NOT NULL,
  "notes"        TEXT
);
CREATE INDEX IF NOT EXISTS "TenantPayment_tenantId_periodEnd_idx"   ON "TenantPayment" ("tenantId","periodEnd");
CREATE INDEX IF NOT EXISTS "TenantPayment_tenantId_uploadedAt_idx"  ON "TenantPayment" ("tenantId","uploadedAt");

-- ── R5: EmailDraft table ──────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "EmailDraftKind" AS ENUM (
    'WELCOME_BROKER_ADMIN','PASSWORD_RESET','RENEWAL_REMINDER',
    'KYC_APPROVED','KYC_REJECTED','ACCOUNT_OPENED','DEPOSIT_CONFIRMED',
    'WITHDRAWAL_REQUESTED','WITHDRAWAL_PROCESSED','GENERIC_ACTIVITY'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EmailDraftStatus" AS ENUM ('PENDING','SENT','ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "EmailDraft" (
  "id"        TEXT PRIMARY KEY,
  "tenantId"  TEXT REFERENCES "Tenant"("id") ON DELETE CASCADE,
  "kind"      "EmailDraftKind" NOT NULL,
  "status"    "EmailDraftStatus" NOT NULL DEFAULT 'PENDING',
  "toEmail"   TEXT NOT NULL,
  "toName"    TEXT,
  "subject"   TEXT NOT NULL,
  "htmlBody"  TEXT NOT NULL,
  "textBody"  TEXT,
  "context"   JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdBy" TEXT,
  "sentAt"    TIMESTAMP(3),
  "sentBy"    TEXT
);
CREATE INDEX IF NOT EXISTS "EmailDraft_tenantId_status_idx"  ON "EmailDraft" ("tenantId","status");
CREATE INDEX IF NOT EXISTS "EmailDraft_kind_createdAt_idx"   ON "EmailDraft" ("kind","createdAt");

COMMIT;
