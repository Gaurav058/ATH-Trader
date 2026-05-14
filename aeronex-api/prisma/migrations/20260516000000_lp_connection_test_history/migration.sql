-- LP connection-test history — append-only audit trail of probe outcomes.
--
-- Each call to runLpConnectionTest() writes one row here in addition to
-- stamping the latest result on LiquidityProvider. Operators get a timeline of
-- probes (who, when, status, adapter diagnostics) which is invaluable when
-- correlating connection flaps with credential rotations or runtime-config
-- edits.
--
-- Forward-only DDL; no backfill is needed because the table starts empty and
-- the LiquidityProvider columns (lastConnectionTestAt / Status / Detail)
-- continue to surface the most-recent result for the existing UI.

CREATE TABLE IF NOT EXISTS "LpConnectionTestRun" (
  "id"             TEXT        NOT NULL,
  "lpId"           TEXT        NOT NULL,
  "testedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status"         TEXT        NOT NULL,
  "ok"             BOOLEAN     NOT NULL,
  "detail"         TEXT        NOT NULL,
  "providerKey"    TEXT,
  "protocolDetail" JSONB,
  "actorUserId"    TEXT,
  "actorLabel"     TEXT,
  CONSTRAINT "LpConnectionTestRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LpConnectionTestRun_lpId_testedAt_idx"
  ON "LpConnectionTestRun" ("lpId", "testedAt" DESC);

ALTER TABLE "LpConnectionTestRun"
  ADD CONSTRAINT "LpConnectionTestRun_lpId_fkey"
  FOREIGN KEY ("lpId") REFERENCES "LiquidityProvider"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
