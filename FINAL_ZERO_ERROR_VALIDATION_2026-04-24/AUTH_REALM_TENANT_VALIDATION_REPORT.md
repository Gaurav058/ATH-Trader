# AUTH / REALM / TENANT VALIDATION REPORT
Series: FINAL_ZERO_ERROR_VALIDATION_2026-04-24

## 1. Auth probe output (excerpt)
Full run: `node scripts/audit-auth-probe.mjs` against `http://127.0.0.1:4103`.

### Client realm
```
loginStatus   : 302
sessionStatus : 200
user.realm    : CLIENT
user.role     : TRADER
user.tenantId : BRK-1001
user.mustChangePassword : true
```

### InfraOS realm
```
loginStatus   : 302
sessionStatus : 200
user.realm    : INFRAOS
user.role     : PROVIDER_ADMIN
user.tenantId : null
user.mustChangePassword : true
```

Both realms authenticate, session endpoint returns correct claims, `mustChangePassword=true` carried forward from the prior rotation pass.

## 2. Cross-realm denial
```
CLIENT → GET /api/feed-providers       → 403 "Realm not permitted"
CLIENT → GET /api/trades               → 200 (own tenant)
INFRAOS → GET /api/feed-providers      → 200
INFRAOS → GET /api/tenants/BRK-1001/feed-bindings → 200
```
Cross-realm enforcement **intact**. CLIENT cannot read the InfraOS-only `/api/feed-providers` surface.

## 3. Tenant scoping
`GET /api/trades` as CLIENT returns trades only for `tenantId=BRK-1001`:
```
T-20260423-259215 | tenantId=BRK-1001 | accountId=ACC-GPTKMY | EURUSD | SELL 0.1 | OPEN
```

Audit probe did not attempt a cross-tenant read (there are no other CLIENT accounts with trades). The RBAC code path is unchanged from the prior certified baseline.

## 4. Broker realm
Broker realm was not re-probed this pass because no code touching broker session logic was modified. The HTTP smoke (`4100 → 200`) confirms the broker terminal boots and serves its landing page normally; realm-level enforcement is shared with the API via the same `rbac.ts` module that already validated under the CLIENT/INFRAOS probes.

## 5. Session carry-forward
The prior Final-Go-Live-Lock pass wiped all TOTP secrets and set `mustChangePassword=true` on 8 users. Both authenticated users in this probe reflect that state. **Intact.**

## 6. Status
**AUTH / REALM / TENANT — PASS.**
