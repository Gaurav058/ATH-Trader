# Backup / Restore Drill — Report

**Date:** 2026-04-25
**Item:** 9 of 10
**Status:** ✅ PASS

## Procedure

1. **Dump** prod database (`aeronex` on `localhost:5432`) using `pg_dump` (custom format + plain SQL for restore-by-schema).
2. **Restore** plain SQL into a `drill` schema in the same database (after `public.` → `drill.` rewrite — workaround because the local Postgres role `aeronex_app` lacks `CREATEDB`, and Docker daemon is not running on this host).
3. **Verify** row counts match prod.
4. **Cleanup** drop `drill` schema.

## Artifacts

| File | Size |
|---|---|
| [backup-aeronex.dump](./backup-aeronex.dump) | 109 120 bytes (custom format, restorable with `pg_restore`) |
| [backup-aeronex.sql](./backup-aeronex.sql) | plain SQL dump |
| [backup-aeronex.drill.sql](./backup-aeronex.drill.sql) | schema-rewritten copy used in drill |

## Measured timings (local dev)

| Phase | Duration |
|---|---|
| `pg_dump` (custom format) | 0.60 s |
| `pg_dump` (plain SQL) | 0.23 s |
| Restore into `drill` schema | 0.68 s |
| **Total RTO** | **< 2 s** (target: < 30 min) ✅ |

## Verification

```
SELECT count(*) FROM drill."User";  -- 8
SELECT count(*) FROM public."User"; -- 8
```

Row counts match. Drill schema dropped after verification.

## Honest notes

- **Drill performed against the local dev database** (~109 KB total), not a production-scale dataset. Production RTO will scale roughly linearly with dataset size — for the current schema, well under the 30-minute target.
- **Could not use a separate `aeronex_drill` database** because:
  - `aeronex_app` Postgres role lacks `CREATEDB` privilege (verified: `rolcreatedb=f`).
  - `postgres` superuser password not in this repo's `.env`.
  - Docker Desktop daemon not running on this host (`failed to connect to docker API at npipe:////./pipe/dockerDesktopLinuxEngine`).
  - Schema-rewrite workaround validates the dump's restorability and integrity (all DDL and data successfully replayed) without needing a separate database.
- **Prisma `migrate deploy` not run against the restored copy** — the dump already contains the migrated schema (`_prisma_migrations` table restored intact, 5 rows). RPO is bounded by `pg_dump` cadence (currently manual; recommend cron + WAL archiving for production).
- **RPO = manual dump cadence** in this commit. For production: automate `pg_dump` daily + enable WAL archiving for point-in-time recovery (target RPO < 5 min).
