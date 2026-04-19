# Full route audit for all 3 portals
param([int]$Timeout = 8)

function Test-Routes($BaseUrl, $Label, $Routes) {
    $pass = 0; $fail = 0; $failures = @()
    foreach ($r in $Routes) {
        try {
            $null = Invoke-WebRequest -Uri "$BaseUrl$r" -UseBasicParsing -TimeoutSec $Timeout -MaximumRedirection 5
            $pass++
        } catch {
            $fail++
            $sc = "ERR"
            if ($_.Exception.Response) { $sc = $_.Exception.Response.StatusCode.Value__ }
            $failures += [PSCustomObject]@{Route=$r; Status=$sc}
        }
    }
    Write-Host "`n=== $Label === $pass/$($Routes.Count) pass, $fail fail"
    foreach ($f in $failures) { Write-Host "  FAIL: $($f.Route) -> $($f.Status)" }
    return @{Pass=$pass; Fail=$fail; Total=$Routes.Count; Failures=$failures}
}

# --- BROKER TERMINAL (port 4100) ---
$broker = @(
    "/","/login","/change-password","/activity","/alerts",
    "/accounts","/account-groups",
    "/support","/support/tickets",
    "/trades","/trades/open","/trades/orders","/trades/history",
    "/trades/actions","/trades/pamm","/trades/copy",
    "/money/deposits","/money/transfers","/money/withdrawals","/money/credits",
    "/clients",
    "/risk","/risk/exposure","/risk/margin","/risk/policy",
    "/risk/alerts","/risk/anomalies","/risk/lp-bridge","/risk/ai-risk","/risk/log",
    "/governance/users","/governance/roles","/governance/settings",
    "/governance/my-security","/governance/compliance","/governance/audit",
    "/governance/invoices","/governance/notices","/governance/server",
    "/governance/smtp","/governance/features",
    "/reports","/integrations/psp","/ai-console"
)
$b = Test-Routes "http://localhost:4100" "BROKER (4100)" $broker

# --- CLIENT TERMINAL (port 4101) ---
$client = @(
    "/","/login","/change-password","/history","/transactions",
    "/orders","/positions","/pamm","/copy",
    "/market","/accounts","/accounts/performance","/accounts/leverage","/accounts/notices",
    "/funds/deposit","/funds/withdraw","/funds/transfer","/funds/history","/funds/reports",
    "/support","/support/tickets","/support/messages","/support/help",
    "/settings","/settings/profile","/settings/security","/settings/notifications",
    "/settings/preferences","/settings/kyc","/settings/api-keys",
    "/ai-help"
)
$c = Test-Routes "http://localhost:4101" "CLIENT (4101)" $client

# --- INFRAOS (port 4102) ---
$infraos = @(
    "/","/login","/change-password","/activity","/alerts",
    "/trading/symbols","/trading/pamm","/trading/lp","/trading/health",
    "/trading/copy","/trading/feed-bridge",
    "/config/system","/config/templates","/config/smtp","/config/flags",
    "/config/dealing-policy","/config/automation",
    "/operations/quick-actions","/operations/release","/operations/risk-engine",
    "/operations/notifications","/operations/billing",
    "/security/audit","/security/my-account","/security/ssl",
    "/security/access","/security/cybersecurity","/security/compliance",
    "/tenants/registry","/tenants/domain","/tenants/support"
)
$i = Test-Routes "http://localhost:4102" "INFRAOS (4102)" $infraos

# --- API (port 4103) - test with demo headers ---
$apiRoutes = @(
    "/api/health","/api/symbols","/api/quotes","/api/accounts",
    "/api/trades","/api/audit","/api/invoices","/api/notices",
    "/api/tickets","/api/clients","/api/dashboard","/api/tenants",
    "/api/lps","/api/feed-providers","/api/features","/api/services",
    "/api/me","/api/me/features","/api/me/sessions","/api/me/login-events",
    "/api/transactions","/api/search","/api/users","/api/incidents",
    "/api/risk/policy","/api/watchlist","/api/ohlc","/api/login-events",
    "/api/money/deposits","/api/money/withdrawals","/api/money/transfers","/api/money/credits",
    "/api/ai/anomalies"
)
$apiPass = 0; $apiFail = 0; $apiFailures = @()
foreach ($r in $apiRoutes) {
    if ($r -match "tenants|dashboard|services|users|features|incidents|feed|lps|login-events") { $realm = "INFRAOS" } elseif ($r -match "watchlist|ohlc") { $realm = "CLIENT" } else { $realm = "BROKER" }
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:4103$r" -UseBasicParsing -TimeoutSec $Timeout -Headers @{"X-Demo-Realm"=$realm}
        $apiPass++
    } catch {
        $apiFail++
        $sc = "ERR"
        if ($_.Exception.Response) { $sc = $_.Exception.Response.StatusCode.Value__ }
        $apiFailures += [PSCustomObject]@{Route=$r; Status=$sc; Realm=$realm}
    }
}
Write-Host "`n=== API (4103) === $apiPass/$($apiRoutes.Count) pass, $apiFail fail"
foreach ($f in $apiFailures) { Write-Host "  FAIL: $($f.Route) -> $($f.Status) (realm=$($f.Realm))" }

# --- SUMMARY ---
$totalPass = $b.Pass + $c.Pass + $i.Pass + $apiPass
$totalFail = $b.Fail + $c.Fail + $i.Fail + $apiFail
$totalRoutes = $b.Total + $c.Total + $i.Total + $apiRoutes.Count
Write-Host "`n============================================"
Write-Host "GRAND TOTAL: $totalPass/$totalRoutes pass, $totalFail fail"
Write-Host "============================================"
