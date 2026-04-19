#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────
# AeroNex — Sentry Error Monitoring Setup Script
# ──────────────────────────────────────────────────────────────────────
#
# Run this script from the aeronex-api directory:
#   cd aeronex-api && bash scripts/sentry-setup.sh
#
# What it does:
#   1. Installs @sentry/nextjs in all 4 sub-projects
#   2. Prints instructions for the remaining manual steps
#
# Prerequisites:
#   - A Sentry account (https://sentry.io)
#   - Create 4 projects in Sentry:
#       aeronex-api, aeronex-client, aeronex-broker, aeronex-infraos

set -euo pipefail

echo "═══════════════════════════════════════════════════════"
echo "  AeroNex — Sentry Error Monitoring Setup"
echo "═══════════════════════════════════════════════════════"
echo ""

PROJECTS=("aeronex-api" "aeronex-client-terminal" "aeronex-broker-terminal" "aeronex-infraos")
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

for project in "${PROJECTS[@]}"; do
  dir="$ROOT/$project"
  if [ -d "$dir" ]; then
    echo "Installing @sentry/nextjs in $project..."
    cd "$dir"
    npm install @sentry/nextjs --save
    echo "  Done."
  else
    echo "  WARNING: $dir not found, skipping."
  fi
done

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  Sentry packages installed successfully."
echo ""
echo "  REMAINING MANUAL STEPS:"
echo ""
echo "  1. Add these env vars to each project's .env:"
echo "     SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>"
echo "     NEXT_PUBLIC_SENTRY_DSN=\$SENTRY_DSN"
echo "     SENTRY_ORG=aeronex"
echo "     SENTRY_PROJECT=<project-name>"
echo ""
echo "  2. Run the Sentry wizard in each project for auto-config:"
echo "     npx @sentry/wizard@latest -i nextjs"
echo ""
echo "  3. Test by triggering an error in your app and checking"
echo "     the Sentry dashboard."
echo ""
echo "  The error-reporting.ts module auto-detects @sentry/nextjs"
echo "  and initializes on import — no code changes needed."
echo "═══════════════════════════════════════════════════════"
