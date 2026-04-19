# VS Code Agent Prompt — AeroNex Button Wiring Fix (Round 3)

Copy-paste into your VS Code Copilot agent. It will restart the API server to pick up the new routes, then verify the button fixes.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

All InfraOS portal buttons have been wired to real API endpoints. Previously ~31 buttons showed placeholder toasts; now they call actual backend routes with database mutations and audit logging.

### New Backend Routes (aeronex-api)

1. **POST /api/actions** (NEW FILE: `src/app/api/actions/route.ts`)
   - Generic quick actions endpoint for the Quick Actions Console
   - Accepts `{ action, tenantId, reason? }` body
   - Maps 15 action IDs to real tenant mutations + audit entries
   - Actions: enable-tenant, disable-tenant, maintenance, module-toggle, invoice-retry, payment-reminder, onboarding-email, rotate-support, resync, refresh-brand, revalidate-domain, activate-backup, suspend-billing, restore, ack-incident

2. **PATCH /api/invoices/[id]** (ADDED to existing route)
   - Accepts `{ action: "retry" | "send_link" }` or `{ payment: "PAID" | ... }`
   - Retry moves OVERDUE invoices to DUE_SOON
   - Creates audit entries

3. **POST /api/invoices** (ADDED to existing route)
   - Runs invoice cycle: generates new invoices for all LIVE/RESTRICTED tenants
   - Auto-calculates amounts based on tenant plan

4. **PATCH /api/incidents/[id]** (ADDED to existing route)
   - Updates incident status (INVESTIGATING → IDENTIFIED → MITIGATED → RESOLVED)
   - Sets resolvedAt when RESOLVED

5. **POST /api/symbols** (ADDED to existing route)
   - Creates new symbol in the master catalog
   - Validates with Zod schema

6. **POST /api/lps** (ADDED to existing route)
   - Creates new liquidity provider
   - Validates with Zod schema

7. **PATCH /api/feed-providers/[id]** (ADDED to existing route)
   - Supports `{ action: "failover" }` to trigger feed failover
   - Activates backup provider, marks primary as FAILOVER_ACTIVE

### Frontend Changes (aeronex-infraos)

1. **Quick Actions Console** (`src/app/operations/quick-actions/page.tsx`)
   - All 15 "Run" buttons now call POST /api/actions with real payloads
   - Shows server response message in flash toast

2. **Billing Page** (`src/app/operations/billing/page.tsx`)
   - "Run Invoice Cycle" calls POST /api/invoices
   - "Retry" buttons call PATCH /api/invoices/[id] with action: "retry"
   - "Link" buttons call PATCH /api/invoices/[id] with action: "send_link"
   - All buttons refresh the data grid after action

3. **Billing Detail** (`src/app/operations/billing/[id]/page.tsx`)
   - "Send Link" and "Retry Charge" wired to PATCH /api/invoices/[id]

4. **Domain Management** (`src/app/tenants/domain/page.tsx`)
   - "Add Domain" opens a real dialog → PATCH /api/tenants/[id] with primaryDomain
   - "Revalidate" calls PATCH /api/tenants/[id] with current domain
   - "Assets" calls PATCH /api/tenants/[id] with whiteLabel: "LIVE"

5. **Feed & Bridge** (`src/app/trading/feed-bridge/page.tsx`)
   - "Trigger Failover" calls PATCH /api/feed-providers/[id] with action: "failover"

6. **LP Management** (`src/app/trading/lp/page.tsx`)
   - "New LP" opens a real dialog → POST /api/lps

7. **Symbol Management** (`src/app/trading/symbols/page.tsx`)
   - "Add Symbol" opens a real dialog → POST /api/symbols

8. **Command Menu** (`src/components/shell/command-menu.tsx`)
   - "Export Registry" actually exports tenant data as JSON download
   - "System Diagnostics" calls GET /api/services and shows real health count
   - "Re-sync Jobs" calls GET /api/services and shows real service count
   - "Maintenance Mode" calls POST /api/actions

9. **useApi hook** (`src/lib/use-api.ts`)
   - Added `refresh()` function so pages can reload data after mutations

## Your Tasks

### Step 1: Restart the API server
The API server needs to restart to pick up the new route files:

```powershell
# Kill existing API process
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4103 -ErrorAction SilentlyContinue).OwningProcess -ErrorAction SilentlyContinue
# Restart
cd aeronex-api
npm run dev
```

Wait for "Ready on http://localhost:4103"

### Step 2: Verify new API routes exist
```powershell
# Test the new actions endpoint (will return 401 without auth, but confirms route exists)
try { Invoke-WebRequest "http://localhost:4103/api/actions" -Method POST -ContentType "application/json" -Body '{}' -UseBasicParsing } catch { $_.Exception.Response.StatusCode.value__ }
# Should return 401 (not 404)
```

### Step 3: Test with authentication
Log in and test key endpoints:
```powershell
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = Invoke-WebRequest "http://localhost:4103/api/auth/csrf" -WebSession $s -UseBasicParsing
$token = ($csrf.Content | ConvertFrom-Json).csrfToken
$null = Invoke-WebRequest "http://localhost:4103/api/auth/callback/credentials" -Method POST -WebSession $s -ContentType "application/x-www-form-urlencoded" -Body "email=admin%40aeronex.io&password=aeronex123&realm=INFRAOS&totpCode=&redirect=false&json=true&csrfToken=$token" -MaximumRedirection 0 -UseBasicParsing -ErrorAction SilentlyContinue

# Test Quick Action
$r = Invoke-WebRequest "http://localhost:4103/api/actions" -Method POST -WebSession $s -ContentType "application/json" -Body '{"action":"enable-tenant","tenantId":"BRK-1001"}' -UseBasicParsing
$r.Content

# Test Invoice Cycle
$r = Invoke-WebRequest "http://localhost:4103/api/invoices" -Method POST -WebSession $s -ContentType "application/json" -Body '{}' -UseBasicParsing
$r.Content

# Test Symbol Creation
$r = Invoke-WebRequest "http://localhost:4103/api/symbols" -Method POST -WebSession $s -ContentType "application/json" -Body '{"code":"AUDNZD","description":"AUD vs NZD","group":"FX","pipSize":0.0001,"contractSize":100000,"digits":5}' -UseBasicParsing
$r.Content
```

### Step 4: Visual verification
Open http://localhost:4102 and test these buttons:

1. **Quick Actions** (/operations/quick-actions) — Select BRK-1001, click "Run" on "Enable Tenant" → should show "Tenant BRK-1001 enabled"
2. **Billing** (/operations/billing) — Click "Run Invoice Cycle" → should generate invoices
3. **Billing** — Click "Retry" on an overdue invoice → payment status should change
4. **Domain** (/tenants/domain) — Click "Add Domain" → dialog should open with tenant selector
5. **Feed Bridge** (/trading/feed-bridge) — Click "Trigger Failover" → should show failover message
6. **LP Management** (/trading/lp) — Click "New LP" → dialog should open with form fields
7. **Symbol Management** (/trading/symbols) — Click "Add Symbol" → dialog should open
8. **Command Menu** → File > Export Registry → should download JSON file
9. **Command Menu** → Control Panel > System Diagnostics → should show real service count

## Login Credentials (unchanged)
| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |

## Troubleshooting
- If API returns 404 on /api/actions: Server didn't restart. Kill and restart.
- If buttons return 401: Not logged in. Navigate to /login first.
- If buttons return 403: Wrong role. Make sure you're logged in as admin@aeronex.io (PROVIDER_ADMIN).
- If invoice cycle returns 0 created: Invoices for current period already exist.
```

---

Do NOT modify any source files. All changes are already in place. Just restart servers and verify.
