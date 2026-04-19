$base = "http://localhost:4103/api/auth/callback/credentials"

# Test 1: Login WITHOUT 2FA code — should FAIL
Write-Host "--- T1: Login without 2FA code ---"
try {
    $r = Invoke-WebRequest -Uri $base -Method POST -Body "email=admin@aeronex.io&password=aeronex123" -ContentType "application/x-www-form-urlencoded" -UseBasicParsing -MaximumRedirection 0
    Write-Host "T1=$($r.StatusCode) (unexpected success)"
} catch {
    if ($_.Exception.Response) {
        $code = [int]$_.Exception.Response.StatusCode
        $loc = $_.Exception.Response.Headers.Location
        if ($loc -match "error") { Write-Host "T1=$code REDIRECT_TO_ERROR (2FA required — CORRECT)" }
        else { Write-Host "T1=$code location=$loc" }
    } else { Write-Host "T1=ERR" }
}

# Test 2: Login WITH wrong 2FA code — should FAIL
Write-Host "--- T2: Login with wrong 2FA code ---"
try {
    $r = Invoke-WebRequest -Uri $base -Method POST -Body "email=admin@aeronex.io&password=aeronex123&totpCode=000000" -ContentType "application/x-www-form-urlencoded" -UseBasicParsing -MaximumRedirection 0
    Write-Host "T2=$($r.StatusCode) (unexpected success)"
} catch {
    if ($_.Exception.Response) {
        $code = [int]$_.Exception.Response.StatusCode
        $loc = $_.Exception.Response.Headers.Location
        if ($loc -match "error") { Write-Host "T2=$code REDIRECT_TO_ERROR (bad TOTP — CORRECT)" }
        else { Write-Host "T2=$code location=$loc" }
    } else { Write-Host "T2=ERR" }
}

# Test 3: Generate valid TOTP code and login — should SUCCEED
Write-Host "--- T3: Login with valid 2FA code ---"
# Generate TOTP using tsx
$totpOutput = npx tsx -e "import { totp } from './src/lib/totp'; console.log(totp('JBSWY3DPEHPK3PXP'));" 2>&1 | Select-Object -Last 1
$validCode = $totpOutput.Trim()
Write-Host "  Generated TOTP: $validCode"
try {
    $r = Invoke-WebRequest -Uri $base -Method POST -Body "email=admin@aeronex.io&password=aeronex123&totpCode=$validCode" -ContentType "application/x-www-form-urlencoded" -UseBasicParsing -MaximumRedirection 0
    Write-Host "T3=$($r.StatusCode) SUCCESS"
} catch {
    if ($_.Exception.Response) {
        $code = [int]$_.Exception.Response.StatusCode
        $loc = $_.Exception.Response.Headers.Location
        if ($loc -and -not ($loc -match "error")) { Write-Host "T3=$code REDIRECT_OK (login success — CORRECT)" }
        elseif ($loc -match "error") { Write-Host "T3=$code REDIRECT_TO_ERROR (unexpected failure)" }
        else { Write-Host "T3=$code" }
    } else { Write-Host "T3=ERR" }
}

Write-Host "=== 2FA LOGIN TEST DONE ==="
