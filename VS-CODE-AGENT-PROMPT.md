# VS Code Agent Prompt — AeroNex Full Restart & Validation

Copy-paste the entire block below into your VS Code Copilot agent (or Claude Code terminal). It will detect the recent changes, set up the database, and start all 4 dev servers.

---

```
You are working on the AeroNex multi-portal broker trading platform. The project root is at the current working directory and contains 4 sub-projects:

- aeronex-api        (Next.js API + Prisma + PostgreSQL, port 4103)
- aeronex-infraos    (InfraOS admin portal, port 4102)
- aeronex-broker-terminal (Broker portal, port 4100)
- aeronex-client-terminal (Client trading portal, port 4101)

## Recent Changes Made

The following changes were made and need to be recognized:

### 1. Environment Files (.env) — ALL 4 PROJECTS
All .env files were corrected to use the actual ports from package.json:

- aeronex-api/.env:
  NEXTAUTH_URL="http://localhost:4103"

- aeronex-infraos/.env:
  NEXTAUTH_URL="http://localhost:4102"
  NEXT_PUBLIC_API_URL="http://localhost:4103"

- aeronex-broker-terminal/.env:
  NEXTAUTH_URL="http://localhost:4100"
  NEXT_PUBLIC_API_URL="http://localhost:4103"

- aeronex-client-terminal/.env:
  NEXTAUTH_URL="http://localhost:4101"
  NEXT_PUBLIC_API_URL="http://localhost:4103"

### 2. New API Routes Created (aeronex-api)
- src/app/api/dashboard/route.ts — GET /api/dashboard (aggregated stats for InfraOS dashboard)
- src/app/api/services/route.ts — GET /api/services (platform health from real DB + feed/LP states)

### 3. InfraOS Pages Rewired to Real API (aeronex-infraos)
These pages now use useApi() with mock fallback instead of pure mock data:
- src/app/page.tsx (Dashboard) — calls /api/dashboard + /api/services
- src/app/activity/page.tsx — calls /api/audit?limit=50
- src/app/alerts/page.tsx — calls /api/tenants + SSE /api/incidents/stream
- src/app/trading/health/page.tsx — calls /api/services + /api/incidents
- src/app/tenants/domain/page.tsx — calls /api/tenants
- src/app/operations/quick-actions/page.tsx — calls /api/tenants
- src/app/security/cybersecurity/page.tsx — calls /api/tenants
- src/components/shell/right-drawer.tsx — Tenant/Feed/Ticket previews call API; "Open full detail" button now navigates to detail pages

### 4. Client Terminal Trade Ticket Fix (aeronex-client-terminal)
- src/components/workspace/trade-ticket.tsx was rewritten to:
  - Use apiPost() instead of raw fetch
  - Include accountId (resolved from /api/accounts)
  - Send openPrice instead of price
  - Match the API's Zod schema exactly

## Your Tasks

Execute these steps IN ORDER. Do NOT skip any step.

### Step 1: Verify PostgreSQL is running
```powershell
Get-Service -Name "postgresql*"
```
Ensure postgresql-x64-16 shows "Running". If not, start it:
```powershell
Start-Service postgresql-x64-16
```

### Step 2: Install dependencies (if needed)
Run in each project folder:
```powershell
cd aeronex-api && npm install
cd ..\aeronex-infraos && npm install
cd ..\aeronex-broker-terminal && npm install
cd ..\aeronex-client-terminal && npm install
cd ..
```

### Step 3: Push Prisma schema and seed the database
```powershell
cd aeronex-api
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
cd ..
```
The seed creates: 5 feed providers, 5 LPs, 10 symbols, 7 tenants, 6 users, 10 quotes, 5 invoices, 3 incidents, audit entries.

If seed fails with "unique constraint", the data already exists — that's fine, skip it.

### Step 4: Start all 4 dev servers
Open 4 separate terminal tabs/panes and run one in each:

Terminal 1 — API:
```powershell
cd aeronex-api
npm run dev
```
Wait until you see "Ready on http://localhost:4103"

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

### Step 5: Verify all servers are running
All 4 should show "Ready" messages:
- http://localhost:4103 (API)
- http://localhost:4102 (InfraOS)
- http://localhost:4100 (Broker)
- http://localhost:4101 (Client)

### Step 6: Test health endpoint
```powershell
Invoke-RestMethod http://localhost:4103/api/health
```
Should return: { "ok": true } or similar. This confirms DB connectivity.

## Login Credentials (seeded)

| Portal | URL | Email | Password | Realm |
|--------|-----|-------|----------|-------|
| InfraOS | http://localhost:4102/login | admin@aeronex.io | aeronex123 | INFRAOS |
| Broker | http://localhost:4100/login | admin@halcyonfx.com | aeronex123 | BROKER |
| Client | http://localhost:4101/login | trader@example.com | aeronex123 | CLIENT |

All passwords are "aeronex123".

## Troubleshooting

- If API returns 401: You're not logged in. Navigate to /login first.
- If pages show mock data instead of live: API server isn't running on 4103, or .env has wrong NEXT_PUBLIC_API_URL.
- If "prisma db push" fails: Check DATABASE_URL in aeronex-api/.env points to postgresql://postgres:postgres@localhost:5432/aeronex
- If port already in use: Kill the existing process with `Stop-Process -Id (Get-NetTCPConnection -LocalPort 4103).OwningProcess`
```

---

Do NOT modify any source files. The changes are already in place. Just follow the setup steps above.
```
