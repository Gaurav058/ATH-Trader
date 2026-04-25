<#
.SYNOPSIS
  Verifies localhost UAT credentials work against all three AeroNex portals.

.DESCRIPTION
  Pre-flight: confirms all 4 services are healthy.
  Then prompts for credentials per realm (password hidden) and exercises
  the full NextAuth login flow per portal: CSRF -> credentials -> session.
  Exits 0 if all 3 pass, 1 otherwise.

.NOTES
  Passwords are read with Read-Host -AsSecureString, converted briefly
  for the HTTP POST, then cleared. Run on localhost only.
#>

$ErrorActionPreference = 'Stop'

# Verified port mapping (from ecosystem.config.js)
$Portals = @(
    @{ Realm='INFRAOS'; Name='InfraOS';         Port=4102 }
    @{ Realm='BROKER';  Name='BrokerOS';        Port=4100 }
    @{ Realm='CLIENT';  Name='Client Terminal'; Port=4101 }
)
$ApiPort = 4103

function Test-PortalLogin {
    param($Port, $Email, $Password)

    $base = "http://localhost:$Port"
    $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

    # 1) CSRF token
    try {
        $csrf = Invoke-RestMethod -Uri "$base/api/auth/csrf" -WebSession $session -TimeoutSec 5
        if (-not $csrf.csrfToken) { return @{ Pass=$false; Reason='No csrfToken in response' } }
    } catch {
        return @{ Pass=$false; Reason="CSRF fetch failed: $($_.Exception.Message)" }
    }

    # 2) Credentials POST (NextAuth 302s on success/failure; that's expected)
    try {
        $body = @{
            csrfToken = $csrf.csrfToken
            email     = $Email
            password  = $Password
            json      = 'true'
        }
        Invoke-WebRequest -Uri "$base/api/auth/callback/credentials" `
                          -Method POST -Body $body `
                          -WebSession $session -TimeoutSec 10 `
                          -MaximumRedirection 0 -UseBasicParsing -ErrorAction SilentlyContinue | Out-Null
    } catch {
        $status = $_.Exception.Response.StatusCode.value__
        if ($status -and $status -ne 302) {
            return @{ Pass=$false; Reason="Login POST returned HTTP $status" }
        }
    }

    # 3) Session check - the real "did it work" test
    try {
        $sess = Invoke-RestMethod -Uri "$base/api/auth/session" -WebSession $session -TimeoutSec 5
        if ($sess.user -and $sess.user.email) {
            return @{
                Pass  = $true
                Email = $sess.user.email
                Realm = $sess.user.realm
                Role  = $sess.user.role
            }
        }
        return @{ Pass=$false; Reason='Session empty (credentials rejected by NextAuth)' }
    } catch {
        return @{ Pass=$false; Reason="Session check failed: $($_.Exception.Message)" }
    }
}

# ========== Pre-flight ==========
Write-Host ""
Write-Host "AeroNex Portal Credential Check" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Pre-flight: service health" -ForegroundColor Yellow

$allUp = $true
$healthTargets = @(
    @{ Name='InfraOS';         Port=4102 }
    @{ Name='BrokerOS';        Port=4100 }
    @{ Name='Client Terminal'; Port=4101 }
    @{ Name='API';             Port=$ApiPort }
)
foreach ($p in $healthTargets) {
    try {
        $h = Invoke-WebRequest -Uri "http://localhost:$($p.Port)/api/health" -TimeoutSec 3 -UseBasicParsing
        if ($h.StatusCode -eq 200) {
            Write-Host ("  [OK]   {0,-18} :{1}" -f $p.Name, $p.Port) -ForegroundColor Green
        } else {
            Write-Host ("  [FAIL] {0,-18} :{1} -> HTTP {2}" -f $p.Name, $p.Port, $h.StatusCode) -ForegroundColor Red
            $allUp = $false
        }
    } catch {
        Write-Host ("  [FAIL] {0,-18} :{1} -> {2}" -f $p.Name, $p.Port, $_.Exception.Message) -ForegroundColor Red
        $allUp = $false
    }
}

if (-not $allUp) {
    Write-Host ""
    Write-Host "Some services are down. Run 'pm2 status' and start them first." -ForegroundColor Red
    exit 1
}

# ========== Credential prompt + login test ==========
Write-Host ""
Write-Host "Enter credentials for each realm. Password input is hidden." -ForegroundColor Yellow
Write-Host ""

$results = @()
foreach ($p in $Portals) {
    Write-Host ("--- {0} / {1} (:{2}) ---" -f $p.Realm, $p.Name, $p.Port) -ForegroundColor Cyan
    $email  = Read-Host "  Email"
    $secure = Read-Host "  Password" -AsSecureString
    $bstr   = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $password = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
        Write-Host "  Testing login..." -ForegroundColor Gray
        $r = Test-PortalLogin -Port $p.Port -Email $email -Password $password
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        $password = $null
    }

    if ($r.Pass) {
        Write-Host ("  [PASS] {0}  realm={1}  role={2}" -f $r.Email, $r.Realm, $r.Role) -ForegroundColor Green
    } else {
        Write-Host ("  [FAIL] {0}" -f $r.Reason) -ForegroundColor Red
    }
    Write-Host ""

    $results += [PSCustomObject]@{
        Realm  = $p.Realm
        Portal = $p.Name
        Port   = $p.Port
        Email  = $email
        Pass   = $r.Pass
        Detail = if ($r.Pass) { "$($r.Realm)/$($r.Role)" } else { $r.Reason }
    }
}

# ========== Summary ==========
Write-Host "Summary" -ForegroundColor Cyan
Write-Host "=======" -ForegroundColor Cyan
$results | Format-Table Realm, Portal, Port, Email, Pass, Detail -AutoSize

$passCount = ($results | Where-Object Pass).Count
$total = $results.Count
Write-Host ""
if ($passCount -eq $total) {
    Write-Host "All $passCount/$total credentials valid. Ready for UAT." -ForegroundColor Green
    exit 0
} else {
    Write-Host "$passCount/$total credentials valid. Fix failures before UAT." -ForegroundColor Red
    exit 1
}
