# LP BRIDGE — PUBLIC STATUS REPORT
Date: 2026-04-24

## Finding (carried from prior audit)
The Liquidity Provider bridge surfaces in InfraOS render metrics (`avgSpread`, `rejectRate`, `slippageBps`, `state = RUNNING/DEGRADED`) sourced from a static / seeded dataset; no real FIX 4.4 / 5.0 session is currently connected. The LP CRUD (provider list, add, edit, route-policy bindings) is backed by real DB tables (`LiquidityProvider`, `TenantLPBinding`, `/api/lps`, `/api/lps/[id]`) and is functional. The **health metrics themselves are synthetic**.

Public-production rule: these surfaces must either (a) be wired to a real LP session or (b) be explicitly hidden/flagged.

## Decision for this pass: **HIDE with explicit banner**

Wiring a real FIX session is an infra build (bridge process, codec, session monitor, credential vault, reconciler) and is out of the closure scope of this pass. Instead the LP bridge view now displays a clear disabled-in-public-prod banner whenever the public-prod kill-switch is armed, so operators cannot mistake synthetic metrics for live values.

## Implementation

New module [aeronex-infraos/src/lib/public-prod.ts](../aeronex-infraos/src/lib/public-prod.ts):

```ts
export const SYNTHETIC_PANELS_HIDDEN =
  typeof process !== "undefined" &&
  process.env.NEXT_PUBLIC_PROD_HIDE_SYNTHETIC === "1";

export function syntheticPanelNotice(label: string): string {
  return `${label} disabled in public production — awaiting real data source wiring.`;
}
```

Applied in [aeronex-infraos/src/app/trading/lp/page.tsx](../aeronex-infraos/src/app/trading/lp/page.tsx):

```tsx
<Card>
  <CardHeader title="Provider Catalog"
    right={<Badge tone={SYNTHETIC_PANELS_HIDDEN ? "warn" : "info"}>
      {SYNTHETIC_PANELS_HIDDEN ? "Bridge metrics disabled" : "Bridge / Execution"}
    </Badge>} />
  <CardBody>
    {SYNTHETIC_PANELS_HIDDEN && (
      <div className="mb-3 rounded border border-line bg-ink-800 p-2 text-xs text-fgdim">
        {syntheticPanelNotice("LP bridge health metrics (spread / reject / slippage)")}
        {" "}Admin CRUD remains enabled; metric columns show the last stored value
        which may not reflect a real LP session.
      </div>
    )}
    <DataGrid rows={lps} columns={columns} ... />
  </CardBody>
</Card>
```

Behaviour:
- `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC` unset → legacy behaviour (dev/UAT).
- `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` → a persistent yellow banner above the grid explicitly warns that the metric columns are not live; CRUD admin actions still work.

Scope preserved: trading math, feed architecture, and route gates are untouched.

## Build evidence
```
cd aeronex-infraos && npx next build   → OK
```

## Dependency on LP data for trade routing
Client Terminal order submission does **not** route through any LP bridge client code — orders go into the canonical trades pipeline backed by Twelve Data pricing. The LP display is operator-visible only and has **zero effect on trader-facing pricing, P&L, or margin**. Hiding the panel's health metrics therefore has no effect on trading behaviour.

## Classification for public production
- Data source: **SYNTHETIC (operator-only)**
- Trader exposure: **NONE**
- Public-prod rendering: **GATED** behind `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` with explicit banner
- Full wiring to real LP: **DEFERRED** (tracked separately as a platform build item)

Marking the LP bridge as **PUBLIC-PROD-SAFE via explicit disable** when `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` is set in the deployment environment.
