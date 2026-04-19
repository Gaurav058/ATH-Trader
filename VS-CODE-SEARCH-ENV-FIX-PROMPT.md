# VS Code Agent Prompt — AeroNex Command Palette, Environment Switcher & Menu Fixes

Copy-paste into your VS Code Copilot agent. It will restart both servers to pick up the changes, then verify everything works.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

### 1. Command Palette Search — Realm-Aware Navigation (aeronex-api)

**File: `src/app/api/search/route.ts`**
- Added `hrefFor(realm, kind, id, extra?)` function that returns correct hrefs per portal
- InfraOS hrefs: symbols → `/trading/symbols`, tenants → `/tenants/{id}`, tickets → `/tenants/support`, clients → `/tenants/{tenantId}`
- Broker hrefs: `/clients/{id}`, `/accounts/{id}`, `/trades/{id}`, `/market?symbol=`
- Client hrefs: `/accounts/{id}`, `/trades/{id}`, `/support/{id}`
- **Added tenant search** — INFRAOS realm can now search by tenant name, ID, legal entity, or domain
- New kind "tenant" added with interleave priority (appears first in results)

### 2. Environment Switcher — Full Data Filtering (aeronex-infraos + aeronex-api)

**Frontend changes:**
- `src/lib/shell-env.ts` (NEW) — Lightweight React context carrying current environment string
- `src/components/shell/shell-context.tsx` — ShellProvider now wraps children in `ShellEnvContext.Provider`
- `src/lib/api-client.ts` — Added `environment` option to Opts; sends `X-Environment` header
- `src/lib/use-api.ts` — Reads `ShellEnvContext` automatically; every `useApi()` call now includes the env header

**Backend changes:**
- `src/app/api/tenants/route.ts` — GET filters by `x-environment` header (PROD/STAGE/DEV)
- `src/app/api/invoices/route.ts` — GET filters invoices by tenant's environment via `x-environment` header

**Effect:** Switching env in the dropdown now filters the tenant registry, invoices, and any page using `useApi()`.

### 3. Tools Menu — Keyboard Shortcuts & Terminal Notes (aeronex-infraos)

**File: `src/components/shell/command-menu.tsx`**
- "Keyboard Shortcuts" opens a real modal showing all keybindings (General, Navigation, Actions)
- "Terminal Notes" opens a modal with a textarea for session-scoped notes (persisted in sessionStorage)
- Imported `X` icon from lucide-react for close buttons

### 4. Help Menu — Real Pages (aeronex-infraos)

**New files:**
- `src/app/help/docs/page.tsx` — Documentation hub with platform sections and quick links
- `src/app/help/constitution/page.tsx` — 7 governing principles of the AeroNex ecosystem
- `src/app/help/release-notes/page.tsx` — Version history (v3.2.0, v3.1.0, v3.0.0)
- `src/app/help/contact/page.tsx` — Engineering contacts, Slack, hotline, and escalation matrix

**Command menu wiring:** "InfraOS Docs" → `/help/docs`, "Ecosystem Constitution" → `/help/constitution`, "Release Notes" → `/help/release-notes`, "Contact Engineering" → `/help/contact`

### 5. Command Palette UI (aeronex-infraos)

**File: `src/components/shell/command-palette.tsx`**
- Added `Building2` icon for tenant search results
- Updated placeholder text: "Search tenants, symbols, tickets, notices, clients, trades…"

## Your Tasks

### Step 1: Restart the API server
```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4103 -ErrorAction SilentlyContinue).OwningProcess -ErrorAction SilentlyContinue
cd aeronex-api
npm run dev
```
Wait for "Ready on http://localhost:4103"

### Step 2: Restart the InfraOS portal
```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4102 -ErrorAction SilentlyContinue).OwningProcess -ErrorAction SilentlyContinue
cd aeronex-infraos
npm run dev
```
Wait for "Ready on http://localhost:4102"

### Step 3: Verify search API returns realm-aware hrefs
```powershell
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = Invoke-WebRequest "http://localhost:4103/api/auth/csrf" -WebSession $s -UseBasicParsing
$token = ($csrf.Content | ConvertFrom-Json).csrfToken
$null = Invoke-WebRequest "http://localhost:4103/api/auth/callback/credentials" -Method POST -WebSession $s -ContentType "application/x-www-form-urlencoded" -Body "email=admin%40aeronex.io&password=aeronex123&realm=INFRAOS&totpCode=&redirect=false&json=true&csrfToken=$token" -MaximumRedirection 0 -UseBasicParsing -ErrorAction SilentlyContinue

# Search for a tenant (should return kind: "tenant" with href like /tenants/BRK-1001)
$r = Invoke-WebRequest "http://localhost:4103/api/search?q=alpha&limit=5" -WebSession $s -UseBasicParsing
$r.Content
# Verify: should see kind:"tenant" results with href "/tenants/BRK-..."

# Search for a symbol (should have href /trading/symbols, NOT /market?symbol=)
$r = Invoke-WebRequest "http://localhost:4103/api/search?q=EUR&limit=5" -WebSession $s -UseBasicParsing
$r.Content
# Verify: symbol hrefs should be "/trading/symbols"
```

### Step 4: Verify environment filtering
```powershell
# Without env header — should return all tenants
$r = Invoke-WebRequest "http://localhost:4103/api/tenants" -WebSession $s -UseBasicParsing
($r.Content | ConvertFrom-Json).Count
# Should return total tenant count (e.g. 8)

# With PROD env header — should return only PROD tenants
$r = Invoke-WebRequest "http://localhost:4103/api/tenants" -WebSession $s -Headers @{"X-Environment"="PROD"} -UseBasicParsing
($r.Content | ConvertFrom-Json).Count
# Should return PROD tenants only

# With DEV env header — should return only DEV tenants (likely 0 unless seed has DEV)
$r = Invoke-WebRequest "http://localhost:4103/api/tenants" -WebSession $s -Headers @{"X-Environment"="DEV"} -UseBasicParsing
($r.Content | ConvertFrom-Json).Count
# Should return 0 or only DEV tenants
```

### Step 5: Visual verification
Open http://localhost:4102 and test:

1. **Command Palette** (⌘K or click search bar):
   - Type "alpha" → should see tenant result with Building icon, clicking navigates to /tenants/BRK-1001
   - Type "EUR" → should see symbol results, clicking navigates to /trading/symbols
   - Type "ticket" → should see support ticket results, clicking navigates to /tenants/support

2. **Environment Switcher** (top bar dropdown):
   - Select "PROD" → Tenant Registry should show PROD tenants
   - Select "STAGE" → Tenant Registry should show STAGE tenants (may be empty)
   - Select "DEV" → Tenant Registry should show DEV tenants (may be empty)
   - Switch back to "PROD" → all data returns

3. **Tools Menu → Keyboard Shortcuts**:
   - Should open a modal with keybindings organized by category (General, Navigation, Actions)
   - ESC or X closes it

4. **Tools Menu → Open Terminal Notes**:
   - Should open a modal with a textarea
   - Type some text, close, reopen → text persists (session-scoped)

5. **Help Menu → InfraOS Docs**: Navigates to /help/docs with documentation sections
6. **Help Menu → Ecosystem Constitution**: Navigates to /help/constitution with 7 principles
7. **Help Menu → Release Notes**: Navigates to /help/release-notes with version history
8. **Help Menu → Contact Engineering**: Navigates to /help/contact with escalation matrix

## Login Credentials
| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |

## Troubleshooting
- If search returns old hrefs (e.g. /market?symbol=): API server didn't restart. Kill port 4103 and restart.
- If env switching has no effect: InfraOS portal didn't restart. Kill port 4102 and restart.
- If help pages 404: Next.js hot reload should pick them up, but a restart guarantees it.
- If tenant search returns 0 results: Try "BRK" or "alpha" — these match seed data tenant names/IDs.
```

---

Do NOT modify any source files. All changes are already in place. Just restart servers and verify.
