# VS Code Agent Prompt — AeroNex Re-Seed (Round 2)

Copy-paste the entire block below into your VS Code Copilot agent (or Claude Code terminal). It will re-seed the database with the newly added data for the 5 previously empty tables, then verify all data is present.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory.

## What Changed

The seed file `aeronex-api/prisma/seed.ts` has been updated with new seed data for tables that were previously empty:

1. **Incidents** — 3 entries (INC-4411, INC-4410, INC-4409)
2. **AuditEntry** — 6 entries (lifecycle changes, billing alerts, compliance updates, feed failovers)
3. **SupportTicket** — 4 entries (TCK-9001 through TCK-9004) covering FEED, BILLING, BRANDING, INTEGRATION categories
4. **SecurityEvent** — 5 entries (SE-01 through SE-05) covering ADMIN_LOGIN_ANOMALY, BRUTE_FORCE, CERT_EXPIRY, FAILED_2FA, SECRET_EXPIRY
5. **Trade** — 3 sample trades for BRK-1001 / ACC-100045 (2 open, 1 closed)
6. **SymbolMaster** — Added XAGUSD (Silver Spot) bringing total from 9 to 10 symbols

All new inserts use `count() === 0` guards, so they are safe to run on an already-seeded database — they only insert if the table is empty.

## Your Tasks

Execute these steps IN ORDER. Do NOT skip any step.

### Step 1: Verify PostgreSQL is running
```powershell
Get-Service -Name "postgresql*"
```
Ensure postgresql-x64-16 shows "Running". If not, start it.

### Step 2: Re-generate Prisma client and push schema
```powershell
cd aeronex-api
npx prisma generate
npx prisma db push
```

### Step 3: Run the seed
```powershell
npx prisma db seed
```
OR if that fails:
```powershell
npx tsx prisma/seed.ts
```

Expected output should include "✓ Seeded AeroNex ecosystem". If you see unique constraint errors for existing data (tenants, feeds, LPs, etc.) that's fine — the new tables use count-based guards and will still insert.

### Step 4: Verify the new data exists
Run these queries to confirm the previously empty tables now have data:

```powershell
npx tsx -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const counts = {
    incidents: await p.incident.count(),
    auditEntries: await p.auditEntry.count(),
    supportTickets: await p.supportTicket.count(),
    securityEvents: await p.securityEvent.count(),
    trades: await p.trade.count(),
    symbols: await p.symbolMaster.count(),
  };
  console.log('Table counts:', counts);
  const expected = { incidents: 3, auditEntries: 6, supportTickets: 4, securityEvents: 5, trades: 3, symbols: 10 };
  const pass = Object.entries(expected).every(([k,v]) => counts[k] >= v);
  console.log(pass ? '✅ ALL TABLES POPULATED' : '❌ SOME TABLES STILL EMPTY');
  await p.\$disconnect();
})();
"
```

Expected:
- incidents: 3
- auditEntries: 6
- supportTickets: 4
- securityEvents: 5
- trades: 3
- symbols: 10

### Step 5: Start all 4 dev servers (if not already running)
Open 4 separate terminal tabs/panes:

Terminal 1 — API:
```powershell
cd aeronex-api
npm run dev
```

Terminal 2 — InfraOS:
```powershell
cd aeronex-infraos
npm run dev
```

Terminal 3 — Broker Terminal:
```powershell
cd aeronex-broker-terminal
npm run dev
```

Terminal 4 — Client Terminal:
```powershell
cd aeronex-client-terminal
npm run dev
```

### Step 6: Quick validation of the newly seeded data

Once all servers are running, test these API endpoints (you need to be logged in or use the session cookie):

```
GET http://localhost:4103/api/health         → { ok: true }
GET http://localhost:4103/api/incidents       → [...3 incidents...]
GET http://localhost:4103/api/audit           → [...6+ audit entries...]
GET http://localhost:4103/api/tickets         → [...4 tickets...]
GET http://localhost:4103/api/symbols         → [...10 symbols (including XAGUSD)...]
GET http://localhost:4103/api/dashboard       → { summary: { openIncidents: 3, ... }, audit: [...6 entries...], incidents: [...3...] }
```

### Step 7: Visual verification in InfraOS portal

Navigate to http://localhost:4102 and verify:
1. **Dashboard** — "Open Incidents" section now shows 3 real incidents (not empty)
2. **Dashboard** — "Recent Audit Trail" shows 6 entries with real timestamps and actors
3. **Activity Feed** (/activity) — Shows 6 audit entries with severity badges
4. **Alerts** (/alerts) — "Incidents" card shows 3 incidents with severity badges
5. **System Health** (/trading/health) — Incident Timeline shows 3 incidents
6. **Security Audit** (/security/audit) — Table shows 6 audit entries
7. **Tenant Support** (/tenants/support) — Shows 4 support tickets
8. **Symbol Management** (/trading/symbols) — Table shows 10 symbols (XAGUSD now present)

## Login Credentials (unchanged)

| Portal | URL | Email | Password |
|--------|-----|-------|----------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 |
| Broker | http://localhost:4100/login | admin@halcyonfx.com | aeronex123 |
| Client | http://localhost:4101/login | trader@example.com | aeronex123 |

## Troubleshooting

- If seed fails with "relation does not exist": Run `npx prisma db push` first
- If seed fails with unique constraint on NEW tables: The data already exists — that's fine
- If InfraOS still shows empty sections: Hard refresh (Ctrl+Shift+R) to clear cached API responses
- If API returns 401 on dashboard/audit/incidents: Login to InfraOS first, then retry
```

---

Do NOT modify any source files. The seed changes are already in place. Just follow the setup steps above.
