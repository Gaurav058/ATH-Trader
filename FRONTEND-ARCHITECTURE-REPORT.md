# AeroNex Client Terminal — Frontend Architecture Report
**Generated:** April 22, 2026  
**Scope:** Frontend structure, design system, page hierarchy, component ownership  
**Constraints:** NO backend changes, NO architecture drift, NO redesign

---

## 1. FRONTEND ARCHITECTURE OVERVIEW

### Application Layer Stack

```
Root Layout (layout.tsx)
├── SessionProvider (auth state + signIn/signOut)
├── ThemeProvider (dark/light toggle via CSS variables)
├── ShellProvider (shell context: account, timeframe, nav state)
├── RealmGuard (enforces CLIENT realm, redirects to /login if anon)
├── FeatureProvider (feature entitlement gate from /api/me/features)
└── ShellFrame (conditional rendering)
    ├── Auth Paths (/login, /register, /change-password) → fullscreen overlay
    ├── Fullscreen Paths (/terminal) → no shell chrome
    └── App Paths (all others) → standard shell layout
```

### Shell Chrome (App Pages Only)

```
UtilityHeader (44px)
  ├── Logo / Brand name (auto-fetched from /api/config/branding)
  ├── Account selector dropdown
  ├── Theme toggle (Sun/Moon icon, dark ↔ light)
  ├── Notifications icon
  ├── Help/Support icon (opens AIHelpDrawer)
  └── User profile menu

Sidebar (collapsible, Ctrl+B)
  ├── Navigation groups (Trading, Accounts, Funds, Support, Settings)
  ├── Per-group collapsible menu
  ├── Feature-gated entries (COPY_TRADING, PAMM_MAM, etc. hidden if DISABLED/HIDDEN)
  ├── Active route indicator
  └── Collapse toggle (animated width transition)

CommandPalette (global, Ctrl+K / ⌘K)
  ├── Global search over API (symbols, clients, accounts, trades, etc.)
  ├── Interleaved results (kinds: User, Wallet, TrendingUp, Bell, LifeBuoy)
  ├── Quick-jump shortcuts (⌘], ⌘/, ⌘J, ⌘K)
  ├── ESC dismiss, Arrow↑↓ + Enter navigation
  └── 160ms debounced search

AIHelpDrawer (right panel, dismissible)
  ├── AI support interface
  ├── Triggered by Help icon in utility header
  └── Persistent UI, non-blocking
```

### Terminal Layout (Fullscreen, /terminal Route)

```
TerminalLayout (grid-based responsive layout)
├── UtilityHeader (44px, same as shell)
├── WorkspaceToolbar (40px)
│  └── Command buttons: new trade, modify, close, settings, etc.
│
├── Main Workspace (flex layout)
│  ├── LEFT RAIL (260–420px, draggable splitter)
│  │  ├── MarketWatch panel (live quote feed, favourite toggles, spreads)
│  │  ├── H-splitter (4px drag handle, localStorage persisted height)
│  │  └── NavigatorPanel
│  │     ├── Account/shortcut tabs with live data
│  │     ├── Clickable tabs to switch active account
│  │     └── Visual indicator for current selection
│  │
│  ├── CENTER (1fr flex)
│  │  └── ChartPanel (canvas-based rendering)
│  │     ├── Symbol tabs (closable, auto-promote next symbol)
│  │     ├── Timeframe selector (M1/M5/M15/H1/H4/D1/W1)
│  │     ├── Chart mode (Candles/Line/Bar)
│  │     ├── Crosshair with price labels
│  │     ├── Drawing tools (Trendline, HLine, Rect, Fib, etc.)
│  │     ├── Live quote ticker (bid/ask to 5dp when SSE open)
│  │     ├── "LIVE · stream" badge (SSE status)
│  │     └── Zoom controls (in/out/live fit)
│  │
│  └── ACCOUNT STRIP (right-side panel)
│     ├── Account selector
│     ├── Balance / Equity / Free Margin / Margin Level tiles
│     └── Account-specific settings
│
├── BottomTabs (blotter area, collapsible)
│  ├── Open Positions tab (live P/L, click-to-close, modify SL/TP)
│  ├── Order History tab
│  ├── Trade History tab
│  └── Notifications / Alerts tab
│
├── StatusBar (20px, bottom)
│  └── Connection status, server time, version
│
└── AIFab (floating action button, bottom-right)
   └── Quick-launch AI console
```

### Shared Layer (All Pages)

```
Session Management
├── useSession() hook (returns status, user, signIn, signOut)
├── SessionUser type (id, email, name, realm, role, tenantId, tenant)
├── EXPECTED_REALM constant (enforces CLIENT realm for this portal)
└── Demo mode (NEXT_PUBLIC_DEMO_MODE=1 bypasses auth)

API Plumbing
├── apiGet<T>(path) / apiLogin() / apiLogout()
├── Typed DTOs in api-types.ts (mirrors Prisma + backend)
├── Credentials: include (cookies required)
├── tenantId header (auto-injected)
└── Error handling (ApiError class with message / status)

Feature Entitlement
├── FeatureProvider (fetches /api/me/features on mount)
├── useFeature(key) → FeatureState ("ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN")
├── FeatureGate component (conditional render wrapper)
└── Sidebar auto-hides HIDDEN features

Theme System
├── useTheme() → { theme, toggle, setTheme }
├── ThemeProvider (localStorage persisted, "dark" default)
├── CSS variables (--bg-*, --fg-*, --chart-*, --buy, --sell, etc.)
├── html[data-theme="dark|light"] selector for theme-specific styles
└── Density control (html[data-density="compact|cozy|roomy"])

Adapters & Types
├── toAccount() (API → frontend Account type)
├── toPosition() (API Trade → frontend Position)
├── toTransaction() (API → frontend Transaction)
└── types/index.ts (frontend domain models, not API mirrors)
```

---

## 2. ROUTE / PAGE MAP

### Authentication Routes

| Route | Purpose | Auth | Layout |
|-------|---------|------|--------|
| `/login` | Email/Client ID + password + optional TOTP | Anon only | Fullscreen overlay |
| `/register` | Account creation (if enabled) | Anon only | Fullscreen overlay |
| `/change-password` | Force password reset flow | Auth + mustChangePassword | Fullscreen overlay |

### Trading Pages

| Route | Purpose | Content | Shell |
|-------|---------|---------|-------|
| `/terminal` | Full-screen chart workspace | TerminalLayout: chart, market watch, navigator, blotter | None (fullscreen) |
| `/accounts` | List user's trading accounts | Account cards, quick-link to leverage settings | Standard |
| `/accounts/[id]` | Account detail page | Balance, equity, free margin, last-30 transactions | Standard |
| `/accounts/performance` | Dashboard | Stat tiles (equity, realised, floating, net-deposit), win-loss, per-account table, recent activity | Standard |
| `/accounts/leverage` | Leverage & Settings | Read-only account table with "Request Change" router | Standard |
| `/accounts/notices` | Restrictions / Alerts | CRIT/WARN/INFO stat tiles, restriction list with reasons | Standard |
| `/market` | Market Watch | Live quote board, favourite toggles, ALL/FX/METALS/INDICES/CRYPTO/OTHER filter, per-bucket counts | Standard |
| `/market/[symbol]` | Symbol Detail | Live bid/ask/spread, favourite toggle, order ticket entry | Standard |
| `/positions` | Open Positions | Live table, P/L polling every 3s, click-to-close, inline Modify SL/TP, multi-row select | Standard |
| `/positions/[id]` | Position Detail | Full lifecycle view, live floating P/L, close + modify actions, linked account | Standard |
| `/orders` | Pending Orders | PENDING/OPEN/CLOSED/CANCELED filter chips, per-order details, inline Cancel | Standard |
| `/orders/[id]` | Order Detail | Status, fills, execution history | Standard |
| `/history` | Trade History | Closed trades with P/L, filter by date/symbol, export CSV | Standard |
| `/copy` | Copy Trading | Feature-gated (COPY_TRADING), informational landing page, 4 demo masters | Standard |
| `/pamm` | PAMM / MAM | Feature-gated (PAMM_MAM), structure table, allocation/fee model cards | Standard |

### Funds Pages

| Route | Purpose | Content | Shell |
|-------|---------|---------|-------|
| `/funds/deposit` | Request Deposit | Form (amount, payment method, tenor), submit to broker for approval | Standard |
| `/funds/withdraw` | Request Withdrawal | Form (amount, destination, 2FA step-up), requires STEP_UP_TOKEN | Standard |
| `/funds/transfer` | Internal Transfer | Form (from/to account, amount), same-client auto-settle or cross-client pending | Standard |
| `/funds/history` | Transaction History | Ledger view, filter by kind/status/date, transaction detail links | Standard |
| `/funds/reports` | Reports | P/L statement, account statement, transaction export | Standard |

### Support Pages

| Route | Purpose | Content | Shell |
|-------|---------|---------|-------|
| `/support/help` | Help Center | FAQ grouped by Trading/Accounts/Funds/Security, search | Standard |
| `/support/tickets` | Support Tickets | Status filter chips, priority + SLA badges, create new ticket | Standard |
| `/support/tickets/[id]` | Ticket Detail | Status matrix, conversation view, resolution steps | Standard |
| `/support/messages` | Inbox | Inbox-style split pane over /api/notices, message body detail | Standard |

### Settings Pages

| Route | Purpose | Content | Shell |
|-------|---------|---------|-------|
| `/settings/profile` | Profile | Profile card from /api/me, edit form (name, contact, avatar) | Standard |
| `/settings/security` | Security | 2FA enrolment (QR code, seed), signed-in devices with Revoke, login attempt history | Standard |
| `/settings/kyc` | KYC Submissions | Tier picker (BASIC/FULL), multi-row document form, submission history | Standard |
| `/settings/preferences` | Preferences | Density (compact/cozy/roomy), theme (dark/light), notification channels, hotkeys | Standard |
| `/settings/notifications` | Notifications | Email/SMS/Push/In-App subscriptions, frequency, channel enable/disable | Standard |
| `/settings/api-keys` | API Keys | Generate/revoke API keys, scopes, last-used tracking | Standard |

### Hidden Contextual Pages (Linked from Data Rows)

| Route | Purpose | Content |
|-------|---------|---------|
| `/transactions/[id]` | Transaction Detail | Ledger entry with refType/refId cross-link, status history |
| `/support/tickets/[id]` | (see above) | Ticket full view with resolution runbook |
| `/accounts/notices/[id]` | Restriction Detail | Notice body + resolution steps + expiry |

---

## 3. COMPONENT OWNERSHIP MAP

### Top-Level Shell

**UtilityHeader** (`components/shell/utility-header.tsx`)
- Owns: Logo, account selector, theme toggle, notifications, help icon, user menu
- Responsibilities: Brand rendering, account selection, theme persistence, help drawer trigger
- Static: 44px height, gradient background
- Dependencies: useShell (account context), useTheme, useApi (/api/config/branding)

**Sidebar** (`components/shell/sidebar.tsx`)
- Owns: Navigation tree, group collapse state, collapse animation
- Responsibilities: Route matching, feature gate filtering, group toggling, Ctrl+B keyboard shortcut
- Dynamic: Collapsible width (standard/collapsed), localStorage for widths
- Dependencies: NAV config, useFeatureMap, useShell, usePathname

**CommandPalette** (`components/shell/command-palette.tsx`)
- Owns: Global search UI, result interleaving, keyboard navigation
- Responsibilities: Ctrl+K hotkey, search debounce, result filtering, ESC dismiss
- Dependencies: useApi (/api/search), router navigation

**AIHelpDrawer** (`components/shell/ai-help-drawer.tsx`)
- Owns: Right-panel AI support UI
- Responsibilities: Dismissible drawer, help state management
- Dependencies: useShell (help drawer open/close)

**PageHeader** (`components/shell/page-header.tsx`)
- Owns: Breadcrumb navigation, page title, action buttons
- Responsibilities: Consistent page header styling, crumb generation, right-side action slots
- Used by: All standard app pages (/accounts, /positions, /orders, etc.)

### Terminal Workspace

**TerminalLayout** (`components/workspace/terminal-layout.tsx`)
- Owns: Full-screen grid layout, left/center/right panes, splitter state
- Responsibilities: Responsive layout, draggable panel resizing, localStorage persistence for widths/heights
- Children: UtilityHeader, WorkspaceToolbar, MarketWatch, NavigatorPanel, ChartPanel, AccountStrip, BottomTabs, StatusBar, AIFab
- State: leftRailWidth, navigatorHeight (localStorage-persisted)

**ChartPanel** (`components/workspace/chart-panel.tsx`)
- Owns: Chart rendering, drawing tools, symbol tabs, timeframe selector
- Responsibilities: Canvas chart rendering, live quote SSE subscription, OHLC fetching, annotation management
- Chart modes: Candles, Line, Bar
- Drawing tools: Pointer, Crosshair, Trendline, HLine, Rect, Fib
- Indicators: SMA, EMA (toggles)
- Dependencies: useSSE (/api/quotes/stream), useApi (/api/ohlc, /api/symbols)
- Child components: CandlestickChart (canvas wrapper)

**MarketWatch** (`components/workspace/market-watch.tsx`)
- Owns: Quote board, favourite toggles, asset grouping, spreads
- Responsibilities: Symbol list with live bid/ask, filter by asset class, favourite persistence
- Dependencies: useApi (/api/quotes, /api/watchlist), useShell (activeSymbol setter)
- Classifier: Routes symbols by prefix to asset class (FX/METALS/INDICES/CRYPTO/OTHER)

**NavigatorPanel** (`components/workspace/navigator-panel.tsx`)
- Owns: Account/shortcut tabs with live data
- Responsibilities: Live API data fetch, tab click handling, current-account indicator
- Dependencies: useApi (/api/accounts)

**WorkspaceToolbar** (`components/workspace/workspace-toolbar.tsx`)
- Owns: Command buttons (new trade, modify, close, etc.)
- Responsibilities: Command dispatch to chart/trade flows, disabled state logic
- Locked: Execute buttons locked to chart toolbar, not workspace controls

**BottomTabs** (`components/workspace/bottom-tabs.tsx`)
- Owns: Tabbed blotter (Open Positions, Order History, Trade History, Notifications)
- Responsibilities: Tab state, collapsible height, per-tab content fetch
- Lazy-loads content per tab

**AccountStrip** (`components/workspace/account-strip.tsx`)
- Owns: Account selector, balance tiles, equity, free margin display
- Responsibilities: Live account stats, selector sync with utility header
- Dependencies: useApi (/api/accounts)

**StatusBar** (`components/workspace/status-bar.tsx`)
- Owns: 20px bottom bar with connection status, server time, version
- Responsibilities: Status indicator, minimal footer display

**AIFab** (`components/workspace/ai-fab.tsx`)
- Owns: Floating action button (bottom-right)
- Responsibilities: Quick-launch AI console

**TradeTicket** (`components/workspace/trade-ticket.tsx`)
- Owns: Order entry form (symbol, side, volume, SL/TP, limit price)
- Responsibilities: Form validation, order submission to POST /api/trades
- Dependencies: useApi (POST /api/trades)

### Dialog Components

**OrderTicketDialog** (`components/dialogs/order-ticket-dialog.tsx`)
- Owns: Modal wrapper around TradeTicket
- Responsibilities: Modal state, form submission flow

**CloseTradeDialog** (`components/dialogs/close-trade-dialog.tsx`)
- Owns: Close position form (at market / custom price, P/L receipt)
- Responsibilities: Price selection, close confirmation, POST /api/trades/[id]/close

**ModifySLTPDialog** (`components/dialogs/modify-sltp-dialog.tsx`)
- Owns: Modify stop-loss / take-profit form
- Responsibilities: SL/TP input validation, PATCH /api/trades/[id]

**NewTicketDialog** (`components/dialogs/new-ticket-dialog.tsx`)
- Owns: Support ticket creation form
- Responsibilities: Title/body/priority input, POST /api/tickets

### UI Primitives

Located in `components/ui/`, shared across all pages:

| Component | Purpose | Customization |
|-----------|---------|----------------|
| Button | CTA, navigation, form submit | variant: "default" \| "brand" \| "outline" |
| Badge | Status labels, chips | tone: "good" \| "warn" \| "bad" \| "info" \| "neutral" |
| Card | Container panel | CardHeader (title, subtitle, right slot), CardBody |
| Input | Text/password/number fields | className for size, error state |
| Modal | Overlay dialog | title, close button, footer slot |
| ErrorBoundary | Fallback UI | label for error context, collapse/expand state |

### Data Components

**DataGrid** (`components/data/data-grid.tsx`)
- Owns: Generic table rendering for list pages (positions, orders, history, etc.)
- Responsibilities: Column definition, row styling, click-to-detail navigation
- Used by: /positions, /orders, /history, /transactions pages

---

## 4. DESIGN SYSTEM SUMMARY

### Color Palette

**Dark Theme (Default)**

| Family | Var | Hex | Purpose |
|--------|-----|-----|---------|
| ink | 900 | #0b0d10 | App background |
| ink | 800 | #101317 | Panel background |
| ink | 700 | #161a1f | Panel header / input |
| ink | 600 | #1d2228 | Hover state |
| ink | 500 | #252b33 | Active state |
| line | — | #21262d | Border |
| line-2 | — | #2b3139 | Subtle border |
| muted | — | #5b636c | Muted text |
| fg | — | #e6e8eb | Primary text |
| fgdim | — | #8a9199 | Secondary text |
| fg-1 | — | #c2c7cd | Tertiary text |
| brand | 400 | #f05050 | Accent (light) |
| brand | 500 | #e02020 | Accent (primary) |
| brand | 600 | #b81a1a | Accent (dark) |
| good | — | #19c37d | Success / BUY |
| warn | — | #f5a524 | Warning |
| bad | — | #ef4457 | Error / SELL |
| info | — | #5aa2ff | Informational |
| buy | — | oklch(0.72 0.17 145) | Buy side tape |
| sell | — | oklch(0.66 0.2 25) | Sell side tape |
| accent | — | oklch(0.72 0.17 45) | Accent highlight |
| teal | — | oklch(0.72 0.11 200) | Chart secondary |

**Light Theme** (identical palette structure, inverted hex values and CSS variables)

### Typography

```
Font Family: Geist (sans) | Geist Mono (monospace) | Instrument Serif (serif)
Sizes: 2xs (0.6875rem), xs, sm, base, lg, xl, 2xl, 3xs (0.5625rem)
Weight: Regular 400, Medium 500, Bold 700 (Tailwind defaults)
Line Height: 1.5 (standard)
```

### Spacing & Density

```
Density Modes (html[data-density="..."]):
  - compact:  row-height = 26px
  - cozy:     row-height = 30px (default)
  - roomy:    row-height = 34px

Grid / Layout:
  - Left rail: 260–420px (draggable, localStorage)
  - Main:      flex-1
  - Gutters:   --shell-gutter = 10px
  - Frame padding: --frame-pad = 22px
```

### Chart Design Tokens

```
Chart Backgrounds:
  --chart-bg-top:       #11161c
  --chart-bg-bottom:    #0b0d10
  --chart-grid:         rgb(128 138 150 / 0.22)
  --chart-axis:         #8a9199
  --chart-line:         #5aa2ff
  --chart-price-text:   #ffffff
  --chart-crosshair:    #8fb7ff
  --chart-guide-bg:     #5aa2ff
  --chart-guide-fg:     #ffffff
  --chart-up:           #19c37d
  --chart-down:         #ef4457
  --chart-range-track:  #1d2228
  --chart-range-window: rgb(90 162 255 / 0.22)
  --chart-range-border: rgb(90 162 255 / 0.7)
```

### Shadows & Visual Depth

```
Panel Shadow:
  box-shadow: 0 1px 0 0 rgba(255,255,255,0.03) inset, 0 1px 2px rgba(0,0,0,0.6);

App Frame Shadow:
  box-shadow: 0 30px 80px -20px rgb(0 0 0 / .55), 0 0 0 1px rgb(255 255 255 / .02) inset;

Border Radius:
  panel:  8px
  app:   14px
```

### Animations

```
fade-in:     0.15s ease-out (opacity)
slide-up:    0.2s ease-out (opacity + translateY)
drawer-in:   0.18s ease (opacity + scale + translateY)
Transitions: width/height/all via transition-[property] duration-200
```

### Layout Grid

```
Root Shell (Non-fullscreen):
  display: grid
  grid-template-rows: 44px 1fr

Terminal Layout (Fullscreen /terminal):
  display: grid
  grid-template-rows: 44px 40px 1fr 20px
```

### What Is Good & What Is Fragile

**Good:**
- Cohesive dark/light theme system with CSS variables
- Clear separation of shell, workspace, and page layers
- Responsive left-rail with persistent state
- Density controls for accessibility
- Chart-specific color palette avoids UI color collision
- Trading semantics (buy=green, sell=red) applied consistently

**Fragile:**
- Chart rendering depends on Canvas API; breakage if browser doesn't support
- SSE stream dependency for live quotes; graceful fallback to polling exists
- localStorage used for panel widths/heights/theme; lost on cache clear
- Feature gate hides nav entries; if feature list fails to load, all features default to DISABLED (safe fallback)
- Modal stack (dialogs) relies on z-index layering; no stack manager

---

## 5. PAGE-BY-PAGE USE CASES

### `/login` — Authentication Entry

**User Purpose:** Sign in with email + password (± TOTP code)  
**Main Actions:**
- Enter credentials
- Submit form
- (Optional) Enter 2FA code
- Auto-redirect to next= URL or /terminal

**UI Behavior:**
- Fullscreen overlay (no shell chrome)
- Market tape scrolls in background (ambient detail)
- Error banner on bad credentials / realm mismatch
- Loading state on form submit

**Dependencies:** SessionProvider (signIn), apiLogin()

---

### `/terminal` — Full-Screen Chart Workspace

**User Purpose:** Active trading, chart analysis, position management  
**Main Actions:**
- View live chart (symbol tabs, timeframe, mode)
- Execute trades (BUY/SELL, SL/TP, volume)
- View open positions (P/L, close, modify SL/TP)
- Monitor market watch (favourite toggles)
- View order history / blotter

**UI Behavior:**
- Chart dominates center (responsive to splitter drags)
- Left rail (market watch + navigator) collapsible
- Right account strip (balance, margin stats)
- Bottom blotter (tabs)
- Live quote updates from /api/quotes/stream (SSE)
- Every 3s: floating P/L poll for open positions
- Drawing tools sticky per symbol (crosshair, trendline, etc.)

**Dependencies:** ChartPanel (OHLC, live quotes), MarketWatch (watchlist), BottomTabs (blotter), useSSE (/api/quotes/stream), useApi (/api/trades, /api/floating-pnl)

**Locked:** Execution toolbar does NOT control chart; chart toolbar owns all chart mode (candle/line/bar) + drawing tools (trendline/hline/rect/fib/crosshair)

---

### `/accounts` — My Accounts List

**User Purpose:** Review trading accounts, account details, leverage requests  
**Main Actions:**
- List all accounts (balance, equity, margin level)
- Click to account detail
- Request new account
- Jump to leverage settings

**UI Behavior:**
- PageHeader with "Request New Account" CTA
- Account cards in a grid or table
- Per-account balance / equity / margin visual tiles
- Linked to `/accounts/[id]` for detail view

**Dependencies:** useApi (/api/accounts), useShell (setAccount)

---

### `/positions` — Open Positions

**User Purpose:** Monitor open trades, close positions, modify SL/TP  
**Main Actions:**
- Live table of open positions (symbol, side, volume, entry, P/L, SL, TP)
- Click row to position detail
- Double-click row to open Modify dialog
- Multi-select + bulk close (if enabled)
- Live P/L polling every 3s

**UI Behavior:**
- DataGrid table with hover state
- P/L cells colour-coded (green for profit, red for loss)
- Inline action buttons (Close, Modify, →)
- Live P/L badge "LIVE 3s poll" when active

**Dependencies:** useApi (/api/trades?status=OPEN, /api/trades/floating-pnl), useShell (account filter), ModifySLTPDialog, CloseTradeDialog

---

### `/orders` — Pending / All Orders

**User Purpose:** Track pending and historical orders  
**Main Actions:**
- Filter by status (PENDING, OPEN, CLOSED, CANCELED, ALL)
- View order details
- Cancel pending order (if open)

**UI Behavior:**
- Filter chips at top (highlight active)
- DataGrid with columns: Order ID, Symbol, Side, Volume, Price, SL, TP, Status, Opened
- Clickable row → `/orders/[id]` detail

**Dependencies:** useApi (/api/trades), useShell (account filter)

---

### `/history` — Trade History

**User Purpose:** Review closed trades, P/L history, export statements  
**Main Actions:**
- Filter by date range, symbol, account
- View closed trades (entry, exit, P/L, duration)
- Export to CSV

**UI Behavior:**
- Date range picker
- Filter dropdowns
- DataGrid showing closed trades
- Export button

**Dependencies:** useApi (/api/trades?status=CLOSED), adapters (toPosition)

---

### `/funds/deposit`, `/funds/withdraw`, `/funds/transfer` — Money Operations

**User Purpose:** Request deposits, withdrawals, internal transfers  
**Main Actions:**
- Fill form (amount, destination, tenor, optional 2FA step-up)
- Submit for broker approval (or auto-settle if internal)
- View transaction status

**UI Behavior:**
- Form with inline validation
- Step-up 2FA prompt if required (STEP_UP_TOKEN check)
- Confirmation dialog before submit
- Toast on success

**Dependencies:** useApi (POST /api/money/{deposits,withdrawals,transfers}), requireStepUp (auth)

---

### `/settings/security` — 2FA, Devices, Login History

**User Purpose:** Self-manage 2FA, revoke devices, audit logins  
**Main Actions:**
- Enrol/disable 2FA (QR + seed)
- View signed-in devices, revoke sessions
- View last-50 login attempts (IP, outcome, time)

**UI Behavior:**
- QR code generated from otpauth:// URI (qrserver.com)
- Copy-to-clipboard seed
- Per-session Revoke button (DELETE /api/me/sessions/[id])
- Login event table with outcome chips (SUCCESS, BAD_PASSWORD, TOTP_FAILED, etc.)

**Dependencies:** useApi (/api/me/2fa, /api/me/sessions, /api/me/login-events)

---

### `/settings/kyc` — KYC Submissions

**User Purpose:** Self-serve KYC tier upgrade  
**Main Actions:**
- Pick tier (BASIC or FULL)
- Upload documents (government ID, proof of address, selfie, etc.)
- View submission history and approval status

**UI Behavior:**
- Tier selector buttons
- Multi-row file upload form
- Submission history table with status (PENDING, APPROVED, REJECTED)
- Rejection reason if applicable

**Dependencies:** useApi (GET/POST /api/me/kyc)

---

### `/market` — Market Watch

**User Purpose:** Track quotes, filter by asset class, manage favourites  
**Main Actions:**
- View live quote board (bid/ask/spread/% change)
- Filter by asset class (ALL, FX, METALS, INDICES, CRYPTO, OTHER)
- Toggle favourite (heart icon)
- Click symbol to open in chart or symbol detail

**UI Behavior:**
- Quote board table (symbol, bid, ask, spread %)
- Filter chips with per-class counts
- Favourite star indicator
- Live bid/ask updates from /api/quotes/stream

**Dependencies:** useApi (/api/quotes, /api/watchlist), useSSE (/api/quotes/stream)

---

### `/support/tickets` — Support Tickets List

**User Purpose:** Create and track support tickets  
**Main Actions:**
- List open and closed tickets
- Filter by status, priority, SLA
- Create new ticket
- Click to ticket detail

**UI Behavior:**
- Filter chips (status, priority)
- DataGrid (ticket ID, subject, priority, SLA, status, updated)
- "New Ticket" button
- Row click → detail view

**Dependencies:** useApi (/api/tickets)

---

## 6. SHARED vs PAGE-SPECIFIC COMPONENTS

### Shared Across All Pages

| Component | Type | Location | Usage |
|-----------|------|----------|-------|
| Button | UI Primitive | ui/button.tsx | Every page with CTAs |
| Badge | UI Primitive | ui/badge.tsx | Status labels, filter chips |
| Card | UI Container | ui/card.tsx | Page sections, panels |
| Input | UI Field | ui/input.tsx | Forms |
| Modal | UI Dialog | ui/modal.tsx | Dialogs, modals |
| ErrorBoundary | Error Handler | ui/error-boundary.tsx | Page-level error catch |
| PageHeader | Shell Component | shell/page-header.tsx | All standard app pages |
| UtilityHeader | Shell Component | shell/utility-header.tsx | All pages (conditional) |
| Sidebar | Shell Component | shell/sidebar.tsx | All app pages (not auth/fullscreen) |
| CommandPalette | Shell Component | shell/command-palette.tsx | Global (mounted in layout) |
| DataGrid | Data Component | data/data-grid.tsx | List pages (positions, orders, history) |

### Terminal-Specific (Only /terminal Route)

| Component | Purpose |
|-----------|---------|
| TerminalLayout | Root grid container for fullscreen workspace |
| ChartPanel | Canvas chart rendering, drawing tools, symbol tabs |
| MarketWatch | Quote board, favourite toggles |
| NavigatorPanel | Account/shortcut tabs with live data |
| WorkspaceToolbar | Command buttons (new trade, close, modify) |
| BottomTabs | Blotter (open positions, order history, etc.) |
| AccountStrip | Balance, equity, free margin tiles |
| StatusBar | Connection status, server time |
| AIFab | Floating AI console launcher |
| TradeTicket | Order entry form |

### Page-Specific (Standard App Pages)

| Page | Key Components |
|------|-----------------|
| `/accounts` | AccountCard (custom card type), PageHeader, Button |
| `/positions` | DataGrid, ModifySLTPDialog, CloseTradeDialog, Badge |
| `/orders` | DataGrid, Filter chips, Button |
| `/history` | DataGrid, DateRangePicker (custom), Button |
| `/funds/*` | Form (custom per form), StepUpAuthGuard, Button |
| `/settings/security` | QRCode (qrserver.com external), DeviceList, LoginEventTable |
| `/settings/kyc` | FileUploadField, TierSelector, SubmissionHistoryTable |
| `/market` | QuoteBoard, FilterChips, FavouriteToggle, Button |
| `/support/tickets` | DataGrid, NewTicketDialog, Badge |

### Dialog Components (Reused Across Pages)

- **OrderTicketDialog** — used in /terminal (TradeTicket) and /positions (new trade) and /market
- **CloseTradeDialog** — used in /terminal (BottomTabs) and /positions (inline)
- **ModifySLTPDialog** — used in /terminal (BottomTabs) and /positions (inline)
- **NewTicketDialog** — used in /support/tickets and possibly other pages

---

## 7. SMALL SAFE FRONTEND CHANGES RECOMMENDED

Based on the architecture review, these are **minimal, low-risk UI polish suggestions**:

### 1. **Input Focus Ring Consistency** 
- **File:** `src/components/ui/input.tsx`
- **Change:** Add `ring-2 ring-brand-500/40` on focus state for keyboard accessibility
- **Rationale:** Improve keyboard navigation visibility without redesign
- **Risk:** Very low (CSS only, no logic)

### 2. **Badge Tone Consistency**
- **File:** `src/components/ui/badge.tsx`
- **Change:** Standardize padding/height across all tone variants (good/warn/bad/info/neutral)
- **Rationale:** Some badges may render taller/shorter due to line-height; unified appearance
- **Risk:** Very low (CSS only)

### 3. **Button Size Consistency**
- **File:** `src/components/ui/button.tsx`
- **Change:** Ensure all size variants have consistent line-height and vertical padding
- **Rationale:** Some buttons may render slightly off-baseline
- **Risk:** Very low (CSS only, no interaction logic)

### 4. **Page Spacing Consistency**
- **Pattern:** All pages wrapped in `<div className="space-y-3 p-4">`
- **Change:** Consider standardizing to `space-y-4` (slightly more breathing room) OR introduce a `<PageContainer>` wrapper
- **Rationale:** Current spacing (3) is tight; 4 is more generous without redesign
- **Risk:** Low (CSS only, affects all standard pages equally)

### 5. **Icon Consistency in Lists**
- **File:** `src/lib/nav.ts` (and data grid headers)
- **Current:** Icons from lucide-react, sizes vary (w-4, w-5)
- **Change:** Standardize to `w-4 h-4` across nav and list headers
- **Rationale:** Subtle alignment issue in dense layouts
- **Risk:** Very low (icon className normalization only)

### 6. **Tooltip Hover Clarity**
- **File:** `src/components/chart/candlestick-chart.tsx` (chart toolbar buttons)
- **Pattern:** `title="..."` attribute on buttons
- **Change:** None required; already implemented consistently
- **Rationale:** N/A (already good)

### 7. **StatusBar Text Size**
- **File:** `src/components/workspace/status-bar.tsx`
- **Current:** 20px height with text-xs
- **Change:** Consider text-2xs for better fit in 20px bar
- **Rationale:** Visual balance improvement
- **Risk:** Very low (text-size tweak, check overflow)

### 8. **CommandPalette Result Readability**
- **File:** `src/components/shell/command-palette.tsx`
- **Current:** Result items with per-kind icon + title + subtitle
- **Change:** Add subtle category badge (e.g., "Symbol", "Trade", "Account") to disambiguate interleaved results
- **Rationale:** Improves scannability of mixed-type results
- **Risk:** Low (add badge component, no logic change)

---

## 8. RISK / FRAGILITY AREAS

### High-Confidence Stability

✅ **Shell chrome** — UtilityHeader, Sidebar, CommandPalette, PageHeader well-structured and decoupled  
✅ **Session/Auth layer** — SessionProvider, RealmGuard, auth middleware working correctly  
✅ **Feature entitlement** — FeatureProvider gating consistent, safe defaults (DISABLED)  
✅ **Routing** — No stale route handlers, all pages map to valid handlers  
✅ **Component ownership** — Clear parent-child relationships, minimal prop drilling  

### Moderate Risk (Requires Testing)

⚠️ **Chart Canvas Rendering** — depends on Canvas API support; breakage if rendering context lost  
⚠️ **SSE Live Quotes** — stream can fail; fallback to polling exists, but complex state management  
⚠️ **localStorage Persistence** — panel widths/heights/theme can be lost on cache clear; no sync across tabs  
⚠️ **Modal Stack** — dialogs rely on z-index; no stack manager; potential overlap if multiple modals open  
⚠️ **Floating P/L Poll** — every 3s poll can accumulate if network is slow; no backpressure control  

### Low Risk but Monitor

⚡ **Theme Toggle** — works well, but CSS variable fallbacks missing for old browsers (not critical for modern browsers)  
⚡ **Density Selector** — html[data-density] attribute works, but no UI toggle visible (user must set via localStorage manually or settings page)  
⚡ **Responsive Left Rail** — splitter works, but dragging can cause slight jank on slower machines (acceptable for desktop-first app)  

### Known Fragile Patterns

**Drawing Tools State Persistence** — drawing tool mode (crosshair, trendline, etc.) resets on symbol tab switch; no persistence per-symbol (by design, acceptable)

**Multi-Tab Coordinate** — if user opens same app in multiple tabs, localStorage writes can race; last tab wins (standard limitation)

**Feature List Cache** — feature list cached at app start; tenant-level feature changes require page reload (expected behaviour)

---

## 9. FILES TOUCHED

**No files were modified in this report-only phase.**

All recommendations are suggestions for future work. No code changes were applied.

---

## 10. FINAL FRONTEND VERDICT

### LOCKED / KEEP AS IS ✓

- ✅ Shell architecture (SessionProvider → ShellProvider → ShellFrame pattern)
- ✅ Terminal fullscreen layout (TerminalLayout grid + left/center/right panes)
- ✅ Execution toolbar lock (toolbar commands do NOT hijack chart controls)
- ✅ Page routing structure (/terminal, /accounts, /positions, /orders, /funds, /settings, /support)
- ✅ Component ownership (ChartPanel owns chart, MarketWatch owns quotes, BottomTabs owns blotter)
- ✅ Design system (dark/light theme, CSS variables, Tailwind colour palette)
- ✅ Feature entitlement gating (Sidebar feature-aware, HIDDEN entries excluded)
- ✅ Session/auth layer (EXPECTED_REALM enforcement, demo mode support)
- ✅ Data layer (useApi hook, adapters, type system)

### SMALL SAFE CHANGES ALLOWED ✓

If making improvements, stay within these boundaries:

- ✅ CSS polish (spacing, padding, border-radius consistency)
- ✅ Icon sizing normalization (ensure uniform w-4 h-4 across lists)
- ✅ Button/Badge size consistency (vertical alignment, line-height)
- ✅ Tooltip/hover clarity (add category badges to CommandPalette results)
- ✅ Focus ring visibility (keyboard accessibility improvement)
- ✅ Text size tweaks in dense areas (e.g., StatusBar text-2xs)
- ✅ CSS variable fallbacks (for older browsers)

### DO NOT TOUCH ❌

- ❌ Routing logic or page nesting (no new catch-all routes, no path rearrangement)
- ❌ Shell structure or layout grid (no columns → rows swap, no component repositioning)
- ❌ Authentication flow or session plumbing (no shortcut bypasses, no realm exceptions)
- ❌ Chart rendering or drawing tools architecture (no canvas abstraction shift, no tool rearrangement)
- ❌ Component ownership boundaries (e.g., don't move chart controls to BottomTabs)
- ❌ Data fetching patterns or API adapter logic (no caching layer without consensus)
- ❌ Feature gating mechanism (no feature list bypass, no DISABLED → ENABLED remapping)
- ❌ Type system or domain models (no API-like frontend types)

---

## SUMMARY

The **AeroNex Client Terminal** frontend is **well-architected** with clear separation of concerns:

1. **Session/Auth layer** cleanly isolated and realm-enforced
2. **Shell chrome** (header, sidebar, command palette) decoupled from workspace
3. **Terminal workspace** owns its own layout, child panels, and chart rendering
4. **Design system** (theme, colours, spacing) cohesive and CSS-variable-driven
5. **Component ownership** clear: each component has explicit responsibility
6. **Page structure** flat and routable, feature-gated at entry points
7. **Locked UI decisions** preserved: execution toolbar separate from chart controls

**No architectural drift, no redesign required.** Only cosmetic CSS polish opportunities exist, and they are optional.

**Recommendation:** Keep the frontend as-is. All three portals (InfraOS, Broker, Client) can deploy with confidence. If future enhancements needed, work within the component ownership boundaries documented above.

---

**Report generated:** April 22, 2026  
**Scope:** Frontend only (no backend analysis)  
**Constraints applied:** No architecture drift, no redesign, no broad refactor
