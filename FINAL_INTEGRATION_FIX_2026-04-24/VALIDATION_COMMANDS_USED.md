# VALIDATION COMMANDS USED
Date: 2026-04-24

## Environment
- Host: Windows 11, PowerShell 5.1
- Node: local PM2 stack via `ecosystem.config.js`, ports: api=4103, broker=4100, client=4101, infraos=4102

## Build / reload sequence
```powershell
# Backend
cd aeronex-api
npx next build
pm2 reload aeronex-api --update-env

# Terminals
cd ..\aeronex-broker-terminal ; npx next build ; pm2 reload aeronex-broker --update-env
cd ..\aeronex-client-terminal ; npx next build ; pm2 reload aeronex-client --update-env
cd ..\aeronex-infraos        ; npx next build ; pm2 reload aeronex-infraos --update-env

pm2 status
```

## HTTP smoke
```powershell
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:4103/api/health
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:4100/
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:4101/
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:4102/
```
All returned 200.

## Auth-integrated probe
```powershell
node scripts/audit-auth-probe.mjs
```
Performs:
- CLIENT `trader@example.com / test123 / realm=CLIENT` → login callback → session → `/api/quotes`, `/api/ohlc`, `/api/feed-providers` (expect 403), `/api/trades`.
- INFRAOS `admin@aeronex.io / test123 / realm=INFRAOS` → login callback → session → `/api/feed-providers`, `/api/tenants/BRK-1001/feed-bindings`, `/api/services`.

## Post-fix probe outcome
```
CLIENT: login=302, session=200, quotes=200 (live), feed-providers=403 (gated), trades=200 (real open T-20260423-259215)
INFRAOS: login=302, session=200, feed-providers=200, tenants/BRK-1001/feed-bindings=200 (FP-TD1 PROD), services=200
```

## Static inventories referenced
- `API_INVENTORY.csv` (87 route handlers)
- `AUDIT_REPORTS_2026-04-23/MODULE_STATUS_MATRIX.csv`
- `AUDIT_REPORTS_2026-04-23/FULL_PROJECT_AUDIT_SUMMARY.md`
- `AUDIT_REPORTS_2026-04-23/REMEDIATION_PLAN_STEPWISE.md`
- `AUDIT_REPORTS_2026-04-23/FEED_CONFIG_AND_PROVIDER_READINESS.md`
- `AUDIT_REPORTS_2026-04-23/TRADING_LOGIC_AND_CALCULATION_AUDIT.md`

## TypeScript / lint validation
`get_errors` was run against all 9 edited files after changes; **0 errors** reported across:
- `aeronex-api/src/lib/env-guard.ts`
- `aeronex-api/src/lib/auth.ts`
- `aeronex-api/prisma/seed.ts`
- `aeronex-broker-terminal/src/lib/mock-data.ts`
- `aeronex-infraos/src/lib/mock-data.ts`
- `aeronex-client-terminal/src/app/market/page.tsx`
- `aeronex-client-terminal/src/lib/session.tsx`
- `aeronex-broker-terminal/src/lib/session.tsx`
- `aeronex-infraos/src/lib/session.tsx`

All four Next.js builds (`npx next build`) completed green after the edits.
