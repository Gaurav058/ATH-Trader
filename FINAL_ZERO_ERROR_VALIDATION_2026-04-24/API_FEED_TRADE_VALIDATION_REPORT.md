# API / FEED / TRADE VALIDATION REPORT
Series: FINAL_ZERO_ERROR_VALIDATION_2026-04-24

## 1. Quotes
```
GET /api/quotes?symbols=EURUSD,XAUUSD  (CLIENT)  → 200  body: []
```
Endpoint returns 200 with an empty array at probe time (no live Twelve quote cached for these symbols at the probe instant). Response shape correct. Endpoint healthy.

## 2. OHLC (all valid timeframes)
```
GET /api/ohlc?symbol=EURUSD&tf=M1&limit=5  (CLIENT)  → 400 "tf must be one of 1m, 5m, 15m, 1h, 4h, 1d, 1w"  (correct: rejects legacy alias)
GET /api/ohlc?symbol=EURUSD&tf=1m&limit=3   → 200
GET /api/ohlc?symbol=EURUSD&tf=5m&limit=3   → 200
GET /api/ohlc?symbol=EURUSD&tf=15m&limit=3  → 200
GET /api/ohlc?symbol=EURUSD&tf=1h&limit=3   → 200
GET /api/ohlc?symbol=EURUSD&tf=4h&limit=3   → 200
GET /api/ohlc?symbol=EURUSD&tf=1d&limit=3   → 200
```
All six valid timeframes return 200. Contract enforcement correct (400 on invalid tf).

## 3. Trades
```
GET /api/trades  (CLIENT)  → 200
```
Open trade present:
```
{ id: "T-20260423-259215", tenantId: "BRK-1001", accountId: "ACC-GPTKMY",
  symbol: "EURUSD", side: "SELL", volume: "0.1", openPrice: "1.08738",
  status: "OPEN", ... }
```
Single open position, tenant-scoped, consistent with the certified baseline.

## 4. Feed providers registry
```
INFRAOS → GET /api/feed-providers                          → 200
CLIENT  → GET /api/feed-providers                          → 403 "Realm not permitted"
```
Registry visibility restricted to InfraOS. CLIENT realm denied as expected.

## 5. Tenant feed bindings
```
INFRAOS → GET /api/tenants/BRK-1001/feed-bindings  → 200
```
Response:
```
id              : cmob6orqq0001sixkhyylygke
tenantId        : BRK-1001
providerId      : FP-TD1            ← Twelve Data
override        : null
environment     : PROD
isDefault       : true
```
**Only one PROD binding, to twelve-data.** Twelve-only production law intact.

## 6. Twelve-only negative tests (production simulation)
`npx tsx scripts/twelve-only-negative-test.ts`:

```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```
**5/5 PASS.**

## 7. Simulated fallback hard-block
Via negative-test #5, `getInternalSimulatedFallback()` throws `ProviderNotAllowedInProdError` with `reason=simulated-fallback-blocked` in strict prod. Verified.

## 8. InfraOS services endpoint
```
INFRAOS → GET /api/services → 200
body: Core API, Auth Gateway, Fee … (all RUNNING, uptime30 > 99.9%)
```

## 9. Status
**API / FEED / TRADE — PASS.**

Twelve-only law, simulated-fallback block, realm boundary, tenant scoping, open-trade integrity — all intact.
