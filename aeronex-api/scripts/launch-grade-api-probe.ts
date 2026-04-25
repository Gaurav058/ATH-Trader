// Light API probe — validates key endpoints post-reset
import { setTimeout as delay } from "node:timers/promises";

type Probe = { name: string; url: string; method?: string; expect?: number[]; status?: number; ok?: boolean; note?: string };

const API = "http://localhost:4103";
const BRK = "http://localhost:4100";
const CLI = "http://localhost:4101";
const INF = "http://localhost:4102";

const probes: Probe[] = [
  { name: "api/health", url: `${API}/api/health`, expect: [200] },
  { name: "api/feed-providers (unauth)", url: `${API}/api/feed-providers`, expect: [200, 401, 403] },
  { name: "api/services (unauth)", url: `${API}/api/services`, expect: [200, 401, 403, 404] },
  { name: "api/symbols (unauth)", url: `${API}/api/symbols`, expect: [200, 401, 403] },
  { name: "api/quotes (unauth)", url: `${API}/api/quotes`, expect: [200, 401, 403, 400] },
  { name: "api/tenants (unauth)", url: `${API}/api/tenants`, expect: [401, 403] },
  { name: "api/dashboard (unauth)", url: `${API}/api/dashboard`, expect: [401, 403] },
  { name: "api/me (unauth)", url: `${API}/api/me`, expect: [401, 403] },
  { name: "api/auth/csrf", url: `${API}/api/auth/csrf`, expect: [200] },
  { name: "broker /", url: `${BRK}/`, expect: [200, 307, 308] },
  { name: "client /", url: `${CLI}/`, expect: [200, 307, 308] },
  { name: "infraos /", url: `${INF}/`, expect: [200, 307, 308] },
];

async function run() {
  for (const p of probes) {
    try {
      const r = await fetch(p.url, { method: p.method ?? "GET", redirect: "manual" });
      p.status = r.status;
      p.ok = (p.expect ?? [200]).includes(r.status);
    } catch (e: any) {
      p.note = `ERR: ${e.message?.slice(0, 100)}`;
      p.ok = false;
    }
  }

  console.log(JSON.stringify(probes, null, 2));
  const failed = probes.filter(p => !p.ok);
  console.log(`\nFailed: ${failed.length}/${probes.length}`);
}

// also do login probes for all 3 realms
async function loginProbe(label: string, email: string, password: string, realm: string) {
  // get csrf
  const csrfR = await fetch(`${API}/api/auth/csrf`);
  const csrfJ: any = await csrfR.json();
  const csrfToken = csrfJ.csrfToken;
  const cookie = csrfR.headers.get("set-cookie") ?? "";
  const body = new URLSearchParams({ csrfToken, email, password, realm, json: "true" });
  const r = await fetch(`${API}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body,
    redirect: "manual",
  });
  return { label, status: r.status, location: r.headers.get("location") };
}

(async () => {
  await run();
  console.log("\n== LOGIN PROBES ==");
  const logins = await Promise.all([
    loginProbe("infra-admin", "admin@aeronex.io", "ChangeMe-InfraAdmin-99!", "INFRAOS").catch(e => ({ label: "infra-admin", err: e.message })),
    loginProbe("broker-admin", "admin@halcyonfx.com", "ChangeMe-BrokerAdmin-99!", "BROKER").catch(e => ({ label: "broker-admin", err: e.message })),
    loginProbe("client-trader", "trader@example.com", "ChangeMe-Trader-99!", "CLIENT").catch(e => ({ label: "client-trader", err: e.message })),
  ]);
  console.log(JSON.stringify(logins, null, 2));
})();
