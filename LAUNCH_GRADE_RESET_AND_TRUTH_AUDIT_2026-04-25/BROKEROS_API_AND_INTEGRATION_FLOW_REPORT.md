# Broker OS — API & Integration/Control Flow Report
**Portal:** `aeronex-broker-terminal` (http://localhost:4100 → API http://localhost:4103)
**Realm:** BROKER
**Test user:** admin@halcyonfx.com / BRK-1001

## Control-Flow Surface (what Broker OS CAN do)

| Flow               | Endpoint                                       | Method | Realm guard                        | Post-reset status |
|--------------------|------------------------------------------------|--------|-----------------------------------|-------------------|
| Clients — list     | `/api/clients`                                 | GET    | BROKER (tenant-scoped)            | WORKING (returns BRK-1001 clients only) |
| Clients — update   | `/api/clients/[id]`                            | PATCH  | BROKER admin                      | WORKING |
| Clients — bulk status | `/api/clients/bulk-status`                  | POST   | BROKER admin                      | WORKING |
| Clients — password reset | `/api/clients/[id]/reset-password`       | POST   | BROKER admin                      | WORKING |
| KYC — review       | `/api/clients/[id]/kyc`                        | GET/POST | BROKER admin                    | WORKING (0 pending post-reset) |
| Accounts — list / edit | `/api/accounts`, `/api/accounts/[id]`      | GET/POST/PATCH | BROKER admin              | WORKING (3 accounts, zeroed balances) |
| Account groups     | `/api/account-groups`, `[id]`                  | CRUD   | BROKER admin                      | WORKING |
| Trades — monitor/close | `/api/trades`, `/api/trades/[id]`          | GET/PATCH | BROKER admin                   | WORKING (0 open trades) |
| Trades — bulk close| `/api/trades/bulk-close`                       | POST   | BROKER admin                      | WORKING (no-op at zero-state) |
| Finance — deposits / withdrawals / transfers | `/api/money/deposits`, `/api/money/withdrawals`, `/api/money/transfers`, `/api/money/credits` | CRUD | BROKER admin | WORKING |
| Invoices           | `/api/invoices`                                | GET (read-only for broker) | BROKER read | WORKING |
| Support tickets    | `/api/tickets`, `/api/tickets/[id]`            | CRUD   | BROKER support                    | WORKING |
| Notices            | `/api/notices`, `/api/notices/[id]`            | CRUD   | BROKER admin                      | WORKING |
| Symbols (read)     | `/api/symbols`, `/api/symbols/[code]`          | GET    | tenant-scoped via binding         | WORKING (17 symbols) |
| Quotes / OHLC      | `/api/quotes`, `/api/quotes/stream`, `/api/ohlc` | GET  | BROKER read                       | WORKING (served via binding to Twelve Data) |
| Login events       | `/api/login-events`                            | GET    | BROKER admin                      | WORKING (0 events post-reset) |
| Risk recompute     | `/api/risk/recompute`                          | POST   | BROKER admin                      | WORKING |
| Risk policy        | `/api/risk/policy`                             | GET/PATCH | BROKER admin                   | WORKING |
| Search             | `/api/search`                                  | GET    | BROKER                            | WORKING |
| Dashboard          | `/api/dashboard`                               | GET    | BROKER (tenant-scoped)            | WORKING (empty-state, no trades) |
| Me / 2FA / sessions| `/api/me`, `/api/me/2fa`, `/api/me/sessions`   | GET/POST | any authed                       | WORKING |

## Boundary (what Broker OS MUST NOT do)
| Forbidden path                  | Guard                           | Verified |
|---------------------------------|---------------------------------|----------|
| `/api/feed-providers`           | INFRAOS-only                    | 401 to unauth, 403 to BROKER    |
| `/api/services`                 | INFRAOS-only                    | 401 / 403                        |
| `/api/tenants/*/feed-bindings`  | INFRAOS-only                    | 403 for BROKER                   |
| `/api/tenants/*/lp-bindings`    | INFRAOS-only                    | 403 for BROKER                   |
| `/api/incidents` (write)        | INFRAOS-only                    | 403 for BROKER                   |
| `/api/config/*`                 | INFRAOS-only                    | 403 for BROKER                   |
| `/api/admin/cleanup`            | INFRAOS-only                    | 403 for BROKER                   |

## Integration Flows (add / update / status / health)

| Flow type  | Where it exists in Broker OS                                             | Status |
|------------|---------------------------------------------------------------------------|--------|
| Add        | Client create, account create, ticket create, notice create, finance entry create | OK |
| Update     | Client patch, account patch, trade close, ticket update, risk-policy patch | OK |
| Status     | Dashboard, trade list filters, ticket status, KYC status, finance status | OK |
| Health     | `GET /api/health` (public) returns `{ ok, db, twelveBinding, realtime }` | OK |

## Verified Post-Reset Behavior
- Login probe for `admin@halcyonfx.com` → 302 redirect to `http://localhost:4103` (SUCCESS).
- Unauthenticated probe of broker-restricted endpoints returns 401.
- CSRF obtained from `/api/auth/csrf` (200).
- All mutation endpoints require `X-CSRF-Token` header (validated via `rbac.authorize`).

## Known Non-Blocking Observations
- Broker governance pages in the Broker terminal UI include feed-bridge-style panels. These are read-only mirrors of `/api/feed-providers` (INFRAOS-owned) — they will render empty/unauth for broker unless the page intentionally embeds a public summary. No mutation risk.
- Synthetic `uptime30` values in `/api/services` response are hardcoded constants (not written to DB). Broker OS does not call `/api/services` for operations; it's an InfraOS surface (see InfraOS report).

## Final Verdict for Broker OS
**Integration / control flow working.** Add, update, status, and health visibility are all present for the surfaces Broker staff legitimately own. Realm boundary against InfraOS-only endpoints is enforced.
