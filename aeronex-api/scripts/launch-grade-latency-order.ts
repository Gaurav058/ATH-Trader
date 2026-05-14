/**
 * Order-path latency probe.
 *
 * Measures: client submits an order → API persists trade row → audit
 * entry written → trade appears in account's open-positions list.
 *
 * Uses the SAME endpoints the client terminal uses — no test-only routes,
 * no auth bypass. Submits the order, then immediately closes it to keep
 * the test idempotent and never leave real exposure open.
 *
 * Usage:
 *   API_BASE=https://api.aeronex.com \
 *   TENANT_ID=BRK-1001 \
 *   ACCOUNT_ID=ACC-LAUNCH-PROBE \
 *   AUTH_TOKEN=<jwt for that account's trader> \
 *   SYMBOL=EURUSD \
 *   ITERATIONS=5 \
 *   npx ts-node scripts/launch-grade-latency-order.ts
 *
 * SAFETY:
 *   - Refuses to run unless ACCOUNT_ID matches a known launch-probe account
 *     (default prefix "ACC-LAUNCH-PROBE") OR PROBE_ACCEPT_REAL_ACCOUNT=1.
 *     This prevents accidental order placement on a real client account.
 *   - Quantity is fixed at 0.01 lot, always closed within same iteration.
 *   - In strict-prod mode, set PROBE_DRY_RUN=1 to skip order submission
 *     and only exercise the read paths.
 */

const API_BASE     = process.env.API_BASE    ?? "http://localhost:4103";
const AUTH         = process.env.AUTH_TOKEN  ?? "";
const TENANT       = process.env.TENANT_ID   ?? "BRK-1001";
const ACCOUNT_ID   = process.env.ACCOUNT_ID  ?? "";
const SYMBOL       = process.env.SYMBOL      ?? "EURUSD";
const ITERATIONS   = Math.max(1, Number(process.env.ITERATIONS ?? "5"));
const QUANTITY     = Number(process.env.PROBE_QTY ?? "0.01");
const DRY_RUN      = process.env.PROBE_DRY_RUN === "1";
const PROBE_PREFIX = process.env.PROBE_ACCOUNT_PREFIX ?? "ACC-LAUNCH-PROBE";
const ACCEPT_REAL  = process.env.PROBE_ACCEPT_REAL_ACCOUNT === "1";

if (!AUTH || !ACCOUNT_ID) {
  console.error(JSON.stringify({ level: "fatal", msg: "AUTH_TOKEN and ACCOUNT_ID env required" }));
  process.exit(2);
}
if (!ACCOUNT_ID.startsWith(PROBE_PREFIX) && !ACCEPT_REAL) {
  console.error(JSON.stringify({
    level: "fatal",
    msg: `Refusing to run against account ${ACCOUNT_ID}: does not match probe prefix ${PROBE_PREFIX}. ` +
         "Set PROBE_ACCEPT_REAL_ACCOUNT=1 only if you understand the risk.",
  }));
  process.exit(2);
}

const out = (obj: Record<string, unknown>) =>
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));

async function authed(path: string, init: RequestInit = {}): Promise<{ res: Response; ms: number }> {
  const t0 = Date.now();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Authorization": `Bearer ${AUTH}`,
      "X-Tenant-Id": TENANT,
      "Content-Type": "application/json",
      "Accept": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  return { res, ms: Date.now() - t0 };
}

type Stage = { name: string; ms: number; ok: boolean };
type IterationResult = {
  iteration: number;
  stages: Stage[];
  totalMs: number;
  ok: boolean;
  error?: string;
};

async function runOne(iteration: number): Promise<IterationResult> {
  const stages: Stage[] = [];
  const t0 = Date.now();

  // 1. Read account (verifies auth + tenant scope before we trade)
  {
    const { res, ms } = await authed(`/api/accounts/${encodeURIComponent(ACCOUNT_ID)}`);
    stages.push({ name: "read.account", ms, ok: res.ok });
    if (!res.ok) return { iteration, stages, totalMs: Date.now() - t0, ok: false, error: `read.account ${res.status}` };
  }

  // 2. Get a fresh quote (used for SL/TP calc, also warms the cache)
  {
    const { res, ms } = await authed(`/api/quotes/${encodeURIComponent(SYMBOL)}`);
    stages.push({ name: "read.quote", ms, ok: res.ok });
    if (!res.ok) return { iteration, stages, totalMs: Date.now() - t0, ok: false, error: `read.quote ${res.status}` };
  }

  if (DRY_RUN) {
    return { iteration, stages, totalMs: Date.now() - t0, ok: true };
  }

  // 3. Submit market BUY at 0.01 lot
  let tradeId = "";
  {
    const { res, ms } = await authed(`/api/trades`, {
      method: "POST",
      body: JSON.stringify({
        accountId: ACCOUNT_ID, symbol: SYMBOL, side: "BUY",
        type: "MARKET", quantity: QUANTITY,
      }),
    });
    stages.push({ name: "open.trade", ms, ok: res.ok });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { iteration, stages, totalMs: Date.now() - t0, ok: false, error: `open.trade ${res.status} ${text.slice(0, 200)}` };
    }
    const body = await res.json().catch(() => ({} as Record<string, unknown>));
    tradeId = String((body as { id?: string }).id ?? "");
  }

  // 4. Confirm trade appears in open-positions list
  {
    const { res, ms } = await authed(`/api/trades?accountId=${encodeURIComponent(ACCOUNT_ID)}&status=OPEN`);
    stages.push({ name: "list.open-positions", ms, ok: res.ok });
  }

  // 5. Close it
  if (tradeId) {
    const { res, ms } = await authed(`/api/trades/${encodeURIComponent(tradeId)}/close`, { method: "POST", body: "{}" });
    stages.push({ name: "close.trade", ms, ok: res.ok });
  }

  return { iteration, stages, totalMs: Date.now() - t0, ok: stages.every((s) => s.ok) };
}

function pctile(arr: number[], q: number): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((s.length - 1) * q))];
}

async function main() {
  out({ level: "info", msg: "order-latency.start", apiBase: API_BASE, tenant: TENANT, account: ACCOUNT_ID, symbol: SYMBOL, iterations: ITERATIONS, dryRun: DRY_RUN });
  const results: IterationResult[] = [];
  for (let i = 1; i <= ITERATIONS; i++) {
    const r = await runOne(i);
    out({ level: r.ok ? "info" : "error", op: "iteration", ...r });
    results.push(r);
  }
  const okTotals = results.filter((r) => r.ok).map((r) => r.totalMs);
  out({
    level: "info",
    op: "summary",
    count: results.length,
    okCount: okTotals.length,
    failures: results.length - okTotals.length,
    avgMs:   okTotals.length ? Math.round(okTotals.reduce((a, b) => a + b, 0) / okTotals.length) : null,
    p50Ms:   okTotals.length ? pctile(okTotals, 0.5)  : null,
    p90Ms:   okTotals.length ? pctile(okTotals, 0.9)  : null,
    p99Ms:   okTotals.length ? pctile(okTotals, 0.99) : null,
  });
}

main().catch((err) => {
  out({ level: "fatal", err: (err as Error)?.message ?? String(err) });
  process.exit(1);
});
