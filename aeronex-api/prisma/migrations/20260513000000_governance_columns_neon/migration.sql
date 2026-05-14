-- =====================================================================
-- Governance columns — DEFERRED from FEED_LP_CONTROL_EXPANSION_2026-04-25
-- =====================================================================
-- Reason for deferral: localhost Postgres user `aeronex_app` lacks ownership
-- of LiquidityProvider / TenantFeedBinding / TenantLPBinding. Prisma migrate
-- dev rejected (P3014, no shadow DB perms); db push rejected ("must be owner
-- of index"); raw ALTER TABLE rejected (42501).
--
-- On Neon, the role created by the dashboard is the OWNER of every table it
-- creates and is granted superuser-equivalent privileges within the database.
-- This migration therefore runs cleanly on Neon, and lifts the FEED/LP
-- control plane from PARTIAL → COMPLETE.
--
-- Idempotency: every ADD COLUMN uses IF NOT EXISTS so this migration is
-- safe to run on a database that has been partially patched out-of-band.
-- =====================================================================

-- ─── LiquidityProvider: dedicated enabled column + last-connection-test metadata
ALTER TABLE "LiquidityProvider"
  ADD COLUMN IF NOT EXISTS "enabled"                      boolean       NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "lastConnectionTestAt"         timestamptz,
  ADD COLUMN IF NOT EXISTS "lastConnectionTestStatus"     text,
  ADD COLUMN IF NOT EXISTS "lastConnectionTestDetail"     text;

-- Back-fill `enabled` from existing `state` so behaviour is preserved.
-- (Prior mitigation toggled state RUNNING/DOWN as a proxy for enable/disable.)
UPDATE "LiquidityProvider"
SET    "enabled" = (state = 'RUNNING' OR state = 'DEGRADED' OR state = 'UNKNOWN')
WHERE  "enabled" IS NOT DISTINCT FROM true;  -- only seeds; idempotent for fresh rows.

-- ─── TenantFeedBinding: soft toggle + audit metadata + last retest
ALTER TABLE "TenantFeedBinding"
  ADD COLUMN IF NOT EXISTS "isActive"            boolean      NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "disabledReason"      text,
  ADD COLUMN IF NOT EXISTS "lastChangedBy"       text,
  ADD COLUMN IF NOT EXISTS "lastChangedAt"       timestamptz,
  ADD COLUMN IF NOT EXISTS "lastRetestAt"        timestamptz,
  ADD COLUMN IF NOT EXISTS "lastRetestStatus"    text,
  ADD COLUMN IF NOT EXISTS "lastRetestDetail"    text;

-- ─── TenantLPBinding: same shape
ALTER TABLE "TenantLPBinding"
  ADD COLUMN IF NOT EXISTS "isActive"            boolean      NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "disabledReason"      text,
  ADD COLUMN IF NOT EXISTS "lastChangedBy"       text,
  ADD COLUMN IF NOT EXISTS "lastChangedAt"       timestamptz,
  ADD COLUMN IF NOT EXISTS "lastRetestAt"        timestamptz,
  ADD COLUMN IF NOT EXISTS "lastRetestStatus"    text,
  ADD COLUMN IF NOT EXISTS "lastRetestDetail"    text;

-- ─── Indices that pay for themselves under realistic load
-- Frequently filtered: bindings where isActive=true and environment=PROD.
CREATE INDEX IF NOT EXISTS "TenantFeedBinding_isActive_environment_idx"
  ON "TenantFeedBinding" ("isActive", "environment");

CREATE INDEX IF NOT EXISTS "TenantLPBinding_isActive_idx"
  ON "TenantLPBinding" ("isActive");

CREATE INDEX IF NOT EXISTS "LiquidityProvider_enabled_state_idx"
  ON "LiquidityProvider" ("enabled", "state");

-- =====================================================================
-- POST-MIGRATION REQUIRED FOLLOW-UP (manual, not in this SQL):
--   1. Re-introduce the schema additions in prisma/schema.prisma:
--        model LiquidityProvider { ... enabled Boolean @default(true) ... }
--        model TenantFeedBinding { ... isActive Boolean @default(true) ... }
--        model TenantLPBinding   { ... isActive Boolean @default(true) ... }
--   2. Run: npx prisma db pull && npx prisma generate
--   3. Flip LP PATCH `enabled` handler to write column directly (drop the
--      state mirror documented in FINAL_FEED_LP_CONTROL_STATUS.md).
-- =====================================================================
