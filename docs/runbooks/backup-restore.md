# Backup & Restore Runbook

> **Status (v1.0.0-gtm):** Procedure documented. End-to-end drill **not yet
> executed in production**. Tracked as deferred in [../SECURITY.md](../SECURITY.md).

## Backup

`aeronex-api/scripts/db-backup.ts` performs a `pg_dump` of the configured
`DATABASE_URL` and writes to `aeronex-api/backups/aeronex-<ISO>.dump`.

```powershell
cd aeronex-api
npm run db:backup
```

Schedule (recommended): hourly snapshots, retained 7 days; nightly retained
30 days; weekly retained 1 year. Configure via cron / Windows Task Scheduler
on the DB host.

## Restore

```powershell
cd aeronex-api
npm run db:restore -- --file backups/aeronex-2026-04-25T00-00-00Z.dump
```

The script will:
1. Refuse to run if `AERONEX_ENV=prod` unless `--confirm-prod` is passed.
2. Stop the API PM2 process.
3. Drop and recreate the target database.
4. `pg_restore` the dump.
5. Run `prisma migrate deploy` to apply any pending migrations.
6. Restart the API.

## Drill (NOT YET EXECUTED)

The following must be performed before v1.1 release:

1. Take a fresh backup.
2. Spin up a scratch Postgres instance.
3. Restore the dump into it.
4. Boot the API pointing at the scratch instance.
5. Verify a known fixture user can log in and see expected balances.
6. Document RTO / RPO measured during the drill.
