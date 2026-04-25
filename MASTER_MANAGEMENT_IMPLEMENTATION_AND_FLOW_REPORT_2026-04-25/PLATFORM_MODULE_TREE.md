# Platform Module Tree

**Date:** 2026-04-25
**Scope:** All four apps that make up ATH Trader.

## Apps

```
ATH Trader (locked GTM baseline)
├── aeronex-api/                          (port 4103) — backend, Prisma + NextAuth + Postgres
├── aeronex-infraos/                      (port 4100) — InfraOS realm: master control plane
├── aeronex-broker-terminal/              (port 4101) — Broker OS realm: tenant operations
└── aeronex-client-terminal/              (port 4102) — Client realm: trader workspace
```

## Top-level module map per app

### aeronex-api (the canonical backend)
```
api/
├── auth/                    — NextAuth, registration, CSRF
├── me/                      — current user (profile, sessions, 2FA, KYC, login events)
├── tenants/                 — tenant registry, features, feed-bindings, lp-bindings
├── clients/                 — client registry + admin interventions (reset password, reset MFA, revoke sessions, KYC, bulk-status)
├── users/                   — staff/operator users
├── accounts/                — trading accounts + account groups
├── trades/                  — orders / open / close / bulk-close / floating-pnl
├── money/                   — deposits / withdrawals / transfers / credits
├── feed-providers/          — feed registry + connection-test
├── lps/                     — liquidity providers + connection-test
├── quotes/, ohlc/, symbols/, search/  — market data
├── config/                  — system, smtp, psp, email-templates, branding
├── actions/                 — 21 audited smart actions (incl. emergency-freeze)
├── audit/, login-events/    — audit trail
├── incidents/, alerts/, tickets/, notices/, services/, dashboard/, health/  — ops + monitoring
├── features/, watchlist/, uploads/  — small ops
├── ai/, risk/               — risk engine + AI surfaces
└── invoices/, admin/        — billing + admin cleanup
```

### aeronex-infraos (master control)
```
infraos/
├── login, change-password
├── tenants/                 — registry, detail, edit, kyc, billing, compliance
├── config/                  — system, master-controls (NEW), flags, templates, smtp, automation, dealing-policy
│   ├── feeds/               — feed providers + detail
│   ├── lps/                 — liquidity providers + detail
│   └── bindings/            — tenant ↔ feed/LP mapping
├── operations/              — risk-engine, notifications, release, incidents, alerts, health
├── activity/, audit/        — control-plane audit
├── alerts/                  — alerts list + detail
├── users/                   — InfraOS staff
├── help/                    — docs, release-notes, contact, constitution (TOS)
└── support/email
```

### aeronex-broker-terminal (broker OS)
```
broker/
├── login, change-password
├── trades/                  — landing, [id], open, history, orders, actions, copy, pamm, floating-pnl
├── risk-engine, ai-console, anomalies
├── accounts/                — list, [id], account-groups, [id]
├── clients/                 — registry, [id], [id]/kyc, invitations, bulk-actions
├── money/                   — deposits, deposits/[id], withdrawals, withdrawals/[id], transfers, transfers/[id], credits
├── invoices/
├── governance/              — users, audit, invoices, roles, settings, compliance
├── config/                  — smtp, branding, psp
├── symbols/, watchlist/
├── support/, integrations/psp, ai-console
└── alerts/, activity/, notifications/
```

### aeronex-client-terminal (trader workspace)
```
client/
├── login, register
├── terminal                 — main live trading workspace (chart, depth, ticket)
├── positions, positions/[id]
├── transactions, transactions/[id]
├── pamm, market-watch, market-data, watchlist
├── settings/                — profile, security, preferences, notifications, api-keys, kyc
├── support/                 — landing, tickets, tickets/[id], messages, help
└── /                        — home dashboard
```

## Realm boundaries (enforced)
- **InfraOS realm** → `aeronex-infraos`. Sees all tenants. RBAC roles: `INFRAOS_READ`, `INFRAOS_WRITE`.
- **Broker OS realm** → `aeronex-broker-terminal`. Sees only own tenant. RBAC roles: `BROKER_ADMIN`, `BROKER_OPS`, `BROKER_AGENT`, `BROKER_FINANCE`.
- **Client realm** → `aeronex-client-terminal`. Sees only own user/account scope.
- **API** → realm-agnostic at the wire; every route gates with `authorize({ realms, roles, requireTenant })`.

## Architectural laws (locked)
1. **Twelve-only PROD market-data law** — production only permits `twelve-data` provider; no fallback.
2. **No-mock / no-seed production posture** — empty states render truthfully, never mock data.
3. **Backend-canonical** — every state-bearing operation goes through aeronex-api; portals never write directly to storage.
4. **Tenant scoping** — every BROKER/CLIENT query filters on `tenantId` from the auth context.
5. **Audit-on-mutation** — sensitive mutations write `AuditEntry` rows at INFO/WARN/CRIT.
