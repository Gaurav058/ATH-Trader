-- Phase 3.5 backend runtime alignment for FeedProvider and TenantFeedBinding only.
-- Keeps the migration limited to Phase 2/3 provider governance and tenant binding activation.

-- Add backend-only provider governance and runtime activation fields.
ALTER TABLE "FeedProvider"
  ADD COLUMN IF NOT EXISTS "capabilityFlags" JSONB,
  ADD COLUMN IF NOT EXISTS "credentialRef" TEXT,
  ADD COLUMN IF NOT EXISTS "credentialUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "lastConnectionTestAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastConnectionTestDetail" TEXT,
  ADD COLUMN IF NOT EXISTS "lastConnectionTestStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "providerKey" TEXT,
  ADD COLUMN IF NOT EXISTS "runtimeConfig" JSONB;

-- Add tenant binding policy fields needed for provider-aware runtime selection.
ALTER TABLE "TenantFeedBinding"
  ADD COLUMN IF NOT EXISTS "environment" "Environment" NOT NULL DEFAULT 'PROD',
  ADD COLUMN IF NOT EXISTS "isDefault" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "overridePolicy" TEXT;

-- Replace the legacy uniqueness contract with the new environment-aware binding key.
CREATE UNIQUE INDEX IF NOT EXISTS "TenantFeedBinding_tenantId_providerId_environment_key"
  ON "TenantFeedBinding"("tenantId", "providerId", "environment");
