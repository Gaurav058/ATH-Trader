# REAL_FAILURE_REPRODUCTION_REPORT
Date: 2026-04-24. Scope: localhost only.

## Environments
- API: `http://localhost:4103`
- Broker OS: `http://127.0.0.1:4100`
- Client Terminal: `http://127.0.0.1:4101`
- InfraOS: `http://127.0.0.1:4102`
- PM2: 4/4 online, clean logs (only `DEP0060` util._extend benign warning).

## Backend HTTP reproduction — NOT failing
Direct HTTP probes against each portal with a fresh cookie jar succeed on all three realms:

### Broker admin via `127.0.0.1:4100` (rewrite → API 4103)
```
CSRF → 200
POST /api/auth/callback/credentials → 302, Set-Cookie: authjs.session-token=…; Path=/; HttpOnly; SameSite=Lax
GET /api/me → 200
{"email":"admin@halcyonfx.com","realm":"BROKER","role":"BROKER_ADMIN","tenantId":"BRK-1001","mustChangePassword":true}
```

### InfraOS admin via `127.0.0.1:4102`
```
POST /api/auth/callback/credentials → 302
GET /api/me → 200
{"email":"admin@aeronex.io","realm":"INFRAOS","role":"PROVIDER_ADMIN","tenantId":null,"mustChangePassword":true}
```

So: on a **clean** browser/cookie jar, both portals work perfectly. The scripted pass was not wrong — but it did not reproduce the real-user condition.

## Real-browser reproduction — IS failing
The actual failure appears when the same browser has already touched another portal. Because all three portals share `localhost` (or `127.0.0.1`) as the hostname, **browsers store NextAuth cookies host-only and port-agnostic per RFC 6265**. The cookie set by the CLIENT portal on `localhost:4101` is automatically sent to `localhost:4100` (Broker) and `localhost:4102` (InfraOS) as well.

### Reproduction with shared cookie jar
```
# Step 1: Login CLIENT jhon@example.com on :4101 → cookie `authjs.session-token` stored for localhost
# Step 2: GET /api/me on :4100 (Broker portal) with same jar
BROKER /api/me status: 200
body: {"email":"jhon@example.com","realm":"CLIENT","role":"TRADER",...}
```
The Broker portal sees a **CLIENT** user. `RealmGuard` goes to `status="wrong-realm"` and renders the "Wrong portal" panel indefinitely. The user is stranded there; the sign-out button is a manual step many users don't intuitively take.

### What the user sees in the browser
- Open `http://127.0.0.1:4100/` after using CLIENT terminal → screen shows "Wrong portal / You are signed in as jhon@example.com (realm CLIENT). This portal requires BROKER."
- The user interprets this as "Broker OS is broken" and reports the failure.
- Same pattern reproduces on InfraOS (`:4102`) if any other realm's cookie is present.

## Confirmed failure class
- NOT credential failure.
- NOT NEXTAUTH_URL mismatch.
- NOT CSRF.
- NOT stale build.
- **Stale/leaked session cookie across portals on the same hostname (port-agnostic cookies).**
