# VS Code Agent Prompt — AeroNex Internal Testing (Full Button + API + Route Wiring)

Copy-paste into your VS Code Copilot agent. This is a hands-on internal test — you will click every button, verify every API request fires, confirm every route responds, and report any broken wiring across all 4 portals.

---

```
You are the QA engineer for the AeroNex multi-portal broker trading platform.
Your job is to START all servers, then systematically test every interactive element across all 4 sub-projects. For each button/link/menu item, confirm it either navigates to the correct route OR fires the correct API request and gets a valid response.

## Architecture

| Sub-project | Port | Role |
|-------------|------|------|
| aeronex-api | 4103 | Shared API server (Next.js + Prisma + PostgreSQL) |
| aeronex-infraos | 4102 | Provider admin portal |
| aeronex-broker-terminal | 4100 | Broker back-office |
| aeronex-client-terminal | 4101 | End-user trading portal |

## Credentials (all passwords: aeronex123)

| Portal | URL | Email |
|--------|-----|-------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io |
| Broker | http://localhost:4100/login | admin@halcyonfx.com |
| Client | http://localhost:4101/login | trader@example.com |

---

## STEP 0: START ALL SERVERS

```powershell
# Kill any existing processes on all 4 ports
@(4100, 4101, 4102, 4103) | ForEach-Object {
  $proc = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue |
    Where-Object State -eq Listen |
    Select-Object -First 1 -ExpandProperty OwningProcess
  if ($proc) { Stop-Process -Id $proc -Force -ErrorAction SilentlyContinue }
}

# Start API first (all portals depend on it)
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-api; npm run dev"
Start-Sleep 6

# Start all 3 frontends
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-infraos; npm run dev"
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-broker-terminal; npm run dev"
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-client-terminal; npm run dev"
```

Wait until all 4 servers show "Ready" in their terminals. Then run the connectivity pre-check:

```powershell
# Verify all ports are listening
@(4100, 4101, 4102, 4103) | ForEach-Object {
  $result = Test-NetConnection -ComputerName localhost -Port $_ -WarningAction SilentlyContinue
  Write-Host "Port $($_): $($result.TcpTestSucceeded)"
}
```

All 4 must show `True`. If not, wait and retry.

---

## STEP 1: API SERVER SMOKE TEST (Port 4103)

Before testing any portal, verify the API is alive and responding. Use PowerShell `Invoke-RestMethod` or `curl`:

```powershell
# 1.1 Health check
Invoke-RestMethod http://localhost:4103/api/health
# → Must return JSON with status

# 1.2 Public data endpoints (no auth)
Invoke-RestMethod http://localhost:4103/api/symbols
# → Must return array of 10 symbols

Invoke-RestMethod http://localhost:4103/api/feed-providers
# → Must return array of 5 feed providers

Invoke-RestMethod http://localhost:4103/api/lps
# → Must return array of 5 liquidity providers

Invoke-RestMethod http://localhost:4103/api/quotes
# → Must return array of 10 quotes

Invoke-RestMethod http://localhost:4103/api/services
# → Must return array of services with health status

# 1.3 Dashboard aggregate
Invoke-RestMethod http://localhost:4103/api/dashboard
# → Must return object with aggregated stats

# 1.4 Authenticated endpoint test (get session first)
# Login as InfraOS admin
$session = Invoke-WebRequest -Uri "http://localhost:4103/api/auth/callback/credentials" `
  -Method POST -ContentType "application/json" `
  -Body '{"email":"admin@aeronex.io","password":"aeronex123","realm":"INFRAOS"}' `
  -SessionVariable authSession

# Test authenticated routes
Invoke-RestMethod http://localhost:4103/api/me -WebSession $authSession
# → Must return user object

Invoke-RestMethod http://localhost:4103/api/tenants -WebSession $authSession
# → Must return 7 tenants

Invoke-RestMethod "http://localhost:4103/api/search?q=BRK&realm=INFRAOS" -WebSession $authSession
# → Must return tenant search results with correct hrefs
```

Record: `API_HEALTH = PASS/FAIL`

---

## STEP 2: INFRAOS PORTAL TESTING (Port 4102)

Open http://localhost:4102/login. Log in with admin@aeronex.io / aeronex123.

### 2.1 — Utility Header Toolbar (7 tests)

Open browser DevTools → Network tab before each click. Verify the target page loads OR the API call fires.

| Test# | Element | Click Target | Expected Outcome | Verify |
|-------|---------|-------------|------------------|--------|
| T-001 | Search bar (top center) | The search input area | Command Palette overlay opens with focused input | `cmdOpen` state becomes `true` in React DevTools |
| T-002 | Cog icon (1st icon right of env badge) | The settings gear icon | Navigates to `/config/system` | URL = `/config/system`, page shows "Configuration System" title |
| T-003 | LifeBuoy icon | The support icon | Navigates to `/tenants/support` | URL = `/tenants/support`, shows support tickets |
| T-004 | Bell icon | The notification bell | Navigates to `/operations/notifications` | URL = `/operations/notifications`, shows notification list |
| T-005 | Shield icon | The security shield | Navigates to `/security/cybersecurity` | URL = `/security/cybersecurity`, shows security dashboard |
| T-006 | Ctrl+K keyboard shortcut | Press Ctrl+K (or ⌘K on Mac) | Command Palette toggles open/closed | Palette appears/disappears |
| T-007 | "N. Osei" profile button | The user name with chevron | Dropdown opens with 4 menu items | Menu shows: My Account, System Config, Access Control, Sign Out |

### 2.1a — Profile Dropdown Sub-Items (4 tests)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-008 | My Account | Navigate to `/security/my-account` | Page loads with user profile, 2FA section |
| T-009 | System Config | Navigate to `/config/system` | Page loads with tier table |
| T-010 | Access Control | Navigate to `/security/access` | Page loads with user list |
| T-011 | Sign Out | Navigate to `/api/auth/signout` | Session ends, redirect to login |

Re-login after T-011 before continuing.

### 2.2 — Command Palette Search (4 tests)

| Test# | Action | Expected | Verify |
|-------|--------|----------|--------|
| T-012 | Open palette, type "BRK" | Network: `GET /api/search?q=BRK&realm=INFRAOS&limit=6` fires → Returns tenant results with Building icon | Network tab shows 200 response with results array |
| T-013 | Click a BRK result | Navigates to `/tenants/BRK-xxxx` | URL matches /tenants/ + tenant ID, detail page loads with data |
| T-014 | Open palette, type "EURUSD" | Network: search fires → Returns symbol result | Result shows BarChart icon + "EURUSD" |
| T-015 | Press ESC | Palette closes | Overlay disappears |

### 2.3 — FILE Menu (5 tests)

| Test# | Item | Click | Expected | Network/Route Verify |
|-------|------|-------|----------|---------------------|
| T-016 | New Tenant | Click | Navigate to `/tenants/registry` | URL = `/tenants/registry` |
| T-017 | Import Tenant Config | Click | Modal opens with JSON textarea | Modal visible with placeholder JSON |
| T-017a | (Import modal) Paste JSON + click "Import" | Paste `{"id":"BRK-9999","name":"QA Test","legalEntity":"Test Corp","region":"EU"}` → click Import | Network: `POST /api/tenants` fires → 200/201 → success toast | Network tab: POST to /api/tenants with JSON body, response 2xx |
| T-018 | Export Registry | Click | Network: `GET /api/tenants` fires → downloads `tenant-registry.json` | File downloads, contains tenant array |
| T-019 | Switch Environment | Click 3 times | Cycles PROD → STAGE → DEV → PROD, each shows toast | Toast text changes: "STAGE", "DEV", "PROD" |
| T-020 | Sign Out | Click | Redirects to sign out | Session ends |

Re-login after T-020.

### 2.4 — EDIT Menu (4 tests)

| Test# | Item | Expected | Network/Route Verify |
|-------|------|----------|---------------------|
| T-021 | Find Tenant | Command Palette opens | Palette overlay appears |
| T-022 | Bulk Update | Navigate to `/tenants/registry` | URL changes |
| T-023 | Clear Filters | Custom event `infraos:clear-filters` dispatched + URL search params cleared + toast | Go to `/tenants/registry?env=PROD` first, then click → params removed |
| T-024 | Reset Layout | Removes compact/comfortable CSS, closes drawer, unpins ribbon + toast | If compact mode active, text spacing returns to normal |

### 2.5 — VIEW Menu (4 tests)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-025 | Pin Environment Ribbon | Toggles `ribbonPinned` in shell context | Env badge in header shows "PROD · pinned" with bold styling; click again → "unpinned" |
| T-026 | Pin Right Drawer | Toggles drawer open/closed | Drawer panel slides in/out on right side |
| T-027 | Compact Density | Adds `.compact` class to body/main | Text spacing tightens visibly |
| T-028 | Comfortable Density | Adds `.comfortable` class | Text spacing widens visibly |

### 2.6 — CONTROL PANEL Menu (10 tests)

| Test# | Item | Expected | Network/Route Verify |
|-------|------|----------|---------------------|
| T-029 | Tenant State Control | Navigate to `/tenants/registry` | URL changes |
| T-030 | Maintenance Mode | `POST /api/actions` with maintenance payload → toast | Network: POST fires, toast: "Tenant BRK-1001 set to RESTRICTED" |
| T-031 | Module Enable/Disable | Navigate to `/config/flags` | URL changes, feature flags page loads |
| T-032 | Feed Failover | Navigate to `/trading/feed-bridge` | URL changes, feed providers table loads |
| T-033 | Re-sync Jobs | `GET /api/services` → parse response → toast | Network: GET fires, toast: "Sync complete — X/Y services running" |
| T-034 | Trigger Invoice Run | Navigate to `/operations/billing` | URL changes, invoice list loads |
| T-035 | Revalidate Domain/SSL | Navigate to `/tenants/domain` | URL changes |
| T-036 | Security Review | Navigate to `/security/cybersecurity` | URL changes |
| T-037 | System Diagnostics | `GET /api/services` → toast | Network: GET fires, toast: "Diagnostics: X/Y services healthy" |
| T-038 | AI Troubleshooting | Opens AI diagnostic panel modal | Modal appears with text input + "Diagnose" button |
| T-038a | (AI modal) Type "system health" → Diagnose | `GET /api/services` + `GET /api/tenants` → shows health results | Network: both GET calls fire, panel shows service/feed/LP health cards |

### 2.7 — TOOLS Menu (4 tests)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-039 | Command Palette | Opens palette | Palette overlay appears |
| T-040 | Global Search | Opens palette (same) | Palette overlay appears |
| T-041 | Keyboard Shortcuts | Opens shortcuts modal | Modal with keybinding list |
| T-042 | Open Terminal Notes | Opens notes modal | Modal with textarea, text persists between opens |

### 2.8 — HELP Menu (4 tests)

| Test# | Item | Expected Route | Verify |
|-------|------|---------------|--------|
| T-043 | InfraOS Docs | `/help/docs` | Documentation hub page loads |
| T-044 | Ecosystem Constitution | `/help/constitution` | 7 governing principles page loads |
| T-045 | Release Notes | `/help/release-notes` | Version history loads (v3.2.0, v3.1.0, v3.0.0) |
| T-046 | Contact Engineering | `/help/contact` | Engineering escalation matrix loads |

### 2.9 — Page-Level API Wiring (28 API-connected pages)

For each page below, navigate to it, open DevTools Network tab, and confirm the listed API call fires and returns 200:

| Test# | Navigate To | Expected API Call(s) | Verify Data Loads |
|-------|-------------|---------------------|-------------------|
| T-047 | / | `GET /api/dashboard` + `GET /api/services` | Stats cards populated |
| T-048 | /activity | `GET /api/audit?limit=50` | Activity feed shows entries |
| T-049 | /alerts | `GET /api/tenants` + SSE `/api/incidents/stream` | Alert cards render |
| T-050 | /tenants/registry | `GET /api/tenants` | Table shows 7+ tenants |
| T-051 | /tenants/BRK-1001 | `GET /api/tenants/BRK-1001` + `GET /api/invoices` + `GET /api/audit?limit=50` | Tenant detail loads with tabs |
| T-052 | /tenants/support | `GET /api/tickets` | Ticket list shows 4 tickets |
| T-053 | /tenants/domain | `GET /api/tenants` | Domain management renders |
| T-054 | /trading/symbols | `GET /api/symbols` | Table shows 10 symbols |
| T-055 | /trading/lp | `GET /api/lps` | Table shows 5 LPs |
| T-056 | /trading/feed-bridge | `GET /api/feed-providers` | Table shows 5 feeds |
| T-057 | /trading/health | `GET /api/services` + `GET /api/incidents` | Health dashboard renders |
| T-058 | /config/flags | `GET /api/features` + `GET /api/tenants` | Feature flag toggles render |
| T-059 | /config/dealing-policy | `GET /api/tenants` | Policy settings render |
| T-060 | /operations/billing | `GET /api/invoices` | Invoice table shows 5 invoices |
| T-061 | /operations/notifications | `GET /api/notices?limit=50` + `GET /api/tenants` | Notice list renders |
| T-062 | /operations/quick-actions | `GET /api/tenants` | Quick action buttons render |
| T-063 | /security/audit | `GET /api/audit?limit=200` | Audit trail table renders |
| T-064 | /security/access | `GET /api/users` | User list renders (6 users) |
| T-065 | /security/cybersecurity | `GET /api/tenants` | Security dashboard renders |
| T-066 | /security/my-account | `GET /api/me` + `GET /api/me/2fa` + `GET /api/me/sessions` + `GET /api/me/login-events?limit=20` | Profile page with all 4 sections |

---

## STEP 3: BROKER TERMINAL TESTING (Port 4100)

Open http://localhost:4100/login. Log in with admin@halcyonfx.com / aeronex123.

### 3.1 — Command Menu Navigation Tests

Click each menu item below. For items with `href`, confirm URL changes. For items with actions, confirm the action triggers.

#### FILE Menu (8 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-067 | Open Client | Navigate to `/clients` | URL = `/clients`, client list loads |
| T-068 | Open Account | Navigate to `/accounts` | URL = `/accounts`, account list loads |
| T-069 | Open Trade | Navigate to `/trades/open` | URL = `/trades/open`, open trades table |
| T-070 | Export Current View | Triggers `window.print()` or download | Print dialog or file |
| T-071 | Save Workspace Layout | Toast confirmation | Toast appears |
| T-072 | Open Recent | No-op (placeholder) | Nothing breaks |
| T-073 | Print Current View | `window.print()` | Print dialog |
| T-074 | Logout | Navigate to `/api/auth/signout` | Session ends |

Re-login after T-074.

#### EDIT Menu (6 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-075 | Edit Client | Disabled | Item greyed out or no action |
| T-076 | Edit Account Settings | Disabled | Same |
| T-077 | Edit Notes | Navigate to `/clients?tab=notes` | URL changes |
| T-078 | Bulk Update | Navigate to `/clients` | URL changes |
| T-079 | Undo/Redo | No-op | Nothing breaks |
| T-080 | Preferences | Navigate to `/governance/settings` | URL changes |

#### VIEW Menu (12 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-081 | Market Watch | Navigate to `/risk/symbols` | URL changes |
| T-082 | Open Trades | Navigate to `/trades/open` | URL changes |
| T-083 | Orders | Navigate to `/trades/orders` | URL changes |
| T-084 | History | Navigate to `/trades/history` | URL changes |
| T-085 | Exposure | Navigate to `/risk/exposure` | URL changes |
| T-086 | Journal | Navigate to `/risk/log` | URL changes |
| T-087 | Toggle Right Panel | Drawer opens/closes | Drawer slides in/out |
| T-088 | Toggle Activity Panel | Navigate to `/activity` | URL changes |
| T-089 | Compact Mode | Adds `.compact` class | Spacing tightens |
| T-090 | Comfortable Mode | Adds `.comfortable` class | Spacing widens |
| T-091 | Saved Layouts | No-op | Nothing breaks |
| T-092 | Reset Layout | Resets CSS + state + toast | Layout returns to default |

#### ACCOUNTS Menu (11 items, some Admin-only)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-093 | Enable Account | Toast + navigate to `/accounts` | Toast: "Account enabled" |
| T-094 | Disable Account | Toast + navigate to `/accounts` | Toast: "Account disabled" (Admin only) |
| T-095 | Freeze Account | Toast + navigate to `/accounts` | Toast: "Account frozen" (Admin only) |
| T-096 | Unfreeze Account | Toast + navigate | Toast confirms |
| T-097 | Change Leverage | Navigate to `/accounts` | URL changes |
| T-098 | Change Group | Navigate to `/account-groups` | URL changes |
| T-099 | Apply Restriction | Toast + navigate | Toast confirms |
| T-100 | Remove Restriction | Toast + navigate | Toast confirms |
| T-101 | Reset Trading Password | Toast + navigate | Toast confirms |
| T-102 | Reset Investor Password | Toast + navigate | Toast confirms |
| T-103 | Archive Account | Toast + navigate (Admin only) | Toast confirms |

#### TRADES Menu (10 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-104 | Open Trades | Navigate to `/trades/open` | URL changes |
| T-105 | Orders | Navigate to `/trades/orders` | URL changes |
| T-106 | History | Navigate to `/trades/history` | URL changes |
| T-107 | Modify TP | Toast + navigate to `/trades/open` | Toast: "Modify TP" |
| T-108 | Modify SL | Toast + navigate to `/trades/open` | Toast: "Modify SL" |
| T-109 | Cancel Pending Order | Toast + navigate (Admin only) | Toast confirms |
| T-110 | Partial Close | Toast + navigate | Toast confirms |
| T-111 | Close Position | Toast + navigate (Admin only) | Toast confirms |
| T-112 | Recalculate Exposure | Navigate to `/risk/exposure` | URL changes |
| T-113 | Open Trade Action Review | Navigate to `/trades/actions` | URL changes |

#### TOOLS Menu (8 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-114 | AI Command Console | Navigate to `/ai-console` | URL changes, AI console loads |
| T-115 | Audit Search | Navigate to `/governance/audit` | URL changes |
| T-116 | Risk Diagnostics | Navigate to `/risk/policy` | URL changes |
| T-117 | Margin Review | Navigate to `/risk/margin` | URL changes |
| T-118 | Session Monitor | Opens drawer with session info | Drawer panel opens |
| T-119 | Symbol Permissions | Navigate to `/risk/symbols` | URL changes |
| T-120 | Exposure Snapshot | Navigate to `/risk/exposure` | URL changes |
| T-121 | Operator Journal Search | Navigate to `/risk/log` | URL changes |

#### HELP Menu (5 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-122 | Terminal Guide | Opens help drawer | Drawer content = Guide |
| T-123 | Shortcut List | Opens help drawer | Drawer content = Shortcuts |
| T-124 | Audit Policy | Navigate to `/governance/audit` | URL changes |
| T-125 | Release Notes | Opens help drawer | Drawer content = Release notes |
| T-126 | Support | Opens help drawer | Drawer content = Support |

### 3.2 — Broker Page API Wiring (35 API-connected pages)

Navigate to each page. Open DevTools Network tab. Confirm the API call fires and returns 200.

| Test# | Navigate To | Expected API Call | Expected Data |
|-------|-------------|-------------------|---------------|
| T-127 | /accounts | `GET /api/accounts` | Account list with at least 1 account |
| T-128 | /accounts/{id} | `GET /api/accounts/{id}` + `GET /api/transactions?accountId={id}&limit=30` | Account detail + transactions |
| T-129 | /trades/open | `GET /api/trades?status=OPEN` | Open trades table |
| T-130 | /trades/orders | `GET /api/trades?status=PENDING` | Orders table |
| T-131 | /trades/history | `GET /api/trades` | All trades history |
| T-132 | /trades/{id} | `GET /api/trades/{id}` | Trade detail page |
| T-133 | /trades/actions | `POST /api/ai/intent` (on submit) | AI action review |
| T-134 | /clients | `GET /api/clients` | Client list (1+ clients) |
| T-135 | /clients/{id} | `GET /api/clients/{id}` + `GET /api/clients/{id}/kyc` | Client detail with KYC |
| T-136 | /account-groups | `GET /api/account-groups` | Group list |
| T-137 | /activity | `GET /api/audit?limit=200` | Activity feed |
| T-138 | /ai-console | Page loads, `POST /api/ai/intent` on query submit | AI console renders |
| T-139 | /support | `GET /api/tickets` | Ticket list |
| T-140 | /money/deposits/{id} | `GET /api/money/deposits/{id}` | Deposit detail |
| T-141 | /money/withdrawals/{id} | `GET /api/money/withdrawals/{id}` | Withdrawal detail |
| T-142 | /money/transfers/{id} | `GET /api/money/transfers/{id}` | Transfer detail |
| T-143 | /money/credits | `GET /api/money/credits` | Credits table |
| T-144 | /risk/exposure | `GET /api/trades?status=OPEN` | Exposure dashboard |
| T-145 | /risk/ai-risk | `GET /api/ai/anomalies` | AI risk analysis |
| T-146 | /risk/policy | `GET /api/risk/policy` | Risk policy form |
| T-147 | /risk/anomalies | `GET /api/ai/anomalies?window={window}` | Anomaly charts |
| T-148 | /risk/symbols | `GET /api/quotes` | Symbol risk table |
| T-149 | /risk/log | `GET /api/audit?limit=200` | Risk event log |
| T-150 | /risk/log/{id} | `GET /api/audit/{id}` | Event detail |
| T-151 | /alerts | `GET /api/audit?limit=200` | Alert list |
| T-152 | /alerts/{id} | `GET /api/audit/{id}` | Alert detail |
| T-153 | /governance/users | `GET /api/users` | User list (6 users) |
| T-154 | /governance/users/{id} | `GET /api/users/{id}` | User detail |
| T-155 | /governance/audit | `GET /api/audit?limit=200` | Audit trail |
| T-156 | /governance/compliance | `GET /api/clients` | Compliance dashboard |
| T-157 | /governance/my-security | `GET /api/me` + `GET /api/me/2fa` + `GET /api/me/sessions` + `GET /api/me/login-events?limit=20` | Security page with 4 sections |

### 3.3 — Broker Command Palette Search

| Test# | Action | Expected | Verify |
|-------|--------|----------|--------|
| T-158 | Open palette (⌘K), type "BRK" | Network: `GET /api/search?q=BRK&realm=BROKER&limit=6` | Results with broker-specific hrefs (e.g., `/clients/...`) |
| T-159 | Click a result | Navigates to correct broker route | Page loads with data |

---

## STEP 4: CLIENT TERMINAL TESTING (Port 4101)

Open http://localhost:4101/login. Log in with trader@example.com / aeronex123.

### 4.1 — Command Menu Navigation Tests

#### FILE Menu (8 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-160 | Open Symbol | Dispatches `open-command-palette` event → palette opens | Palette appears |
| T-161 | Open Account | Navigate to `/accounts` | URL changes |
| T-162 | Open History | Navigate to `/history` | URL changes |
| T-163 | Export Current View | Toast + download trigger | Toast or file download |
| T-164 | Save Workspace Layout | Toast | Toast appears |
| T-165 | Open Recent Symbols | Dispatches `open-command-palette` | Palette opens |
| T-166 | Print Current View | `window.print()` | Print dialog |
| T-167 | Logout | Navigate to `/api/auth/signout` | Session ends |

Re-login after T-167.

#### VIEW Menu (12 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-168 | Market Watch | Navigate to `/market` | URL changes, market data loads |
| T-169 | Chart | Navigate to `/` | URL changes |
| T-170 | Open Positions | Navigate to `/positions` | URL changes |
| T-171 | Orders | Navigate to `/orders` | URL changes |
| T-172 | History | Navigate to `/history` | URL changes |
| T-173 | Transactions | Navigate to `/funds/history` | URL changes |
| T-174 | Journal/Notices | Navigate to `/accounts/notices` | URL changes |
| T-175 | Toggle Right Panel | AI help drawer opens/closes | Panel slides |
| T-176 | Toggle Bottom Panel | Toast | Toast appears |
| T-177 | Compact Mode | Adds `.compact` class | Spacing tightens |
| T-178 | Comfortable Mode | Adds `.comfortable` class | Spacing widens |
| T-179 | Reset Layout | Resets state + toast | Layout returns to default |

#### TRADE Menu (8 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-180 | New Order | Dispatches `open-trade-ticket` event | Trade ticket UI opens or toast |
| T-181 | Modify Order | Toast + navigate to `/positions` | Toast confirms |
| T-182 | Close Position | Toast + navigate to `/positions` | Toast confirms |
| T-183 | Partial Close | Toast + navigate to `/positions` | Toast confirms |
| T-184 | Set SL/TP | Toast + navigate to `/positions` | Toast confirms |
| T-185 | One-Click Trading Toggle | Toast | Toast: toggle confirmation |
| T-186 | Trade Calculator | Toast | Toast: calculator info |
| T-187 | Open Trade Ticket | Dispatches `open-trade-ticket` | Same as T-180 |

#### ACCOUNT Menu (7 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-188 | My Accounts | Navigate to `/accounts` | URL changes |
| T-189 | Switch Account | Toast | Toast: switch confirmation |
| T-190 | Account Performance | Navigate to `/accounts/performance` | URL changes |
| T-191 | Leverage & Settings | Navigate to `/accounts/leverage` | URL changes |
| T-192 | Notices/Restrictions | Navigate to `/accounts/notices` | URL changes |
| T-193 | Security Settings | Navigate to `/settings/security` | URL changes |
| T-194 | Statements | Navigate to `/funds/history` | URL changes |

#### TOOLS Menu (6 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-195 | AI Help Assistant | Toggles AI help drawer | Panel opens/closes |
| T-196 | Alert Manager | Toast | Toast: alert manager info |
| T-197 | Layout Presets | No-op | Nothing breaks |
| T-198 | Download Statements | Navigate to `/funds/history` | URL changes |
| T-199 | Platform Diagnostics | Toast with async status update | Toast appears with platform info |
| T-200 | Preferences | Navigate to `/settings/preferences` | URL changes |

#### HELP Menu (7 items)

| Test# | Item | Expected | Verify |
|-------|------|----------|--------|
| T-201 | Help Center | Navigate to `/support/help` | URL changes |
| T-202 | Contact Support | Navigate to `/support/tickets` | URL changes |
| T-203 | Open Ticket | Navigate to `/support/tickets` | URL changes |
| T-204 | Platform Guide | Toast | Toast: guide info |
| T-205 | FAQ | Navigate to `/support/help` | URL changes |
| T-206 | Security Help | Navigate to `/settings/security` | URL changes |
| T-207 | About Terminal | Toast | Toast: version info |

### 4.2 — Client Page API Wiring (20 API-connected pages)

| Test# | Navigate To | Expected API Call | Expected Data |
|-------|-------------|-------------------|---------------|
| T-208 | /positions | `GET /api/trades?status=OPEN` + `GET /api/trades/floating-pnl` | Open positions list |
| T-209 | /positions/{id} | `GET /api/trades/{id}` + `GET /api/trades/floating-pnl` | Position detail |
| T-210 | /orders | `GET /api/trades` | Orders list |
| T-211 | /orders/{id} | `GET /api/trades/{id}` | Order detail |
| T-212 | /history | `GET /api/trades?status=CLOSED` | Trade history |
| T-213 | /market | `GET /api/quotes` + `GET /api/watchlist` | Market overview with prices |
| T-214 | /market/{symbol} | `GET /api/quotes?symbols={symbol}` + `GET /api/watchlist` | Symbol chart |
| T-215 | /funds/deposit | `GET /api/accounts` + (on submit) `POST /api/money/deposits` | Deposit form |
| T-216 | /funds/withdraw | `GET /api/accounts` + (on submit) `POST /api/money/withdrawals` | Withdrawal form |
| T-217 | /funds/transfer | `GET /api/accounts` + (on submit) `POST /api/money/transfers` | Transfer form |
| T-218 | /funds/history | `GET /api/transactions?limit=200` | Transaction history |
| T-219 | /accounts | `GET /api/accounts` | Account list |
| T-220 | /accounts/{id} | `GET /api/accounts/{id}` + `GET /api/transactions?accountId={id}&limit=20` | Account detail |
| T-221 | /accounts/notices | `GET /api/notices` | Notices list |
| T-222 | /accounts/performance | `GET /api/accounts` + `GET /api/trades?status=CLOSED` + `GET /api/transactions` + `GET /api/trades/floating-pnl` | Performance charts |
| T-223 | /accounts/leverage | `GET /api/accounts` | Leverage settings |
| T-224 | /support/tickets | `GET /api/tickets` | Ticket list |
| T-225 | /support/tickets/{id} | `GET /api/tickets/{id}` | Ticket detail |
| T-226 | /support/messages | `GET /api/notices?limit=100` | Message thread |
| T-227 | /settings/profile | `GET /api/me` | User profile |
| T-228 | /settings/security | `GET /api/me` + `GET /api/me/2fa` + `GET /api/me/sessions` + `GET /api/me/login-events?limit=20` | Security page |
| T-229 | /settings/kyc | `GET /api/me/kyc` | KYC status/form |

### 4.3 — Client Command Palette Search

| Test# | Action | Expected | Verify |
|-------|--------|----------|--------|
| T-230 | Open palette (⌘K), type "EUR" | Network: `GET /api/search?q=EUR&realm=CLIENT&limit=6` | Results with client-specific hrefs (e.g., `/market/EURUSD`) |
| T-231 | Click a result | Navigates to correct client route | Page loads |

---

## STEP 5: CROSS-PORTAL WIRING TESTS

| Test# | Test | Steps | Expected | Verify |
|-------|------|-------|----------|--------|
| T-232 | Shared DB — write from InfraOS, read from API | In InfraOS, import tenant `{"id":"BRK-QA","name":"QA Portal Test","legalEntity":"QA Corp","region":"US"}` → then `GET /api/tenants` from API | New tenant appears in API response | API returns tenant with id BRK-QA |
| T-233 | Env filter propagation | In InfraOS, switch to STAGE → navigate to `/tenants/registry` | Network: `GET /api/tenants` includes `X-Environment: STAGE` header | Network tab shows header; table filters |
| T-234 | Search realm isolation | Search "BRK" in InfraOS palette → note hrefs; search "BRK" in Broker palette → note hrefs | InfraOS hrefs = `/tenants/BRK-xxx`, Broker hrefs = `/clients/xxx` or `/accounts/xxx` | Hrefs differ by portal |
| T-235 | Auth isolation | Try InfraOS session cookie on Broker endpoint | Should fail or return different user context | Response is 401 or different realm |

---

## STEP 6: RESULTS REPORT

Fill in this table for every test. Use PASS / FAIL / SKIP (for placeholders like no-op items).

```
### Summary

| Section | Tests | Pass | Fail | Skip |
|---------|-------|------|------|------|
| API Smoke (Step 1) | 10 | ? | ? | ? |
| InfraOS Toolbar (2.1-2.1a) | 11 | ? | ? | ? |
| InfraOS Palette (2.2) | 4 | ? | ? | ? |
| InfraOS File Menu (2.3) | 6 | ? | ? | ? |
| InfraOS Edit Menu (2.4) | 4 | ? | ? | ? |
| InfraOS View Menu (2.5) | 4 | ? | ? | ? |
| InfraOS Control Panel (2.6) | 11 | ? | ? | ? |
| InfraOS Tools Menu (2.7) | 4 | ? | ? | ? |
| InfraOS Help Menu (2.8) | 4 | ? | ? | ? |
| InfraOS Page API Wiring (2.9) | 20 | ? | ? | ? |
| Broker File Menu (3.1) | 8 | ? | ? | ? |
| Broker Edit Menu (3.1) | 6 | ? | ? | ? |
| Broker View Menu (3.1) | 12 | ? | ? | ? |
| Broker Accounts Menu (3.1) | 11 | ? | ? | ? |
| Broker Trades Menu (3.1) | 10 | ? | ? | ? |
| Broker Tools Menu (3.1) | 8 | ? | ? | ? |
| Broker Help Menu (3.1) | 5 | ? | ? | ? |
| Broker Page API Wiring (3.2) | 31 | ? | ? | ? |
| Broker Palette (3.3) | 2 | ? | ? | ? |
| Client File Menu (4.1) | 8 | ? | ? | ? |
| Client View Menu (4.1) | 12 | ? | ? | ? |
| Client Trade Menu (4.1) | 8 | ? | ? | ? |
| Client Account Menu (4.1) | 7 | ? | ? | ? |
| Client Tools Menu (4.1) | 6 | ? | ? | ? |
| Client Help Menu (4.1) | 7 | ? | ? | ? |
| Client Page API Wiring (4.2) | 22 | ? | ? | ? |
| Client Palette (4.3) | 2 | ? | ? | ? |
| Cross-Portal (Step 5) | 4 | ? | ? | ? |
| **TOTAL** | **235** | **?** | **?** | **?** |
```

### Failure Report Format

For EVERY failed test, provide:

| Field | Value |
|-------|-------|
| Test# | T-xxx |
| Element | What was clicked/navigated |
| Expected | What should have happened |
| Actual | What actually happened |
| Console Error | Any browser console errors (paste exact text) |
| Network Error | Any failed HTTP requests (URL, status code, response body) |
| File | Source file most likely responsible |
| Suggested Fix | What needs to change to fix it |

## Troubleshooting

- **Port not listening**: Kill and restart → `Stop-Process -Id (Get-NetTCPConnection -LocalPort XXXX | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force`
- **401 on API calls**: Session expired. Re-login to the portal.
- **Page loads blank**: Check terminal for TypeScript compilation errors.
- **Toast never appears**: Check browser console for uncaught promise rejections.
- **Menu item does nothing**: Check if the item is role-restricted (Admin only).
- **Network request missing**: The page may use mock fallback — check if `useApi` has a mock return.
- **Search returns 0 results**: Search "BRK" (guaranteed match with seed data). If still 0, API server is down.
```

---

Do NOT modify any source files. This is a READ-ONLY testing exercise. Start servers, test everything, report results.
