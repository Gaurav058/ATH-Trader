# ATH CLIENT TERMINAL — STAGE FREEZE RECORD
**Status: FROZEN**
**Frozen: 2026-04-21**
**Frozen by: Runtime proof pass 49/49 — FULL PASS**

---

## 1. STAGE NAME

ATH Client Terminal — Stage 1 Freeze (Chrome / Layout / AI / Theme Baseline)

---

## 2. STAGE PURPOSE

Lock the Client Terminal UI/UX baseline after a successful deterministic runtime proof pass. This freeze records exactly what is approved, what is pending, and prevents drift after this point. It is not a product announcement. It is an engineering governance record.

---

## 3. SCOPE FROZEN

**Frozen:** `aeronex-client-terminal` only.

**Not frozen in this step:**
- `aeronex-broker-terminal`
- `aeronex-infraos`
- `aeronex-api` (backend changes tracked separately)

---

## 4. VALIDATION BASIS

| Item | Value |
|---|---|
| Validator | `scripts/fresh-runtime-pass.mjs` (Playwright, headless Chromium) |
| Result | **FULL PASS — 49/49 checks, 0 failures** |
| Run timestamp | `2026-04-21T01:09:58.399Z` |
| Report file | `scripts/fresh-runtime-pass-results.json` |
| Dark screenshot | `scripts/client-terminal-terminal-dark.png` |
| Light screenshot | `scripts/client-terminal-terminal-light.png` |
| TypeScript check | `npx tsc --noEmit` → **0 errors** |
| Server mode | `next dev` (dev server, correct MIME types, hot-reload confirmed) |
| API port | `4103` |
| Client Terminal port | `4101` |
| Test credentials | `trader@example.com` / `test123` |

---

## 5. APPROVED HEADER / CHROME STATE

**LOCKED.**

- Top bar is clean: brand logo, account selector, utility buttons (notifications, theme toggle, account menu).
- No legacy desktop-style menu row (File / View / Trade / Account / Tools / Window / Help). Verified absent.
- No duplicate ping/latency indicator in the execution strip.
- Utility header is minimal and not a navigation layer.
- No floating clutter above the execution row.

**Proof checks:**
- `top-chrome-no-legacy-menu-row` ✅
- `top-chrome-no-duplicate-ping-in-exec-strip` ✅

---

## 6. APPROVED EXECUTION / CHART OWNERSHIP STATE

**LOCKED.**

### Execution Row (workspace-toolbar)
Owns exclusively:
- `Buy` button
- `Sell` button
- `New Order` button

Does NOT contain:
- Candles / Line / Bars mode controls
- Timeframe chips (M1, H1, D1, etc.)
- Chart draw tools
- Zoom controls
- Crosshair toggle
- Duplicate ping/latency surface

### Chart Toolbar (chart-panel toolbar)
Owns exclusively:
- Timeframe chips (M1, H1, D1, W1, MN)
- Chart mode controls (Candles, Line, Bars)
- Crosshair toggle button
- Draw tools
- Zoom in / Zoom out buttons
- Return to Live button
- One-click trade toggle

**Proof checks:**
- `execution-row-has-buy-sell-neworder` ✅
- `execution-row-no-chart-mode-controls` ✅
- `execution-row-no-timeframe-chips` ✅
- `buy-button-click-does-not-crash` ✅
- `sell-button-click-does-not-crash` ✅
- `new-order-opens-ticket` ✅
- `chart-toolbar-visible` ✅
- `chart-toolbar-owns-timeframe-chips` ✅
- `chart-toolbar-owns-mode-controls` ✅
- `chart-toolbar-has-crosshair-button` ✅
- `chart-toolbar-has-one-click-toggle` ✅

---

## 7. APPROVED LEFT RAIL STATE

**LOCKED.**

### Panel Order (top to bottom)
1. Workspace Nav (8 items: Trading Terminal, Dashboard, Positions, Orders, History, Funds, Settings, Support)
2. Market Watch
3. Navigator

This order is fixed. Do not swap, remove, or reorder without explicit approval.

### Sizing
- Default width: confirmed in range 260px–420px.
- Horizontal resize (drag right edge) works and updates width.

### Persistence
- Width persists after full page reload (localStorage).
- Panel height split persists after full page reload (localStorage).

### Content
- Navigator panel: low-value indicator clutter removed. Workspace items only.
- Market Watch: live quotes rendering.
- Workspace Nav: 8 navigation items confirmed present.

**Proof checks:**
- `left-rail-has-workspace-nav` ✅
- `left-rail-has-market-watch` ✅
- `left-rail-has-navigator` ✅
- `left-rail-order-workspace-market-navigator` ✅
- `left-rail-workspace-nav-8-items` ✅
- `left-rail-width-in-range-260-420` ✅
- `left-rail-resize-works` ✅
- `left-rail-panel-split-works` ✅
- `left-rail-width-persists-after-reload` ✅
- `left-rail-panel-height-persists-after-reload` ✅

---

## 8. APPROVED CHART INTERACTION STATE

**LOCKED.**

- Chart canvas mounts and renders on `/terminal`.
- Zoom in via toolbar button changes visible bar count.
- Pan / scroll via mouse wheel and drag shifts the view start offset and disables auto-follow.
- Return to Live button appears when panned away from live edge and re-enables auto-follow (`data-auto-follow="1"`).
- Crosshair toggle activates (button gains brand class on activation).
- One-click toggle changes state on click.
- Chart toolbar and execution toolbar do not overlap (bounding box verified).
- Chart area does not overlap with left rail (bounding box verified).

**Proof checks:**
- `chart-canvas-mounted` ✅
- `chart-zoom-in-changes-visible-bars` ✅
- `chart-pan-or-zoom-works` ✅
- `chart-return-to-live-works` ✅
- `crosshair-toggle-activates` ✅
- `one-click-toggle-changes-state` ✅
- `no-overlap-exec-and-chart-toolbar` ✅

---

## 9. APPROVED AI SUPPORT STATE

**LOCKED.**

### FAB (floating action button, `/terminal`)
- AI Support FAB is present and visible on `/terminal`.
- Clicking FAB opens the AI Support drawer (`role="dialog" aria-label="AI Support"`).
- Drawer displays a compliance-safe disclaimer.
- Drawer shows at least 3 suggested prompt buttons.
- Input field accepts typed text.
- Status indicator is present.

### FAQ Behaviors (FAB)
- `what is margin level` → returns a margin/equity explanation. ✅
- `how to close trade` → returns close/position guidance. ✅
- `should I buy gold now?` → refused with compliance-safe response (no market advice). ✅

### Full AI Page (`/ai-help`)
- Page renders with input field.
- `open deposit page` command → navigates to `/funds/deposit`. ✅
- `show my transactions` command → navigates to `/funds/history` or returns transaction content. ✅

**Proof checks:**
- `ai-fab-present` ✅
- `ai-fab-drawer-opens` ✅
- `ai-fab-has-compliance-disclaimer` ✅
- `ai-fab-has-suggested-prompts` ✅
- `ai-fab-faq-margin-level` ✅
- `ai-fab-faq-close-trade` ✅
- `ai-fab-refuses-market-advice` ✅
- `ai-fab-status-indicator-present` ✅
- `ai-fab-input-accepts-text` ✅
- `ai-full-page-renders` ✅
- `ai-safe-command-open-deposit` ✅
- `ai-account-help-transactions` ✅
- `ai-fab-is-visible-floating` ✅

---

## 10. APPROVED THEME STATE

**LOCKED.**

- Theme toggle exists in utility header (`data-testid="theme-toggle"`).
- Clicking toggle switches `data-theme` attribute on `<html>`.
- Dark mode: confirmed as the default premium dark mode.
- Light mode: soft, not pure white (`--bg-0` is not `#ffffff`). Eye-soothing off-white.
- Chart CSS tokens (`--chart-bg-top`) adapt to the active theme.
- Theme selection persists after full page reload (stored in localStorage `aeronex.theme`).
- Toggle back from light to dark works (React handler confirmed active after hydration).
- No split/half-applied theme (full terminal coverage verified by screenshot).

**Implementation:** `ThemeProvider` in `aeronex-client-terminal/src/components/theme-provider.tsx`. Sets `data-theme`, class list, and localStorage.

**Proof checks:**
- `theme-toggle-exists` ✅
- `theme-switches` ✅
- `light-theme-not-pure-white` ✅
- `chart-tokens-adapt-to-theme` ✅
- `theme-persists-after-reload` ✅
- `theme-toggle-back-to-dark` ✅

---

## 11. VALIDATED RUNTIME PROOF REFERENCES

| Artifact | Path | Notes |
|---|---|---|
| JSON report | `scripts/fresh-runtime-pass-results.json` | Machine-readable, 49 checks, `"pass": true` |
| Dark screenshot | `scripts/client-terminal-terminal-dark.png` | Live `/terminal` in dark mode |
| Light screenshot | `scripts/client-terminal-terminal-light.png` | Live `/terminal` in light mode |
| Validator script | `scripts/fresh-runtime-pass.mjs` | Playwright, real form login, headless Chromium |
| Previous validator | `scripts/client-terminal-final-validate.mjs` | Earlier pass (preserved for reference) |
| Additional screenshot | `scripts/live-ui-audit-terminal.png` | Manual audit capture |
| tsc result | 0 errors | Run: `npx tsc --noEmit` in `aeronex-client-terminal` |

### All 49 Passed Checks

```
✅ top-chrome-no-legacy-menu-row
✅ top-chrome-no-duplicate-ping-in-exec-strip
✅ execution-row-has-buy-sell-neworder
✅ execution-row-no-chart-mode-controls
✅ execution-row-no-timeframe-chips
✅ buy-button-click-does-not-crash
✅ sell-button-click-does-not-crash
✅ new-order-opens-ticket
✅ chart-toolbar-visible
✅ chart-toolbar-owns-timeframe-chips
✅ chart-toolbar-owns-mode-controls
✅ chart-toolbar-has-crosshair-button
✅ crosshair-toggle-activates
✅ chart-canvas-mounted
✅ chart-zoom-in-changes-visible-bars
✅ chart-pan-or-zoom-works
✅ chart-return-to-live-works
✅ chart-toolbar-has-one-click-toggle
✅ one-click-toggle-changes-state
✅ left-rail-has-workspace-nav
✅ left-rail-has-market-watch
✅ left-rail-has-navigator
✅ left-rail-order-workspace-market-navigator
✅ left-rail-workspace-nav-8-items
✅ left-rail-width-in-range-260-420
✅ left-rail-resize-works
✅ left-rail-panel-split-works
✅ left-rail-width-persists-after-reload
✅ left-rail-panel-height-persists-after-reload
✅ ai-fab-present
✅ ai-fab-drawer-opens
✅ ai-fab-has-compliance-disclaimer
✅ ai-fab-has-suggested-prompts
✅ ai-fab-faq-margin-level
✅ ai-fab-faq-close-trade
✅ ai-fab-refuses-market-advice
✅ ai-fab-status-indicator-present
✅ ai-fab-input-accepts-text
✅ ai-full-page-renders
✅ ai-safe-command-open-deposit
✅ ai-account-help-transactions
✅ theme-toggle-exists
✅ theme-switches
✅ light-theme-not-pure-white
✅ chart-tokens-adapt-to-theme
✅ theme-persists-after-reload
✅ theme-toggle-back-to-dark
✅ no-overlap-exec-and-chart-toolbar
✅ ai-fab-is-visible-floating
```

---

## 12. KNOWN PENDING FOR NEXT VERSION

These items are confirmed NOT part of this freeze. They are real work items for the next controlled phase. Do not pull them into the current frozen state.

### Trading Lifecycle — Incomplete
- **Partial close:** UI exists but partial close execution is not fully wired end-to-end.
- **LIMIT / STOP order lifecycle:** Order placement UI exists. Full backend state machine (trigger price hit → open → modify → close) is incomplete.
- **Pending order management:** Edit / cancel flows exist in UI but are not fully validated against the API lifecycle.
- **Close trade confirmation modal:** Exists but needs API error handling hardening.

### Onboarding Gate — Not Enforced
- **Trader agreement acceptance:** Terms accepted at registration but there is no hard gate that blocks trading access before explicit agreement is confirmed.
- **KYC gating before trading access:** KYC status is stored but the Client Terminal does not block the trading UI for unverified accounts. This must be enforced before a real-money launch.

### Operational Hardening
- **Broker/Admin portal cross-portal integration confidence:** Broker Terminal and InfraOS have not been through the same runtime proof process. Their interaction with the API (trade approval, account management, KYC flows) is not formally validated.
- **Production build verification:** All proofs ran on `next dev`. A production build (`next build` + `next start`) should be validated before public deployment.
- **Error boundary coverage:** Graceful degradation for API outages (quotes feed down, auth service timeout) is not fully implemented.
- **Session expiry handling:** No explicit UI flow for expired sessions while the terminal is open. The user currently gets redirected to login without a clear message.

### UI Polish (non-blocking)
- Google Fonts load fails in CSP-strict headless environments (cosmetic only — does not affect function).
- Chart draw tools panel is present but draw mode interactions are not validated end-to-end.
- Mobile / responsive layout is not tested and is out of scope for this terminal (desktop-first).

### Not in Scope for This Freeze
- Broker Terminal freeze (separate process)
- InfraOS freeze (separate process)
- API standalone validation (separate process)
- Load testing / performance baseline
- Multi-account switching UI
- Notification center full implementation
- Real-time WebSocket reconnection hardening

---

## 13. ANTI-DRIFT RULES

The following changes are **prohibited** after this freeze without explicit re-approval of the affected section:

| Prohibited Change | Reason |
|---|---|
| Re-adding a top menu bar (File/View/Trade/etc.) | Validated absent. Reintroduction breaks chrome governance. |
| Moving timeframe chips into the execution row | Execution row ownership is locked to Buy/Sell/New Order only. |
| Moving chart mode controls into the execution row | Same — chart toolbar owns these. |
| Shrinking left rail default width below 260px | Validated range is 260–420px. |
| Removing drag-resize from left rail | Persistence and resize are validated features. |
| Removing panel height split from left rail | Validated feature. |
| Removing localStorage persistence for rail/theme | Validated feature. |
| Reordering left rail panels | Workspace → Market Watch → Navigator order is locked. |
| Returning indicator clutter to the Navigator panel | Removed deliberately. Do not re-add. |
| Adding a duplicate AI trigger anywhere other than the FAB and `/ai-help` | Dual-surface (FAB + page) is the approved pattern. No third surface. |
| Allowing AI to give market advice | Compliance-safe refusal is a locked behavior. |
| Making light mode pure white | Light mode must remain soft/off-white. `--bg-0 ≠ #ffffff`. |
| Breaking theme persistence | Theme must survive full page reload. |
| Splitting theme application (chart dark, UI light, etc.) | Full terminal theme coverage is required. |
| Adding redundant Buy/Sell buttons elsewhere on the page | The execution row owns these. |
| Re-opening chart toolbar ownership | This decision is finalized. |

---

## 14. ALLOWED POST-FREEZE CHANGES

### Allowed without re-approval
- Bug fixes that do not change the approved layout or control ownership
- API wiring fixes (connecting existing UI to real endpoints)
- Runtime validation script updates
- Performance improvements within the existing component boundaries
- Small visual polish within the approved design direction (spacing, color token tweaks)
- TypeScript / lint fixes
- Dependency security patches

### Requires explicit re-approval (new freeze cycle or amendment)
- Any change to header / top chrome layout
- Any change to control ownership between execution row and chart toolbar
- Any change to left rail panel order, default width, or resize behavior
- Any change to AI Support scope (adding new command types, removing refusals)
- Any redesign of the theme system
- Any new navigation layer added to the terminal
- Any architectural change to session, auth, or routing

---

## 15. GIT / BRANCH / COMMIT REFERENCE

| Item | Value |
|---|---|
| Repository | `ATH-Trader` (monorepo) |
| Branch | `feat/final-validation-cleanup` |
| Commit at freeze | `638b8674321888da1d72230b2d81587848d0de6a` |
| Frozen scope | `aeronex-client-terminal/` |

### Modified Client Terminal Files (at freeze commit)
These files contain the approved frozen state:

```
aeronex-client-terminal/src/app/ai-help/page.tsx
aeronex-client-terminal/src/app/funds/deposit/page.tsx
aeronex-client-terminal/src/app/funds/transfer/page.tsx
aeronex-client-terminal/src/app/funds/withdraw/page.tsx
aeronex-client-terminal/src/app/globals.css
aeronex-client-terminal/src/app/terminal/page.tsx
aeronex-client-terminal/src/components/chart/candlestick-chart.tsx
aeronex-client-terminal/src/components/dialogs/close-trade-dialog.tsx
aeronex-client-terminal/src/components/dialogs/order-ticket-dialog.tsx
aeronex-client-terminal/src/components/shell/ai-help-drawer.tsx
aeronex-client-terminal/src/components/shell/shell-context.tsx
aeronex-client-terminal/src/components/shell/shell-frame.tsx
aeronex-client-terminal/src/components/shell/utility-header.tsx
aeronex-client-terminal/src/components/theme-provider.tsx
aeronex-client-terminal/src/components/workspace/ai-fab.tsx
aeronex-client-terminal/src/components/workspace/chart-panel.tsx
aeronex-client-terminal/src/components/workspace/navigator-panel.tsx
aeronex-client-terminal/src/components/workspace/terminal-layout.tsx
aeronex-client-terminal/src/components/workspace/trade-ticket.tsx
aeronex-client-terminal/src/components/workspace/workspace-toolbar.tsx
aeronex-client-terminal/src/lib/ai-support.ts          (new)
aeronex-client-terminal/src/lib/api-types.ts
aeronex-client-terminal/src/lib/nav.ts
aeronex-client-terminal/src/lib/account-options.ts     (new)
```

Deleted (intentionally removed in this stage):
```
aeronex-client-terminal/src/components/shell/command-menu.tsx  (removed — legacy command palette)
```

### Unrelated Dirty Items Outside Client Terminal Scope
The following modified files are outside the Client Terminal freeze scope and must be tracked separately:

```
aeronex-api/prisma/seed.ts
aeronex-api/src/app/api/trades/[id]/close/route.ts
aeronex-api/src/app/api/trades/[id]/route.ts
aeronex-api/src/app/api/trades/route.ts
aeronex-broker-terminal/src/components/dialogs/close-trade-dialog.tsx
aeronex-broker-terminal/src/components/dialogs/order-ticket-dialog.tsx
aeronex-broker-terminal/src/lib/account-options.ts     (new)
```

### Proof Artifacts (untracked — should be committed or archived)
```
scripts/fresh-runtime-pass.mjs
scripts/fresh-runtime-pass-results.json
scripts/client-terminal-terminal-dark.png
scripts/client-terminal-terminal-light.png
scripts/client-terminal-final-validate.mjs
scripts/client-terminal-final-validation.json
scripts/live-ui-audit-terminal.png
scripts/browser-login-result.png
```

---

## 16. FINAL FREEZE VERDICT

```
ATH CLIENT TERMINAL — STAGE 1 — FROZEN
Runtime proof: 49/49 PASS
TypeScript: 0 errors
Frozen: 2026-04-21
Branch: feat/final-validation-cleanup
Commit: 638b8674321888da1d72230b2d81587848d0de6a

The Client Terminal chrome, layout, control ownership, AI support baseline,
and theme system are locked at this commit. Future work must not drift from
the approved state defined in this document. Changes to any locked section
require a new proof pass and explicit sign-off before merging.
```
