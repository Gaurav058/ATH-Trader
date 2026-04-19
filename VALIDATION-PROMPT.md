# AeroNex Platform — Full Validation & Real-User Testing Prompt

> **Use this prompt in VS Code with Claude (Copilot/Cline/Cursor) to perform a double-validation pass across all 4 AeroNex sub-projects.**

---

## CONTEXT

You are validating the **AeroNex multi-portal broker trading platform** — a Next.js 15 App Router monorepo with 4 sub-projects:

| Project | Port | Role |
|---|---|---|
| `aeronex-api` | 4103 | Shared backend (Prisma + PostgreSQL, NextAuth v5, REST API) |
| `aeronex-infraos` | 4102 | Provider admin portal (Layer 1 — manages tenants, feeds, billing) |
| `aeronex-broker-terminal` | 4100 | Broker staff portal (Layer 2 — manages clients, trades, risk, money) |
| `aeronex-client-terminal` | 4101 | End-client trading terminal (Layer 3 — trade, deposit, withdraw) |

**Auth**: NextAuth v5 beta, JWT strategy, 3-realm RBAC (INFRAOS / BROKER / CLIENT). Demo mode enabled (`NEXT_PUBLIC_DEMO_MODE=1`) bypasses auth via `X-Demo-Realm` header + synthetic `AuthCtx` in `aeronex-api/src/lib/rbac.ts`.

**Database**: PostgreSQL via Prisma ORM. Connection: `postgresql://postgres:postgres@localhost:5432/aeronex`

---

## PHASE 1 — ENVIRONMENT SETUP & BUILD VALIDATION

Run these steps sequentially. Fix any errors before proceeding.

```bash
# 1. Install dependencies (all 4 projects)
cd aeronex-api && npm install && cd ..
cd aeronex-infraos && npm install && cd ..
cd aeronex-broker-terminal && npm install && cd ..
cd aeronex-client-terminal && npm install && cd ..

# 2. Database setup (requires PostgreSQL running on localhost:5432)
cd aeronex-api
npx prisma generate
npx prisma db push
npx prisma db seed
cd ..

# 3. TypeScript compilation — ALL must pass with ZERO errors
cd aeronex-api && npx tsc --noEmit && echo "✅ API clean" && cd ..
cd aeronex-infraos && npx tsc --noEmit && echo "✅ InfraOS clean" && cd ..
cd aeronex-broker-terminal && npx tsc --noEmit && echo "✅ Broker clean" && cd ..
cd aeronex-client-terminal && npx tsc --noEmit && echo "✅ Client clean" && cd ..

# 4. Lint check
cd aeronex-api && npm run lint && cd ..
cd aeronex-infraos && npm run lint && cd ..
cd aeronex-broker-terminal && npm run lint && cd ..
cd aeronex-client-terminal && npm run lint && cd ..

# 5. Build all (production build)
cd aeronex-api && npm run build && cd ..
cd aeronex-infraos && npm run build && cd ..
cd aeronex-broker-terminal && npm run build && cd ..
cd aeronex-client-terminal && npm run build && cd ..
```

**If any step fails, fix the error before continuing. Common issues:**
- Null bytes in files → strip with: `python3 -c "open('file.tsx','rb').read().rstrip(b'\\x00')"`  
- Missing imports → check `@/lib/api-client`, `@/lib/use-api`, `@/types`
- Button variant errors → valid variants: `"default" | "ghost" | "danger" | "outline" | "brand"` (no "primary")
- Badge tone errors → valid tones: `"neutral" | "good" | "warn" | "bad" | "info" | "brand"`
- DataGrid generic → must be `T extends {}` not `T extends Record<string,unknown>`

---

## PHASE 2 — START ALL SERVERS & VERIFY CONNECTIVITY

```bash
# Terminal 1: API
cd aeronex-api && npm run dev

# Terminal 2: InfraOS
cd aeronex-infraos && npm run dev

# Terminal 3: Broker Terminal
cd aeronex-broker-terminal && npm run dev

# Terminal 4: Client Terminal
cd aeronex-client-terminal && npm run dev
```

**Verify all 4 servers respond:**
```bash
curl -s http://localhost:4103/api/health | head -c 200
curl -s http://localhost:4102 -o /dev/null -w "%{http_code}"
curl -s http://localhost:4100 -o /dev/null -w "%{http_code}"
curl -s http://localhost:4101 -o /dev/null -w "%{http_code}"
```

**Verify demo mode auth bypass:**
```bash
# Should return 200 with data (not 401)
curl -s -H "X-Demo-Realm: INFRAOS" http://localhost:4103/api/tenants | head -c 200
curl -s -H "X-Demo-Realm: BROKER" http://localhost:4103/api/accounts | head -c 200
curl -s -H "X-Demo-Realm: CLIENT" http://localhost:4103/api/trades | head -c 200
```

---

## PHASE 3 — INFRAOS PORTAL (localhost:4102) — FULL WALKTHROUGH

### Left Navigation Menu
Test every nav item loads without errors (no white screen, no console errors):

- [ ] **Dashboard** (`/`) — Summary cards show stats, service health widget, recent audit trail
- [ ] **Tenants → Registry** (`/tenants/registry`) — Tenant list loads, click a tenant → detail page loads
- [ ] **Tenants → Domain** (`/tenants/domain`) — Domain management per tenant
- [ ] **Tenants → Support** (`/tenants/support`) — Support tickets list
- [ ] **Trading → Feed Bridge** (`/trading/feed-bridge`) — Feed providers list, click one → detail
- [ ] **Trading → Symbols** (`/trading/symbols`) — Symbol master list, add symbol dialog
- [ ] **Trading → LP Bridge** (`/trading/lp`) — Liquidity providers, add LP dialog
- [ ] **Trading → Health** (`/trading/health`) — Service health + incidents
- [ ] **Trading → Copy** (`/trading/copy`) — Feature flag status display
- [ ] **Trading → PAMM** (`/trading/pamm`) — Feature flag status display
- [ ] **Operations → Billing** (`/operations/billing`) — Invoice list, create invoice
- [ ] **Operations → Notifications** (`/operations/notifications`) — Notice list, send notification
- [ ] **Operations → Quick Actions** (`/operations/quick-actions`) — Action panel
- [ ] **Operations → Release** (`/operations/release`) — Release pipeline
- [ ] **Operations → Risk Engine** (`/operations/risk-engine`) — Policy templates + rules
- [ ] **Config → Flags** (`/config/flags`) — Feature flag toggle matrix
- [ ] **Config → Templates** (`/config/templates`) — Template families
- [ ] **Config → Branding** (`/config/templates/branding`) — Logo upload, favicon, brand assets, save
- [ ] **Config → Automation** (`/config/automation`) — Automation rules
- [ ] **Config → System** (`/config/system`) — System tiers
- [ ] **Config → Dealing Policy** (`/config/dealing-policy`) — Per-tenant dealing policies
- [ ] **Security → Access** (`/security/access`) — User access list
- [ ] **Security → Audit** (`/security/audit`) — Full audit trail
- [ ] **Security → Cybersecurity** (`/security/cybersecurity`) — Security status
- [ ] **Security → Compliance** (`/security/compliance`) — Compliance templates
- [ ] **Security → SSL** (`/security/ssl`) — Certificate calendar
- [ ] **Security → My Account** (`/security/my-account`) — Profile, 2FA, sessions
- [ ] **Alerts** (`/alerts`) — Live incidents via SSE + tenant filter
- [ ] **Activity** (`/activity`) — Activity feed with polling
- [ ] **Help** pages — Constitution, Contact, Docs, Release Notes (static content)

### Toolbar / Command Menu
- [ ] Open command palette (Ctrl+K or toolbar search) — search works, results clickable
- [ ] File menu options (if implemented)
- [ ] Toolbar actions respond

### CRUD Operations (Test in browser + verify via API)
- [ ] **Create Tenant**: Go to Registry → Add Tenant → Fill form → Submit → Verify via `curl -H "X-Demo-Realm: INFRAOS" http://localhost:4103/api/tenants`
- [ ] **Edit Tenant**: Click tenant → Modify fields → Save → Verify changes persisted
- [ ] **Create Invoice**: Billing → New Invoice → Submit → Verify via API
- [ ] **Toggle Feature Flag**: Flags → Toggle a flag for a tenant → Verify persisted
- [ ] **Add Feed Provider binding**: Tenant detail → Add feed binding → Verify
- [ ] **Send Notification**: Notifications → Compose → Send → Verify via API
- [ ] **Branding Save**: Branding → Upload logo → Update colors → Save → Verify POST fires

---

## PHASE 4 — BROKER TERMINAL (localhost:4100) — FULL WALKTHROUGH

### Left Navigation Menu
- [ ] **Dashboard** (`/`) — Summary cards, recent trades, LP status, activity feed
- [ ] **Clients** (`/clients`) — Client list with filters, click → client detail + KYC
- [ ] **Accounts** (`/accounts`) — Account list, click → account detail
- [ ] **Account Groups** (`/account-groups`) — Group CRUD
- [ ] **Trades → Open** (`/trades/open`) — Open trades list with filters
- [ ] **Trades → History** (`/trades/history`) — Closed trades
- [ ] **Trades → Orders** (`/trades/orders`) — Pending orders
- [ ] **Trades → Actions** (`/trades/actions`) — AI intent parser + trade execution
- [ ] **Trades → Copy** (`/trades/copy`) — Copy trading (feature-flag gated)
- [ ] **Trades → PAMM** (`/trades/pamm`) — PAMM/MAM (feature-flag gated)
- [ ] **Risk → Exposure** (`/risk/exposure`) — Real-time exposure from open trades
- [ ] **Risk → Margin** (`/risk/margin`) — Margin alerts from accounts
- [ ] **Risk → LP Bridge** (`/risk/lp-bridge`) — LP status
- [ ] **Risk → Symbols** (`/risk/symbols`) — Symbol quotes (SSE streaming)
- [ ] **Risk → Policy** (`/risk/policy`) — Risk policy management
- [ ] **Risk → Alerts** (`/risk/alerts`) — Risk alerts
- [ ] **Risk → Anomalies** (`/risk/anomalies`) — Anomaly detection
- [ ] **Risk → AI Risk** (`/risk/ai-risk`) — AI anomaly analysis
- [ ] **Risk → Log** (`/risk/log`) — Dealer/admin action log
- [ ] **Money → Deposits** (`/money/deposits`) — Approval queue
- [ ] **Money → Withdrawals** (`/money/withdrawals`) — Approval queue
- [ ] **Money → Transfers** (`/money/transfers`) — Approval queue
- [ ] **Money → Credits** (`/money/credits`) — Credit adjustments
- [ ] **Support** (`/support`) — Support tickets
- [ ] **Activity** (`/activity`) — Activity feed with polling
- [ ] **Alerts** (`/alerts`) — Audit-based alerts
- [ ] **Governance → Audit** (`/governance/audit`) — Audit trail
- [ ] **Governance → Compliance** (`/governance/compliance`) — Compliance flags
- [ ] **Governance → Users** (`/governance/users`) — User management
- [ ] **Governance → Roles** (`/governance/roles`) — Role matrix + real user counts
- [ ] **Governance → Features** (`/governance/features`) — Feature flags
- [ ] **Governance → Invoices** (`/governance/invoices`) — Invoice management
- [ ] **Governance → Notices** (`/governance/notices`) — Notice management
- [ ] **Governance → Security** (`/governance/my-security`) — 2FA, sessions
- [ ] **Governance → Settings** (`/governance/settings`) — Client-side preferences
- [ ] **AI Console** (`/ai-console`) — AI intent parsing

### Trade Operations (Critical Path)
- [ ] **Open a Trade**: Trades → Actions → type "buy 1 lot EURUSD" → Parse → Confirm → Execute → Verify trade appears in Open Trades
- [ ] **Close a Trade**: Open Trades → Click trade → Close button → Confirm → Verify trade moves to History
- [ ] **Bulk Close**: Select multiple trades → Bulk close action
- [ ] **Approve Deposit**: Money → Deposits → Click pending deposit → Approve → Verify status change
- [ ] **Approve Withdrawal**: Money → Withdrawals → Click pending → Approve
- [ ] **Credit Adjustment**: Money → Credits → New credit → Submit

### API Verification
```bash
# Create a trade via API
curl -X POST -H "Content-Type: application/json" -H "X-Demo-Realm: BROKER" \
  http://localhost:4103/api/trades \
  -d '{"symbol":"EURUSD","side":"BUY","lots":1.0,"accountId":"<account-id>"}'

# Close a trade via API
curl -X POST -H "X-Demo-Realm: BROKER" \
  http://localhost:4103/api/trades/<trade-id>/close

# Get open trades
curl -H "X-Demo-Realm: BROKER" http://localhost:4103/api/trades?status=OPEN
```

---

## PHASE 5 — CLIENT TERMINAL (localhost:4101) — FULL WALKTHROUGH

### Left Navigation Menu
- [ ] **Workspace** (`/`) — Chart panel + market watch + bottom tabs
- [ ] **Market** (`/market`) — Watchlist with live quotes (SSE), add/remove symbols
- [ ] **Market → Symbol Detail** (`/market/[symbol]`) — Click any symbol → detail page
- [ ] **Positions** (`/positions`) — Open positions with floating P/L
- [ ] **Orders** (`/orders`) — Pending orders
- [ ] **History** (`/history`) — Closed trade history
- [ ] **Transactions** (`/transactions`) — Transaction history
- [ ] **Accounts** (`/accounts`) — Account overview
- [ ] **Accounts → Performance** (`/accounts/performance`) — Equity curves, stats
- [ ] **Accounts → Leverage** (`/accounts/leverage`) — Leverage settings
- [ ] **Accounts → Notices** (`/accounts/notices`) — Account notices
- [ ] **Funds → Deposit** (`/funds/deposit`) — Deposit form → Submit
- [ ] **Funds → Withdraw** (`/funds/withdraw`) — Withdrawal form → Submit
- [ ] **Funds → Transfer** (`/funds/transfer`) — Internal transfer → Submit
- [ ] **Funds → History** (`/funds/history`) — Transaction history
- [ ] **Copy** (`/copy`) — Copy trading (feature-flag gated)
- [ ] **PAMM** (`/pamm`) — PAMM/MAM (feature-flag gated)
- [ ] **AI Help** (`/ai-help`) — AI chat interface
- [ ] **Support → Tickets** (`/support/tickets`) — Support tickets
- [ ] **Support → Messages** (`/support/messages`) — Notices/messages
- [ ] **Support → Help** (`/support/help`) — Static FAQ
- [ ] **Settings → Profile** (`/settings/profile`) — User profile from /api/me
- [ ] **Settings → Security** (`/settings/security`) — 2FA, sessions, login events
- [ ] **Settings → KYC** (`/settings/kyc`) — KYC document upload
- [ ] **Settings → Notifications** (`/settings/notifications`) — Notification prefs
- [ ] **Settings → Preferences** (`/settings/preferences`) — Trading prefs (hedging/netting toggle)
- [ ] **Settings → API Keys** (`/settings/api-keys`) — Feature-gated API key management

### Trading Operations (Critical Path)
- [ ] **Place a Buy Order**: From Market Watch or workspace → Click Buy → Fill dialog → Submit → Verify in Positions
- [ ] **Place a Sell Order**: Same flow for sell side
- [ ] **One-Click Trading**: Enable one-click mode (toolbar badge or preferences) → Buy/Sell buttons execute immediately without dialog
- [ ] **Close Position**: Positions → Click position → Close → Confirm → Verify in History
- [ ] **Hedging Mode**: Settings → Preferences → Set Position Mode to "Hedging" → Open opposing position on same symbol → Both should exist simultaneously
- [ ] **Netting Mode**: Settings → Preferences → Set Position Mode to "Netting" → Positions tab should aggregate by symbol
- [ ] **Swap Display**: Positions tab → Verify Swap and Commission columns visible
- [ ] **Floating P/L**: Positions → Verify P/L updates (polling or SSE)

### Fund Operations
- [ ] **Deposit**: Funds → Deposit → Select account → Enter amount → Submit → Check transaction history
- [ ] **Withdraw**: Funds → Withdraw → Select account → Enter amount → Submit
- [ ] **Transfer**: Funds → Transfer → From/To accounts → Amount → Submit

### API Verification
```bash
# Get client's positions
curl -H "X-Demo-Realm: CLIENT" http://localhost:4103/api/trades?status=OPEN

# Place a trade
curl -X POST -H "Content-Type: application/json" -H "X-Demo-Realm: CLIENT" \
  http://localhost:4103/api/trades \
  -d '{"symbol":"EURUSD","side":"BUY","lots":0.1}'

# Get floating P/L
curl -H "X-Demo-Realm: CLIENT" http://localhost:4103/api/trades/floating-pnl

# Get quotes
curl -H "X-Demo-Realm: CLIENT" http://localhost:4103/api/quotes

# Submit deposit
curl -X POST -H "Content-Type: application/json" -H "X-Demo-Realm: CLIENT" \
  http://localhost:4103/api/money/deposits \
  -d '{"accountId":"<id>","amount":1000,"method":"CARD"}'
```

---

## PHASE 6 — CROSS-PORTAL VALIDATION

These tests verify data flows correctly across all 3 portals:

- [ ] **Trade Lifecycle**: Open trade in Client Terminal → See it in Broker Terminal Open Trades → Close it from Broker → See it in Client History
- [ ] **Deposit Lifecycle**: Submit deposit in Client Terminal → See pending in Broker Money → Approve in Broker → See confirmed in Client transaction history
- [ ] **Withdrawal Lifecycle**: Submit withdrawal in Client → Approve in Broker → Verify
- [ ] **Feature Flag Flow**: Toggle flag in InfraOS → Check it reflects in Broker/Client portals
- [ ] **Tenant Data Flow**: Create tenant in InfraOS → See it available in Broker context
- [ ] **Audit Trail**: Perform actions → Check audit trail in InfraOS Activity + Broker Activity

---

## PHASE 7 — ERROR HANDLING & EDGE CASES

- [ ] **API Down Gracefully**: Stop the API server → All 3 portals should show mock/fallback data, not crash
- [ ] **Empty States**: New database with no data → Verify empty state messages (not errors)
- [ ] **Form Validation**: Submit empty forms → Proper validation messages
- [ ] **Network Errors**: Open browser DevTools → Check no 500 errors, no CORS errors, no unhandled rejections
- [ ] **Console Clean**: Browser console should have zero errors (warnings acceptable)
- [ ] **Responsive**: Resize browser → Verify layout doesn't break at common breakpoints

---

## PHASE 8 — FIX CHECKLIST

For every issue found, document:

```
Issue #: [number]
Portal: [InfraOS / Broker / Client / API]
Page: [route path]
Severity: [Critical / High / Medium / Low]
Description: [what's broken]
Steps to reproduce: [1, 2, 3]
Expected: [what should happen]
Actual: [what happens instead]
Fix: [file path + what to change]
```

After all fixes, re-run Phase 1 (tsc + build) to confirm zero regressions.

---

## QUICK REFERENCE

**API Client Pattern** (all 3 frontends):
```typescript
import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";

// Hook for GET with auto-refresh
const { data, error } = useApi<MyType[]>("/api/endpoint");
const items = data ?? mockItems; // fallback

// Direct calls for mutations
await apiPost("/api/endpoint", { field: "value" });
await apiPatch(`/api/endpoint/${id}`, { field: "newValue" });
await apiDelete(`/api/endpoint/${id}`);
```

**Demo Headers** (auto-injected by api-client.ts when DEMO_MODE=1):
- InfraOS: `X-Demo-Realm: INFRAOS`
- Broker: `X-Demo-Realm: BROKER`
- Client: `X-Demo-Realm: CLIENT`

**UI Component Variants**:
- Button: `"default" | "ghost" | "danger" | "outline" | "brand"`
- Badge tone: `"neutral" | "good" | "warn" | "bad" | "info" | "brand"`

**Prisma Commands**:
```bash
npx prisma generate    # Generate client
npx prisma db push     # Push schema to DB
npx prisma db seed     # Seed demo data
npx prisma studio      # Visual DB browser (port 5555)
```
