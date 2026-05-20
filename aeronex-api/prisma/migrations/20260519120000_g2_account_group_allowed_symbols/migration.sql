-- G2 (Phase 2D) — AccountGroup.allowedSymbols
-- Per-group symbol whitelist consulted by POST /api/trades. An empty array
-- means "all symbols allowed" so existing groups continue to behave as before.
ALTER TABLE "AccountGroup"
  ADD COLUMN "allowedSymbols" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
