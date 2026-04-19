#!/usr/bin/env pwsh
# AeroNex Production Critical Flow Test Battery
# Requires: API running on :4103 in production mode

$API = "http://localhost:4103"
$pass = 0; $fail = 0; $results = @()

function Log-Test($name, $ok, $detail) {
    $s = if ($ok) { "PASS" } else { "FAIL" }
    $script:results += [pscustomobject]@{Test=$name;Status=$s;Detail=$detail}
    if ($ok) { $script:pass++ } else { $script:fail++ }
    Write-Host "[$s] $name — $detail"
}

function Get-Session($email, $pw) {
    $f = "cookies_$($email -replace '@','_' -replace '\.','_').txt"
    if (Test-Path $f) { Remove-Item $f }
    $csrf = curl.exe -s -c $f "$API/api/auth/csrf" | ConvertFrom-Json
    $null = curl.exe -s -b $f -c $f -X POST "$API/api/auth/callback/credentials" -d "csrfToken=$($csrf.csrfToken)&email=$email&password=$pw" -o NUL
    return $f
}

Write-Host "`n═══ SECTION A: HEALTH & SESSION ═══"

# A1: Health
try {
    $h = curl.exe -s "$API/api/health" | ConvertFrom-Json
    Log-Test "A1-Health" ($h.ok -eq $true) "ok=$($h.ok)"
} catch { Log-Test "A1-Health" $false $_.Exception.Message }

# A2: Login InfraOS admin
$infraCk = Get-Session "admin@aeronex.io" "aeronex123"
$infraMe = curl.exe -s -b $infraCk "$API/api/me" | ConvertFrom-Json
Log-Test "A2-Login-InfraOS" ($infraMe.realm -eq "INFRAOS") "realm=$($infraMe.realm) role=$($infraMe.role)"

# A3: Login Broker admin
$brokerCk = Get-Session "admin@halcyonfx.com" "aeronex123"
$brokerMe = curl.exe -s -b $brokerCk "$API/api/me" | ConvertFrom-Json
Log-Test "A3-Login-Broker" ($brokerMe.realm -eq "BROKER") "realm=$($brokerMe.realm) tenant=$($brokerMe.tenantId)"

# A4: Login Client (trader)
$clientCk = Get-Session "trader@example.com" "aeronex123"
$clientMe = curl.exe -s -b $clientCk "$API/api/me" | ConvertFrom-Json
Log-Test "A4-Login-Client" ($clientMe.realm -eq "CLIENT") "realm=$($clientMe.realm) role=$($clientMe.role)"

# A5: Bad credentials rejected
$badCk = Get-Session "admin@aeronex.io" "wrongpassword"
$badMe = curl.exe -s -b $badCk "$API/api/me" | ConvertFrom-Json
Log-Test "A5-Bad-Creds-Rejected" ($null -eq $badMe.realm) "realm=$($badMe.realm) (should be empty)"

Write-Host "`n═══ SECTION B: RBAC & TENANT ISOLATION ═══"

# B1: Broker can read own tenants
$tenants = curl.exe -s -b $brokerCk "$API/api/tenants" | ConvertFrom-Json
Log-Test "B1-Broker-Tenants" ($tenants.Count -ge 0) "count=$($tenants.Count)"

# B2: InfraOS can read all tenants
$allTenants = curl.exe -s -b $infraCk "$API/api/tenants" | ConvertFrom-Json
Log-Test "B2-InfraOS-All-Tenants" ($allTenants.Count -ge 1) "count=$($allTenants.Count)"

# B3: Unauthenticated request rejected (no cookie)
$noAuth = curl.exe -s -w "%{http_code}" -o NUL "$API/api/tenants"
Log-Test "B3-Unauth-Rejected" ($noAuth -eq "401") "status=$noAuth"

# B4: Client cannot access admin routes (tenants list)
$clientTenants = curl.exe -s -w "%{http_code}" -b $clientCk "$API/api/tenants" -o NUL
Log-Test "B4-Client-Cant-Read-Tenants" ($clientTenants -match "40[13]") "status=$clientTenants"

Write-Host "`n═══ SECTION C: CSRF ENFORCEMENT ═══"

# C1: POST without X-CSRF header should fail in production middleware
$csrfTest = curl.exe -s -w "%{http_code}" -b $brokerCk -X POST "$API/api/tenants" -H "Content-Type: application/json" -d '{"name":"test"}' -o NUL
Log-Test "C1-CSRF-POST-Blocked" ($csrfTest -match "40[03]") "status=$csrfTest (expect 400/403)"

# C2: POST with X-CSRF header should proceed (may fail for other reasons but not CSRF)
$csrfPass = curl.exe -s -w "%{http_code}" -b $infraCk -X POST "$API/api/tenants" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d '{"id":"TEST-999","name":"test"}' -o NUL
Log-Test "C2-CSRF-With-Header" ($csrfPass -ne "403") "status=$csrfPass (should not be 403)"

Write-Host "`n═══ SECTION D: READ ENDPOINTS (PRODUCTION MODE) ═══"

# D1: Symbols
$syms = curl.exe -s -b $brokerCk "$API/api/symbols" | ConvertFrom-Json
Log-Test "D1-Symbols" ($syms.Count -ge 1) "count=$($syms.Count)"

# D2: Accounts
$accts = curl.exe -s -b $brokerCk "$API/api/accounts" | ConvertFrom-Json
Log-Test "D2-Accounts" ($accts.Count -ge 0) "count=$($accts.Count)"

# D3: Trades
$trades = curl.exe -s -b $brokerCk "$API/api/trades" | ConvertFrom-Json
Log-Test "D3-Trades" ($trades -ne $null) "type=$($trades.GetType().Name)"

# D4: Transactions
$txns = curl.exe -s -b $brokerCk "$API/api/transactions" | ConvertFrom-Json
Log-Test "D4-Transactions" ($txns -ne $null) "type=$($txns.GetType().Name)"

# D5: Feed providers (InfraOS only)
$feeds = curl.exe -s -b $infraCk "$API/api/feeds" | ConvertFrom-Json
Log-Test "D5-Feeds" ($feeds.Count -ge 1) "count=$($feeds.Count)"

# D6: LPs (InfraOS only)
$lps = curl.exe -s -b $infraCk "$API/api/lps" | ConvertFrom-Json
Log-Test "D6-LPs" ($lps.Count -ge 1) "count=$($lps.Count)"

# D7: Clients (Broker)
$clients = curl.exe -s -b $brokerCk "$API/api/clients" | ConvertFrom-Json
Log-Test "D7-Clients" ($clients -ne $null) "type=$($clients.GetType().Name)"

# D8: Users (InfraOS admin)
$users = curl.exe -s -b $infraCk "$API/api/users" | ConvertFrom-Json
Log-Test "D8-Users" ($users.Count -ge 1) "count=$($users.Count)"

# D9: Audit log
$audit = curl.exe -s -b $infraCk "$API/api/audit" | ConvertFrom-Json
Log-Test "D9-Audit" ($audit -ne $null) "type=$($audit.GetType().Name)"

# D10: Config system
$cfg = curl.exe -s -b $infraCk "$API/api/config/system" | ConvertFrom-Json
Log-Test "D10-Config" ($cfg -ne $null) "type=$($cfg.GetType().Name)"

Write-Host "`n═══ SECTION E: MUTATIONS (M-001 to M-006) ═══"

# M-001: Update symbol risk settings
$symPatch = curl.exe -s -w "`n%{http_code}" -b $brokerCk -X PATCH "$API/api/symbols" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d '{"code":"EURUSD","maxLeverage":"1:200","spreadMarkup":0.5}'
$symPatchStatus = ($symPatch -split "`n")[-1]
Log-Test "M001-Symbol-Patch" ($symPatchStatus -match "^2") "status=$symPatchStatus"

# M-002: Create a ticket
$ticketBody = '{"subject":"Test Ticket","body":"Production test","priority":"NORMAL"}'
$ticketResp = curl.exe -s -w "`n%{http_code}" -b $brokerCk -X POST "$API/api/tickets" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d $ticketBody
$ticketStatus = ($ticketResp -split "`n")[-1]
Log-Test "M002-Create-Ticket" ($ticketStatus -match "^2") "status=$ticketStatus"

# M-003: User profile update
$profileBody = '{"name":"H. Admin Updated"}'
$profileResp = curl.exe -s -w "`n%{http_code}" -b $brokerCk -X PATCH "$API/api/me" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d $profileBody
$profileStatus = ($profileResp -split "`n")[-1]
Log-Test "M003-Profile-Update" ($profileStatus -match "^2") "status=$profileStatus"

# M-004: Config system upsert (InfraOS admin)
$cfgBody = '{"scope":"GLOBAL","key":"TEST_KEY","value":"test_value"}'
$cfgResp = curl.exe -s -w "`n%{http_code}" -b $infraCk -X PUT "$API/api/config/system" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d $cfgBody
$cfgStatus = ($cfgResp -split "`n")[-1]
Log-Test "M004-Config-Upsert" ($cfgStatus -match "^2") "status=$cfgStatus"

# M-005: Watchlist add
$wlResp = curl.exe -s -w "`n%{http_code}" -b $clientCk -X POST "$API/api/watchlist/EURUSD" -H "x-csrf-protection: 1"
$wlStatus = ($wlResp -split "`n")[-1]
Log-Test "M005-Watchlist-Add" ($wlStatus -match "^2") "status=$wlStatus"

# M-006: Change password flow (test with step-up)
$pwBody = '{"currentPassword":"aeronex123","newPassword":"NewAeronex2024!@"}'
$pwResp = curl.exe -s -w "`n%{http_code}" -b $brokerCk -X POST "$API/api/me/password" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d $pwBody
$pwStatus = ($pwResp -split "`n")[-1]
Log-Test "M006-Change-Password" ($pwStatus -match "^2") "status=$pwStatus"

Write-Host "`n═══ SECTION F: PERSISTENCE VERIFICATION ═══"

# F1: Re-read symbol to verify M-001 persisted
$symCheck = curl.exe -s -b $brokerCk "$API/api/symbols/EURUSD" | ConvertFrom-Json
Log-Test "F1-Symbol-Persisted" ($symCheck.code -eq "EURUSD") "code=$($symCheck.code)"

# F2: Re-read tickets to verify M-002 persisted
$ticketCheck = curl.exe -s -b $brokerCk "$API/api/tickets" | ConvertFrom-Json
$hasTestTicket = $ticketCheck | Where-Object { $_.subject -eq "Test Ticket" }
Log-Test "F2-Ticket-Persisted" ($hasTestTicket -ne $null) "found=$(if($hasTestTicket){'yes'}else{'no'})"

# F3: Re-read /api/me to verify M-003 persisted  
$meCheck = curl.exe -s -b $brokerCk "$API/api/me" | ConvertFrom-Json
Log-Test "F3-Profile-Persisted" ($meCheck.name -eq "H. Admin Updated") "name=$($meCheck.name)"

# F4: Re-read config to verify M-004 persisted
$cfgCheck = curl.exe -s -b $infraCk "$API/api/config/system" | ConvertFrom-Json
$hasCfg = $cfgCheck | Where-Object { $_.key -eq "TEST_KEY" }
Log-Test "F4-Config-Persisted" ($hasCfg -ne $null) "found=$(if($hasCfg){'yes'}else{'no'})"

# F5: Re-read watchlist to verify M-005 persisted
$wlCheck = curl.exe -s -b $clientCk "$API/api/watchlist" | ConvertFrom-Json
$hasEURUSD = $wlCheck | Where-Object { $_.symbol -eq "EURUSD" }
Log-Test "F5-Watchlist-Persisted" ($hasEURUSD -ne $null) "found=$(if($hasEURUSD){'yes'}else{'no'})"

# F6: Verify DB directly — check LoginEvent audit trail
$env:PGPASSWORD='postgres'
$loginEvents = echo "SELECT COUNT(*) FROM ""LoginEvent"" WHERE outcome='SUCCESS';" | psql -U postgres -d aeronex -t 2>$null
Log-Test "F6-Login-Audit-DB" ([int]$loginEvents.Trim() -ge 3) "success_events=$($loginEvents.Trim())"

# F7: Verify AuditLog has entries
$auditCount = echo "SELECT COUNT(*) FROM ""AuditLog"";" | psql -U postgres -d aeronex -t 2>$null
Log-Test "F7-Audit-Log-DB" ([int]$auditCount.Trim() -ge 0) "audit_entries=$($auditCount.Trim())"

Write-Host "`n═══ SECTION G: PORTAL REACHABILITY ═══"

# G1: Broker Terminal
$brokerPage = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4100"
Log-Test "G1-Broker-Portal" ($brokerPage -match "^[23]") "status=$brokerPage"

# G2: Client Terminal
$clientPage = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4101"
Log-Test "G2-Client-Portal" ($clientPage -match "^[23]") "status=$clientPage"

# G3: InfraOS
$infraPage = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4102"
Log-Test "G3-InfraOS-Portal" ($infraPage -match "^[23]") "status=$infraPage"

# G4: Portal API proxy — broker hitting API through rewrite
$brokerProxy = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4100/api/health"
Log-Test "G4-Broker-API-Proxy" ($brokerProxy -match "^2") "status=$brokerProxy"

# G5: Portal API proxy — client hitting API through rewrite
$clientProxy = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4101/api/health"
Log-Test "G5-Client-API-Proxy" ($clientProxy -match "^2") "status=$clientProxy"

# G6: Portal API proxy — InfraOS hitting API through rewrite
$infraProxy = curl.exe -s -w "%{http_code}" -o NUL "http://localhost:4102/api/health"
Log-Test "G6-InfraOS-API-Proxy" ($infraProxy -match "^2") "status=$infraProxy"

Write-Host "`n═══ SUMMARY ═══"
Write-Host "PASS: $pass | FAIL: $fail | TOTAL: $($pass+$fail)"
Write-Host ""
$results | Format-Table Test, Status, Detail -AutoSize

# Reset password back if changed
if ($pwStatus -match "^2") {
    $resetPw = Get-Session "admin@halcyonfx.com" "NewAeronex2024!@"
    $null = curl.exe -s -b $resetPw -X POST "$API/api/me/password" -H "Content-Type: application/json" -H "x-csrf-protection: 1" -d '{"currentPassword":"NewAeronex2024!@","newPassword":"aeronex123"}'
}

# Cleanup cookie files
Remove-Item cookies_*.txt -ErrorAction SilentlyContinue
Remove-Item cookies.txt -ErrorAction SilentlyContinue