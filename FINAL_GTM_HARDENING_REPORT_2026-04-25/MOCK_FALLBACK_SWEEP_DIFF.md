# Mock-Fallback Sweep Diff — 2026-04-25

## Files modified — InfraOS (11)

| File | Change |
| --- | --- |
| `aeronex-infraos/src/app/alerts/page.tsx` | `securityEvents: SecurityEvent[] = []`; live incidents `?? []` |
| `aeronex-infraos/src/app/tenants/support/page.tsx` | `liveTickets.map(toUITicket)` only |
| `aeronex-infraos/src/app/tenants/registry/page.tsx` | `data ? data.map(toBrokerTenant) : []` |
| `aeronex-infraos/src/app/operations/billing/page.tsx` | `data ? data.map(toInvoice) : []` |
| `aeronex-infraos/src/app/tenants/domain/page.tsx` | `(apiTenants ?? []).map(...)` |
| `aeronex-infraos/src/app/security/cybersecurity/page.tsx` | honest empty events |
| `aeronex-infraos/src/app/trading/feed-bridge/page.tsx` | `data ? data.map(toFeedProvider) : []` |
| `aeronex-infraos/src/app/trading/lp/page.tsx` | `data ? data.map(toLP) : []` |
| `aeronex-infraos/src/app/security/audit/page.tsx` | `data ? data.map(toAudit) : []` |
| `aeronex-infraos/src/app/trading/symbols/page.tsx` | `data ? data.map(toSymbol) : []` |
| `aeronex-infraos/src/components/shell/right-drawer.tsx` | rewritten: API-only lookups + honest "not found" |

## Files modified — Broker (7)

| File | Change |
| --- | --- |
| `aeronex-broker-terminal/src/app/trades/open/page.tsx` | `data ? data.map(toTrade) : []` |
| `aeronex-broker-terminal/src/app/trades/history/page.tsx` | `(data ?? []).map(toTrade)` |
| `aeronex-broker-terminal/src/app/risk/lp-bridge/page.tsx` | `(lpData ?? []).map(...)` |
| `aeronex-broker-terminal/src/app/governance/audit/page.tsx` | `data ? data.map(toAudit) : []` |
| `aeronex-broker-terminal/src/app/reports/page.tsx` | accounts + trades `?? []` |
| `aeronex-broker-terminal/src/app/clients/page.tsx` | `data ? data.map(toClient) : []` |
| `aeronex-broker-terminal/src/app/accounts/page.tsx` | `data ? data.map(toAccount) : []` |

## Files deleted (2)

- `aeronex-infraos/src/lib/mock-data.ts`
- `aeronex-broker-terminal/src/lib/mock-data.ts`

## Files created (5)

- `aeronex-infraos/src/components/ui/empty-state.tsx`
- `aeronex-broker-terminal/src/components/ui/empty-state.tsx`
- `aeronex-infraos/src/components/dev-bypass-banner.tsx`
- `aeronex-broker-terminal/src/components/dev-bypass-banner.tsx`
- `aeronex-client-terminal/src/components/dev-bypass-banner.tsx`

## Verification

```powershell
rg "@/lib/mock-data" -t ts -t tsx
# → only docs/audit references; zero source-code hits
```

Build verification:

```
✓ aeronex-infraos          next build  OK
✓ aeronex-broker-terminal  next build  OK
```
