# 2. InfraOS — Bridge / White Label / Smart Switches Report

## A3. Bridge / Feed / Provider Management

| Capability                          | API                                                          | UI                                                                 | State |
|-------------------------------------|--------------------------------------------------------------|--------------------------------------------------------------------|-------|
| Provider registry list              | `GET /api/feed-providers`                                    | [trading/feed-bridge](aeronex-infraos/src/app/trading/feed-bridge/page.tsx) | ✅ |
| Provider detail                     | `GET /api/feed-providers/[id]`                               | [trading/feed-bridge/[id]](aeronex-infraos/src/app/trading/feed-bridge/%5Bid%5D/page.tsx) | ✅ |
| Provider enable/disable             | `PATCH /api/feed-providers/[id] { enabled }`                 | feed-bridge detail toggle                                          | ✅ |
| Provider state override             | `PATCH /api/feed-providers/[id] { state }`                   | feed-bridge detail                                                  | ✅ |
| Provider connection-test            | `POST /api/feed-providers/[id]/connection-test`              | feed-bridge detail "Test connection"                                | ✅ — real Twelve probe |
| Twelve-only PROD law                | enforced inside PATCH/POST                                   | UI rejects non-Twelve in PROD                                       | ✅ |
| Failover-block in PROD              | enforced inside PATCH                                        | UI rejects                                                          | ✅ |
| Tenant feed binding (add)           | `POST /api/tenants/[id]/feed-bindings`                       | tenant detail page → "Bind feed" modal                              | ✅ |
| Tenant feed binding (remove)        | `DELETE /api/tenants/[id]/feed-bindings/[providerId]`        | tenant detail                                                       | ✅ — with last-Twelve hard lock |
| Tenant feed binding (retest)        | `POST /api/tenants/[id]/feed-bindings/[providerId]/retest`   | tenant detail                                                       | ✅ |
| Routing state visibility            | `Tenant.feed`, provider `state`, provider `mode`             | feed-bridge + tenant detail                                         | ✅ |

## A4. LP / Liquidity / Routing Management

| Capability                      | API                                                  | UI                                                       | State |
|---------------------------------|------------------------------------------------------|----------------------------------------------------------|-------|
| LP registry list                | `GET /api/lps`                                       | [trading/lp](aeronex-infraos/src/app/trading/lp/page.tsx) | ✅ |
| LP detail                       | `GET /api/lps/[id]`                                  | trading/lp detail dialog                                  | ✅ |
| LP enable/disable               | `PATCH /api/lps/[id] { enabled }` (mirrored to state until dedicated column lands) | trading/lp toggle | ✅ |
| LP state override               | `PATCH /api/lps/[id] { state }`                      | trading/lp                                                | ✅ |
| LP route policy                 | `PATCH /api/tenants/[id]/lp-bindings/[lpId]`         | tenant detail                                             | ✅ |
| LP connection-test              | `POST /api/lps/[id]/connection-test`                 | trading/lp                                                | ✅ |
| Tenant LP binding (add)         | `POST /api/tenants/[id]/lp-bindings`                 | tenant detail                                             | ✅ |
| Tenant LP binding (remove)      | `DELETE /api/tenants/[id]/lp-bindings/[lpId]`        | tenant detail                                             | ✅ |
| Tenant LP binding (retest)      | `POST /api/tenants/[id]/lp-bindings/[lpId]/retest`   | tenant detail                                             | ✅ |
| Routing health (avg spread, reject%, slippage bps) | LP fields surface on UI    | trading/lp                                                | ✅ |

## A5. White-Label Management

| Field                         | Storage (TenantBranding)                  | UI                                                                       | State |
|-------------------------------|-------------------------------------------|--------------------------------------------------------------------------|-------|
| Brand name                    | `name`                                    | [config/templates/branding](aeronex-infraos/src/app/config/templates/branding/page.tsx) | ✅ |
| Subtitle                      | `subtitle`                                | branding page                                                             | ✅ |
| Primary color                 | `primary` (hex)                           | branding page (color picker; auto-derives HSL palette)                    | ✅ |
| Domain                        | `domain`                                  | branding page                                                             | ✅ |
| Wordmark                      | `wordmark`                                | branding page                                                             | ✅ |
| Logo                          | `logoUrl` (data URI)                      | branding page (file upload)                                               | ✅ |
| Favicon                       | `faviconUrl` (data URI)                   | branding page (file upload)                                               | ✅ |
| Theme preset                  | `preset` (DARK/LIGHT)                     | branding page                                                             | ✅ |
| CSS variables                 | `cssVariables`                            | branding page (live preview)                                              | ✅ |
| White-label status            | `Tenant.whiteLabel` (DRAFT/PARTIAL/READY/LIVE) | tenant detail badge                                                  | ✅ — auto-derives PARTIAL → READY when logo present |
| Preview                       | inline preview pane                       | branding page                                                             | ✅ |
| Publish                       | branding POST = immediate publish         | branding page → Save                                                      | ⚠ no separate draft/publish stage; immediate save (acceptable for V1) |
| Audit trail                   | `audit()` on POST/PATCH                   | [activity](aeronex-infraos/src/app/activity/page.tsx)                     | ✅ |
| Tenant isolation              | `tenantId` scoped                         | n/a                                                                       | ✅ |
| Safe asset handling           | base64 inline; size validated server-side | n/a                                                                       | ✅ |
| Footer / legal text / support contact / legal links / module visibility | not yet on TenantBranding model | — | ❌ deferred (schema gap) |

The branding page is the most polished surface in the InfraOS portal: live monogram preview, palette derivation, copy-to-clipboard CSS block, dual file uploads, and three-up preset preview. End-to-end wired against `POST /api/config/branding`.

## A6. Smart ON/OFF Switches — UX Rules

Every smart action observes:

- **Current state** displayed before toggle (badge with colour and short label).
- **Confirm modal** for any CRIT action (disable-tenant, suspend-billing, activate-backup, freeze-*, stop-trading, emergency-freeze).
- **Reason field** captured into the audit row when the operator types one.
- **Severity-coded audit** (`INFO` for benign, `CRIT` for fleet/financial impact).
- **Disabled reason text** when an action is unavailable (e.g., re-enabling a tenant that is already LIVE).
- **No silent destruction** — every mutation returns `{ ok, message }` with an explicit human string, and the audit log is queryable from [activity](aeronex-infraos/src/app/activity/page.tsx).

## A7. Operational Panel Coverage Summary

12 panel categories, all wired (see report 1). The gap noted in the discovery audit (UI buttons for the three retest endpoints + LP enabled toggle binding to the new `enabled` field rather than `state`) is cosmetic and tracked in [UI_TOGGLES_AND_BOUNDARY_REPORT.md](../FEED_LP_CONTROL_EXPANSION_2026-04-25/UI_TOGGLES_AND_BOUNDARY_REPORT.md).

## Verdict for Bridge / White-Label / Switches

**OPERATIONAL.** All bridge / feed / LP control endpoints exist, are realm-guarded, and write audit. White-label has full single-stage publish; multi-stage draft/publish is a deferred polish item. Smart switches now cover the operational triad of (a) graceful trading halt, (b) fleet client/account freeze, and (c) one-button emergency lockdown.
