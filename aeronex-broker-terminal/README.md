# AeroNex — Broker Admin / Manager Terminal

Unified broker operational workstation, inspired by MT5 Admin and MT5 Manager. This repo contains the **frontend scaffold** (Layer 2 of the AeroNex ecosystem) built per the `AeroNex_Broker_Admin_Manager_Terminal_Master_VS_Claude_Code_Prompt_v2` constitution.

## Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS** (dark institutional palette, workstation-grade)
- **lucide-react** icons
- **clsx + tailwind-merge** for class composition
- Mock data layer (no backend yet — ready for wiring to a service adapter)

## Shell model (locked)

1. **Utility Header** (tenant, env, global command/search, alerts, role mode, avatar)
2. **Top Command Menu** (File / Edit / View / Accounts / Trades / Tools / Help)
3. **Left Sidebar** (Command Center, Clients, Accounts, Trades, Money, Risk & Monitoring, Governance, Utility)
4. **Main Workspace** (breadcrumbs → summary cards → filters → data grid → drawer preview)
5. **Right Context Drawer** (preview / pinned / split inspector)

## Authority modes

Toggle **Admin ⇌ Manager** in the utility header. One product, role-shaped visibility and gating (to be wired in the next pass).

## Modules implemented

**Fully rendered with mock data:**
- Dashboard (summary cards, margin alerts grid, LP bridge monitor, audit feed)
- Clients · Trading Accounts · Open Trades
- Risk: Margin Alerts · LP Bridge Monitor
- Governance: Audit Trail
- Utility: AI Command Console (parse → preview → permission → execute + audit log flow)

**Scaffolded routes (stub pages, ready for build-out):**
- Account Groups, Orders, Trade History, Trade Actions, Copy Trading, PAMM/MAM
- Money: Deposits, Withdrawals, Internal Transfers, Credit/Bonus
- Risk: Exposure Monitor, Symbol Watch, Dealer/Admin Log, AI Risk Manager
- Governance: Compliance Flags, Users, Roles & Permissions, Terminal Settings
- Command Center: Alerts, Activity Feed

## Run

```bash
npm install
npm run dev    # http://localhost:3000
```

## Folder map

```
src/
├─ app/                       # Next.js App Router routes
│  ├─ page.tsx                # Dashboard
│  ├─ clients/ accounts/ trades/ money/ risk/ governance/ ai-console/
│  └─ layout.tsx              # Shell composition
├─ components/
│  ├─ shell/                  # UtilityHeader, CommandMenu, Sidebar, RightDrawer, PageHeader, StubPage, ShellProvider
│  ├─ ui/                     # Button, Badge, Card, Input primitives
│  └─ data/                   # SummaryCard, DataGrid
├─ lib/
│  ├─ nav.ts                  # Locked sidebar structure
│  ├─ mock-data.ts            # Clients, accounts, trades, margin alerts, LP bridges, audit
│  └─ cn.ts                   # classnames utility
└─ types/index.ts             # Domain model types
```

## Next build passes

1. **Authority gating** — enforce Admin vs Manager permission boundaries on actions.
2. **Right-drawer detail workspaces** — Client / Account / Trade / Money / Restriction detail pages.
3. **Backend** — NestJS or Next.js Route Handlers + Prisma + Postgres; replace mock-data with typed API calls.
4. **AI Command Console execution path** — entity resolver → rule validator → preview → audit writer.
5. **Layer 1 (InfraOS)** and **Layer 3 (Client Trading Terminal)** scaffolds to match the ecosystem constitution.

## Design principles

Tight, operator-centric, data-dense, institutional, premium, serious, fast under pressure, command-led. No CRM clutter, no HR/payroll/IB modules. Auditability first. AI as controlled copilot, never autonomous.
