/**
 * AeroNex Platform — k6 Load Test Script
 *
 * Tests concurrent user sessions across all three portals:
 *   - Client Terminal: login, view accounts, deposit, view positions
 *   - Broker Terminal: login, view clients, view trades, reset password
 *   - InfraOS: login, view tenants, view audit log
 *
 * PREREQUISITES:
 *   1. Install k6: https://k6.io/docs/get-started/installation/
 *   2. Start all 4 AeroNex services (ports 4100-4103)
 *   3. Seed the database: cd aeronex-api && npm run db:seed
 *
 * USAGE:
 *   # Smoke test (5 users, 30s)
 *   k6 run scripts/loadtest/k6-aeronex.js
 *
 *   # Stress test (100 users, 5 min)
 *   k6 run --vus 100 --duration 5m scripts/loadtest/k6-aeronex.js
 *
 *   # Spike test
 *   k6 run scripts/loadtest/k6-aeronex.js --env SCENARIO=spike
 *
 *   # Output to JSON for dashboards
 *   k6 run --out json=results.json scripts/loadtest/k6-aeronex.js
 */

import http from "k6/http";
import { check, sleep, group } from "k6";
import { Rate, Trend } from "k6/metrics";

// ─── Configuration ──────────────────────────────────────────────

const BASE_API = __ENV.API_URL || "http://localhost:4103";
const BASE_CLIENT = __ENV.CLIENT_URL || "http://localhost:4101";
const BASE_BROKER = __ENV.BROKER_URL || "http://localhost:4102";
const BASE_INFRAOS = __ENV.INFRAOS_URL || "http://localhost:4100";

// Demo credentials (from seed data)
const CLIENT_EMAIL = "trader@example.com";
const BROKER_EMAIL = "admin@halcyonfx.com";
const INFRAOS_EMAIL = "admin@aeronex.io";
const PASSWORD = "aeronex123";

// ─── Custom Metrics ─────────────────────────────────────────────

const loginSuccess = new Rate("login_success");
const apiErrors = new Rate("api_errors");
const depositLatency = new Trend("deposit_latency", true);
const clientListLatency = new Trend("client_list_latency", true);
const tradeListLatency = new Trend("trade_list_latency", true);

// ─── Scenarios ──────────────────────────────────────────────────

const scenario = __ENV.SCENARIO || "smoke";

const scenarios = {
  smoke: {
    // Quick validation: 5 concurrent users, 30 seconds
    executor: "constant-vus",
    vus: 5,
    duration: "30s",
  },
  load: {
    // Normal load: ramp to 50 users over 2 min, sustain 5 min, ramp down
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "2m", target: 50 },
      { duration: "5m", target: 50 },
      { duration: "1m", target: 0 },
    ],
  },
  stress: {
    // Stress test: ramp to 100+ concurrent users
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "2m", target: 50 },
      { duration: "3m", target: 100 },
      { duration: "3m", target: 150 },
      { duration: "2m", target: 0 },
    ],
  },
  spike: {
    // Spike test: sudden burst of 200 users
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "30s", target: 10 },
      { duration: "10s", target: 200 }, // spike
      { duration: "1m", target: 200 },
      { duration: "30s", target: 10 },
      { duration: "30s", target: 0 },
    ],
  },
};

export const options = {
  scenarios: {
    default: scenarios[scenario] || scenarios.smoke,
  },
  thresholds: {
    http_req_duration: ["p(95)<2000"], // 95th percentile under 2s
    http_req_failed: ["rate<0.05"],     // Less than 5% errors
    login_success: ["rate>0.95"],       // 95%+ login success
    api_errors: ["rate<0.05"],          // Less than 5% API errors
  },
};

// ─── Helper Functions ───────────────────────────────────────────

function getCSRF(baseUrl) {
  const res = http.get(`${baseUrl}/api/auth/csrf`, { tags: { name: "csrf" } });
  if (res.status === 200) {
    try {
      return JSON.parse(res.body).csrfToken;
    } catch {
      return "";
    }
  }
  return "";
}

function login(baseUrl, email, password, realm) {
  const csrfToken = getCSRF(baseUrl);

  const res = http.post(
    `${baseUrl}/api/auth/callback/credentials`,
    `email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}&realm=${realm}&csrfToken=${encodeURIComponent(csrfToken)}&redirect=false&json=true`,
    {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      redirects: 0,
      tags: { name: "login" },
    }
  );

  const success = res.status === 200 || (res.status >= 300 && res.status < 400);
  loginSuccess.add(success);
  return success;
}

function apiGet(url, name) {
  const res = http.get(url, {
    headers: { "X-Demo-Realm": "CLIENT" },
    tags: { name },
  });
  const ok = res.status === 200;
  apiErrors.add(!ok);
  return res;
}

// ─── Test Scenarios ─────────────────────────────────────────────

export default function () {
  const vuId = __VU;
  // Distribute VUs across portals: 50% client, 30% broker, 20% infraos
  const portalSelector = vuId % 10;

  if (portalSelector < 5) {
    clientTerminalFlow();
  } else if (portalSelector < 8) {
    brokerTerminalFlow();
  } else {
    infraosFlow();
  }

  sleep(1 + Math.random() * 2); // 1-3s think time between iterations
}

function clientTerminalFlow() {
  group("Client Terminal", () => {
    // Login
    group("Login", () => {
      login(BASE_API, CLIENT_EMAIL, PASSWORD, "CLIENT");
    });

    // View accounts
    group("View Accounts", () => {
      const res = apiGet(`${BASE_API}/api/accounts`, "client_accounts");
      check(res, { "accounts loaded": (r) => r.status === 200 });
    });

    sleep(0.5);

    // View deposits
    group("View Deposits", () => {
      const res = apiGet(`${BASE_API}/api/money/deposits`, "client_deposits");
      check(res, { "deposits loaded": (r) => r.status === 200 });
    });

    sleep(0.3);

    // Submit deposit (demo)
    group("Submit Deposit", () => {
      const start = Date.now();
      const res = http.post(
        `${BASE_API}/api/money/deposits`,
        JSON.stringify({
          accountId: "ACC-100001",
          amount: 100,
          method: "WIRE",
        }),
        {
          headers: {
            "Content-Type": "application/json",
            "X-Demo-Realm": "CLIENT",
          },
          tags: { name: "submit_deposit" },
        }
      );
      depositLatency.add(Date.now() - start);
      // May fail if account doesn't exist — that's okay for load test
      check(res, { "deposit submitted or rejected": (r) => r.status < 500 });
    });

    sleep(0.5);

    // View positions
    group("View Positions", () => {
      const res = apiGet(`${BASE_API}/api/trades?status=OPEN`, "client_positions");
      check(res, { "positions loaded": (r) => r.status === 200 });
    });

    // View quotes
    group("View Quotes", () => {
      const res = apiGet(`${BASE_API}/api/quotes`, "client_quotes");
      check(res, { "quotes loaded": (r) => r.status < 500 });
    });
  });
}

function brokerTerminalFlow() {
  group("Broker Terminal", () => {
    // Login
    group("Login", () => {
      login(BASE_API, BROKER_EMAIL, PASSWORD, "BROKER");
    });

    // View clients
    group("View Clients", () => {
      const start = Date.now();
      const res = apiGet(`${BASE_API}/api/clients`, "broker_clients");
      clientListLatency.add(Date.now() - start);
      check(res, { "clients loaded": (r) => r.status === 200 });
    });

    sleep(0.5);

    // View accounts
    group("View Accounts", () => {
      const res = apiGet(`${BASE_API}/api/accounts`, "broker_accounts");
      check(res, { "accounts loaded": (r) => r.status === 200 });
    });

    sleep(0.3);

    // View trades
    group("View Open Trades", () => {
      const start = Date.now();
      const res = apiGet(`${BASE_API}/api/trades?status=OPEN`, "broker_trades_open");
      tradeListLatency.add(Date.now() - start);
      check(res, { "trades loaded": (r) => r.status === 200 });
    });

    // View trade history
    group("View Trade History", () => {
      const res = apiGet(`${BASE_API}/api/trades?status=CLOSED`, "broker_trades_closed");
      check(res, { "trade history loaded": (r) => r.status === 200 });
    });

    sleep(0.3);

    // View pending deposits
    group("View Pending Deposits", () => {
      const res = apiGet(`${BASE_API}/api/money/deposits?status=PENDING`, "broker_deposits_pending");
      check(res, { "pending deposits loaded": (r) => r.status === 200 });
    });

    // View tickets
    group("View Support Tickets", () => {
      const res = apiGet(`${BASE_API}/api/tickets`, "broker_tickets");
      check(res, { "tickets loaded": (r) => r.status === 200 });
    });
  });
}

function infraosFlow() {
  group("InfraOS Terminal", () => {
    // Login
    group("Login", () => {
      login(BASE_API, INFRAOS_EMAIL, PASSWORD, "INFRAOS");
    });

    // View tenants
    group("View Tenants", () => {
      const res = apiGet(`${BASE_API}/api/tenants`, "infraos_tenants");
      check(res, { "tenants loaded": (r) => r.status === 200 });
    });

    sleep(0.5);

    // View audit log
    group("View Audit Log", () => {
      const res = apiGet(`${BASE_API}/api/audit`, "infraos_audit");
      check(res, { "audit log loaded": (r) => r.status === 200 });
    });

    sleep(0.3);

    // View security events
    group("View Security Events", () => {
      const res = apiGet(`${BASE_API}/api/security/events`, "infraos_security");
      check(res, { "security events loaded": (r) => r.status < 500 });
    });

    // View feed providers
    group("View Feed Providers", () => {
      const res = apiGet(`${BASE_API}/api/feeds`, "infraos_feeds");
      check(res, { "feeds loaded": (r) => r.status < 500 });
    });

    // View LP status
    group("View Liquidity Providers", () => {
      const res = apiGet(`${BASE_API}/api/liquidity-providers`, "infraos_lps");
      check(res, { "LPs loaded": (r) => r.status < 500 });
    });
  });
}
