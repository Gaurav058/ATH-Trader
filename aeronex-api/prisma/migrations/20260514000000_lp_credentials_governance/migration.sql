-- LP credential governance — credentials-management PRD Phase 2 schema.
--
-- Mirrors the FeedProvider credentialRef / providerKey / runtimeConfig /
-- capabilityFlags / credentialUpdatedAt model so the same audit-safe pattern
-- applies to liquidity providers (FIX endpoints, REST adapters, MT5 bridges).
--
-- All columns are nullable so existing rows keep working untouched. Safe to
-- run forward on prod without backfill.

ALTER TABLE "LiquidityProvider"
  ADD COLUMN IF NOT EXISTS "providerKey"         TEXT,
  ADD COLUMN IF NOT EXISTS "credentialRef"       TEXT,
  ADD COLUMN IF NOT EXISTS "credentialUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "runtimeConfig"       JSONB,
  ADD COLUMN IF NOT EXISTS "capabilityFlags"     JSONB;

-- Helpful index for governance queries that filter by providerKey (e.g. count
-- LPs running a particular adapter or look up by registered runtime).
CREATE INDEX IF NOT EXISTS "LiquidityProvider_providerKey_idx"
  ON "LiquidityProvider" ("providerKey");
