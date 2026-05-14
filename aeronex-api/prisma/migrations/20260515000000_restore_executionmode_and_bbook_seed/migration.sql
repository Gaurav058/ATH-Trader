-- Restore v1.1.0 (originally migration 20260428120908) on top of the
-- May 13 governance columns migration. This is idempotent so it is safe
-- to re-run, and it preserves any existing rows.

-- Tenant.executionMode (default "A-book")
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "executionMode" TEXT NOT NULL DEFAULT 'A-book';

-- TenantLPBinding.executionMode (nullable per-binding override)
ALTER TABLE "TenantLPBinding"
  ADD COLUMN IF NOT EXISTS "executionMode" TEXT;

-- Virtual internal B-book LP. Idempotent on conflict.
INSERT INTO "LiquidityProvider" (
  "id", "name", "region", "environment", "bridge", "state",
  "avgSpread", "rejectRate", "slippageBps", "routePolicies"
)
VALUES (
  'INTERNAL_BBOOK', 'Broker (B-book)', 'Internal', 'PROD', 'PROPRIETARY',
  'RUNNING', 0, 0, 0, 0
)
ON CONFLICT ("id") DO NOTHING;

-- Four global SystemConfig switch rows. Deterministic ids so partial
-- replays remain stable. Idempotent.
INSERT INTO "SystemConfig" (
  "id", "tenantId", "tier", "key", "value",
  "region", "environment", "expiresAt", "updatedById",
  "createdAt", "updatedAt"
)
VALUES
  ('sysc_mt5_connector_enabled',       NULL, 'GLOBAL', 'mt5_connector_enabled',       'false', NULL, NULL, NULL, NULL, NOW(), NOW()),
  ('sysc_mt5_connector_prod_eligible', NULL, 'GLOBAL', 'mt5_connector_prod_eligible', 'false', NULL, NULL, NULL, NULL, NOW(), NOW()),
  ('sysc_bbook_execution_enabled',     NULL, 'GLOBAL', 'bbook_execution_enabled',     'false', NULL, NULL, NULL, NULL, NOW(), NOW()),
  ('sysc_data_reset_enabled',          NULL, 'GLOBAL', 'data_reset_enabled',          'false', NULL, NULL, NULL, NULL, NOW(), NOW())
ON CONFLICT DO NOTHING;
