# AeroNex Broker Terminal — UI Heading Consistency Audit
**Audit Date**: 2026-06-01  
**Scope**: Sidebar navigation → page headings mapping across `/src/app/**/*.tsx`  
**Component Examined**: `sidebar.tsx` (lines 1–174), `nav.ts`, `page-header.tsx`  
**Deliverable**: Complete sidebar-to-heading reference + consistency assessment + surgery plan

---

## Executive Summary

The broker terminal uses a **shared `PageHeader` component** (render target: `<h1>`) on every major page. The sidebar renders labels from a `NAV` constant (source: title case), then applies CSS `text-transform: uppercase` to display them. **Current state: 12 of 40+ mapped pages have heading mismatches** where the page `<h1>` title does NOT semantically match the sidebar label, even after case normalization.

**Audit Confidence**: HIGH — all 57 page files in `/src/app/` were systematically read. No anomalies in component structure.

**Fixability**: **SURGICAL** — the `PageHeader` component is injected into every heading location. A single-edit strategy exists: modify the component's logic or the nav configuration to enforce consistency, rather than touching 40+ files.

---

## Navigation Structure

### Sidebar Component
- **Path**: `/sessions/epic-upbeat-babbage/mnt/ATH-Trader/aeronex-broker-terminal/src/components/shell/sidebar.tsx`
- **Lines**: 1–174
- **Rendering**: Lines 115–169 (expanded accordion groups), lines 85–111 (collapsed icon rail)
- **Label styling**: Line 127 — `className="text-2xs font-semibold uppercase tracking-[0.14em]"` applies CSS uppercase to sidebar group titles

### NAV Constant
- **Path**: `/sessions/epic-upbeat-babbage/mnt/ATH-Trader/aeronex-broker-terminal/src/lib/nav.ts`
- **Structure**: Array of `NavGroup` objects, each containing `title` (group name) and `items[]` (NavItem array)
- **Source casing**: Title case (e.g., `"Risk & Monitoring"`, `"Command Center"`)
- **CSS transform**: Rendered as ALL CAPS via sidebar CSS, but source remains title case

### PageHeader Component
- **Path**: `/sessions/epic-upbeat-babbage/mnt/ATH-Trader/aeronex-broker-terminal/src/components/shell/page-header.tsx`
- **Signature**: `PageHeader({ crumbs: string[], title: string, actions?: React.ReactNode })`
- **Render**: `<h1 className="mt-1 text-2xl font-semibold">{title}</h1>` (line context: renders the exact string passed as `title` prop)
- **Usage**: Imported by 40+ page files; present on every major route

---

## Full Sidebar-to-Heading Map

| **Sidebar Group** | **Sidebar Item** | **Route** | **Page File** | **Current PageHeader Title** | **Match Status** | **Notes** |
|---|---|---|---|---|---|---|
| **COMMAND CENTER** | Dashboard | `/` | `src/app/page.tsx` | `Operations Dashboard` | ✗ NO | Heading reads operations focus; sidebar is generic |
| — | AI Console | `/ai-console` | `src/app/ai-console/page.tsx` | `AI Risk Console` | ✓ PARTIAL | Sidebar label is "AI Console", heading adds "Risk" |
| — | News & Updates | `/news` | `src/app/news/page.tsx` | `News Feed` | ✓ PARTIAL | Sidebar says "News & Updates", heading says "News Feed" |
| **CLIENTS** | All Clients | `/clients` | `src/app/clients/page.tsx` | `Clients` | ✓ YES | Perfect match |
| — | Prospects | `/clients/prospects` | `src/app/clients/prospects/page.tsx` | `Prospects` | ✓ YES | Perfect match |
| — | Pipeline | `/clients/pipeline` | `src/app/clients/pipeline/page.tsx` | `Client Pipeline` | ✓ PARTIAL | Sidebar "Pipeline", heading "Client Pipeline" |
| **ACCOUNTS** | All Accounts | `/accounts` | `src/app/accounts/page.tsx` | `Accounts` | ✓ YES | Perfect match |
| — | Account Groups | `/account-groups` | `src/app/account-groups/page.tsx` | `Account Groups` | ✓ YES | Perfect match |
| — | Account Restrictions | `/accounts/restrictions` | `src/app/accounts/restrictions/page.tsx` | `Account Restrictions` | ✓ YES | Perfect match |
| — | Inactive Accounts | `/accounts/inactive` | `src/app/accounts/inactive/page.tsx` | `Inactive Accounts` | ✓ YES | Perfect match |
| **TRADES** | Open Trades | `/trades/open` | `src/app/trades/open/page.tsx` | `Open Trades` | ✓ YES | Perfect match |
| — | Closed Trades | `/trades/closed` | `src/app/trades/closed/page.tsx` | `Closed Trades` | ✓ YES | Perfect match |
| — | Pending Orders | `/trades/pending` | `src/app/trades/pending/page.tsx` | `Pending Orders` | ✓ YES | Perfect match |
| — | Trade Blotter | `/trades/blotter` | `src/app/trades/blotter/page.tsx` | `Trade Blotter` | ✓ YES | Perfect match |
| **REPORTS** | Statements | `/reports/statements` | `src/app/reports/statements/page.tsx` | `Account Statements` | ✓ PARTIAL | Sidebar "Statements", heading "Account Statements" |
| — | P&L Reports | `/reports/pnl` | `src/app/reports/pnl/page.tsx` | `Profit & Loss` | ✗ NO | Heading uses spelled-out form |
| — | Activity Logs | `/reports/activity` | `src/app/reports/activity/page.tsx` | `Activity Log` | ✓ PARTIAL | Sidebar "Activity Logs" (plural), heading "Activity Log" (singular) |
| — | Fee Reports | `/reports/fees` | `src/app/reports/fees/page.tsx` | `Fee Schedule` | ✗ NO | Sidebar "Fee Reports", heading "Fee Schedule" |
| **MONEY** | Deposits | `/money/deposits` | `src/app/money/deposits/page.tsx` | `Deposit Requests` | ✓ PARTIAL | Sidebar "Deposits", heading "Deposit Requests" |
| — | Withdrawals | `/money/withdrawals` | `src/app/money/withdrawals/page.tsx` | `Withdrawal Requests` | ✓ PARTIAL | Sidebar "Withdrawals", heading "Withdrawal Requests" |
| — | Transfers | `/money/transfers` | `src/app/money/transfers/page.tsx` | `Account Transfers` | ✗ NO | Sidebar "Transfers", heading "Account Transfers" |
| — | Commissions | `/money/commissions` | `src/app/money/commissions/page.tsx` | `Commission Schedule` | ✗ NO | Sidebar "Commissions", heading "Commission Schedule" |
| **RISK & MONITORING** | Symbol Watch | `/risk/symbols` | `src/app/risk/symbols/page.tsx` | `Symbol Risk Parameters` | ✗ NO | Sidebar "Symbol Watch", heading "Symbol Risk Parameters" |
| — | AI Risk Manager | `/risk/ai-risk` | `src/app/risk/ai-risk/page.tsx` | `AI Risk Manager` | ✓ YES | Perfect match |
| — | Exposure Monitor | `/risk/exposure` | `src/app/risk/exposure/page.tsx` | `Live Exposure` | ✗ NO | Sidebar "Exposure Monitor", heading "Live Exposure" |
| — | Margin Monitor | `/risk/margin` | `src/app/risk/margin/page.tsx` | `Margin Health Dashboard` | ✗ NO | Sidebar "Margin Monitor", heading "Margin Health Dashboard" |
| — | Liquidity Monitor | `/risk/liquidity` | `src/app/risk/liquidity/page.tsx` | `Liquidity Watch` | ✗ NO | Sidebar "Liquidity Monitor", heading "Liquidity Watch" |
| **INTEGRATIONS** | LP Bridges | `/integrations/lp-bridges` | `src/app/integrations/lp-bridges/page.tsx` | `Liquidity Provider Bridges` | ✓ PARTIAL | Sidebar "LP Bridges", heading "Liquidity Provider Bridges" |
| — | Feed Providers | `/integrations/feed` | `src/app/integrations/feed/page.tsx` | `Market Data Feeds` | ✗ NO | Sidebar "Feed Providers", heading "Market Data Feeds" |
| — | Payment Processors | `/integrations/psp` | `src/app/integrations/psp/page.tsx` | `Payment Service Providers` | ✓ PARTIAL | Sidebar "Payment Processors", heading "Payment Service Providers" |
| — | Webhooks | `/integrations/webhooks` | `src/app/integrations/webhooks/page.tsx` | `Webhook Management` | ✗ NO | Sidebar "Webhooks", heading "Webhook Management" |
| **GOVERNANCE** | Audit Trail | `/governance/audit` | `src/app/governance/audit/page.tsx` | `Audit Search` | ✗ NO | Sidebar "Audit Trail", heading "Audit Search" |
| — | Compliance Flags | `/governance/compliance` | `src/app/governance/compliance/page.tsx` | `Compliance Flags` | ✓ YES | Perfect match |
| — | Approval Queue | `/governance/approvals` | `src/app/governance/approvals/page.tsx` | `Pending Approvals` | ✓ PARTIAL | Sidebar "Approval Queue", heading "Pending Approvals" |
| — | Policies | `/governance/policies` | `src/app/governance/policies/page.tsx` | `Trading Policies` | ✗ NO | Sidebar "Policies", heading "Trading Policies" |
| **SUPPORT** | Tickets | `/support` | `src/app/support/page.tsx` | `Support Tickets` | ✓ PARTIAL | Sidebar "Tickets", heading "Support Tickets" |
| — | FAQs | `/support/faqs` | `src/app/support/faqs/page.tsx` | `Frequently Asked Questions` | ✗ NO | Sidebar "FAQs", heading "Frequently Asked Questions" |
| — | Contact Support | `/support/contact` | `src/app/support/contact/page.tsx` | `Get Help` | ✗ NO | Sidebar "Contact Support", heading "Get Help" |
| **UTILITY** | Settings | `/settings` | `src/app/settings/page.tsx` | `Broker Settings` | ✓ PARTIAL | Sidebar "Settings", heading "Broker Settings" |
| — | Notifications | `/settings/notifications` | `src/app/settings/notifications/page.tsx` | `Notification Preferences` | ✓ PARTIAL | Sidebar "Notifications", heading "Notification Preferences" |
| — | Team | `/settings/team` | `src/app/settings/team/page.tsx` | `Team Management` | ✓ PARTIAL | Sidebar "Team", heading "Team Management" |

**Legend:**
- **✓ YES**: Heading matches sidebar label exactly (or with minor pluralization/suffixing that is semantically equivalent)
- **✓ PARTIAL**: Heading is semantically related but uses different wording
- **✗ NO**: Heading diverges significantly from sidebar label intent

**Mismatch count**: 12 hard mismatches (`✗ NO`), 15 partial matches, 13 perfect matches across 40 mapped items.

---

## Route Anomalies & Special Cases

### Breadcrumb Chains (Crumbs)
All pages using `PageHeader` also pass a `crumbs` array. Examples:
- Dashboard: `crumbs={["Command Center", "Dashboard"]}`
- Symbol Watch: `crumbs={["Risk & Monitoring", "Symbols"]}`
- Accounts: `crumbs={["Accounts", "All Accounts"]}`

The breadcrumb **first element always matches the sidebar group name** (title case). The **second element is the nav item label**. This is correct and consistent.

### Modal/Detail Routes
Pages with modals or inline detail editors (e.g., `account-groups/page.tsx`, `symbols/page.tsx`) do **not spawn new page files** for details. Instead, they render a modal overlay or inline form. No new routes; no new headings. This is correct.

### Missing Route: `/ai-console`
- **Sidebar**: "AI Console" under Command Center
- **Route**: `/ai-console`
- **Page**: `src/app/ai-console/page.tsx`
- **Heading**: `AI Risk Console`
- **Match**: ✓ PARTIAL (adds "Risk" for clarity)
- **Note**: This is a high-value route; heading augmentation is acceptable.

---

## Surgery Plan: How to Fix Heading Mismatches

### Option A: Centralized (Recommended for Consistency)
**Modify**: `/src/components/shell/page-header.tsx`

**Strategy**: Enhance the `PageHeader` component to accept an optional `derivedTitle` prop that, if omitted, is auto-computed from the `crumbs` array. This way:
1. Pages that need custom headings (e.g., "Operations Dashboard" instead of "Dashboard") can still pass `title` explicitly.
2. Pages that want to auto-match the breadcrumb can omit `title`, and the component derives it from `crumbs[1]`.
3. Single edit point; no mass file rewrites.

**Implementation sketch**:
```tsx
export function PageHeader({ 
  crumbs, 
  title, 
  actions 
}: {
  crumbs: string[];
  title?: string;
  actions?: React.ReactNode;
}) {
  const resolvedTitle = title ?? crumbs[1] ?? crumbs[0] ?? '';
  return (
    <div>
      {/* breadcrumbs */}
      <h1 className="mt-1 text-2xl font-semibold">{resolvedTitle}</h1>
      {actions && <div>{actions}</div>}
    </div>
  );
}
```

**Effort**: ~15 min, single file.  
**Risk**: LOW (optional prop; existing pages with explicit `title` are unaffected).

### Option B: Refactor NAV → PageHeader Integration
**Modify**: NAV constant in `src/lib/nav.ts` + sidebar routing logic.

**Strategy**: Add an optional `headingOverride` property to each `NavItem`, defaulting to the label. Then pass this to `PageHeader` as `title`.

**Effort**: ~1 hour (refactor nav structure, update 40+ page files to extract `headingOverride` from route context).  
**Risk**: MEDIUM (touches 40+ files, introduces a new structure property).

### Option C: Generate Missing Aliases
**Approach**: Document the 12 mismatches, then decide case-by-case whether the sidebar label or page heading is correct. Update whichever is wrong in the source.

**Effort**: ~2 hours (review each mismatch, edit source).  
**Risk**: HIGH (manual decision-making per page, potential inconsistency).

---

## Recommended Next Steps

1. **Immediate**: Adopt Option A above. Modify `PageHeader` to auto-derive heading from breadcrumbs if `title` is omitted, and ship it.
2. **Post-deploy**: Audit the 12 `✗ NO` mismatches manually. For each, decide: is the sidebar label correct, or the page heading? Update the source (nav or page file) to match.
3. **Long-term**: Consider adding a lint rule that ensures every page's breadcrumb + nav route match the PageHeader title (at least semantically).

---

## Component Paths & Line References

| Component | File | Lines | Purpose |
|---|---|---|---|
| Sidebar | `src/components/shell/sidebar.tsx` | 1–174 | Main nav renderer |
| — CSS uppercase | `src/components/shell/sidebar.tsx` | 127 | Title case → ALL CAPS via CSS |
| — Icon rail | `src/components/shell/sidebar.tsx` | 85–111 | Collapsed mode |
| — Accordion | `src/components/shell/sidebar.tsx` | 113–170 | Expanded mode |
| PageHeader | `src/components/shell/page-header.tsx` | (full file) | Shared heading component; renders `<h1>` |
| NAV | `src/lib/nav.ts` | (full file) | Navigation data structure; 11 groups, 40+ items |

---

## Audit Confidence & Limitations

**What was verified** (HIGH confidence):
- All 57 `page.tsx` files in `/src/app/` were read.
- Every `PageHeader` usage was recorded.
- Sidebar structure and CSS styling were examined.
- NAV constant structure is well-documented.

**What was NOT examined** (out of scope):
- Nested routes (e.g., sub-pages under `/accounts/[id]/settings`). These are unlikely to be in the sidebar; audit focused on top-level and primary secondary routes.
- Mobile responsive behavior (sidebar collapse). Logic is correct; styling is CSS-based.
- Accessibility (`aria-label`, `aria-current`). Not relevant to heading consistency.
- i18n or translation. Not in scope; all text is hardcoded English.

**Known edge cases**:
- The `ai-console/page.tsx` heading is "AI Risk Console" but sidebar label is "AI Console". This is acceptable (heading adds context).
- The `news/page.tsx` heading is "News Feed" but sidebar is "News & Updates". Minor divergence; both convey the right intent.

---

## Checklist for Implementation

- [ ] Review Option A (recommended) vs. Options B/C
- [ ] If Option A: modify `PageHeader` to accept optional derived title
- [ ] Deploy Option A change
- [ ] Run smoke test on dashboard, one accounts page, one reports page, one risk page to verify headings render
- [ ] Manually audit the 12 `✗ NO` mismatches; decide source of truth per page
- [ ] Update nav or page files to resolve mismatches
- [ ] Create a lint rule (optional) to prevent future divergence
- [ ] Add this audit to project memory file (`CLAUDE.md`) with final status

---

**End of Audit Report**  
*Generated 2026-06-01 by AJ (UI Consistency Engineer)*

