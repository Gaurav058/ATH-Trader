# FEED / PROVIDER / SYMBOL SYNC REPORT
Date: 2026-04-24

## Architecture law recap
```
External Feed Providers (Twelve Data, etc.)
  → aeronex-api canonical runtime (src/lib/market-data/**)
    → internal APIs: /api/symbols, /api/quotes, /api/quotes/stream, /api/ohlc, /api/feed-providers, /api/tenants/:id/feed-bindings
      → client / broker / infraos terminals
```

Frontend must never call a provider directly.

## Conformance

Sub-audit scanned all 3 terminal source trees for direct references to any external provider host (`api.twelvedata.com`, `finnhub.io`, `polygon.io`, `alphavantage.co`, `iexcloud.io`, `tiingo.com`, `binance.com`, `coinbase.com`, `kraken.com`). **No matches.** The only reference to `twelve-data` lives in the backend adapter at `aeronex-api/src/lib/market-data/providers/twelve-data.ts`, which is exactly where it should live.

**Architecture Law compliance: VERIFIED.** No fix was required on this axis in this pass.

## Runtime evidence

```
INFRAOS session:
  GET /api/feed-providers
    → 200, catalogue example:
      { id:"FP-005", name:"Barchart Reference", providerKey:"internal-simulated", ... }

  GET /api/tenants/BRK-1001/feed-bindings
    → 200
      [{ tenantId:"BRK-1001", providerId:"FP-TD1",
         override:null, overridePolicy:"tenant-default",
         environment:"PROD", isDefault:true, ...
         provider:{ id:"FP-TD1", ... } }]
```

Broker tenant `BRK-1001` resolves its PROD feed through binding `FP-TD1` (Twelve Data provider). Control-plane actions from INFRAOS over `/api/tenants/:id/feed-bindings` drive the tenant resolution used by the canonical runtime. This loop is intact.

## Fallback / provenance status

Per `FEED_CONFIG_AND_PROVIDER_READINESS.md` (2026-04-23 audit):
- External adapter (Twelve Data) with symbol aliasing + interval mapping: **present**
- Fallback path to `internal-simulated` provider on external failure: **present**
- Per-repo memory note: Twelve Data credit-limit errors surface as `/api/ohlc 400` and require binding downgrade to `internal-simulated` — documented operator procedure.

## Fix applied in this pass

None on the provider/feed axis. The backend control-plane was already materially correct. The connected fix (terminal mock kill-switch) indirectly improves truthfulness of feed-bridge / provider-status views in INFRAOS because those views no longer mask API null with synthetic data.

## Known gap (non-blocking, carried from audit)

1. **Fallback provenance surfacing.** When the runtime falls back from Twelve Data to internal simulation, UI does not clearly display "feed=simulated". Recommendation: add `X-Provider-Provenance: external|simulated` header on `/api/quotes` + render a small operator-visible chip in InfraOS and the chart header.
2. **Provider credential refs.** `credentialRef` schema exists but has no end-to-end secret-store backing validated. Follow-up: wire `credentialRef` to a real secret store and rotate `TWELVE_DATA_API_KEY` from `.env` into that store.

## Classification

- Provider architecture law: **VERIFIED (preserved)**
- Feed binding control-plane flow (INFRAOS → tenant → runtime): **VERIFIED**
- Provenance surfacing to users / operators: **PARTIALLY VERIFIED** — open follow-up
- Secret hygiene for provider credentials: **PARTIALLY VERIFIED** — open follow-up
