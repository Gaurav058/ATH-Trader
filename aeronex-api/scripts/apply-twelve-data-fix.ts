/**
 * One-shot text edit: applies the Twelve Data freshness fix to
 *   src/lib/market-data/providers/twelve-data.ts
 *
 * What it changes:
 *   1. Adds `last_quote_at?: number | string;` to the TwelveQuoteResponse type
 *      (right after the existing `timestamp?: ...` line).
 *   2. Replaces the single-line updatedAt assignment inside getLatestQuotes
 *      with a three-way fallback that prefers last_quote_at, then timestamp,
 *      then datetime.
 *
 * Why: Twelve Data /quote returns `datetime` as a date-only string
 * ("2026-05-26") for FX, which our toIsoTimestamp parses to midnight UTC.
 * That made every FX quote look 9-24h stale. last_quote_at carries the live
 * tick epoch.
 *
 * Safe to re-run: it asserts the exact pre-edit text exists before writing.
 * If the file is already patched, it exits without writing.
 *
 * Dry-run: pass --check to verify the file is in a patchable state without
 * writing anything.
 *
 * After applying:
 *   git diff src/lib/market-data/providers/twelve-data.ts
 *   npx tsc --noEmit
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const FILE = resolve(__dirname, "..", "src/lib/market-data/providers/twelve-data.ts");
const CHECK_ONLY = process.argv.includes("--check");

const TYPE_FIND =
  "  datetime?: string;\n" +
  "  timestamp?: number | string;\n" +
  "  open?: string;\n";

const TYPE_REPLACE =
  "  datetime?: string;\n" +
  "  timestamp?: number | string;\n" +
  "  last_quote_at?: number | string;\n" +
  "  open?: string;\n";

const LINE_FIND =
  "      const updatedAt = data.datetime ? toIsoTimestamp(data.datetime) : toIsoTimestamp(data.timestamp ?? null);\n";

const LINE_REPLACE =
  "      // Prefer last_quote_at (live tick epoch). Fall back to timestamp\n" +
  "      // (session-open epoch); only use datetime as a last resort. For FX,\n" +
  "      // Twelve Data returns datetime as a date-only string (\"2026-05-26\")\n" +
  "      // which collapses to midnight UTC and looks 9-24h stale.\n" +
  "      const updatedAt = data.last_quote_at\n" +
  "        ? toIsoTimestamp(data.last_quote_at)\n" +
  "        : data.timestamp\n" +
  "          ? toIsoTimestamp(data.timestamp)\n" +
  "          : toIsoTimestamp(data.datetime ?? null);\n";

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify(obj));
}

function main() {
  const original = readFileSync(FILE, "utf8");

  const typeAlreadyPatched = original.includes("last_quote_at?: number | string;");
  const lineAlreadyPatched = original.includes("data.last_quote_at\n        ? toIsoTimestamp(data.last_quote_at)");

  if (typeAlreadyPatched && lineAlreadyPatched) {
    log({ level: "info", op: "noop", reason: "file already patched" });
    return;
  }

  const typeOk = original.includes(TYPE_FIND);
  const lineOk = original.includes(LINE_FIND);

  if (!typeOk) {
    log({ level: "fatal", op: "abort", reason: "TYPE_FIND block not found verbatim" });
    process.exit(2);
  }
  if (!lineOk) {
    log({ level: "fatal", op: "abort", reason: "LINE_FIND block not found verbatim" });
    process.exit(2);
  }

  if (CHECK_ONLY) {
    log({ level: "info", op: "check.ok", reason: "both anchors matched; ready to apply" });
    return;
  }

  let next = original.replace(TYPE_FIND, TYPE_REPLACE);
  next = next.replace(LINE_FIND, LINE_REPLACE);

  writeFileSync(FILE, next, "utf8");
  log({
    level: "info",
    op: "applied",
    bytesBefore: original.length,
    bytesAfter: next.length,
    delta: next.length - original.length,
  });
}

main();
