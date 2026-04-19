#!/usr/bin/env tsx
/**
 * AeroNex Database Backup Script
 *
 * Creates a timestamped pg_dump backup of the PostgreSQL database.
 * Supports both plain SQL and custom format (for pg_restore).
 *
 * Usage:
 *   npx tsx scripts/db-backup.ts                    # Custom format (recommended)
 *   npx tsx scripts/db-backup.ts --format=sql       # Plain SQL
 *   npx tsx scripts/db-backup.ts --output=./my.dump # Custom output path
 *
 * Prerequisites:
 *   - pg_dump must be available in PATH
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
const args = process.argv.slice(2);
const formatArg = args.find((a) => a.startsWith("--format="));
const outputArg = args.find((a) => a.startsWith("--output="));
const format = formatArg?.split("=")[1] ?? "custom";

// Generate timestamped filename
const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const ext = format === "sql" ? ".sql" : ".dump";
const backupDir = path.resolve(__dirname, "../backups");
const outputPath = outputArg?.split("=")[1] ?? path.join(backupDir, `aeronex-${timestamp}${ext}`);

// Ensure backup directory exists
fs.mkdirSync(backupDir, { recursive: true });

// Build pg_dump command
const formatFlag = format === "sql" ? "--format=plain" : "--format=custom";
const cmd = `pg_dump "${DATABASE_URL}" ${formatFlag} --verbose --file="${outputPath}"`;

console.log(`AeroNex Database Backup`);
console.log(`──────────────────────`);
console.log(`Format:  ${format}`);
console.log(`Output:  ${outputPath}`);
console.log(`Started: ${new Date().toISOString()}`);
console.log();

try {
  execSync(cmd, { stdio: "inherit" });
  const stats = fs.statSync(outputPath);
  const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
  console.log();
  console.log(`Backup completed successfully.`);
  console.log(`File size: ${sizeMB} MB`);
  console.log(`Path: ${outputPath}`);
} catch (err) {
  console.error("Backup FAILED:", (err as Error).message);
  process.exit(1);
}
