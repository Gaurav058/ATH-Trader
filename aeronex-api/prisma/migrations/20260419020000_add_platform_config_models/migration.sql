-- Migration: add_platform_config_models
-- Adds: TenantBranding, SmtpConfig, SubscriptionPlan, PspConfig, SystemConfig, EmailTemplate
-- Also adds: proofUrl to Deposit model

-- ─────────────────────────────────────────────────────────────
-- TENANT BRANDING (1:1 per tenant)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "TenantBranding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL DEFAULT 'Trading Terminal',
    "primary" TEXT NOT NULL DEFAULT '#3b82f6',
    "domain" TEXT,
    "wordmark" TEXT,
    "logoUrl" TEXT,
    "faviconUrl" TEXT,
    "cssVariables" TEXT,
    "preset" TEXT NOT NULL DEFAULT 'DARK',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantBranding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantBranding_tenantId_key" ON "TenantBranding"("tenantId");

ALTER TABLE "TenantBranding" ADD CONSTRAINT "TenantBranding_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- SMTP CONFIGURATION (1:1 per tenant)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "SmtpConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 587,
    "username" TEXT NOT NULL,
    "passwordEnc" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "encryption" TEXT NOT NULL DEFAULT 'TLS',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmtpConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SmtpConfig_tenantId_key" ON "SmtpConfig"("tenantId");

ALTER TABLE "SmtpConfig" ADD CONSTRAINT "SmtpConfig_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- SUBSCRIPTION PLANS
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthlyPrice" DECIMAL(14,2) NOT NULL,
    "features" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SubscriptionPlan_code_key" ON "SubscriptionPlan"("code");

-- ─────────────────────────────────────────────────────────────
-- PSP CONFIGURATION (N:1 per tenant)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "PspConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pspCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "connectionType" TEXT NOT NULL DEFAULT 'API',
    "status" TEXT NOT NULL DEFAULT 'INACTIVE',
    "apiKeyEnc" TEXT,
    "webhookUrl" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PspConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PspConfig_tenantId_pspCode_key" ON "PspConfig"("tenantId", "pspCode");
CREATE INDEX "PspConfig_tenantId_idx" ON "PspConfig"("tenantId");

ALTER TABLE "PspConfig" ADD CONSTRAINT "PspConfig_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- SYSTEM CONFIGURATION (tiered key-value store)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "SystemConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "tier" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "region" TEXT,
    "environment" TEXT,
    "expiresAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SystemConfig_tenantId_tier_key_region_environment_key"
    ON "SystemConfig"("tenantId", "tier", "key", "region", "environment");
CREATE INDEX "SystemConfig_tenantId_key_idx" ON "SystemConfig"("tenantId", "key");

-- ─────────────────────────────────────────────────────────────
-- EMAIL TEMPLATES (N:1 per tenant)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "bodyText" TEXT,
    "variables" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmailTemplate_tenantId_code_key" ON "EmailTemplate"("tenantId", "code");
CREATE INDEX "EmailTemplate_tenantId_idx" ON "EmailTemplate"("tenantId");

ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- DEPOSIT: add proofUrl column
-- ─────────────────────────────────────────────────────────────
ALTER TABLE "Deposit" ADD COLUMN "proofUrl" TEXT;
