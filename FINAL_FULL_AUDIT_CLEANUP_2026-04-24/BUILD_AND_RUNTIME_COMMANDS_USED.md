# BUILD AND RUNTIME COMMANDS USED
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

## Discovery
```powershell
# Enumerate all tsbuildinfo files outside node_modules / .next
Get-ChildItem -Path . -Recurse -Force -Include 'tsconfig.tmp.tsbuildinfo','tsconfig.tsbuildinfo' |
  Where-Object { $_.FullName -notmatch 'node_modules|\\\.next\\' }

# App-root tsbuildinfo enumeration
Get-ChildItem -Path 'aeronex-client-terminal','aeronex-broker-terminal','aeronex-infraos' -Force -File |
  Where-Object { $_.Name -like '*.tsbuildinfo' }
```

## Deletion
```powershell
$files = @(
  'aeronex-api\tsconfig.tsbuildinfo',
  'aeronex-client-terminal\tsconfig.tmp.tsbuildinfo',
  'aeronex-client-terminal\tsconfig.tsbuildinfo',
  'aeronex-broker-terminal\tsconfig.tsbuildinfo',
  'aeronex-infraos\tsconfig.tsbuildinfo'
)
foreach ($f in $files) {
  if (Test-Path $f) { Remove-Item -LiteralPath $f -Force; Write-Host "DELETED: $f" }
  else { Write-Host "MISSING: $f" }
}
```

Output:
```
DELETED: aeronex-api\tsconfig.tsbuildinfo
DELETED: aeronex-client-terminal\tsconfig.tmp.tsbuildinfo
DELETED: aeronex-client-terminal\tsconfig.tsbuildinfo
DELETED: aeronex-broker-terminal\tsconfig.tsbuildinfo
DELETED: aeronex-infraos\tsconfig.tsbuildinfo
```

## Post-cleanup runtime check
```powershell
pm2 list
foreach ($p in 4100,4101,4102,4103) {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$p/" -UseBasicParsing -TimeoutSec 3 -MaximumRedirection 0
    Write-Host "$p $($r.StatusCode)"
  } catch {
    Write-Host "$p $($_.Exception.Response.StatusCode.value__)"
  }
}
```

## Validation probes (re-run post-cleanup)
```powershell
# Auth + runtime probe
node scripts/audit-auth-probe.mjs

# Twelve-only negative tests
cd aeronex-api
npx tsx scripts/twelve-only-negative-test.ts
```

## Build-ready validation (not executed this pass; available on demand)
Full `next build` was not re-run — no source files were modified; builds carry forward from the prior Final-Go-Live-Lock pass which was green.

If operators want a belt-and-braces rebuild:
```powershell
cd aeronex-api;            npx next build
cd aeronex-client-terminal; npx next build
cd aeronex-broker-terminal; npx next build
cd aeronex-infraos;         npx next build
```

Expected outcome: green. The only change since the last green build is the removal of incremental tsc caches, which causes a full (slower) first tsc pass and then regenerates the caches.
