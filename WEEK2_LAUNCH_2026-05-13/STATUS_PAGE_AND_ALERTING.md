# AeroNex — Status Page & Alerting Configuration

This is the launch-day blueprint for two surfaces:

1. **Public status page** — what brokers and end-clients see.
2. **Internal alerting** — what wakes the on-call engineer.

The two are intentionally decoupled. Internal alerts trigger on leading
indicators (latency, error rate, queue depth) — the status page is only
flipped when impact is **customer-visible** or **regulator-relevant**.

---

## 1. Public status page

### Hosting

- **Tool:** Better Stack Status (formerly Better Uptime) — recommended.
  Alternative: Statuspage.io. Either works; the layout below assumes
  Better Stack's resource model.
- **URL:** `https://status.aeronex.com` (CNAME from Vercel project).
- **Auth:** Public read-only; only InfraOS PROVIDER_ADMIN users edit
  via Better Stack SSO.

### Components shown

| Component         | Probes                                                    |
|-------------------|-----------------------------------------------------------|
| API               | `GET https://api.aeronex.com/api/health`                  |
| Broker Portal     | `GET https://broker1.aeronex.com/api/health`              |
| Client Terminal   | `GET https://broker1.aeronex.com/api/health` (each broker)|
| InfraOS           | `GET https://infraos.aeronex.com/api/health`              |
| Market Data Feed  | Synthetic — `GET /api/quotes/EURUSD` checks 200 + age<5s  |
| Order Execution   | Order-path probe runs every 5 min on `ACC-LAUNCH-PROBE-1` |
| Login & Auth      | Synthetic credential POST to `/api/auth/callback/credentials` |

Each component shows status from the last 90 days. Aggregate uptime
target: **99.9% per quarter** (≈ 21.6 m downtime / quarter).

### Incident states

- **Operational**   — green; all probes ok.
- **Degraded**      — yellow; probe latency above threshold OR partial
                      tenant impact.
- **Major Outage**  — red; auth, money, or trading broken.
- **Maintenance**   — purple; scheduled, pre-announced.

### Comms cadence during an incident

| Severity | Initial post | Updates             | Resolved post |
|----------|--------------|---------------------|---------------|
| SEV1     | ≤ 5 min      | Every 15 min        | Within 1 h    |
| SEV2     | ≤ 15 min     | Every 30 min        | Within 4 h    |
| SEV3     | ≤ 1 h        | When new info       | Within 24 h   |

Templates live in `WEEK2_LAUNCH_2026-05-13/comms/` (create alongside
the first real incident — don't pre-build wallpaper that won't be used).

---

## 2. Internal alerting

### Tool: Sentry + Better Stack

- **Sentry** owns error-rate and unhandled-exception alerts.
  - Project: `aeronex` (shared across all 4 services via `service`
    tag on every event — see `instrumentation.ts`).
- **Better Stack** owns uptime + synthetic probes + the PagerDuty bridge.
- **PagerDuty** (or Slack-only for the first month) is the paging surface.

### Alert routing

| Route       | What it covers                              | Goes to                |
|-------------|---------------------------------------------|------------------------|
| `pri/page`  | SEV1: auth down, trading down, money locked | Founder + on-call pager|
| `pri/wake`  | SEV2: feed degraded, single-tenant impact   | On-call pager (no founder unless > 30 min) |
| `pri/notify`| SEV3: visible to a few, no money risk       | `#aeronex-incidents` Slack only |

### Specific alerts

#### 1. API health probe failure
- **Detector:** Better Stack — `GET /api/health` returns non-2xx OR
  latency > 1s, 3 consecutive failures from 2 of 3 regions.
- **Severity:** SEV1.
- **Runbook:** `runbooks/06_login_outage.md` (likely cause is auth/runtime).

#### 2. Error rate spike
- **Detector:** Sentry alert — events/min > 3× rolling 24h baseline,
  any service, sustained 5 min.
- **Severity:** SEV2 (escalate to SEV1 if error events include
  `lib/margin.ts` or `lib/money.ts`).

#### 3. Feed staleness
- **Detector:** Synthetic probe — `Quote.updatedAt` for EURUSD or
  XAUUSD older than 30 s.
- **Severity:** SEV2.
- **Runbook:** `runbooks/03_sse_storm.md`.

#### 4. Database connection saturation
- **Detector:** Neon dashboard alert — `connections_used / max > 0.85`
  for 5 min.
- **Severity:** SEV2. The Prisma pool size limit can mask root cause —
  inspect the `pg_stat_activity` query before scaling.

#### 5. Rate limit anomaly
- **Detector:** custom log scan — any single IP issuing > 5000 req/min
  against `/api/auth/*` or `/api/trades/*`.
- **Severity:** SEV3, but escalate if from > 5 IPs (likely credential
  stuffing / order spam).

#### 6. Margin / stop-out cluster
- **Detector:** SQL probe — `AuditEntry` rows with
  `action LIKE 'Position stop-out%'` > 10 per tenant per 5 min.
- **Severity:** SEV1. Auto-pause `autoLiquidate` on the affected
  tenant if the alert fires twice within an hour.
- **Runbook:** `runbooks/04_margin_misfire.md`.

#### 7. Payment webhook lag
- **Detector:** SQL probe — count of `Deposit.status='PENDING'` OR
  `Withdrawal.status='PENDING'` aged > 30 min.
- **Severity:** SEV2 if > 5, SEV3 if 1–4.
- **Runbook:** `runbooks/02_deposit_stuck.md`.

#### 8. KYC backlog
- **Detector:** SQL probe — `Client.kyc='STARTED'` aged > 24 h.
- **Severity:** SEV3.
- **Runbook:** `runbooks/05_kyc_stuck.md`.

### Anti-noise rules

- Group all events by `service + endpoint + status_code` for the first
  5 minutes — collapse storms into a single alert with a count.
- Auto-resolve probe alerts when 5 consecutive probes succeed.
- Maintenance window mode: when `MAINTENANCE_MODE=1` is set on the
  Railway service, the status page goes purple and alerting is muted
  for the listed services.

---

## 3. Implementation checklist

- [ ] Provision Better Stack workspace.
- [ ] Add 7 components listed above; configure probes from 2 regions.
- [ ] Wire Sentry project for all 4 services. Confirm tags include
      `service` and `env`.
- [ ] Add `instrumentation.ts` server-side `beforeSend` PII scrub
      (already done in `aeronex-api/instrumentation.ts` — confirm parity
      for the three portal apps).
- [ ] Create SQL probe jobs (in Better Stack heartbeats or a tiny
      Railway cron service) for alerts 6, 7, 8.
- [ ] Configure PagerDuty service "AeroNex" with two escalation
      policies: `founder+on-call` for SEV1, `on-call only` for SEV2.
- [ ] Test fire each alert in stage before day-1 launch (don't ship
      paging policies that haven't been tested).

---

## 4. Day-1 launch announcement

A simple maintenance-window-style first post pinned to the status page:

> **AeroNex platform launch — 2026-05-XX**
>
> Today we onboard our first five licensed broker customers. We're
> running with elevated monitoring and a 24/7 on-call rotation through
> the first 30 days. If you see this page red or yellow, our team is
> already paged. For urgent issues, email `ops@aeronex.com`.

Remove this banner after day 30.
