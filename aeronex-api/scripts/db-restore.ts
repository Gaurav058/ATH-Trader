#!/usr/bin/env tsx
/**
 * AeroNex Database Restore Script
 *
 * Restores a PostgreSQL database from a pg_dump backup file.
 * Supports both plain SQL (.sql) and custom format (.dump) backups.
 *
 * Usage:
 *   npx tsx scripts/db-restore.ts backups/aeronex-2026-04-19.dump
 *   npx tsx scripts/db-restore.ts backups/aeronex-2026-04-19.sql
 *
 * DANGER: This will DROP all existing data and replace it with the backup.
 *
 * Prerequisites:
 *   - psql and pg_restore must be available in PATH
 *   - DATABASE_URL must be set in .env or environment
 */

import { execSync } from "child_process";
import path from "path";
import fs from "fs";

// Load DATABASE_URL from .env
const envPath = path.resolve(__dirname, "../.env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  for (const line of lines) {
    const match = line.match(/^([A-Z_]+)=["']?(.+?)["']?$/);
    if (match) process.env[match[1]] = match[2];
  }
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL is not set. Check your .env file.");
  process.exit(1);
}

// Parse arguments
const backupFile = process.argv[2];
if (!backupFile) {
  console.error("Usage: npx tsx scripts/db-restore.ts <backup-file>");
  console.error("  Example: npx tsx scripts/db-restore.ts backups/aeronex-2026-04-19.dump");
  process.exit(1);
}

const resolvedPath = path.resolve(backupFile);
if (!fs.existsSync(resolvedPath)) {
  console.error(`ERROR: Backup file not found: ${resolvedPath}`);
  process.exit(1);
}

const isSQL = resolvedPath.endsWith(".sql");

console.log(`AeroNex Database Restore`);
console.log(`───────────────────────`);
console.log(`Source:  ${resolvedPath}`);
console.log(`Format:  ${isSQL ? "Plain SQL" : "Custom (pg_restore)"}`);
console.log(`Started: ${new Date().toISOString()}`);
console.log();
console.log(`WARNING: This will REPLACE all existing data in the database.`);
console.log(`         Press Ctrl+C within 5 seconds to abort.`);
console.log();

// Give the operator 5 seconds to abort
const wait = (ms: number) => execSync(`sleep ${ms / 1000}`);
try { wait(5000); } catch { /* interrupted — continue */ }

try {
  if (isSQL) {
    // Plain SQL: use psql
    const cmd = `psql "${DATABASE_URL}" --file="${resolvedPath}" --single-transaction`;
    execSync(cmd, { stdio: "inherit" });
  } else {
    // Custom format: use pg_restore
    const cmd = `pg_restore "${DATABASE_URL}" --clean --if-exists --verbose "${resolvedPath}"`;
    execSync(cmd, { stdio: "inherit" });
  }

  console.log();
  console.log(`Restore completed successfully.`);
  console.log();
  console.log(`Next steps:`);
  console.log(`  1. Run: npx prisma migrate deploy   (apply any pending migrations)`);
  console.log(`  2. Run: npx prisma generate          (regenerate client)`);
  console.log(`  3. Restart all services`);
} catch (err) {
  console.error("Restore FAILED:", (err as Error).message);
  console.error("The database may be in an inconsistent state. Check the error above.");
  process.exit(1);
}
