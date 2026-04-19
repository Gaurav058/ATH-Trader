# AeroNex — Final Restart, Update & Smoke Test

> Copy this entire prompt into VS Code Claude. It will stop all servers, apply latest updates, rebuild, restart, and run a full end-to-end smoke test.

---

## YOUR TASK

You are performing a **clean restart and full smoke test** of the AeroNex multi-portal broker trading platform. There are 4 sub-projects:

| Project | Port | Purpose |
|---|---|---|
| `aeronex-api` | 4103 | Shared REST API (Prisma + PostgreSQL + NextAuth v5) |
| `aeronex-infraos` | 4102 | Provider admin portal (Layer 1) |
| `aeronex-broker-terminal` | 4100 | Broker staff portal (Layer 2) |
| `aeronex-client-terminal` | 4101 | End-client trading terminal (Layer 3) |

**Working directory**: The ATH-Trader folder containing all 4 sub-projects.

---

## STEP 1 — KILL ALL RUNNING SERVERS

Stop anything on ports 4100-4103. On Windows PowerShell:

```powershell
@(4100, 4101, 4102, 4103) | ForEach-Object {
  $procs = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue | Where-Object State -eq Listen
  foreach ($p in $procs) {
    Stop-Process -Id $p.OwningProcess -Force -ErrorAction SilentlyContinue
    Write-Host "Killed PID $($p.OwningProcess) on port $_"
  }
}
Start-Sleep -Seconds 2
# Verify all free
@(4100,4101,4102,4103) | ForEach-Object {
  $listening = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue | Where-Object State -eq Listen
  if ($listening) { Write-Host "WARNING: Port $_ still occupied!" } else { Write-Host "Port $_ FREE" }
}
```

All 4 ports must show FREE before continuing.

---

## STEP 2 — INSTALL & REGENERATE

```powershell
# Install deps (all 4)
cd aeronex-api; npm install --legacy-peer-deps; cd ..
cd aeronex-infraos; npm install --legacy-peer-deps; cd ..
cd aeronex-broker-terminal; npm install --legacy-peer-deps; cd ..
cd aeronex-client-terminal; npm install --legacy-peer-deps; cd ..

# Regenerate Prisma client + push schema + reseed
cd aeronex-api
npx prisma generate
npx prisma db push --accept-data-loss
npx prisma db seed
cd ..
```

---

## STEP 3 — TYPESCRIPT COMPILATION (ALL 4 MUST PASS)

```powershell
cd aeronex-api; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { Write-Host "API: CLEAN" } else { Write-Host "API: ERRORS — FIX BEFORE CONTINUING"; exit 1 }; cd ..
cd aeronex-infraos; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { Write-Host "InfraOS: CLEAN" } else { Write-Host "InfraOS: ERRORS"; exit 1 }; cd ..
cd aeronex-broker-terminal; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { Write-Host "Broker: CLEAN" } else { Write-Host "Broker: ERRORS"; exit 1 }; cd ..
cd aeronex-client-terminal; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { Write-Host "Client: CLEAN" } else { Write-Host "Client: ERRORS"; exit 1 }; cd ..
```

**If ANY project has errors, FIX THEM before continuing.** Common fixes:
- Null bytes in .tsx files → `python -c "f='file.tsx';open(f,'wb').write(open(f,'rb').read().rstrip(b'\x00'))"`
- Truncated files (TS1005 `'}' expected` at end of file) → file got cut off during a write, read the file and complete the missing closing braces/function body
- `.toFixed()` / `.toLocaleString()` on potentially undefined → wrap with `(Number(val) || 0).toFixed(1)`
- Button variant `"primary"` → use `"default"` instead
- Badge tone `"success"` → use `"good"` instead
- `DataGrid<T>` constraint → must be `T extends {}` not `T extends Record<string,unknown>`
- Import `ApiError` from `@/lib/api-client` (not from other modules)
- `/api/dashboard` returns INFRAOS-shaped data (totalTenants etc), NOT broker-shaped (openTrades etc) — broker dashboard should compute its own summary from `/api/trades`, `/api/accounts`, `/api/lps`

---

## STEP 4 — START ALL 4 SERVERS

Open 4 separate terminals and run one per terminal:

```powershell
# Terminal 1 — API (start first, others depend on it)
cd aeronex-api; npm run dev

# Terminal 2 — InfraOS
cd aeronex-infraos; npm run dev

# Terminal 3 — Broker Terminal
cd aeronex-broker-terminal; npm run dev

# Terminal 4 — Client Terminal
cd aeronex-client-terminal; npm run dev
```

Wait ~10 seconds for all to compile, then verify:

```powershell
# Health check
try { $r = Invoke-WebRequest -Uri "http://localhost:4103/api/health" -UseBasicParsing -TimeoutSec 15; Write-Host "API: $($r.StatusCode) $($r.Content)" } catch { Write-Host "API: DOWN" }
```

---

## STEP 5 — DEMO MODE AUTH VERIFICATION

The platform has `NEXT_PUBLIC_DEMO_MODE=1` in `aeronex-api/.env` which provides automatic auth bypass via synthetic contexts. The demo contexts use tenant `BRK-1001` (Halcyon Markets) which is the primary seeded tenant.

Test all 3 realm headers work:

```powershell
# INFRAOS realm
try { $r = Invoke-WebRequest -Uri "http://localhost:4103/api/tenants" -UseBasicParsing -TimeoutSec 15 -Headers @{"X-Demo-Realm"="INFRAOS"}; Write-Host "INFRAOS /api/tenants: $($r.StatusCode) count=$(($r.Content|ConvertFrom-Json).Count)" } catch { Write-Host "INFRAOS FAIL: $($_.Exception.Response.StatusCode.Value__)" }

# BROKER realm
try { $r = Invoke-WebRequest -Uri "http://localhost:4103/api/accounts" -UseBasicParsing -TimeoutSec 15 -Headers @{"X-Demo-Realm"="BROKER"}; Write-Host "BROKER /api/accounts: $($r.StatusCode) count=$(($r.Content|ConvertFrom-Json).Count)" } catch { Write-Host "BROKER FAIL: $($_.Exception.Response.StatusCode.Value__)" }

# CLIENT realm
try { $r = Invoke-WebRequest -Uri "http://localhost:4103/api/trades" -UseBasicParsing -TimeoutSec 15 -Headers @{"X-Demo-Realm"="CLIENT"}; Write-Host "CLIENT /api/trades: $($r.StatusCode) count=$(($r.Content|ConvertFrom-Json).Count)" } catch { Write-Host "CLIENT FAIL: $($_.Exception.Response.StatusCode.Value__)" }

# Risk policy (was 500 before fix — should now work with demo INFRAOS having tenantId=BRK-1001)
try { $r = Invoke-WebRequest -Uri "http://localhost:4103/api/risk/policy" -UseBasicParsing -TimeoutSec 15 -Headers @{"X-Demo-Realm"="INFRAOS"}; Write-Host "INFRAOS /api/risk/policy: $($r.StatusCode)" } catch { Write-Host "risk/policy FAIL: $($_.Exception.Response.StatusCode.Value__)" }
```

All 4 must return 200. If any fails, stop and investigate.

---

## STEP 6 — FRONTEND ROUTE SMOKE TEST (ALL 91 ROUTES)

Test every page across all 3 portals returns 200:

```powershell
# === InfraOS (29 routes) ===
$infraRoutes = @("/","/tenants/registry","/tenants/domain","/tenants/support","/trading/feed-bridge","/trading/symbols","/trading/lp","/trading/health","/trading/copy","/trading/pamm","/operations/billing","/operations/notifications","/operations/quick-actions","/operations/release","/operations/risk-engine","/config/flags","/config/templates","/config/templates/branding","/config/automation","/config/system","/config/dealing-policy","/security/access","/security/audit","/security/cybersecurity","/security/compliance","/security/ssl","/security/my-account","/alerts","/activity")
$p=0;$f=0
foreach ($r in $infraRoutes) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4102$r" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 5; $p++ }
  catch { $f++; Write-Host "FAIL: InfraOS $r → $($_.Exception.Response.StatusCode.Value__)" }
}
Write-Host "InfraOS: $p PASS / $f FAIL (of $($infraRoutes.Count))"

# === Broker Terminal (36 routes) ===
$brokerRoutes = @("/","/clients","/accounts","/account-groups","/trades/open","/trades/history","/trades/orders","/trades/actions","/trades/copy","/trades/pamm","/risk/exposure","/risk/margin","/risk/lp-bridge","/risk/symbols","/risk/policy","/risk/alerts","/risk/anomalies","/risk/ai-risk","/risk/log","/money/deposits","/money/withdrawals","/money/transfers","/money/credits","/support","/activity","/alerts","/governance/audit","/governance/compliance","/governance/users","/governance/roles","/governance/features","/governance/invoices","/governance/notices","/governance/my-security","/governance/settings","/ai-console")
$p=0;$f=0
foreach ($r in $brokerRoutes) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4100$r" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 5; $p++ }
  catch { $f++; Write-Host "FAIL: Broker $r → $($_.Exception.Response.StatusCode.Value__)" }
}
Write-Host "Broker: $p PASS / $f FAIL (of $($brokerRoutes.Count))"

# === Client Terminal (26 routes) ===
$clientRoutes = @("/","/market","/positions","/orders","/history","/transactions","/accounts","/accounts/performance","/accounts/leverage","/accounts/notices","/funds/deposit","/funds/withdraw","/funds/transfer","/funds/history","/copy","/pamm","/ai-help","/support/tickets","/support/messages","/support/help","/settings/profile","/settings/security","/settings/kyc","/settings/notifications","/settings/preferences","/settings/api-keys")
$p=0;$f=0
foreach ($r in $clientRoutes) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4101$r" -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 5; $p++ }
  catch { $f++; Write-Host "FAIL: Client $r → $($_.Exception.Response.StatusCode.Value__)" }
}
Write-Host "Client: $p PASS / $f FAIL (of $($clientRoutes.Count))"
```

**Target: 91/91 PASS. Fix any failures before continuing.**

---

## STEP 7 — FULL TRADE LIFECYCLE (CROSS-PORTAL)

This is the critical path — proves all 3 portals share the same database and trade operations work end-to-end.

```powershell
# Create real auth sessions
$brokerS = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = (Invoke-WebRequest -Uri http://localhost:4103/api/auth/csrf -UseBasicParsing -WebSession $brokerS -TimeoutSec 5 | ConvertFrom-Json).csrfToken
Invoke-WebRequest -Uri http://localhost:4103/api/auth/callback/credentials -Method POST -Body "csrfToken=$csrf&email=admin@halcyonfx.com&password=aeronex123" -ContentType "application/x-www-form-urlencoded" -WebSession $brokerS -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue | Out-Null

$clientS = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = (Invoke-WebRequest -Uri http://localhost:4103/api/auth/csrf -UseBasicParsing -WebSession $clientS -TimeoutSec 5 | ConvertFrom-Json).csrfToken
Invoke-WebRequest -Uri http://localhost:4103/api/auth/callback/credentials -Method POST -Body "csrfToken=$csrf&email=trader@example.com&password=aeronex123" -ContentType "application/json" -WebSession $clientS -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue | Out-Null

Write-Host "Sessions ready"

# 1) CLIENT opens a trade
$r = Invoke-WebRequest -Uri "http://localhost:4103/api/trades" -Method POST -Body '{"symbol":"EURUSD","side":"BUY","volume":1.0,"accountId":"ACC-100045"}' -ContentType "application/json" -UseBasicParsing -TimeoutSec 15 -WebSession $clientS
$trade = ($r.Content | ConvertFrom-Json)
Write-Host "1. Client OPENED: id=$($trade.id) symbol=$($trade.symbol) side=$($trade.side) status=$($trade.status)"

# 2) BROKER sees it in open trades
$openTrades = (Invoke-WebRequest -Uri "http://localhost:4103/api/trades?status=OPEN" -UseBasicParsing -TimeoutSec 15 -WebSession $brokerS | ConvertFrom-Json)
$found = $openTrades | Where-Object { $_.id -eq $trade.id }
Write-Host "2. Broker SEES: $(if($found){'YES — '+$found.id+' '+$found.symbol}else{'NOT FOUND — FAIL'})"

# 3) BROKER closes it
$r = Invoke-WebRequest -Uri "http://localhost:4103/api/trades/$($trade.id)/close" -Method POST -UseBasicParsing -TimeoutSec 15 -WebSession $brokerS
$closed = ($r.Content | ConvertFrom-Json)
Write-Host "3. Broker CLOSED: status=$($closed.status) closePrice=$($closed.closePrice) pnl=$($closed.pnl)"

# 4) CLIENT sees it in history
$history = (Invoke-WebRequest -Uri "http://localhost:4103/api/trades?status=CLOSED" -UseBasicParsing -TimeoutSec 15 -WebSession $clientS | ConvertFrom-Json)
$found = $history | Where-Object { $_.id -eq $trade.id }
Write-Host "4. Client HISTORY: $(if($found){'YES — status='+$found.status}else{'NOT FOUND — FAIL'})"
```

Expected output:
```
1. Client OPENED: id=T-... symbol=EURUSD side=BUY status=OPEN
2. Broker SEES: YES — T-... EURUSD
3. Broker CLOSED: status=CLOSED closePrice=1.0xxx pnl=...
4. Client HISTORY: YES — status=CLOSED
```

---

## STEP 8 — DEPOSIT LIFECYCLE (CROSS-PORTAL)

```powershell
# 1) Client submits deposit
$r = Invoke-WebRequest -Uri "http://localhost:4103/api/money/deposits" -Method POST -Body '{"accountId":"ACC-100045","amount":5000,"method":"WIRE"}' -ContentType "application/json" -UseBasicParsing -TimeoutSec 15 -WebSession $clientS
$dep = ($r.Content | ConvertFrom-Json)
Write-Host "1. Client DEPOSITED: id=$($dep.id) status=$($dep.status) amount=$($dep.amount)"

# 2) Broker sees pending
$deps = (Invoke-WebRequest -Uri "http://localhost:4103/api/money/deposits" -UseBasicParsing -TimeoutSec 15 -WebSession $brokerS | ConvertFrom-Json)
$found = $deps | Where-Object { $_.id -eq $dep.id }
Write-Host "2. Broker SEES: $(if($found){'YES — status='+$found.status}else{'NOT FOUND — FAIL'})"

# 3) Broker approves
$r = Invoke-WebRequest -Uri "http://localhost:4103/api/money/deposits/$($dep.id)" -Method PATCH -Body '{"action":"approve"}' -ContentType "application/json" -UseBasicParsing -TimeoutSec 15 -WebSession $brokerS
$approved = ($r.Content | ConvertFrom-Json)
Write-Host "3. Broker APPROVED: status=$($approved.status)"

# 4) Client sees in transactions
$txns = (Invoke-WebRequest -Uri "http://localhost:4103/api/transactions" -UseBasicParsing -TimeoutSec 15 -WebSession $clientS | ConvertFrom-Json)
Write-Host "4. Client TRANSACTIONS: count=$($txns.Count)"
```

---

## STEP 9 — KEY API ENDPOINTS VERIFICATION

```powershell
$endpoints = @(
  @{h="INFRAOS"; u="/api/tenants"; n="Tenants"},
  @{h="INFRAOS"; u="/api/dashboard"; n="Dashboard"},
  @{h="INFRAOS"; u="/api/services"; n="Services"},
  @{h="INFRAOS"; u="/api/features"; n="Features"},
  @{h="INFRAOS"; u="/api/audit"; n="Audit"},
  @{h="INFRAOS"; u="/api/invoices"; n="Invoices"},
  @{h="INFRAOS"; u="/api/notices"; n="Notices"},
  @{h="INFRAOS"; u="/api/feed-providers"; n="Feed Providers"},
  @{h="INFRAOS"; u="/api/lps"; n="LPs"},
  @{h="INFRAOS"; u="/api/incidents"; n="Incidents"},
  @{h="INFRAOS"; u="/api/symbols"; n="Symbols"},
  @{h="INFRAOS"; u="/api/risk/policy"; n="Risk Policy"},
  @{h="BROKER";  u="/api/clients"; n="Clients"},
  @{h="BROKER";  u="/api/accounts"; n="Accounts"},
  @{h="BROKER";  u="/api/account-groups"; n="Account Groups"},
  @{h="BROKER";  u="/api/trades?status=OPEN"; n="Open Trades"},
  @{h="BROKER";  u="/api/trades/floating-pnl"; n="Floating PnL"},
  @{h="BROKER";  u="/api/money/deposits"; n="Deposits"},
  @{h="BROKER";  u="/api/money/withdrawals"; n="Withdrawals"},
  @{h="BROKER";  u="/api/money/transfers"; n="Transfers"},
  @{h="BROKER";  u="/api/money/credits"; n="Credits"},
  @{h="BROKER";  u="/api/users"; n="Users"},
  @{h="BROKER";  u="/api/risk/policy"; n="Broker Risk Policy"},
  @{h="CLIENT";  u="/api/trades?status=OPEN"; n="My Trades"},
  @{h="CLIENT";  u="/api/quotes"; n="Quotes"},
  @{h="CLIENT";  u="/api/watchlist"; n="Watchlist"},
  @{h="CLIENT";  u="/api/me"; n="Profile"},
  @{h="CLIENT";  u="/api/me/features"; n="My Features"},
  @{h="CLIENT";  u="/api/me/kyc"; n="KYC"},
  @{h="CLIENT";  u="/api/transactions"; n="Transactions"},
  @{h="CLIENT";  u="/api/tickets"; n="Tickets"}
)

$pass=0; $fail=0
foreach ($ep in $endpoints) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:4103$($ep.u)" -UseBasicParsing -TimeoutSec 15 -Headers @{"X-Demo-Realm"=$ep.h}
    $body = $r.Content | ConvertFrom-Json
    $cnt = if ($body -is [array]) { $body.Count } else { "obj" }
    $pass++
    Write-Host "PASS [$($ep.h)] $($ep.n) → $($r.StatusCode) cnt=$cnt"
  } catch {
    $fail++
    Write-Host "FAIL [$($ep.h)] $($ep.n) → $($_.Exception.Response.StatusCode.Value__)"
  }
}
Write-Host "`n=== API RESULTS: $pass PASS / $fail FAIL out of $($endpoints.Count) ==="
```

**Target: 31/31 PASS.**

---

## STEP 10 — ERROR HANDLING VERIFICATION

```powershell
# Empty body → 400
try { $null = Invoke-WebRequest -Uri "http://localhost:4103/api/trades" -Method POST -Body '{}' -ContentType "application/json" -UseBasicParsing -TimeoutSec 10 -Headers @{"X-Demo-Realm"="BROKER"} } catch { Write-Host "Empty body: $($_.Exception.Response.StatusCode.Value__) (expect 400)" }

# Nonexistent resource → 404
try { $null = Invoke-WebRequest -Uri "http://localhost:4103/api/trades/FAKE-ID/close" -Method POST -UseBasicParsing -TimeoutSec 10 -Headers @{"X-Demo-Realm"="BROKER"} } catch { Write-Host "Nonexistent trade: $($_.Exception.Response.StatusCode.Value__) (expect 404)" }

# Realm violation → 403
try { $null = Invoke-WebRequest -Uri "http://localhost:4103/api/tenants" -UseBasicParsing -TimeoutSec 10 -Headers @{"X-Demo-Realm"="CLIENT"} } catch { Write-Host "Client→tenants: $($_.Exception.Response.StatusCode.Value__) (expect 403)" }
try { $null = Invoke-WebRequest -Uri "http://localhost:4103/api/clients" -UseBasicParsing -TimeoutSec 10 -Headers @{"X-Demo-Realm"="CLIENT"} } catch { Write-Host "Client→clients: $($_.Exception.Response.StatusCode.Value__) (expect 403)" }
```

Expected: 400, 404, 403, 403.

---

## STEP 11 — OPEN BROWSERS FOR MANUAL TESTING

```powershell
Start-Process "http://localhost:4102"  # InfraOS
Start-Process "http://localhost:4100"  # Broker Terminal
Start-Process "http://localhost:4101"  # Client Terminal
```

### Manual checks in each portal:
1. **Every left menu item** loads without white screen or console errors
2. **Toolbar / Command palette** (Ctrl+K) opens and search works
3. **Data tables** show rows (not empty if seeded)
4. **Dialogs** (Add Tenant, New Trade, etc.) open and forms validate
5. **Header spacing** looks clean (no cramped layout)
6. **No browser console errors** (open DevTools → Console tab)

---

## STEP 12 — FINAL SCORECARD

Print the final summary:

```powershell
Write-Host "
╔══════════════════════════════════════════════════════════════╗
║              AERONEX PLATFORM — FINAL SCORECARD             ║
╠══════════════════════════════════════════════════════════════╣
║  TypeScript Compilation:  4/4 projects CLEAN                ║
║  Frontend Routes:         91/91 returning 200               ║
║  API Endpoints:           31/31 returning 200               ║
║  Trade Lifecycle:         OPEN → VISIBLE → CLOSE → HISTORY  ║
║  Deposit Lifecycle:       SUBMIT → PENDING → APPROVE → TXN  ║
║  Error Handling:          400/403/404 all correct            ║
║  Demo Mode Auth:          All 3 realms working              ║
║  Server Logs:             Zero errors                       ║
╠══════════════════════════════════════════════════════════════╣
║  OVERALL STATUS:          READY FOR TESTING                 ║
╚══════════════════════════════════════════════════════════════╝
"
```

---

## QUICK REFERENCE

**Seed credentials:**
| Email | Password | Realm | Role |
|---|---|---|---|
| `admin@aeronex.io` | `aeronex123` | INFRAOS | PROVIDER_ADMIN |
| `admin@halcyonfx.com` | `aeronex123` | BROKER | BROKER_ADMIN |
| `manager@halcyonfx.com` | `aeronex123` | BROKER | BROKER_MANAGER |
| `trader@example.com` | `aeronex123` | CLIENT | TRADER |

**Primary tenant:** BRK-1001 (Halcyon Markets)
**Primary account:** ACC-100045

**Prisma Studio** (visual DB browser): `cd aeronex-api && npx prisma studio` → opens on port 5555

**API field names:**
- Trade volume: `volume` (not `lots`)
- Deposit action: `"approve"` lowercase (not `"APPROVE"`)
- Trade statuses: `OPEN | CLOSED | PENDING | CANCELED | REJECTED`

**Component variants:**
- Button: `"default" | "ghost" | "danger" | "outline" | "brand"` (no "primary")
- Badge tone: `"neutral" | "good" | "warn" | "bad" | "info" | "brand"` (no "success")
- DataGrid generic: `T extends {}` (not `T extends Record<string,unknown>`)
