#!/usr/bin/env pwsh
<#
.SYNOPSIS
  AeroNex Client Terminal QA Testing Script
  Performs systematic validation of the trade journey fix

.DESCRIPTION
  This script automates the critical path testing for the Client Terminal
  trade submission → bottom-tabs refresh flow.

.NOTES
  Run as: .\client-terminal-qa-test.ps1
  Requires: PowerShell 5.1+, curl, jq (optional, for JSON parsing)
  Target: http://localhost:4101 (Client Terminal)
  Backend: http://localhost:4103 (API)
#>

param(
  [string]$ClientUrl = "http://localhost:4101",
  [string]$ApiUrl = "http://localhost:4103",
  [string]$TestSymbol = "XAUUSD",
  [string]$TestVolume = "0.10",
  [string]$Testnet = "true"
)

$ErrorActionPreference = "Stop"
$VerbosePreference = "Continue"

# Color outputs
$colors = @{
  PASS    = 'Green'
  FAIL    = 'Red'
  WARNING = 'Yellow'
  INFO    = 'Cyan'
  DEBUG   = 'Gray'
}

function Write-Test($msg, $status = "INFO") {
  $color = $colors[$status]
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] [$status] $msg" -ForegroundColor $color
}

function Test-Port($port) {
  try {
    $tcpClient = New-Object System.Net.Sockets.TcpClient
    $tcpClient.Connect("127.0.0.1", $port)
    $tcpClient.Close()
    return $true
  } catch {
    return $false
  }
}

function Get-ClientCookie {
  # Extract csrf-token from a test request to Client Terminal
  # This would require session interaction; simplified for this script
  Write-Test "Simulating session cookie retrieval (requires manual auth first)" "DEBUG"
  return "PLACEHOLDER_CSRF_TOKEN"
}

# ============================================================================
# PHASE 1: ENVIRONMENT CHECK
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 1: ENVIRONMENT VERIFICATION" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Checking Client Terminal availability..."
if (Test-Port 4101) {
  Write-Test "✓ Client Terminal listening on :4101" "PASS"
} else {
  Write-Test "✗ Client Terminal NOT responding on :4101" "FAIL"
  Write-Test "  Start with: cd aeronex-client-terminal && npm run dev" "INFO"
  exit 1
}

Write-Test "Checking API availability..."
if (Test-Port 4103) {
  Write-Test "✓ API listening on :4103" "PASS"
} else {
  Write-Test "✗ API NOT responding on :4103" "FAIL"
  Write-Test "  Start with: cd aeronex-api && npm run dev" "INFO"
  exit 1
}

Write-Test "Checking database connectivity..."
try {
  $dbTest = Invoke-RestMethod "$ApiUrl/api/health" -ErrorAction Stop
  Write-Test "✓ Database connected" "PASS"
} catch {
  Write-Test "⚠ Database health unknown; continuing anyway" "WARNING"
}

# ============================================================================
# PHASE 2: API ENDPOINT VALIDATION
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 2: API ENDPOINT VALIDATION" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Testing GET /api/symbols..."
try {
  $symbols = Invoke-RestMethod "$ApiUrl/api/symbols" -ErrorAction Stop
  $symbolCount = @($symbols).Count
  if ($symbolCount -gt 0) {
    Write-Test "✓ Retrieved $symbolCount symbols" "PASS"
  } else {
    Write-Test "⚠ No symbols found" "WARNING"
  }
} catch {
  Write-Test "✗ Failed to fetch symbols: $_" "FAIL"
  exit 1
}

Write-Test "Testing GET /api/quotes?symbols=$TestSymbol..."
try {
  $quotes = Invoke-RestMethod "$ApiUrl/api/quotes?symbols=$TestSymbol" -ErrorAction Stop
  if ($quotes -and $quotes.Count -gt 0) {
    $quote = $quotes[0]
    Write-Test "✓ Retrieved quote: $TestSymbol Bid=$($quote.bid) Ask=$($quote.ask)" "PASS"
  } else {
    Write-Test "⚠ No quotes returned" "WARNING"
  }
} catch {
  Write-Test "✗ Failed to fetch quotes: $_" "FAIL"
  exit 1
}

Write-Test "Testing GET /api/accounts..."
try {
  $accounts = Invoke-RestMethod "$ApiUrl/api/accounts" -ErrorAction Stop
  $accountCount = @($accounts).Count
  if ($accountCount -gt 0) {
    Write-Test "✓ Retrieved $accountCount accounts" "PASS"
    $testAccount = $accounts[0]
    Write-Test "  First account: $($testAccount.id) ($($testAccount.label))" "DEBUG"
  } else {
    Write-Test "✗ No accounts found" "FAIL"
    exit 1
  }
} catch {
  Write-Test "✗ Failed to fetch accounts: $_" "FAIL"
  exit 1
}

# ============================================================================
# PHASE 3: TRADE SUBMISSION TEST (API level)
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 3: TRADE SUBMISSION (API)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Preparing trade submission payload..."
$tradePayload = @{
  accountId = $testAccount.id
  symbol    = $TestSymbol
  side      = "BUY"
  volume    = [decimal]$TestVolume
  openPrice = $quote.ask  # Use current quote
} | ConvertTo-Json

Write-Test "Trade payload: $tradePayload" "DEBUG"

Write-Test "Submitting POST /api/trades..."
try {
  $tradeResponse = Invoke-RestMethod `
    -Uri "$ApiUrl/api/trades" `
    -Method POST `
    -Headers @{ "Content-Type" = "application/json" } `
    -Body $tradePayload `
    -ErrorAction Stop

  $tradeId = $tradeResponse.id
  Write-Test "✓ Trade created: ID=$tradeId" "PASS"
  Write-Test "  Symbol: $($tradeResponse.symbol)" "DEBUG"
  Write-Test "  Side: $($tradeResponse.side)" "DEBUG"
  Write-Test "  Volume: $($tradeResponse.volume)" "DEBUG"
  Write-Test "  openPrice: $($tradeResponse.openPrice)" "DEBUG"
} catch {
  Write-Test "✗ Failed to create trade: $_" "FAIL"
  exit 1
}

# ============================================================================
# PHASE 4: BOTTOM-TABS REFRESH VERIFICATION
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 4: BOTTOM-TABS REFRESH (Immediate)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Checking if trade appears in /api/trades?status=OPEN..."
Start-Sleep -Milliseconds 500  # Small delay for async processing
try {
  $openTrades = Invoke-RestMethod "$ApiUrl/api/trades?status=OPEN" -ErrorAction Stop
  $foundTrade = $openTrades | Where-Object { $_.id -eq $tradeId }
  
  if ($foundTrade) {
    Write-Test "✓ Trade appeared in OPEN list immediately" "PASS"
    Write-Test "  Trade ID: $($foundTrade.id)" "DEBUG"
    Write-Test "  Status: $($foundTrade.status)" "DEBUG"
  } else {
    Write-Test "⚠ Trade not found in OPEN list (may be processing)" "WARNING"
    Write-Test "  Retrying in 2 seconds..." "INFO"
    Start-Sleep -Seconds 2
    
    $openTrades = Invoke-RestMethod "$ApiUrl/api/trades?status=OPEN" -ErrorAction Stop
    $foundTrade = $openTrades | Where-Object { $_.id -eq $tradeId }
    
    if ($foundTrade) {
      Write-Test "✓ Trade appeared after retry" "PASS"
    } else {
      Write-Test "✗ Trade still not in OPEN list after 2s retry" "FAIL"
    }
  }
} catch {
  Write-Test "✗ Failed to check OPEN trades: $_" "FAIL"
}

# ============================================================================
# PHASE 5: DATA INTEGRITY CHECKS
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 5: DATA INTEGRITY" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Validating trade data integrity..."

if ($foundTrade) {
  # Check for NaN
  if ($null -eq $foundTrade.openPrice -or [double]::IsNaN($foundTrade.openPrice)) {
    Write-Test "✗ Trade has NaN openPrice!" "FAIL"
  } else {
    Write-Test "✓ openPrice is valid: $($foundTrade.openPrice)" "PASS"
  }

  # Check for correct symbol
  if ($foundTrade.symbol -eq $TestSymbol) {
    Write-Test "✓ Symbol matches: $($foundTrade.symbol)" "PASS"
  } else {
    Write-Test "✗ Symbol mismatch: expected $TestSymbol, got $($foundTrade.symbol)" "FAIL"
  }

  # Check for correct side
  if ($foundTrade.side -eq "BUY") {
    Write-Test "✓ Side matches: $($foundTrade.side)" "PASS"
  } else {
    Write-Test "✗ Side mismatch: expected BUY, got $($foundTrade.side)" "FAIL"
  }

  # Check for correct volume
  if ([decimal]$foundTrade.volume -eq [decimal]$TestVolume) {
    Write-Test "✓ Volume matches: $($foundTrade.volume)" "PASS"
  } else {
    Write-Test "✗ Volume mismatch: expected $TestVolume, got $($foundTrade.volume)" "FAIL"
  }

  # Check status
  if ($foundTrade.status -eq "OPEN") {
    Write-Test "✓ Status is OPEN" "PASS"
  } else {
    Write-Test "⚠ Status is $($foundTrade.status) (expected OPEN)" "WARNING"
  }
}

# ============================================================================
# PHASE 6: RELOAD TRUTH TEST
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 6: RELOAD TRUTH (Backend Persistence)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Simulating page reload - fetching fresh trade data..."
Start-Sleep -Seconds 1

try {
  $reloadedTrades = Invoke-RestMethod "$ApiUrl/api/trades?status=OPEN" -ErrorAction Stop
  $reloadedTrade = $reloadedTrades | Where-Object { $_.id -eq $tradeId }
  
  if ($reloadedTrade) {
    Write-Test "✓ Trade persisted after reload" "PASS"
    Write-Test "  Confirmed same ID: $($reloadedTrade.id)" "DEBUG"
    
    # Verify data hasn't changed
    if ($reloadedTrade.openPrice -eq $foundTrade.openPrice) {
      Write-Test "✓ openPrice unchanged: $($reloadedTrade.openPrice)" "PASS"
    } else {
      Write-Test "✗ openPrice changed! Was $($foundTrade.openPrice), now $($reloadedTrade.openPrice)" "FAIL"
    }
  } else {
    Write-Test "✗ Trade disappeared after reload!" "FAIL"
  }
} catch {
  Write-Test "✗ Failed to reload trades: $_" "FAIL"
}

# ============================================================================
# PHASE 7: EVENT MECHANISM CHECK
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " PHASE 7: EVENT-DRIVEN MECHANISM VERIFICATION" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Test "Checking Client Terminal source code for event handlers..."
$clientTerminalPath = "..\aeronex-client-terminal\src\components\workspace"

if (Test-Path "$clientTerminalPath\bottom-tabs.tsx") {
  Write-Test "✓ Found bottom-tabs.tsx" "PASS"
  
  # Check for useApiWithRefetch
  $content = Get-Content "$clientTerminalPath\bottom-tabs.tsx" -Raw
  if ($content -match "useApiWithRefetch") {
    Write-Test "✓ bottom-tabs uses useApiWithRefetch hook" "PASS"
  } else {
    Write-Test "✗ bottom-tabs doesn't use useApiWithRefetch" "FAIL"
  }
  
  if ($content -match "refreshKey.*trades-created") {
    Write-Test "✓ bottom-tabs listens for 'trades-created' event" "PASS"
  } else {
    Write-Test "✗ bottom-tabs doesn't set refreshKey" "FAIL"
  }
} else {
  Write-Test "⚠ Cannot verify event handlers - file not found" "WARNING"
}

if (Test-Path "$clientTerminalPath\trade-ticket.tsx") {
  Write-Test "✓ Found trade-ticket.tsx" "PASS"
  
  $content = Get-Content "$clientTerminalPath\trade-ticket.tsx" -Raw
  if ($content -match "trades-created") {
    Write-Test "✓ trade-ticket dispatches 'trades-created' event" "PASS"
  } else {
    Write-Test "✗ trade-ticket doesn't dispatch event" "FAIL"
  }
  
  if ($content -match "isNaN.*price") {
    Write-Test "✓ trade-ticket validates for NaN prices" "PASS"
  } else {
    Write-Test "⚠ NaN validation not found" "WARNING"
  }
} else {
  Write-Test "⚠ Cannot verify trade-ticket - file not found" "WARNING"
}

# ============================================================================
# SUMMARY
# ============================================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " TEST SUMMARY" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Host ""
Write-Test "If all tests PASSED:" "INFO"
Write-Host "  1. Trade submission works end-to-end"
Write-Host "  2. Bottom-tabs refresh mechanism is functional"
Write-Host "  3. Data persists through reload"
Write-Host "  4. No NaN values in critical fields"
Write-Host ""

Write-Test "Manual UI validation still required:" "WARNING"
Write-Host "  1. Open Client Terminal in browser"
Write-Host "  2. Place a trade via trade ticket"
Write-Host "  3. Verify bottom-tabs update VISUALLY"
Write-Host "  4. Verify no console errors appear"
Write-Host "  5. Perform F5 reload and verify trade still shows"
Write-Host ""

Write-Test "To clean up test trade:" "INFO"
Write-Host "  1. Open Client Terminal"
Write-Host "  2. Go to 'Positions' tab"
Write-Host "  3. Close the test trade"
Write-Host ""

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Test run completed at $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
