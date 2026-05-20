# Phase 2E — Schema Migration (additive only)

**File:** `REMEDIATION-PATCHES-2026-05-19/10-PHASE-2E-SCHEMA-MIGRATION.md`
**Date:** 2026-05-19
**Scope:** Additive schema changes required by Phase 2E modules. No existing model is renamed, no existing field is dropped, no existing column type is changed. Safe to apply against a populated production database.
**Repo:** `aeronex-api`
**Migration name:** `20260519140000_phase_2e_xccy_and_ai_command_log`

---

## 1. Why this migration exists

Phase 2E adds three things to the schema, all required by the missing modules identified in `00-FINAL-DOUBLE-VALIDATION-REPORT.md`:

| Addition | Required by | Risk class |
|---|---|---|
| `SymbolMaster.quoteCurrency`, `SymbolMaster.baseCurrency` (both nullable) | Module 14 — Cross-currency realised P&L conversion in `POST /api/trades/[id]/close` | **Low.** Optional columns with default NULL. Existing rows unaffected. Code reads them with a `?? "USD"` fallback so behaviour is unchanged until they're populated. |
| `AICommandStatus` enum + `AICommandLog` model | Module 19 — `POST /api/ai/execute`, `GET /api/ai/recent`, `GET /api/ai/execution-history` (AI Console real execute path + history) | **Low.** Brand-new model, no FKs onto existing rows. Cascading deletes only delete log rows when the parent User/Tenant is deleted. |
| `User.aiCommandLogs` back-relation, `Tenant.aiCommandLogs` back-relation | Prisma requires both sides of a relation declared. Pure schema-side declarations — no SQL change beyond the FK columns already in `AICommandLog`. | **Zero.** Prisma-only. |

Existing infrastructure is untouched:

- `User`, `Tenant`, `Trade`, `Account`, `Transaction`, `AuditEntry`, `Quote`, `RateLimitBucket`, all governance models — **no edits**.
- Existing `SymbolMaster` columns (`code`, `description`, `group`, `pipSize`, `contractSize`, `digits`, `status`, `tenantsMapped`, `health`, `minLot`, `maxLot`, `lotStep`) — **no edits**.
- All existing indexes — **no edits**.

---

## 2. The `schema.prisma` diff

These are the **only three** edits to apply to `aeronex-api/prisma/schema.prisma`. Apply them in place. Nothing else in the file changes.

### 2.1 — `SymbolMaster` (around lines 978-995)

Add two nullable string columns to the **bottom** of the existing model. Do not reorder or remove any existing field.

```prisma
model SymbolMaster {
  code          String       @id
  description   String
  group         SymbolGroup
  pipSize       Decimal      @db.Decimal(14, 8)
  contractSize  Int
  digits        Int
  status        String       @default("ACTIVE")
  tenantsMapped Int          @default(0)
  health        SymbolHealth @default(HEALTHY)
  minLot        Decimal?     @db.Decimal(12, 4)
  maxLot        Decimal?     @db.Decimal(14, 4)
  lotStep       Decimal?     @db.Decimal(12, 4)

  // Phase 2E (Module 14) — Cross-currency realised P&L.
  // baseCurrency and quoteCurrency describe the FX pair the symbol
  // settles in. Both nullable for backwards-compat: rows with NULL
  // are treated as "no conversion needed" by lib/fx.ts (P&L is
  // assumed to already be in the account's base currency).
  baseCurrency  String?
  quoteCurrency String?
}
```

### 2.2 — New `AICommandStatus` enum

Insert immediately above the new `AICommandLog` model (placement-agnostic; recommend just after `SymbolHealth` near line 976 or in a new "AI" section after the governance block):

```prisma
// ─────────────────────────────────────────────────────────────
// AI / NATURAL-LANGUAGE COMMANDS  (Phase 2E — Module 19)
// ─────────────────────────────────────────────────────────────

enum AICommandStatus {
  PARSED          // /api/ai/intent ran successfully
  EXECUTED        // /api/ai/execute fanned out to the real trade route
  REJECTED        // failed dual-check or low confidence
  FAILED          // execute target call returned non-2xx
  STEPUP_REQUIRED // execute blocked pending 2FA
}
```

### 2.3 — New `AICommandLog` model

Insert immediately after the new enum:

```prisma
model AICommandLog {
  id           String          @id @default(cuid())
  at           DateTime        @default(now())

  // Actor who issued the command (always a real authenticated user).
  userId       String
  user         User            @relation(fields: [userId], references: [id], onDelete: Cascade)

  // Tenant scope (nullable for cross-tenant InfraOS calls in the future).
  tenantId     String?
  tenant       Tenant?         @relation(fields: [tenantId], references: [id], onDelete: Cascade)

  // The original natural-language prompt the user typed.
  prompt       String          @db.Text

  // The structured intent returned by /api/ai/intent.
  // Stored as JSON so we can replay or re-audit. Schema mirrors
  // the ParsedIntent type in src/app/api/ai/intent/route.ts.
  intent       Json

  // Outcome.
  status       AICommandStatus @default(PARSED)

  // If status = EXECUTED, this is the Trade row that was created.
  resultTradeId String?

  // Free-form note (rationale, error message, etc.).
  note         String?         @db.Text

  // Audit linkage.
  auditEntryId String?

  @@index([tenantId, at])
  @@index([userId, at])
}
```

### 2.4 — Back-relations on `User` and `Tenant`

Add **one line** to the `User` model (near line 42, alongside existing back-relations such as `auditEntries`, `accounts`, etc.):

```prisma
  aiCommandLogs AICommandLog[]
```

Add **one line** to the `Tenant` model (near line 177, alongside existing back-relations):

```prisma
  aiCommandLogs AICommandLog[]
```

Both are pure Prisma-side declarations — no extra SQL.

---

## 3. The raw SQL migration

If applying via `prisma migrate dev` the SQL below is what Prisma will generate. If applying via `prisma migrate resolve` / hand-rolled deploy, paste this file directly.

**Path:** `aeronex-api/prisma/migrations/20260519140000_phase_2e_xccy_and_ai_command_log/migration.sql`

```sql
-- Phase 2E — additive: x-ccy P&L columns + AICommandLog
-- Safe on populated DB. All adds are nullable / new.

-- 1) SymbolMaster: add base/quote currency (nullable)
ALTER TABLE "SymbolMaster"
  ADD COLUMN "baseCurrency"  TEXT,
  ADD COLUMN "quoteCurrency" TEXT;

-- 2) AICommandStatus enum
CREATE TYPE "AICommandStatus" AS ENUM (
  'PARSED',
  'EXECUTED',
  'REJECTED',
  'FAILED',
  'STEPUP_REQUIRED'
);

-- 3) AICommandLog table
CREATE TABLE "AICommandLog" (
  "id"            TEXT NOT NULL,
  "at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId"        TEXT NOT NULL,
  "tenantId"      TEXT,
  "prompt"        TEXT NOT NULL,
  "intent"        JSONB NOT NULL,
  "status"        "AICommandStatus" NOT NULL DEFAULT 'PARSED',
  "resultTradeId" TEXT,
  "note"          TEXT,
  "auditEntryId"  TEXT,

  CONSTRAINT "AICommandLog_pkey" PRIMARY KEY ("id")
);

-- 4) FKs (match the cascade behaviour of sibling models)
ALTER TABLE "AICommandLog"
  ADD CONSTRAINT "AICommandLog_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AICommandLog"
  ADD CONSTRAINT "AICommandLog_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- 5) Hot-path indexes
CREATE INDEX "AICommandLog_tenantId_at_idx" ON "AICommandLog" ("tenantId", "at");
CREATE INDEX "AICommandLog_userId_at_idx"   ON "AICommandLog" ("userId",   "at");
```

---

## 4. Apply runbook

> **All commands run from `aeronex-api/`.** Do **not** run them from the repo root.

### 4.1 — Local / staging (dev workflow)

```bash
# 1. Pull latest main, install
git pull
pnpm install

# 2. Verify schema diff matches §2 above
git diff prisma/schema.prisma

# 3. Generate the migration (Prisma writes the SQL itself —
#    cross-check it against §3 above; it should be identical
#    except for whitespace).
pnpm exec prisma migrate dev --name phase_2e_xccy_and_ai_command_log

# 4. Regenerate the typed client
pnpm exec prisma generate

# 5. Typecheck the whole API
pnpm exec tsc --noEmit
```

Expected typecheck result: **passes**. The new fields are optional / on a new model, so no existing call-sites break.

### 4.2 — Production (deploy workflow)

```bash
# Prereq: branch merged to main, CI green, all four portals built.

# 1. Snapshot the prod DB before migrating.
#    Neon -> Branches -> "Create branch from production".
#    Save the branch ID into the change-record.

# 2. Run the migration in prod-shaped staging first.
DATABASE_URL=$STAGING_URL pnpm exec prisma migrate deploy

# 3. Run smoke (see §6).

# 4. Apply to prod.
DATABASE_URL=$PROD_URL pnpm exec prisma migrate deploy

# 5. Sanity-check.
DATABASE_URL=$PROD_URL pnpm exec prisma db execute \
  --stdin <<'SQL'
  SELECT column_name FROM information_schema.columns
   WHERE table_name = 'SymbolMaster'
     AND column_name IN ('baseCurrency','quoteCurrency');
  SELECT to_regclass('"AICommandLog"');
  SELECT enum_range(NULL::"AICommandStatus");
SQL
```

Expected output:

```
column_name
-----------
baseCurrency
quoteCurrency

to_regclass
-----------
AICommandLog

enum_range
-----------
{PARSED,EXECUTED,REJECTED,FAILED,STEPUP_REQUIRED}
```

If any of the three checks above is empty, **stop and roll back** (see §5).

---

## 5. Rollback runbook

This migration is **reversible without data loss** because every change is additive.

```sql
-- 1) Drop the new table + enum
DROP TABLE IF EXISTS "AICommandLog";
DROP TYPE  IF EXISTS "AICommandStatus";

-- 2) Drop the two new SymbolMaster columns
--    (only safe if no application code has started writing them yet
--     — confirm by grepping for `quoteCurrency` / `baseCurrency`
--     in deployed bundle).
ALTER TABLE "SymbolMaster"
  DROP COLUMN IF EXISTS "quoteCurrency",
  DROP COLUMN IF EXISTS "baseCurrency";

-- 3) Mark Prisma migration as rolled back
DELETE FROM "_prisma_migrations"
 WHERE migration_name = '20260519140000_phase_2e_xccy_and_ai_command_log';
```

If any rows already exist in `AICommandLog` at rollback time you'll lose those audit-log rows — they should be tiny (single-digit hours of execute traffic at worst) and the parent `AuditEntry` rows still survive in `AuditEntry`, so the trade record itself is not lost.

---

## 6. Smoke checks (post-migrate, pre-feature)

These confirm the migration is healthy **before** any Phase 2E application code is shipped. They should all pass on a freshly migrated DB with zero feature code deployed.

```bash
# 1. Prisma schema is in sync
pnpm exec prisma migrate status

# 2. Insert a synthetic row to confirm the new model works,
#    then delete it.
pnpm exec prisma db execute --stdin <<'SQL'
  INSERT INTO "AICommandLog" ("id","userId","prompt","intent","status")
  VALUES ('smoke_$(date +%s)', (SELECT id FROM "User" LIMIT 1),
          'smoke test', '{}'::jsonb, 'PARSED');
  DELETE FROM "AICommandLog" WHERE id LIKE 'smoke_%';
SQL

# 3. Populate baseCurrency/quoteCurrency for EURUSD only —
#    leaves every other symbol with NULL and confirms the
#    nullable contract behaves correctly.
pnpm exec prisma db execute --stdin <<'SQL'
  UPDATE "SymbolMaster"
     SET "baseCurrency"  = 'EUR',
         "quoteCurrency" = 'USD'
   WHERE code = 'EURUSD';
SQL
```

After (3), the existing close-trade endpoint **must continue to work identically** for every other symbol — because the application code consuming these columns has not been deployed yet, the columns are purely passive.

---

## 7. Persona sign-offs (required before feature code rolls)

| Persona | What they check | Pass criteria |
|---|---|---|
| **AJ (Tech)** | Migration runs clean in staging, typecheck passes, `prisma migrate status` shows zero drift | All three checks green |
| **GS (UX)** | No UI surface affected by schema alone | Smoke browse of all four portals shows zero regression |
| **ZS (Security)** | New `AICommandLog` has `tenantId` scoping + cascade FK, no PII columns added | Confirmed in `schema.prisma` review |
| **FM (Finance)** | `SymbolMaster.quoteCurrency`/`baseCurrency` are *optional* and existing close-trade math is unchanged when both are NULL | Confirmed by re-running an EURUSD close before and after — P&L identical to the cent |
| **Sara (Mobile/QA)** | No mobile build affected (migration is server-side only) | iOS + Android smoke unchanged |

---

## 8. What this migration does **not** do

Out of scope (handled in subsequent Phase 2E patch files):

- Wiring `convertToBase` into `pricing.ts` or `trades/[id]/close/route.ts` — code change, not schema.
- Implementing `POST /api/ai/execute`, `GET /api/ai/recent`, `GET /api/ai/execution-history` — those write to `AICommandLog` but their code is a separate patch.
- Backfilling `baseCurrency`/`quoteCurrency` for symbols beyond EURUSD — seeded separately once Module 14 is validated end-to-end.
- The sandbox-status UI card (Module 18), the approvals aggregator, or the mobile close-trade modal — all UI / route changes, no schema dependency.

---

## 9. Sign-off block (paste into the change record)

```
Migration:        20260519140000_phase_2e_xccy_and_ai_command_log
Author:           Phase 2E surgical-fix track
Scope:            Additive only — 2 nullable columns + 1 new enum + 1 new table
Existing rows:    UNCHANGED
Existing indexes: UNCHANGED
Rollback:         Reversible (drop table + enum + 2 columns)
Pre-deploy DB snapshot: Neon branch ID = ____________________
Applied to staging:     ____ / ____ / 2026  by ____________
Applied to production:  ____ / ____ / 2026  by ____________
AJ sign-off:    ____________
GS sign-off:    ____________
ZS sign-off:    ____________
FM sign-off:    ____________
Sara sign-off:  ____________
```

---

**End of Phase 2E schema migration spec.**
The follow-on patches (X-ccy code, AI execute backend, sandbox UI card, approvals aggregator, mobile modal) all assume this migration has applied cleanly. None of them write to existing tables in a way that requires further schema change.
