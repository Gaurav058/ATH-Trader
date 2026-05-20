#!/usr/bin/env bash
# Patch 98 — Apply the remediation bundle
# Run from the repo root (i.e. /Users/gaurav/Documents/GitHub/ATH-Trader).
# This script:
#   1. Backs up each destination file to <file>.bak-<timestamp>
#   2. Copies the full-replacement patches into place
#   3. Creates the two new API route directories and drops the new files in
#   4. Applies the two surgical edits (patch 02 act() fn, patch 06 cancel audits)
#      using Python so we don't depend on GNU sed.
#   5. Runs the smoke test at the end.
#
# Safe to re-run: re-running will refresh the .bak files with the current
# state at the moment of re-run, then copy the patches over again.

set -u
ROOT="$(pwd)"
BUNDLE="$ROOT/REMEDIATION-PATCHES-2026-05-19"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)

if [ ! -d "$BUNDLE" ]; then
  echo "ERROR: $BUNDLE not found. Run this script from the repo root."
  exit 1
fi

API="$ROOT/aeronex-api"
INF="$ROOT/aeronex-infraos"
BRK="$ROOT/aeronex-broker-terminal"

backup() {
  if [ -f "$1" ]; then cp "$1" "$1.bak-$STAMP"; echo "  backup → $1.bak-$STAMP"; fi
}
copy() {
  local src="$1" dst="$2"
  mkdir -p "$(dirname "$dst")"
  backup "$dst"
  cp "$src" "$dst"
  echo "  ✔ wrote $dst"
}

echo "── Applying remediation bundle (stamp $STAMP) ──"
echo

# ── 1. Full-replacement patches ────────────────────────────────
echo "[Full replacements]"
copy "$BUNDLE/01-security-audit-page.tsx"   "$INF/src/app/security/audit/page.tsx"
copy "$BUNDLE/03b-security-ssl-page.tsx"    "$INF/src/app/security/ssl/page.tsx"
copy "$BUNDLE/04-api-trades-route.ts"       "$API/src/app/api/trades/route.ts"
copy "$BUNDLE/05b-broker-middleware.ts"     "$BRK/src/middleware.ts"
echo

# ── 2. New files ───────────────────────────────────────────────
echo "[New endpoints]"
copy "$BUNDLE/03a-api-ssl-calendar-route.ts" "$API/src/app/api/ssl-calendar/route.ts"
copy "$BUNDLE/05a-api-host-info-route.ts"    "$API/src/app/api/host-info/route.ts"
echo

# ── 3. Surgical edit — Patch 02 (Email Drafts) ─────────────────
EMAIL_DRAFTS="$INF/src/app/operations/email-drafts/page.tsx"
echo "[Surgical edit — patch 02 — $EMAIL_DRAFTS]"
if [ -f "$EMAIL_DRAFTS" ]; then
  backup "$EMAIL_DRAFTS"
  python3 - "$EMAIL_DRAFTS" <<'PY'
import re, sys
path = sys.argv[1]
src  = open(path, "r", encoding="utf-8").read()

if "FILTER_AFTER" in src:
    print("  · already patched (FILTER_AFTER found); skipping")
    sys.exit(0)

# Match the existing async function act(...) { ... }   block.
# We anchor on "async function act(" and consume to the matching closing brace
# by counting braces.
i = src.find("async function act(")
if i == -1:
    print("  ✘ could not locate 'async function act(' — patch not applied")
    sys.exit(2)

# Walk forward to first '{'
b = src.find("{", i)
depth = 0
j = b
while j < len(src):
    if src[j] == "{": depth += 1
    elif src[j] == "}":
        depth -= 1
        if depth == 0:
            j += 1
            break
    j += 1

old_block = src[i:j]

# Detect the action union from the original so we don't assume DraftStatus
# type name. Default to "send" | "archive" | "reopen".
action_union = '"send" | "archive" | "reopen"'

new_block = '''// Map each action to the status filter it should land on.
  const FILTER_AFTER: Record<{ACTIONS}, "PENDING" | "SENT" | "ARCHIVED"> = {
    send: "SENT",
    archive: "ARCHIVED",
    reopen: "PENDING",
  };

  async function act(action: {ACTIONS}) {
    if (!selected) return;
    setBusy(action);
    setErr(null);
    try {
      await apiPatch(`/api/email-drafts/${selected.id}`, { action });
      // Follow the row to its new bucket so the operator can confirm it moved.
      setStatusFilter(FILTER_AFTER[action]);
      setSelectedId(null);
      setBump((b) => b + 1);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }'''.replace("{ACTIONS}", action_union)

# Preserve original indentation of the line that opened the function.
# Find the leading whitespace on the line containing `async function act(`.
line_start = src.rfind("\n", 0, i) + 1
indent = src[line_start:i]
# Re-indent every line of new_block beyond the first by `indent`.
new_block_lines = new_block.splitlines()
new_block_reindented = "\n".join(
    (indent + ln if k > 0 and ln else ln) for k, ln in enumerate(new_block_lines)
)

new_src = src[:i] + new_block_reindented + src[j:]
open(path, "w", encoding="utf-8").write(new_src)
print("  ✔ patched act() function")
PY
else
  echo "  ⚠ $EMAIL_DRAFTS not found — skipped"
fi
echo

# ── 4. Surgical edit — Patch 06 (cancel audits) ────────────────
DEP="$API/src/app/api/money/deposits/[id]/route.ts"
WDR="$API/src/app/api/money/withdrawals/[id]/route.ts"

apply_cancel_audit() {
  local FILE="$1" KIND="$2" VAR="$3"
  if [ ! -f "$FILE" ]; then echo "  ⚠ $FILE not found — skipped"; return; fi
  if grep -q "${KIND} cancelled" "$FILE"; then echo "  · $FILE already patched"; return; fi
  backup "$FILE"
  python3 - "$FILE" "$KIND" "$VAR" <<'PY'
import sys
path, kind, var = sys.argv[1], sys.argv[2], sys.argv[3]
src = open(path).read()
# Find the cancel branch. Pattern:
#   if (action === "cancel") {
#     ...
#     return ...prisma.<model>.update(...);
#   }
import re
m = re.search(r'if \(action === "cancel"\) \{(.*?)\n  \}', src, re.S)
if not m:
    print("  ✘ could not locate cancel branch in", path)
    sys.exit(2)
old = m.group(0)

# Build replacement. We standardise: capture the .update() result into
# `updated`, emit audit(), then return it.
new = f'''if (action === "cancel") {{
    if ({var}.status !== "PENDING") return json400("Only pending {kind.lower()}s can be cancelled");
    const updated = await prisma.{kind.lower()}.update({{ where: {{ id: {var}.id }}, data: {{ status: "CANCELED" }} }});
    await audit({{
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `{kind} cancelled · ${{Number({var}.amount)}} ${{{var}.currency}}${{reason ? ` · ${{reason}}` : ""}}`,
      targetType: "{kind.upper()}", targetId: {var}.id, tenantId: {var}.tenantId,
      severity: "INFO",
    }});
    return json(updated);
  }}'''

src = src.replace(old, new, 1)
open(path, "w").write(src)
print(f"  ✔ patched cancel branch in {path}")
PY
}

echo "[Surgical edit — patch 06 — deposits/[id] cancel audit]"
apply_cancel_audit "$DEP" "Deposit" "dep"
echo
echo "[Surgical edit — patch 06 — withdrawals/[id] cancel audit]"
apply_cancel_audit "$WDR" "Withdrawal" "w"
echo

# ── 5. Run the smoke test ──────────────────────────────────────
echo "── Running smoke test ──"
bash "$BUNDLE/99-smoke-test.sh"
