# VS Code Agent Prompt — AeroNex Full Platform Validation

Copy-paste into your VS Code Copilot agent. It will start all 4 servers, then systematically validate every API route, every portal page, every menu item, every toolbar button, the database, and cross-portal integration.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory. There are 4 sub-projects:

| Sub-project | Port | Role |
|-------------|------|------|
| aeronex-api | 4103 | Shared Next.js API server (Prisma + PostgreSQL) |
| aeronex-infraos | 4102 | Provider admin portal (InfraOS) |
| aeronex-broker-terminal | 4100 | Broker back-office portal |
| aeronex-client-terminal | 4101 | End-user trading portal |

## Login Credentials (all passwords: aeronex123)

| Portal | URL | Email | Realm |
|--------|-----|-------|-------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | INFRAOS / PROVIDER_ADMIN |
| Broker | http://localhost:4100/login | admin@halcyonfx.com | BROKER / BROKER_ADMIN |
| Client | http://localhost:4101/login | trader@example.com | CLIENT / TRADER |

---

## PHASE 1: Start All Servers

Kill any existing processes on the 4 ports, then start all servers:

```powershell
# Kill existing
@(4100, 4101, 4102, 4103) | ForEach-Object {
  $p = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess
  if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }
}

# Start API first (other portals depend on it)
cd aeronex-api; Start-Process npm -ArgumentList "run","dev" -NoNewWindow
Start-Sleep -Seconds 5

# Start all 3 portals
cd ..\aeronex-infraos; Start-Process npm -ArgumentList "run","dev" -NoNewWindow
cd ..\aeronex-broker-terminal; Start-Process npm -ArgumentList "run","dev" -NoNewWindow
cd ..\aeronex-client-terminal; Start-Process npm -ArgumentList "run","dev" -NoNewWindow
```

Wait until all 4 servers report "Ready" before proceeding.

---

## PHASE 2: API Route Validation (71 Routes on Port 4103)

Test every API route by making HTTP requests. Use `curl` or `Invoke-WebRequest`. For authenticated routes, first obtain a session cookie by calling the NextAuth credentials endpoint.

### 2.1 Health & Public Routes (no auth needed)
```
GET  http://localhost:4103/api/health           → expect 200 + JSON
GET  http://localhost:4103/api/services          → expect 200 + array of services
GET  http://localhost:4103/api/symbols           → expect 200 + array of symbols
GET  http://localhost:4103/api/feed-providers    → expect 200 + array
GET  http://localhost:4103/api/lps               → expect 200 + array
GET  http://localhost:4103/api/quotes            → expect 200 + array of quotes
```

### 2.2 Authentication Test
```
POST http://localhost:4103/api/auth/callback/credentials
Body: { "email": "admin@aeronex.io", "password": "aeronex123", "realm": "INFRAOS" }
→ expect session cookie set

GET  http://localhost:4103/api/me  (with session cookie)
→ expect 200 + user object with email "admin@aeronex.io"
```

### 2.3 Tenant Routes (auth required — InfraOS session)
```
GET  /api/tenants                          → expect 200 + array (7 seeded tenants)
GET  /api/tenants                          → with header X-Environment: PROD → filtered results
GET  /api/tenants/BRK-1001                 → expect 200 + tenant detail
PATCH /api/tenants/BRK-1001               → body: {"notes":"test"} → expect 200
GET  /api/tenants/BRK-1001/features        → expect 200
GET  /api/tenants/BRK-1001/feed-bindings   → POST with valid feed provider ID
GET  /api/tenants/BRK-1001/lp-bindings     → POST with valid LP ID
```

### 2.4 Client & Account Routes
```
GET  /api/clients                          → expect 200 + array
GET  /api/clients/{clientId}               → expect 200
GET  /api/accounts                         → expect 200 + array
GET  /api/accounts/{accountId}             → expect 200
GET  /api/account-groups                   → expect 200
```

### 2.5 Trading Routes
```
GET  /api/trades                           → expect 200 + array (3 seeded trades)
GET  /api/trades/{tradeId}                 → expect 200
GET  /api/trades/floating-pnl              → expect 200
GET  /api/ohlc?symbol=EURUSD              → expect 200
```

### 2.6 Money Operations Routes
```
GET  /api/money/deposits                   → expect 200
GET  /api/money/withdrawals                → expect 200
GET  /api/money/transfers                  → expect 200
GET  /api/money/credits                    → expect 200
GET  /api/transactions                     → expect 200
```

### 2.7 Operations & Support Routes
```
GET  /api/invoices                         → expect 200 + array (5 seeded)
GET  /api/tickets                          → expect 200 + array (4 seeded)
GET  /api/notices                          → expect 200
GET  /api/incidents                        → expect 200 + array (3 seeded)
GET  /api/audit                            → expect 200 + array (6 seeded)
GET  /api/login-events                     → expect 200
```

### 2.8 Platform & AI Routes
```
GET  /api/users                            → expect 200 + array (6 seeded)
GET  /api/features                         → expect 200
GET  /api/dashboard                        → expect 200 + aggregated stats
GET  /api/search?q=BRK&realm=INFRAOS      → expect 200 + tenant results
POST /api/ai/intent                        → body: {"text":"show me risky trades"} → expect 200
GET  /api/ai/anomalies                     → expect 200
GET  /api/risk/policy                      → expect 200
POST /api/actions                          → body: {"action":"setMaintenance","tenantId":"BRK-1001"} → expect 200
```

### 2.9 SSE Stream Routes
```
GET  /api/quotes/stream                    → expect 200 with text/event-stream content-type
GET  /api/incidents/stream                 → expect 200 with text/event-stream content-type
```

### 2.10 User Self-Service Routes
```
GET  /api/me/2fa                           → expect 200
GET  /api/me/sessions                      → expect 200
GET  /api/me/login-events                  → expect 200
GET  /api/me/features                      → expect 200
GET  /api/me/kyc                           → expect 200
GET  /api/watchlist                        → expect 200
```

---

## PHASE 3: InfraOS Portal Validation (Port 4102, 38 Pages)

Log in at http://localhost:4102/login with admin@aeronex.io / aeronex123.

### 3.1 Page Load Tests — Every Page Must Render Without Errors

| # | Route | Expected Content | Data Source |
|---|-------|------------------|-------------|
| 1 | / | Dashboard with stats cards | API |
| 2 | /activity | Activity feed with audit entries | API |
| 3 | /alerts | Alert list with SSE updates | API+SSE |
| 4 | /alerts/{id} | Alert detail page | API |
| 5 | /tenants/registry | Tenant table (7 rows) | API |
| 6 | /tenants/BRK-1001 | Tenant detail with tabs | API |
| 7 | /tenants/domain | Domain management | API |
| 8 | /tenants/support | Support tickets (4 tickets) | API |
| 9 | /trading/symbols | Symbol master table (10 symbols) | API |
| 10 | /trading/lp | Liquidity providers (5 LPs) | API |
| 11 | /trading/feed-bridge | Feed providers (5 feeds) | API |
| 12 | /trading/feed-bridge/{id} | Feed detail | API |
| 13 | /trading/health | Trading health dashboard | API |
| 14 | /trading/copy | Copy trading page | API |
| 15 | /trading/pamm | PAMM management | API |
| 16 | /operations/notifications | Notification center | API |
| 17 | /operations/quick-actions | Quick action buttons | API |
| 18 | /operations/billing | Invoice list (5 invoices) | API |
| 19 | /operations/billing/{id} | Invoice detail | API |
| 20 | /operations/release | Release management | Static |
| 21 | /operations/risk-engine | Risk engine config | Static |
| 22 | /config/system | Configuration system (tier table) | Static |
| 23 | /config/flags | Feature flags | API |
| 24 | /config/dealing-policy | Dealing policy settings | API |
| 25 | /config/templates | Config templates | Static |
| 26 | /config/templates/branding | Branding settings | Static |
| 27 | /config/automation | Automation rules | Static |
| 28 | /security/audit | Audit trail table | API |
| 29 | /security/access | Access control panel | API |
| 30 | /security/compliance | Compliance guidelines | Static |
| 31 | /security/cybersecurity | Cybersecurity dashboard | API |
| 32 | /security/my-account | My account / profile | API |
| 33 | /security/ssl | SSL certificate management | Static |
| 34 | /help/docs | Documentation hub | Static |
| 35 | /help/constitution | 7 governing principles | Static |
| 36 | /help/release-notes | Version history | Static |
| 37 | /help/contact | Engineering contacts | Static |

For each page: navigate to the URL, confirm the page renders without console errors, and confirm data loads if the data source is API.

### 3.2 Menu Bar Validation — All 31 Items

Test every item in every dropdown menu:

#### FILE MENU (5 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 1 | New Tenant | Navigate to /tenants/registry | URL changes |
| 2 | Import Tenant Config | Opens modal with JSON textarea | Paste `{"id":"BRK-9999","name":"Test","legalEntity":"Test Corp","region":"EU"}` → click Import → success toast |
| 3 | Export Registry | Downloads tenant-registry.json | JSON file downloads |
| 4 | Switch Environment | Cycles PROD → STAGE → DEV → PROD | Click repeatedly, toast shows correct next env |
| 5 | Sign Out | Triggers sign out | Redirects to sign out |

#### EDIT MENU (4 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 6 | Find Tenant | Opens Command Palette | Palette appears |
| 7 | Bulk Update | Navigate to /tenants/registry | URL changes |
| 8 | Clear Filters | Clears URL params + toast | If ?params exist, they're removed |
| 9 | Reset Layout | Resets compact/comfortable + closes drawer | Layout returns to default |

#### VIEW MENU (4 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 10 | Pin Environment Ribbon | Toggles ribbon pin | Env badge shows "PROD · pinned" with bold text; click again to unpin |
| 11 | Pin Right Drawer | Toggles drawer | Drawer opens/closes |
| 12 | Compact Density | Applies compact CSS | Spacing tightens |
| 13 | Comfortable Density | Applies comfortable CSS | Spacing widens |

#### CONTROL PANEL MENU (10 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 14 | Tenant State Control | Navigate to /tenants/registry | URL changes |
| 15 | Maintenance Mode | POST /api/actions → toast | Toast: "Tenant BRK-1001 set to RESTRICTED" |
| 16 | Module Enable/Disable | Navigate to /config/flags | URL changes |
| 17 | Feed Failover | Navigate to /trading/feed-bridge | URL changes |
| 18 | Re-sync Jobs | GET /api/services → toast | Toast: "Sync complete — X/Y services running" |
| 19 | Trigger Invoice Run | Navigate to /operations/billing | URL changes |
| 20 | Revalidate Domain/SSL | Navigate to /tenants/domain | URL changes |
| 21 | Security Review | Navigate to /security/cybersecurity | URL changes |
| 22 | System Diagnostics | GET /api/services → toast | Toast: "Diagnostics: X/Y services healthy" |
| 23 | AI Troubleshooting | Opens AI panel | Type "system health" → Diagnose → shows service/feed/LP health |

#### TOOLS MENU (4 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 24 | Command Palette | Opens ⌘K palette | Palette with search input |
| 25 | Global Search | Opens ⌘K palette | Same |
| 26 | Keyboard Shortcuts | Opens shortcuts modal | Modal with keybindings |
| 27 | Open Terminal Notes | Opens notes modal | Modal with textarea |

#### HELP MENU (4 items)
| # | Item | Click Action | How to Verify |
|---|------|-------------|---------------|
| 28 | InfraOS Docs | Navigate to /help/docs | Documentation page |
| 29 | Ecosystem Constitution | Navigate to /help/constitution | 7 principles page |
| 30 | Release Notes | Navigate to /help/release-notes | Version history |
| 31 | Contact Engineering | Navigate to /help/contact | Escalation matrix |

### 3.3 Toolbar Button Validation (7 interactions)

| # | Button | Click Action | How to Verify |
|---|--------|-------------|---------------|
| 1 | Search Bar (top center) | Opens Command Palette via shared shell context | Palette opens with focused search input |
| 2 | Cog icon (Settings) | Navigate to /config/system | Configuration System page loads |
| 3 | LifeBuoy icon (Support) | Navigate to /tenants/support | Support page loads |
| 4 | Bell icon (Notifications) | Navigate to /operations/notifications | Notifications page loads |
| 5 | Shield icon (Security) | Navigate to /security/cybersecurity | Cybersecurity page loads |
| 6 | ⌘K / Ctrl+K keyboard shortcut | Toggles Command Palette | Palette opens/closes |
| 7 | "N. Osei" profile dropdown | Opens menu | Shows: My Account → /security/my-account, System Config → /config/system, Access Control → /security/access, Sign Out → /api/auth/signout |

### 3.4 Command Palette Search Tests

| # | Type in Palette | Expected Results | Verify |
|---|-----------------|------------------|--------|
| 1 | "BRK" | 5+ tenant results with Building icon | Click one → navigates to /tenants/BRK-xxxx |
| 2 | "Halcyon" | Tenant "Halcyon FX" result | Navigates to tenant detail |
| 3 | "EURUSD" | Symbol result | Navigates to /trading/symbols |
| 4 | Press ESC | Palette closes | Palette disappears |

---

## PHASE 4: Broker Terminal Validation (Port 4100, 42 Pages)

Log in at http://localhost:4100/login with admin@halcyonfx.com / aeronex123.

### 4.1 Page Load Tests

| # | Route | Expected Content | Data Source |
|---|-------|------------------|-------------|
| 1 | / | Broker dashboard | Mock |
| 2 | /accounts | Account list | API |
| 3 | /accounts/{id} | Account detail | API |
| 4 | /trades/open | Open trades table | API |
| 5 | /trades/orders | Orders table | API |
| 6 | /trades/history | Trade history | API |
| 7 | /trades/actions | Trade actions panel | API |
| 8 | /trades/{id} | Trade detail | API |
| 9 | /trades/copy | Copy trading | Static |
| 10 | /trades/pamm | PAMM page | Static |
| 11 | /clients | Client list | API |
| 12 | /clients/{id} | Client detail | API |
| 13 | /account-groups | Account groups | API |
| 14 | /activity | Activity feed | API |
| 15 | /ai-console | AI console | API |
| 16 | /support | Support tickets | API |
| 17 | /money/deposits | Deposits table | API |
| 18 | /money/withdrawals | Withdrawals table | API |
| 19 | /money/transfers | Transfers table | API |
| 20 | /money/deposits/{id} | Deposit detail | API |
| 21 | /money/withdrawals/{id} | Withdrawal detail | API |
| 22 | /money/transfers/{id} | Transfer detail | API |
| 23 | /money/credits | Credits table | API |
| 24 | /risk/exposure | Risk exposure dashboard | API |
| 25 | /risk/ai-risk | AI risk analysis | API |
| 26 | /risk/margin | Margin calculator | Mock |
| 27 | /risk/policy | Risk policy settings | API |
| 28 | /risk/anomalies | Anomaly detection | API |
| 29 | /risk/symbols | Symbol risk config | API |
| 30 | /risk/log | Risk event log | API |
| 31 | /risk/log/{id} | Risk event detail | API |
| 32 | /risk/lp-bridge | LP bridge monitor | Mock |
| 33 | /alerts | Alert list | API |
| 34 | /alerts/{id} | Alert detail | API |
| 35 | /governance/users | User list | API |
| 36 | /governance/users/{id} | User detail | API |
| 37 | /governance/audit | Audit trail | API |
| 38 | /governance/compliance | Compliance dashboard | API |
| 39 | /governance/roles | Role definitions | Static |
| 40 | /governance/settings | Governance settings | Static |
| 41 | /governance/my-security | My security page | API |

For each page: confirm it renders without console errors. For API pages, confirm data loads from the API (check network tab for /api/ calls to port 4103).

---

## PHASE 5: Client Terminal Validation (Port 4101, 32 Pages)

Log in at http://localhost:4101/login with trader@example.com / aeronex123.

### 5.1 Page Load Tests

| # | Route | Expected Content | Data Source |
|---|-------|------------------|-------------|
| 1 | / | Client dashboard | Static |
| 2 | /positions | Open positions | API+Mock |
| 3 | /positions/{id} | Position detail | API |
| 4 | /orders | Order list | API |
| 5 | /orders/{id} | Order detail | API |
| 6 | /history | Trade history | API |
| 7 | /market | Market overview | API+Mock |
| 8 | /market/{symbol} | Symbol chart | API |
| 9 | /funds/deposit | Deposit form | API+Mock |
| 10 | /funds/withdraw | Withdrawal form | API+Mock |
| 11 | /funds/transfer | Transfer form | API+Mock |
| 12 | /funds/history | Fund history | API+Mock |
| 13 | /transactions | Transaction ledger | API+Mock |
| 14 | /transactions/{id} | Transaction detail | API |
| 15 | /accounts | Account list | API+Mock |
| 16 | /accounts/{id} | Account detail | API |
| 17 | /accounts/notices | Notices list | API |
| 18 | /accounts/notices/{id} | Notice detail | API |
| 19 | /accounts/performance | Performance charts | API |
| 20 | /accounts/leverage | Leverage settings | API |
| 21 | /support/tickets | Ticket list | API |
| 22 | /support/tickets/{id} | Ticket detail | API |
| 23 | /support/help | Help center | Static |
| 24 | /support/messages | Message thread | API |
| 25 | /settings/profile | Profile settings | API |
| 26 | /settings/preferences | Preferences | Static |
| 27 | /settings/security | Security settings | API |
| 28 | /settings/kyc | KYC submission | API |
| 29 | /ai-help | AI help assistant | Static |
| 30 | /copy | Copy trading | Static |
| 31 | /pamm | PAMM investment | Static |

---

## PHASE 6: Database Validation

### 6.1 Prisma Schema Check
```powershell
cd aeronex-api
npx prisma validate
```
→ Must report "The schema is valid."

### 6.2 Seed Data Verification
```powershell
npx prisma db seed
```
→ Must complete without errors. Verify counts:

| Model | Expected Count |
|-------|---------------|
| User | 6 |
| Tenant | 7 |
| FeedProvider | 5 |
| LiquidityProvider | 5 |
| SymbolMaster | 10 |
| Client | 1 |
| Account | 1 |
| Trade | 3 |
| Invoice | 5 |
| SupportTicket | 4 |
| Quote | 10 |
| Deposit | 3 |
| Withdrawal | 2 |
| Incident | 3 |
| AuditEntry | 6 |
| SecurityEvent | 5 |
| Watchlist | 1 |
| WatchlistSymbol | 4 |
| TenantFeedBinding | 4 |
| TenantLPBinding | 4 |

---

## PHASE 7: Cross-Portal Integration Tests

### 7.1 Shared Database
1. From InfraOS, create a new tenant via File → Import Tenant Config with `{"id":"BRK-TEST","name":"Validation Test","legalEntity":"Test Corp","region":"US"}`
2. From the API, call `GET /api/tenants` → the new tenant should appear
3. From Broker Terminal, search for "Validation Test" → it should be discoverable

### 7.2 Environment Filtering
1. In InfraOS, use File → Switch Environment to cycle to STAGE
2. Check the tenant registry — it should filter to tenants with environment=STAGE only
3. Switch back to PROD — all 7 original tenants should show

### 7.3 Global Search Realm Isolation
1. In InfraOS Command Palette, search "BRK" → results should link to /tenants/BRK-xxxx
2. In Broker Terminal search (if available), same query should link to /clients/ or /accounts/ paths
3. Verify hrefs are realm-specific, not shared

### 7.4 Authentication Isolation
1. InfraOS session cookie should NOT grant access to Broker-only data
2. Each portal should reject login attempts with wrong-realm credentials

---

## PHASE 8: Report

Generate a summary table with this format:

```
| Category | Total | Pass | Mock/Partial | Static | Fail |
|----------|-------|------|-------------|--------|------|
| API Routes | 71 | ? | ? | ? | ? |
| InfraOS Pages | 38 | ? | ? | ? | ? |
| InfraOS Menu Items | 31 | ? | ? | ? | ? |
| InfraOS Toolbar | 7 | ? | ? | ? | ? |
| Broker Pages | 42 | ? | ? | ? | ? |
| Client Pages | 32 | ? | ? | ? | ? |
| DB Models (seeded) | 29 | ? | ? | ? | ? |
| Cross-Portal | 4 | ? | ? | ? | ? |
| **TOTAL** | **254** | **?** | **?** | **?** | **?** |
```

For any FAIL items, provide:
- Exact route/item that failed
- Error message or behavior observed
- Browser console errors (if any)
- Suggested fix

## Troubleshooting

- **Port already in use**: Kill the process → `Stop-Process -Id (Get-NetTCPConnection -LocalPort XXXX | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force`
- **API returns 401**: Session cookie missing. Re-authenticate.
- **TypeScript compilation error**: Check terminal output for the specific file/line.
- **Page renders blank**: Check browser console for hydration errors or missing imports.
- **Search returns empty**: Confirm API server (4103) is running. Try searching "BRK" (guaranteed match with seed data).
- **Mock pages show no data**: Expected — these pages use client-side mock fallback, not real API data yet.
- **Environment switch shows "STAGING"**: Old code cached. Hard-restart InfraOS server.
```

---

Do NOT modify any source files. This is a read-only validation exercise. Start servers, test everything, report results.
