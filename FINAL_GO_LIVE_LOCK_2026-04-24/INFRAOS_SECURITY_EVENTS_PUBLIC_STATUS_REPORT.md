# INFRAOS SECURITY EVENTS — PUBLIC STATUS REPORT
Date: 2026-04-24

## Finding
The InfraOS Security Events feed (`securityEvents` in `aeronex-infraos/src/lib/mock-data.ts`) is synthetic: a static array of 5 sample events (`ADMIN_LOGIN_ANOMALY`, `BRUTE_FORCE`, `CERT_EXPIRY`, `SECRET_EXPIRY`). It feeds three surfaces:

1. `/` (dashboard) — “Security Events” card (top 5)
2. `/alerts` — “Security” card (all rows)
3. `/security/cybersecurity` — full DataGrid + counts on Threat Overview

No real SIEM / audit-pipeline wiring exists yet. Public-production rule: wire or hide.

## Decision for this pass: **HIDE with explicit banner**

Wiring a real security-events pipeline (audit DB aggregation + threat-intel feed) is a platform build out of scope for this closure pass. The three consuming pages now check `SYNTHETIC_PANELS_HIDDEN` and render a clear disabled notice in public-prod, instead of a synthetic list that could be misread as real threat telemetry.

## Implementation (shared flag reused)

Module: [aeronex-infraos/src/lib/public-prod.ts](../aeronex-infraos/src/lib/public-prod.ts) (same `SYNTHETIC_PANELS_HIDDEN` used by the LP bridge report).

### a) Dashboard — [aeronex-infraos/src/app/page.tsx](../aeronex-infraos/src/app/page.tsx)
Security Events card body wrapped:
```tsx
{SYNTHETIC_PANELS_HIDDEN
  ? <div className="p-3 text-xs text-fgdim">{syntheticPanelNotice("Security events feed")}</div>
  : <ul>…mockSecurityEvents.slice(0,5)…</ul>}
```

### b) Alerts — [aeronex-infraos/src/app/alerts/page.tsx](../aeronex-infraos/src/app/alerts/page.tsx)
```tsx
const securityEvents = SYNTHETIC_PANELS_HIDDEN ? [] : mockSecurityEvents;
…
<Card>
  <CardHeader title="Security"
    right={<Badge tone={SYNTHETIC_PANELS_HIDDEN ? "warn" : "bad"}>
      {SYNTHETIC_PANELS_HIDDEN ? "Disabled" : securityEvents.filter(e => !e.resolved).length}
    </Badge>} />
  <CardBody className="p-0">
    {SYNTHETIC_PANELS_HIDDEN
      ? <div className="p-4 text-xs text-fgdim">{syntheticPanelNotice("Security events feed")}</div>
      : <ul>…</ul>}
  </CardBody>
</Card>
```

### c) Cybersecurity — [aeronex-infraos/src/app/security/cybersecurity/page.tsx](../aeronex-infraos/src/app/security/cybersecurity/page.tsx)
```tsx
const securityEvents: SecurityEvent[] = SYNTHETIC_PANELS_HIDDEN ? [] : mockSecurityEvents;
const posture = securityEvents.length
  ? Math.round((securityEvents.filter(e => e.resolved).length / securityEvents.length) * 100)
  : 0;
…
<Card>
  <CardHeader title="Security Events"
    right={SYNTHETIC_PANELS_HIDDEN ? <Badge tone="warn">Disabled</Badge> : null} />
  <CardBody>
    {SYNTHETIC_PANELS_HIDDEN
      ? <div className="p-3 text-xs text-fgdim">{syntheticPanelNotice("Security events feed")}</div>
      : <DataGrid rows={securityEvents} columns={columns} />}
  </CardBody>
</Card>
```
The Threat Overview card still renders but with zero counts (driven by the same empty array), and Posture = 0% instead of a synthetic 80%.

## Trader exposure
None. These surfaces are INFRAOS-only (provider admin realm). No trader-facing data is affected.

## Build evidence
```
cd aeronex-infraos && npx next build   → OK
```

## Classification for public production
- Data source: **SYNTHETIC (operator-only)**
- Trader exposure: **NONE**
- Public-prod rendering: **GATED** behind `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` with explicit banner
- Full wiring to real audit / threat pipeline: **DEFERRED** (separate platform build)

Marking the Security Events surfaces as **PUBLIC-PROD-SAFE via explicit disable** when `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` is set in the InfraOS deployment environment.
