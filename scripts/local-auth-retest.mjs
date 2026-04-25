// Local auth retest: CLIENT / BROKER / INFRAOS with freshly reset passwords.
// Uses NextAuth v5 CSRF + form-urlencoded flow against localhost API.
const BASE = process.env.AERONEX_API_BASE || "http://127.0.0.1:4103";

function parseSetCookies(h) {
  const raw = h.get("set-cookie");
  if (!raw) return [];
  return raw.split(/,(?=\s*[^;]+=)/g).map((s) => s.trim());
}
function mergeCookies(existing, setCookies) {
  const jar = new Map();
  for (const part of (existing || "").split(/;\s*/)) {
    if (!part) continue;
    const i = part.indexOf("=");
    if (i <= 0) continue;
    jar.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const sc of setCookies) {
    const first = sc.split(";", 1)[0];
    const i = first.indexOf("=");
    if (i <= 0) continue;
    jar.set(first.slice(0, i), first.slice(i + 1));
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}
async function getCsrf(cookie = "") {
  const res = await fetch(`${BASE}/api/auth/csrf`, { headers: cookie ? { cookie } : {} });
  const next = mergeCookies(cookie, parseSetCookies(res.headers));
  const data = await res.json();
  return { csrfToken: data.csrfToken, cookie: next };
}
async function login({ email, password, realm }) {
  let cookie = "";
  const { csrfToken, cookie: c1 } = await getCsrf(cookie);
  cookie = c1;
  const form = new URLSearchParams({
    csrfToken, email, password, realm,
    callbackUrl: `${BASE}/`, json: "true",
  });
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body: form, redirect: "manual",
  });
  cookie = mergeCookies(cookie, parseSetCookies(res.headers));
  const sRes = await fetch(`${BASE}/api/auth/session`, { headers: { cookie } });
  const session = await sRes.json();
  return { loginStatus: res.status, sessionStatus: sRes.status, cookie, session };
}
async function probe(cookie, path) {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie } });
  const text = await res.text();
  return { path, status: res.status, bodySnippet: text.slice(0, 200).replace(/\s+/g, " ") };
}

async function run() {
  const clientUser = { email: "trader@example.com", password: "ChangeMe-Trader-99!", realm: "CLIENT" };
  const brokerAdmin = { email: "admin@halcyonfx.com", password: "ChangeMe-BrokerAdmin-99!", realm: "BROKER" };
  const brokerMgr = { email: "manager@halcyonfx.com", password: "ChangeMe-BrokerMgr-99!", realm: "BROKER" };
  const infraAdmin = { email: "admin@aeronex.io", password: "ChangeMe-InfraAdmin-99!", realm: "INFRAOS" };
  const infraSec = { email: "security@aeronex.io", password: "ChangeMe-Security-99!", realm: "INFRAOS" };
  const infraSup = { email: "support@aeronex.io", password: "ChangeMe-Support-99!", realm: "INFRAOS" };

  const c = await login(clientUser);
  const bA = await login(brokerAdmin);
  const bM = await login(brokerMgr);
  const iA = await login(infraAdmin);
  const iS = await login(infraSec);
  const iSu = await login(infraSup);

  // CLIENT realm probes
  const clientProbes = await Promise.all([
    probe(c.cookie, "/api/quotes?symbols=EURUSD,XAUUSD"),
    probe(c.cookie, "/api/trades"),
    probe(c.cookie, "/api/feed-providers"), // must be 403
    probe(c.cookie, "/api/services"),       // must be 403
    probe(c.cookie, "/api/tenants/BRK-1001/feed-bindings"), // must be 403
  ]);

  // BROKER realm probes (admin)
  const brokerProbes = await Promise.all([
    probe(bA.cookie, "/api/feed-providers"),
    probe(bA.cookie, "/api/services"),
    probe(bA.cookie, "/api/tenants/BRK-1001/feed-bindings"),
  ]);

  // INFRAOS realm probes
  const infraProbes = await Promise.all([
    probe(iA.cookie, "/api/feed-providers"),
    probe(iA.cookie, "/api/services"),
    probe(iA.cookie, "/api/tenants/BRK-1001/feed-bindings"),
  ]);

  const summarize = (label, r) => ({
    label,
    loginStatus: r.loginStatus,
    sessionStatus: r.sessionStatus,
    user: r.session?.user || null,
  });

  console.log(JSON.stringify({
    base: BASE,
    auths: [
      summarize("CLIENT trader", c),
      summarize("BROKER admin", bA),
      summarize("BROKER manager", bM),
      summarize("INFRAOS admin", iA),
      summarize("INFRAOS security", iS),
      summarize("INFRAOS support", iSu),
    ],
    clientProbes,
    brokerProbes,
    infraProbes,
  }, null, 2));
}

run().catch((e) => { console.error(e); process.exit(1); });
