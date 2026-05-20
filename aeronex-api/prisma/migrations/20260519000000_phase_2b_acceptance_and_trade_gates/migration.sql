-- Phase 2B migration — Patches 11 + 12
--
-- Patch 11 (M2): TraderAgreementAcceptance — per-acceptance immutable
-- receipt row. Pairs with existing User.acceptedTraderAgreementVersion
-- (which keeps "current state") to provide audit-grade history.
--
-- Patch 12 (M4): per-symbol lot bounds on SymbolMaster +
-- per-account-group max-volume / allowed-order-types on AccountGroup.
-- Both feed into POST /api/trades gates.

-- ── Patch 11 ──────────────────────────────────────────────────
CREATE TABLE "TraderAgreementAcceptance" (
    "id"            TEXT NOT NULL,
    "userId"        TEXT NOT NULL,
    "tenantId"      TEXT NOT NULL,
    "version"       INTEGER NOT NULL,
    "acceptedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip"            TEXT,
    "userAgent"     TEXT,
    "agreementHash" TEXT,

    CONSTRAINT "TraderAgreementAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TraderAgreementAcceptance_userId_version_key"
    ON "TraderAgreementAcceptance"("userId", "version");

CREATE INDEX "TraderAgreementAcceptance_tenantId_acceptedAt_idx"
    ON "TraderAgreementAcceptance"("tenantId", "acceptedAt");

CREATE INDEX "TraderAgreementAcceptance_userId_acceptedAt_idx"
    ON "TraderAgreementAcceptance"("userId", "acceptedAt");

ALTER TABLE "TraderAgreementAcceptance"
    ADD CONSTRAINT "TraderAgreementAcceptance_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TraderAgreementAcceptance"
    ADD CONSTRAINT "TraderAgreementAcceptance_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Patch 12 — SymbolMaster lot bounds ────────────────────────
ALTER TABLE "SymbolMaster"
    ADD COLUMN "minLot"  DECIMAL(12, 4),
    ADD COLUMN "maxLot"  DECIMAL(14, 4),
    ADD COLUMN "lotStep" DECIMAL(12, 4);

-- ── Patch 12 — AccountGroup gating ────────────────────────────
ALTER TABLE "AccountGroup"
    ADD COLUMN "maxVolume"         DECIMAL(14, 4),
    ADD COLUMN "allowedOrderTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
