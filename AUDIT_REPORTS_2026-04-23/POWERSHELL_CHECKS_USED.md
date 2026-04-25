# POWERSHELL CHECKS USED

All checks executed from workspace root:
C:\Users\aijaz\Desktop\ATH DevFolder\ATH-Trader

## 1) Process health
Command:
- pm2 status

Observed:
- aeronex-api online
- aeronex-broker online
- aeronex-client online
- aeronex-infraos online
- Restart counters very high (notably api and client), indicating instability/churn risk.

## 2) API process environment sampling
Command:
- pm2 env 0 | Select-String -Pattern "NODE_ENV|PORT|DATABASE_URL|TWELVE_DATA|MARKET_DATA|PROVIDER"

Observed:
- NODE_ENV=production
- PORT=4103
- TWELVE_DATA_API_KEY present in env output (value redacted in this report)

## 3) Authenticated runtime probe script
Command:
- node .\scripts\audit-auth-probe.mjs

What script validates:
- NextAuth credential flow (CLIENT + INFRAOS)
- Session establishment
- Access control behavior for representative endpoints

Observed key results:
- CLIENT auth/session: success
- INFRAOS auth/session: success
- CLIENT /api/feed-providers: 403 Realm not permitted
- INFRAOS /api/feed-providers: 200
- INFRAOS /api/tenants/BRK-1001/feed-bindings: 200
- CLIENT /api/quotes and /api/trades: 200

## 4) API inventory extraction
Command:
- PowerShell static extraction over aeronex-api/src/app/api/**/route.ts to generate API_INVENTORY.csv

Observed:
- CSV generated with route paths, method signatures, and heuristic guard metadata.
- Used as supporting evidence, not as sole authorization truth source.

## 5) Frontend mock/fallback detection (search-based)
Commands:
- Workspace searches over client/broker/infra source trees for mock/fallback patterns.

Observed:
- Broad production-path mock fallback presence across all three terminal apps.

## Note

All checks were read-only except creation of audit artifacts and the probe script used for authenticated verification.
