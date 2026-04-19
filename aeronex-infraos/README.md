# AeroNex — InfraOS (Provider Control Plane)

Layer 1 of the AeroNex broker technology ecosystem. Built per `AeroNex_InfraOS_Master_VS_Claude_Code_Prompt_v2`.

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript
- Tailwind CSS — dark institutional palette shared across all three portals
- lucide-react icons
- Global ⌘K / Ctrl-K command palette

## Scope

InfraOS is the provider-grade control plane — it is **not** a broker CRM, **not** a trading terminal. It governs the tenants, the trading infrastructure, and the platform itself.

## What's built

**Command Center**
- Dashboard — platform health score, tenant risk leaderboard, open incidents, security events, service tiles, audit feed
- Alerts — tenant / incident / security triage
- Activity Feed — provider-wide event stream

**Tenants**
- Broker Registry — flagship multi-column grid (identity · operational · commercial · compliance · risk · technical · ownership) with right-drawer context preview, lifecycle filter, search
- Domain & White Label — domain cards, SSL/DNS state, auto-branding checklist
- Tenant Support — SLA-badged ticket grid

**Trading Infrastructure**
- Symbol Management — master catalog with health states (Healthy / Delayed / Feed Missing / Chart Missing / Mapping Conflict)
- Feed & Bridge Layer — providers, modes, latency, uptime, quality score, failover policies and events
- Liquidity Bridge & LP Management — LP catalog, route policy templates, 24h health observability
- System Health — weighted health score, global ribbon, service tiles by group, incident timeline
- Copy Trading Infrastructure *(scaffolded)*
- PAMM / MAM Infrastructure *(scaffolded)*

**Operations**
- Quick Actions Console — 15 permission-gated actions, dangerous-action highlighting, AI support copilot
- Billing & Invoicing — source-of-truth invoice grid (never merged into Quick Actions)
- Release & Update Control *(scaffolded)*
- Notification Center *(scaffolded)*
- Risk Engine Control *(scaffolded)*

**Security & Governance**
- Cybersecurity Layer — threat overview, admin access, tenant posture, event stream
- Audit Logs — searchable immutable event grid
- Access Control *(scaffolded)*
- Compliance Controls *(scaffolded)*

**Platform Configuration** *(all scaffolded — 5 modules)*
- Configuration System, Feature Flags, Templates, Automation Rules, Dealing Policy Control

## Shell model (locked)

1. **Utility Header** — environment ribbon (PROD/STAGE/DEV), role, global command bar, security/notifications/avatar
2. **Top Command Menu** — File / Edit / View / **Control Panel** / Tools / Help (Control Panel carries the operational actions)
3. **Left Sidebar** — 6 locked groups: Command Center, Tenants, Trading Infrastructure, Operations, Security & Governance, Platform Configuration
4. **Main Workspace** — dense, enterprise-grade tables, summary tiles, compact density
5. **Right Context Drawer** — single-click rows on Broker Registry / Feed / LP / Symbols / Tickets / Incidents open preview; double-click opens full detail (premium UX requirement)
6. **Command Palette (⌘K)** — global search across brokers, domains, symbols, feeds, LPs, tickets, invoices

## Status language discipline

Strict separation per the InfraOS spec:

- Tenant lifecycle: `DRAFT / ONBOARDING / PROVISIONING / CONFIG_PENDING / QA_REVIEW / READY / LIVE / RESTRICTED / SUSPENDED / EXPIRED / ARCHIVED`
- Service state: `RUNNING / DEGRADED / DOWN / FAILOVER_ACTIVE / UNKNOWN`
- Module state: `ENABLED / DISABLED / RESTRICTED / HIDDEN`
- Payment: `PAID / DUE_SOON / GRACE / OVERDUE / SUSPENSION_RISK / SUSPENDED_BILLING`
- Security: `SAFE / GUARDED / ELEVATED / HIGH_RISK / CRITICAL`
- Compliance: `NOT_CONFIGURED / PARTIAL / CONFIGURED / AT_RISK / ESCALATED`

These never mix.

## Run

```bash
npm install
npm run dev        # http://localhost:3002   (broker=3000, client=3001, infraos=3002 — all three run in parallel)
```

## Folder map

```
src/
├─ app/
│  ├─ page.tsx                          # Dashboard
│  ├─ alerts/ activity/                 # Command Center
│  ├─ tenants/{registry,domain,support}
│  ├─ trading/{symbols,feed-bridge,lp,copy,pamm,health}
│  ├─ operations/{quick-actions,billing,release,notifications,risk-engine}
│  ├─ security/{cybersecurity,access,audit,compliance}
│  └─ config/{system,flags,templates,automation,dealing-policy}
├─ components/
│  ├─ shell/    # shell-context, utility-header, command-menu, sidebar, right-drawer, command-palette, page-header, stub-page
│  ├─ ui/       # button, badge, card, input
│  └─ data/     # data-grid, summary-card
├─ lib/         # nav, mock-data, cn
└─ types/index.ts
```

## Anti-drift rules observed

- **Broker Registry** is not a CRM contact list — it is the tenant source-of-truth with identity/operational/commercial/compliance/risk/technical/ownership columns
- **Quick Actions Console** is not a Billing surface — financial truth lives only in Billing & Invoicing
- **Copy Trading / PAMM / MAM** are first-class product control domains — never feature flags
- **Chart Management** remains integrated within Symbol Management — not prematurely split
- **Control Panel** replaces generic "File/Edit/View" hand-waving with the real operational menu
- **Dangerous Quick Actions** are visually separated and require reason + audit

## Next build passes

1. Per-tenant workspace (hidden route `/tenants/[id]`) with Overview / Operational / Commercial / Compliance & Risk / Technical / Integrations / Activity / Support tabs
2. Feed Provider Detail and LP Detail full pages
3. Broker Billing Detail (tenant-scoped invoice history)
4. Backend slice: Next.js Route Handlers + Prisma + Postgres, multi-tenant auth, real audit log persistence
5. Wire live health/feed signals via websocket
6. Policy inheritance viewer (left tree / center editor / right history)
