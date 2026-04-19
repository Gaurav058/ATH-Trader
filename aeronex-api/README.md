# AeroNex API

Shared multi-tenant backend for the AeroNex ecosystem — a single Next.js Route-Handler API consumed by all three portals:

| Portal | Realm | Port | Role |
| --- | --- | --- | --- |
| InfraOS | `INFRAOS` | 3002 | Layer-1 provider control plane (cross-tenant) |
| Broker Terminal | `BROKER` | 3000 | Layer-2 broker operations (scoped to own tenant) |
| Client Terminal | `CLIENT` | 3001 | Layer-3 end-trader app (scoped to own accounts) |
| **AeroNex API** | — | **3003** | Shared backend (this package) |

---

## Stack

- Next.js 15 App Router (API-only)
- TypeScript strict
- Prisma 5 + PostgreSQL 16
- NextAuth v5 (Credentials · JWT · 8h session)
- Zod validation on all mutations
- bcryptjs password hashing
- Centralised audit-on-mutate helper

---

## Run the API locally

```bash
# 1. Start Postgres
docker compose up -d

# 2. Install deps
npm install

# 3. Push schema + seed
npx prisma db push
npm run db:seed

# 4. Dev server on :3003
npm run dev
```

Environment — copy `.env.example` → `.env` and adjust if needed.

---

## Auth model

Login via `POST /api/auth/callback/credentials` with `{ email, password, realm? }`.

The JWT carries: `uid`, `email`, `realm` (`INFRAOS | BROKER | CLIENT`), `role`, `tenantId`.

### Realm scope

| Realm | tenantId on JWT | Effective scope |
| --- | --- | --- |
| `INFRAOS` | `null` | Cross-tenant; optionally pin a tenant via `X-Tenant-Id` header or `?tenantId=` query |
| `BROKER` | own tenant | All reads/writes scoped to own tenant |
| `CLIENT` | own tenant | Further filtered to own accounts (by `client.email = user.email`) |

### Roles

```
INFRAOS: PROVIDER_ADMIN · SUPPORT · SECURITY · BILLING · VIEWER
BROKER:  BROKER_ADMIN · BROKER_MANAGER · BROKER_DEALER · BROKER_SUPPORT · BROKER_COMPLIANCE · BROKER_VIEWER
CLIENT:  TRADER
```

---

## Seeded credentials

All users share password **`aeronex123`**.

```
admin@aeronex.io        InfraOS · PROVIDER_ADMIN
support@aeronex.io      InfraOS · SUPPORT
security@aeronex.io     InfraOS · SECURITY
admin@halcyonfx.com     Broker · BROKER_ADMIN · BRK-1001
manager@halcyonfx.com   Broker · BROKER_MANAGER · BRK-1001
trader@example.com      Client · TRADER · BRK-1001 · ACC-100045
```

---

## Endpoint catalog

| Method | Path | Realms | Notes |
| --- | --- | --- | --- |
| GET  | `/api/health` | public | `SELECT 1` liveness probe |
| POST | `/api/auth/callback/credentials` | public | NextAuth credentials login |
| GET  | `/api/me` | all | Current session + tenant |
| GET  | `/api/tenants` | INFRAOS | `?lifecycle=`, `?q=` |
| POST | `/api/tenants` | INFRAOS `PROVIDER_ADMIN` | Create (id regex `BRK-\d{4,}`) |
| GET  | `/api/tenants/[id]` | INFRAOS, BROKER (own) | |
| PATCH| `/api/tenants/[id]` | INFRAOS `PROVIDER_ADMIN` | Lifecycle/payment/compliance/security/whiteLabel transitions (audited) |
| GET  | `/api/feed-providers` | INFRAOS, BROKER | Broker sees own bindings only |
| GET  | `/api/lps` | INFRAOS, BROKER | Broker sees own bindings only |
| GET  | `/api/symbols` | all | Reference master |
| GET  | `/api/clients` | INFRAOS, BROKER | Tenant-scoped |
| GET  | `/api/accounts` | all | Client sees own |
| GET  | `/api/trades` | all | `?status=`, `?accountId=` |
| POST | `/api/trades` | BROKER, CLIENT | Opens a trade; audited |
| GET  | `/api/invoices` | INFRAOS, BROKER | Broker sees own tenant |
| GET  | `/api/tickets` | INFRAOS, BROKER | Broker sees own tenant |
| GET  | `/api/audit` | INFRAOS, BROKER | Broker sees own tenant |

All mutations write an `AuditEntry` with actor/role/action/target/payload + severity.

---

## Project layout

```
prisma/
  schema.prisma      # 20+ enums, 18 models
  seed.ts            # mirrors the frontends' mock data
src/
  lib/
    prisma.ts        # singleton client
    auth.ts          # NextAuth v5 config + module augmentation
    auth-handlers.ts # exports { GET, POST }
    rbac.ts          # authorize(), realm/role gates, json helpers
    audit.ts         # audit() helper
  app/api/
    auth/[...nextauth]/route.ts
    health/route.ts
    me/route.ts
    tenants/route.ts
    tenants/[id]/route.ts
    feed-providers/route.ts
    lps/route.ts
    symbols/route.ts
    clients/route.ts
    accounts/route.ts
    trades/route.ts
    invoices/route.ts
    tickets/route.ts
    audit/route.ts
docker-compose.yml   # Postgres 16
```
