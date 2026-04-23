const BASE = process.env.AERONEX_API_BASE || "http://127.0.0.1:4103";

function parseSetCookies(headers) {
  const raw = headers.get("set-cookie");
  if (!raw) return [];
  return raw.split(/,(?=\s*[^;]+=)/g).map((s) => s.trim());
}

function mergeCookies(existing, setCookies) {
  const jar = new Map();
  for (const part of (existing || "").split(/;\s*/)) {
    if (!part) continue;
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    jar.set(part.slice(0, idx), part.slice(idx + 1));
  }
  for (const sc of setCookies) {
    const first = sc.split(";", 1)[0];
    const idx = first.indexOf("=");
    if (idx <= 0) continue;
    jar.set(first.slice(0, idx), first.slice(idx + 1));
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function getCsrf(cookie = "") {
  const res = await fetch(`${BASE}/api/auth/csrf`, {
    headers: cookie ? { cookie } : {},
  });
  const setCookies = parseSetCookies(res.headers);
  const nextCookie = mergeCookies(cookie, setCookies);
  const data = await res.json();
  return { csrfToken: data.csrfToken, cookie: nextCookie };
}

async function login({ email, password, realm }) {
  let cookie = "";
  const { csrfToken, cookie: c1 } = await getCsrf(cookie);
  cookie = c1;

  const form = new URLSearchParams({
    csrfToken,
    email,
    password,
    realm,
    callbackUrl: `${BASE}/`,
    json: "true",
  });

  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie,
    },
    body: form,
    redirect: "manual",
  });

  cookie = mergeCookies(cookie, parseSetCookies(res.headers));

  const sessionRes = await fetch(`${BASE}/api/auth/session`, {
    headers: { cookie },
  });
  const session = await sessionRes.json();

  return {
    loginStatus: res.status,
    sessionStatus: sessionRes.status,
    cookie,
    session,
  };
}

async function probe(cookie, path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { cookie },
  });
  const text = await res.text();
  return {
    path,
    status: res.status,
    bodySnippet: text.slice(0, 220).replace(/\s+/g, " "),
  };
}

async function run() {
  const client = await login({
    email: "trader@example.com",
    password: "test123",
    realm: "CLIENT",
  });

  const infra = await login({
    email: "admin@aeronex.io",
    password: "test123",
    realm: "INFRAOS",
  });

  const clientPaths = [
    "/api/quotes?symbols=EURUSD,XAUUSD",
    "/api/ohlc?symbol=EURUSD&tf=M1&limit=5",
    "/api/feed-providers",
    "/api/trades",
  ];

  const infraPaths = [
    "/api/feed-providers",
    "/api/tenants/BRK-1001/feed-bindings",
    "/api/services",
  ];

  const clientResults = [];
  for (const p of clientPaths) clientResults.push(await probe(client.cookie, p));

  const infraResults = [];
  for (const p of infraPaths) infraResults.push(await probe(infra.cookie, p));

  console.log(JSON.stringify({
    base: BASE,
    clientAuth: {
      loginStatus: client.loginStatus,
      sessionStatus: client.sessionStatus,
      user: client.session?.user || null,
    },
    infraAuth: {
      loginStatus: infra.loginStatus,
      sessionStatus: infra.sessionStatus,
      user: infra.session?.user || null,
    },
    clientResults,
    infraResults,
  }, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
