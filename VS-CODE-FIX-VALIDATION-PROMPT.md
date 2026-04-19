# VS Code Agent Prompt — Validate 13 Bug Fixes

Copy-paste into your VS Code Copilot agent. Restart the affected servers and verify all 13 previously-failing tests now pass.

---

```
You are working on the AeroNex multi-portal broker trading platform. 13 bugs were just fixed:
- 7 missing Broker Terminal pages created
- 4 missing Client Terminal pages created  
- 1 API bug fixed (/api/watchlist returned 500 due to wrong column name)

Your job is to restart the affected servers and verify every fix.

## Credentials (all passwords: aeronex123)

| Portal | URL | Email |
|--------|-----|-------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io |
| Broker | http://localhost:4100/login | admin@halcyonfx.com |
| Client | http://localhost:4101/login | trader@example.com |

---

## STEP 1: Restart Affected Servers

The API server, Broker Terminal, and Client Terminal need restarting. InfraOS had no changes.

```powershell
# Kill ports 4100, 4101, 4103
@(4100, 4101, 4103) | ForEach-Object {
  $p = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue |
    Where-Object State -eq Listen |
    Select-Object -First 1 -ExpandProperty OwningProcess
  if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; "Killed port $_" }
  else { "Port $_ already free" }
}

Start-Sleep 2

# Restart API server first (others depend on it)
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-api; npm run dev"
Start-Sleep 6

# Restart both portals
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-broker-terminal; npm run dev"
Start-Process powershell -ArgumentList "-NoProfile -Command cd aeronex-client-terminal; npm run dev"
```

Wait until all 3 servers show "Ready". Then verify:

```powershell
@(4100, 4101, 4103) | ForEach-Object {
  try { $s = (Invoke-WebRequest -Uri "http://localhost:$_/api/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction SilentlyContinue).StatusCode } catch { $s = "DOWN" }
  "Port $_ → $s"
}
```

Also confirm InfraOS is still running on 4102.

---

## STEP 2: Check for TypeScript Compilation Errors

Watch the terminal output for all 3 restarted servers. There must be ZERO TypeScript errors. Specifically check:

- `aeronex-api`: The watchlist route must compile without errors (changed `createdAt` → `addedAt`)
- `aeronex-broker-terminal`: 7 new page files must compile:
  - `src/app/trades/page.tsx`
  - `src/app/risk/page.tsx`
  - `src/app/risk/alerts/page.tsx`
  - `src/app/governance/invoices/page.tsx`
  - `src/app/governance/invoices/[id]/page.tsx`
  - `src/app/governance/notices/page.tsx`
  - `src/app/governance/features/page.tsx`
- `aeronex-client-terminal`: 4 new page files must compile:
  - `src/app/support/page.tsx`
  - `src/app/settings/page.tsx`
  - `src/app/settings/notifications/page.tsx`
  - `src/app/settings/api-keys/page.tsx`

If any TypeScript errors appear, report the exact error and file.

---

## STEP 3: Authenticate

```powershell
# Auth as Broker
$brokerS = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf = (Invoke-WebRequest -Uri http://localhost:4103/api/auth/csrf -UseBasicParsing -WebSession $brokerS -TimeoutSec 5 | ConvertFrom-Json).csrfToken
Invoke-WebRequest -Uri http://localhost:4103/api/auth/callback/credentials -Method POST -Body "csrfToken=$csrf&email=admin@halcyonfx.com&password=aeronex123" -ContentType "application/x-www-form-urlencoded" -WebSession $brokerS -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue | Out-Null
$meB = (Invoke-WebRequest -Uri http://localhost:4103/api/me -UseBasicParsing -WebSession $brokerS -TimeoutSec 5 | ConvertFrom-Json)
Write-Host "Broker auth: $($meB.email) realm=$($meB.realm)"

# Auth as Client
$clientS = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrf2 = (Invoke-WebRequest -Uri http://localhost:4103/api/auth/csrf -UseBasicParsing -WebSession $clientS -TimeoutSec 5 | ConvertFrom-Json).csrfToken
Invoke-WebRequest -Uri http://localhost:4103/api/auth/callback/credentials -Method POST -Body "csrfToken=$csrf2&email=trader@example.com&password=aeronex123" -ContentType "application/x-www-form-urlencoded" -WebSession $clientS -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue | Out-Null
$meC = (Invoke-WebRequest -Uri http://localhost:4103/api/me -UseBasicParsing -WebSession $clientS -TimeoutSec 5 | ConvertFrom-Json)
Write-Host "Client auth: $($meC.email) realm=$($meC.realm)"
```

Both must show correct email and realm.

---

## STEP 4: Verify Fix #1 — Watchlist API (was 500, expect 200)

```powershell
# GET /api/watchlist with Client session
try {
  $r = Invoke-WebRequest -Uri http://localhost:4103/api/watchlist -UseBasicParsing -WebSession $clientS -TimeoutSec 8
  $body = $r.Content | ConvertFrom-Json
  Write-Host "FIX-01 /api/watchlist: $($r.StatusCode) id=$($body.id) symbols=$($body.symbols.Count)"
} catch {
  Write-Host "FIX-01 FAIL: $($_.Exception.Response.StatusCode.Value__)"
  # If still 500, read the response body for the error
  try { $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream()); Write-Host "Error: $($reader.ReadToEnd())"; $reader.Close() } catch {}
}

# Also test POST (add a symbol)
try {
  $r2 = Invoke-WebRequest -Uri http://localhost:4103/api/watchlist -Method POST -Body '{"symbol":"GBPUSD"}' -ContentType "application/json" -UseBasicParsing -WebSession $clientS -TimeoutSec 8
  $body2 = $r2.Content | ConvertFrom-Json
  Write-Host "FIX-01 POST watchlist: $($r2.StatusCode) symbols=$($body2.symbols -join ',')"
} catch {
  Write-Host "FIX-01 POST FAIL: $($_.Exception.Response.StatusCode.Value__)"
}
```

**Expected:** GET returns 200 with `{id, name, symbols:[]}` or auto-created watchlist. POST returns 201.
**Root cause was:** `WatchlistSymbol` model has `addedAt` not `createdAt`. The `orderBy` clause was using the wrong field name.

---

## STEP 5: Verify Fixes #2–#8 — Broker Terminal Pages (were 404, expect 200)

```powershell
$brokerFixes = @(
  @{ test="FIX-02"; route="/trades";                       expect="Redirect to /trades/open" },
  @{ test="FIX-03"; route="/risk";                         expect="Redirect to /risk/exposure" },
  @{ test="FIX-04"; route="/risk/alerts";                  expect="Risk alerts page with severity filter" },
  @{ test="FIX-05"; route="/governance/invoices";           expect="Invoice list table" },
  @{ test="FIX-06"; route="/governance/invoices/INV-001";   expect="Invoice detail page" },
  @{ test="FIX-07"; route="/governance/notices";            expect="Notices list table" },
  @{ test="FIX-08"; route="/governance/features";           expect="Feature flags read-only view" }
)

foreach ($f in $brokerFixes) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:4100$($f.route)" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 5
    Write-Host "$($f.test) PASS $($r.StatusCode) $($f.route) → $($f.expect)"
  } catch {
    $sc = $_.Exception.Response.StatusCode.Value__
    Write-Host "$($f.test) FAIL $sc $($f.route) → Expected: $($f.expect)"
  }
}
```

**Expected:** All 7 return 200 (redirects follow automatically with `-MaximumRedirection 5`).

### Verify redirect targets specifically:

```powershell
# FIX-02: /trades should redirect to /trades/open
try {
  $r = Invoke-WebRequest -Uri "http://localhost:4100/trades" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 0
  Write-Host "FIX-02 redirect: $($r.StatusCode) Location=$($r.Headers['Location'])"
} catch {
  $resp = $_.Exception.Response
  Write-Host "FIX-02 redirect: $($resp.StatusCode.Value__) Location=$($resp.Headers['Location'])"
}

# FIX-03: /risk should redirect to /risk/exposure
try {
  $r = Invoke-WebRequest -Uri "http://localhost:4100/risk" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 0
  Write-Host "FIX-03 redirect: $($r.StatusCode) Location=$($r.Headers['Location'])"
} catch {
  $resp = $_.Exception.Response
  Write-Host "FIX-03 redirect: $($resp.StatusCode.Value__) Location=$($resp.Headers['Location'])"
}
```

**Expected:** 307/308 redirect with correct Location header.

---

## STEP 6: Verify Fixes #9–#12 — Client Terminal Pages (were 404, expect 200)

```powershell
$clientFixes = @(
  @{ test="FIX-09"; route="/support";                 expect="Redirect to /support/tickets" },
  @{ test="FIX-10"; route="/settings";                expect="Redirect to /settings/profile" },
  @{ test="FIX-11"; route="/settings/notifications";  expect="Notification preferences with toggles" },
  @{ test="FIX-12"; route="/settings/api-keys";       expect="API keys page with coming-soon badge" }
)

foreach ($f in $clientFixes) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:4101$($f.route)" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 5
    Write-Host "$($f.test) PASS $($r.StatusCode) $($f.route) → $($f.expect)"
  } catch {
    $sc = $_.Exception.Response.StatusCode.Value__
    Write-Host "$($f.test) FAIL $sc $($f.route) → Expected: $($f.expect)"
  }
}
```

**Expected:** All 4 return 200.

### Verify redirect targets:

```powershell
# FIX-09: /support should redirect to /support/tickets
try {
  $r = Invoke-WebRequest -Uri "http://localhost:4101/support" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 0
  Write-Host "FIX-09 redirect: $($r.StatusCode) Location=$($r.Headers['Location'])"
} catch {
  $resp = $_.Exception.Response
  Write-Host "FIX-09 redirect: $($resp.StatusCode.Value__) Location=$($resp.Headers['Location'])"
}

# FIX-10: /settings should redirect to /settings/profile
try {
  $r = Invoke-WebRequest -Uri "http://localhost:4101/settings" -UseBasicParsing -TimeoutSec 8 -MaximumRedirection 0
  Write-Host "FIX-10 redirect: $($r.StatusCode) Location=$($r.Headers['Location'])"
} catch {
  $resp = $_.Exception.Response
  Write-Host "FIX-10 redirect: $($resp.StatusCode.Value__) Location=$($resp.Headers['Location'])"
}
```

---

## STEP 7: Verify Broker Page API Wiring (new pages hit correct endpoints)

```powershell
# FIX-04 /risk/alerts → calls GET /api/audit?limit=200
try {
  $r = Invoke-WebRequest -Uri http://localhost:4103/api/audit?limit=200 -UseBasicParsing -WebSession $brokerS -TimeoutSec 8
  $body = $r.Content | ConvertFrom-Json
  Write-Host "FIX-04 API wiring: /api/audit → $($r.StatusCode) count=$($body.Count)"
} catch { Write-Host "FIX-04 API FAIL" }

# FIX-05 /governance/invoices → calls GET /api/invoices
try {
  $r = Invoke-WebRequest -Uri http://localhost:4103/api/invoices -UseBasicParsing -WebSession $brokerS -TimeoutSec 8
  $body = $r.Content | ConvertFrom-Json
  Write-Host "FIX-05 API wiring: /api/invoices → $($r.StatusCode) count=$($body.Count)"
} catch { Write-Host "FIX-05 API FAIL" }

# FIX-07 /governance/notices → calls GET /api/notices?limit=100
try {
  $r = Invoke-WebRequest -Uri "http://localhost:4103/api/notices?limit=100" -UseBasicParsing -WebSession $brokerS -TimeoutSec 8
  $body = $r.Content | ConvertFrom-Json
  Write-Host "FIX-07 API wiring: /api/notices → $($r.StatusCode) count=$($body.Count)"
} catch { Write-Host "FIX-07 API FAIL" }

# FIX-08 /governance/features → calls GET /api/me/features
try {
  $r = Invoke-WebRequest -Uri http://localhost:4103/api/me/features -UseBasicParsing -WebSession $brokerS -TimeoutSec 8
  Write-Host "FIX-08 API wiring: /api/me/features → $($r.StatusCode)"
} catch {
  $sc = $_.Exception.Response.StatusCode.Value__
  Write-Host "FIX-08 API wiring: /api/me/features → $sc (may be expected if features not seeded)"
}
```

---

## STEP 8: Verify Client Watchlist Now Works End-to-End on Market Page

The `/market` page in the Client Terminal calls `GET /api/watchlist`. This was the page most affected by the 500 bug.

```powershell
# Simulate what the /market page does
try {
  $quotes = Invoke-WebRequest -Uri http://localhost:4103/api/quotes -UseBasicParsing -WebSession $clientS -TimeoutSec 8
  $qArr = ($quotes.Content | ConvertFrom-Json)
  Write-Host "Market quotes: $($quotes.StatusCode) count=$($qArr.Count)"
} catch { Write-Host "Market quotes FAIL" }

try {
  $wl = Invoke-WebRequest -Uri http://localhost:4103/api/watchlist -UseBasicParsing -WebSession $clientS -TimeoutSec 8
  $wlBody = ($wl.Content | ConvertFrom-Json)
  Write-Host "Watchlist: $($wl.StatusCode) name=$($wlBody.name) symbols=$($wlBody.symbols -join ',')"
} catch { Write-Host "Watchlist FAIL: $($_.Exception.Response.StatusCode.Value__)" }
```

**Expected:** Both return 200. The market page should now load without console errors.

---

## STEP 9: Full Regression — Run All Previously-Passing Tests

Make sure nothing broke. Test a sample of pages from each portal:

```powershell
# Quick regression: 10 broker pages that were already passing
$brokerRegression = @("/accounts","/clients","/trades/open","/trades/history","/activity","/support","/risk/policy","/governance/audit","/governance/compliance","/governance/my-security")
$bp=0; $bf=0
foreach ($p in $brokerRegression) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4100$p" -UseBasicParsing -TimeoutSec 8; $bp++ } catch { $bf++; Write-Host "REGRESSION FAIL: Broker $p" }
}
Write-Host "Broker regression: $bp/$($brokerRegression.Count) pass"

# Quick regression: 10 client pages that were already passing
$clientRegression = @("/","/accounts","/positions","/orders","/history","/market","/funds/deposit","/support/tickets","/settings/profile","/settings/security")
$cp=0; $cf=0
foreach ($p in $clientRegression) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4101$p" -UseBasicParsing -TimeoutSec 8; $cp++ } catch { $cf++; Write-Host "REGRESSION FAIL: Client $p" }
}
Write-Host "Client regression: $cp/$($clientRegression.Count) pass"

# Quick regression: 5 API routes
$apiRegression = @("/api/health","/api/symbols","/api/tenants","/api/trades","/api/dashboard")
$ap=0; $af=0
foreach ($p in $apiRegression) {
  try { $null = Invoke-WebRequest -Uri "http://localhost:4103$p" -UseBasicParsing -WebSession $brokerS -TimeoutSec 8; $ap++ } catch { $af++; Write-Host "REGRESSION FAIL: API $p" }
}
Write-Host "API regression: $ap/$($apiRegression.Count) pass"
```

---

## STEP 10: Report

Fill in this table:

```
| Fix# | What Was Fixed | Test | Result |
|------|---------------|------|--------|
| FIX-01 | /api/watchlist 500 → addedAt fix | GET returns 200 + POST returns 201 | ? |
| FIX-02 | /trades missing → redirect to /trades/open | 200 after redirect | ? |
| FIX-03 | /risk missing → redirect to /risk/exposure | 200 after redirect | ? |
| FIX-04 | /risk/alerts missing → new page + /api/audit | 200 with alert data | ? |
| FIX-05 | /governance/invoices missing → new page + /api/invoices | 200 with invoice list | ? |
| FIX-06 | /governance/invoices/[id] missing → new detail page | 200 with invoice detail | ? |
| FIX-07 | /governance/notices missing → new page + /api/notices | 200 with notice list | ? |
| FIX-08 | /governance/features missing → new page + /api/me/features | 200 with features | ? |
| FIX-09 | Client /support missing → redirect to /support/tickets | 200 after redirect | ? |
| FIX-10 | Client /settings missing → redirect to /settings/profile | 200 after redirect | ? |
| FIX-11 | Client /settings/notifications missing → new prefs page | 200 with toggle UI | ? |
| FIX-12 | Client /settings/api-keys missing → new page | 200 with coming-soon | ? |
| REG-B | Broker regression (10 pages) | All pass | ?/10 |
| REG-C | Client regression (10 pages) | All pass | ?/10 |
| REG-A | API regression (5 routes) | All pass | ?/5 |
```

### For any FAIL, provide:

| Field | Value |
|-------|-------|
| Fix# | FIX-xx |
| Route | The URL that failed |
| Expected | What should happen |
| Actual | What actually happened |
| Status Code | HTTP status |
| Console/Terminal Error | Exact error text |
| Suggested Fix | What to change |

## Troubleshooting

- **Port won't restart**: `Stop-Process -Id (Get-NetTCPConnection -LocalPort XXXX | Where-Object State -eq Listen | Select-Object -First 1 -ExpandProperty OwningProcess) -Force`
- **TypeScript error on new page**: Check the import paths — new pages use `@/components/shell/page-header`, `@/components/ui/card`, `@/components/ui/badge`, `@/lib/use-api`, `@/lib/api-client`
- **Watchlist still 500**: The fix changed `orderBy: { createdAt: "asc" }` to `orderBy: { addedAt: "asc" }` in 3 places in `aeronex-api/src/app/api/watchlist/route.ts`. Verify all 3 are changed.
- **Redirect pages 404**: Next.js needs a full restart to pick up new files in `src/app/`. Kill the port and restart.
- **Invoice detail 404**: The route is `/governance/invoices/[id]/page.tsx`. Use an actual invoice ID from `GET /api/invoices` — the seed data has IDs like `INV-001` through `INV-005`.
```

---

Do NOT modify any source files. All fixes are already in place. Just restart servers and verify.
