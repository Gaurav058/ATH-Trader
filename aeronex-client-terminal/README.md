# AeroNex — Client Trading Terminal

Chart-first, MT5-inspired, premium client trading terminal (Layer 3 of the AeroNex ecosystem). Built per `AeroNex_Client_Trading_Terminal_Master_VS_Claude_Code_Prompt_v2`.

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript
- Tailwind CSS (dark institutional family design, shared with Broker Terminal)
- Inline SVG candlestick chart (no external charting dep)
- lucide-react icons

## What's built

**Trading Workspace (landing `/`)**

- Left: Market Watch with group filter, favorites, search, live bid/ask
- Center: Symbol tabs → chart toolbar (timeframes, chart types, crosshair, drawing tools, alerts, indicators, one-click New Order) → large candlestick chart with entry/SL/TP markers and last-price tag
- Bottom: tab panel — Positions, Orders, History, Transactions, Notices
- Trade Ticket popover (Market / Limit / Stop · SL / TP · margin preview)

**Pages fully rendered**

- Open Positions (summary stats + grid)
- My Accounts (card layout per account)
- Funds · Deposit (method picker, ETA/fee, summary preview)
- AI Help Assistant overview (allowed vs declined prompts)

**AI Help Drawer (right)** — always-available, compliance-safe assistant:

- Guardrailed: no market advice, signals, directional commentary
- Neutral answers for margin, equity/balance, withdrawal timing, password reset, pending orders, transfers, can't-open-trade
- Refusal path for advice-seeking prompts, redirecting to platform help

**Scaffolded stubs** for: Market Watch (full), Orders, History, Transactions, Copy Trading, PAMM/MAM, Account Performance, Leverage & Settings, Notices, Withdraw, Internal Transfer, Transaction History, Help Center, Tickets, Messages, Profile, Security, Preferences.

## Run

```bash
npm install
npm run dev        # http://localhost:3001   (intentionally 3001 so both terminals run in parallel)
```

## Shell model (locked)

1. Utility Header — tenant, account selector, AI help search bar, connection/bell/support/security, avatar
2. Top Command Menu — File / View / Trade / Account / Tools / Help
3. Left Sidebar — Trading · Accounts · Funds · Support · Settings
4. Main Workspace — chart-first by default; module pages on nav
5. Right AI Help Drawer — pinned by default, togglable

## Compliance boundary

The assistant is named **AI Help Assistant** — explicitly not an advisor, signal bot, or market copilot. All advice-seeking prompts are refused with a redirect. Copy Trading and PAMM/MAM surfaces are feature-scoped only; no strategy or provider selection guidance.

## Folder map

```
src/
├─ app/                         # Routes
│  ├─ page.tsx                  # Trading Workspace (chart-first)
│  ├─ positions/ accounts/ funds/deposit/ ai-help/    # Built-out
│  ├─ market/ orders/ history/ transactions/ copy/ pamm/
│  ├─ accounts/{performance,leverage,notices}/
│  ├─ funds/{withdraw,transfer,history}/
│  ├─ support/{help,tickets,messages}/
│  ├─ settings/{profile,security,preferences}/
│  └─ layout.tsx
├─ components/
│  ├─ shell/                    # Header, menu, sidebar, AI drawer, page-header, stub-page, provider
│  ├─ workspace/                # MarketWatch · ChartPanel · TradeTicket · BottomTabs
│  ├─ chart/                    # CandlestickChart (SVG)
│  ├─ ui/                       # Button, Badge, Card, Input
│  └─ data/                     # DataGrid
├─ lib/                         # nav, mock-data, cn
└─ types/index.ts
```

## Next build passes

1. Wire real OHLC feed (websocket / REST) behind the SVG chart interface
2. Full build of Copy Trading / PAMM / MAM module surfaces with disclosures
3. Withdraw, Transfer, Transaction History with search + filters
4. Security center (2FA enrol, session list, audit)
5. Unify with backend from Broker Terminal (shared domain models, multi-tenant auth)
