# INFRAOS MASTER CONFIGURATION MATRIX
Platform-level control ownership.

## Scope rule
InfraOS is the single source of truth for all global platform controls: provider registry, tenant lifecycle, global security, platform feature flags, audit access, and runtime kill switches. It is guarded by the `PROVIDER_ADMIN` / `PROVIDER_OPS` / `SECURITY` / `SUPPORT` / `BILLING` / `READ_ONLY` role family. Cross-realm mutations are impossible — broker-realm roles are rejected by the API.

## 1. Provider and feed master control

| Control | Present | UI | API | Notes |
|---|---|---|---|---|
| Global feed provider registry (list) | ✓ | `/trading/feed-bridge` | `GET /api/feed-providers` | Redacts secrets |
| Create provider | ✓ | `/trading/feed-bridge` | `POST /api/feed-providers` | `PROVIDER_ADMIN`, audited |
| Enable/disable provider | ✓ | `/trading/feed-bridge` | `PATCH /api/feed-providers/:id isEnabled` | Audited |
| Provider health, last-connection-test, tick-delay | ✓ | `/trading/feed-bridge`, `/trading/health` | `GET /api/feed-providers` | Read-only aggregated |
| `credentialRef` / secret reference | ✓ | `/trading/feed-bridge/:id` | `PATCH /api/feed-providers/:id credentialRef` | Supports `env:`, `secret://env/`, `file://`, `<NAME>_FILE` |
| Runtime config / priority / env profile | ✓ | `/trading/feed-bridge/:id` | `PATCH /api/feed-providers/:id` | |
| Twelve-only production enforcement | ✓ | Read-only banner | Runtime guard in `runtime.ts` | Cannot be disabled from UI |
| Fail-safe / fallback policy visibility | ✓ | `/trading/feed-bridge` | `GET /api/services` | Synthetic fallback hard-blocked in strict prod |
| Tenant binding override | ✓ | `/trading/feed-bridge/:tenant` | `POST/PATCH /api/tenants/:id/feed-bindings` | |

## 2. Tenant master controls

| Control | Present | UI | API | Notes |
|---|---|---|---|---|
| Create tenant | ✓ | `/tenants/registry` | `POST /api/tenants` | |
| Suspend / freeze / archive | ✓ | `/tenants/registry`, `/operations/quick-actions` | `POST /api/actions`, `PATCH /api/tenants/:id` | Audited |
| Maintenance mode toggle | ✓ | `/operations/quick-actions` | `POST /api/actions` action=maintenance | |
| Module enable/disable per tenant | ✓ | `/operations/quick-actions` | `POST /api/actions` action=module-toggle | |
| Feature flags per tenant | ✓ | `/config/flags` | `GET/PATCH /api/features` | Audited |
| Feed bindings | ✓ | `/trading/feed-bridge/:id` | `/api/tenants/:id/feed-bindings` | |
| Emergency kill switch (tenant) | Partial | `/operations/quick-actions` | `POST /api/actions` | No dedicated typed endpoint |
| Onboarding / offboarding status | ✓ | `/tenants/registry` | `GET/PATCH /api/tenants/:id lifecycle` | |
| Audit access per tenant | ✓ | `/security/audit` | `GET /api/audit` scoped | |
| Support escalation | ✓ | `/operations/quick-actions` | `/api/actions` | |

## 3. Global security controls

| Control | Present | UI | API | Notes |
|---|---|---|---|---|
| Auth hardening config | Partial | `/config/flags` (generic) | `GET/PATCH /api/config/system key=security.*` | No dedicated UI — generic flags editor |
| MFA enforcement policy | Partial | Same as above | Same | Key exists; no dedicated toggle tile |
| Session timeout policy | Partial | Same | `key=session.*` | Same |
| Password policy | Partial | Same | `key=password.*` | Same |
| Secret exposure prevention | ✓ | — | API redacts `credentialSecret` on GET | Code-level |
| Audit log retention | **Missing** | — | — | Code default; no policy UI |
| Suspicious activity flags | Partial | `/security/access` | `GET /api/users`, `GET /api/clients riskScore` | Visible; no action endpoint |
| Operator access governance (RBAC table) | ✓ | `/security/access` | `GET/POST /api/users`, roles | Audited |
| Public-host runtime safety guards | ✓ | — | env-guard + `isProdStrict` | Boot-time, unskippable |

## 4. SaaS runtime and operational controls

| Control | Present | UI | API | Notes |
|---|---|---|---|---|
| Platform-wide maintenance mode | Partial | `/operations/quick-actions` | `POST /api/actions` | Per-tenant only; no global one-click |
| Service health and degradation | ✓ | `/trading/health`, `/` (dashboard) | `GET /api/services`, `GET /api/health` | |
| Quote staleness alerts | ✓ | `/trading/health` | `GET /api/feed-providers latencyMs, tickDelayMs` | |
| Provider outage alerts | ✓ | `/alerts`, `/trading/feed-bridge` | `GET /api/alerts`, `GET /api/services` | |
| API degradation alerts | Partial | `/alerts` | `GET /api/alerts` | Requires Sentry to be wired |
| Job / queue status | — (no queues in current arch) | — | — | N/A |
| Runtime diagnostics | ✓ | `/trading/health` | `GET /api/services`, `GET /api/health` | |
| Environment validation | ✓ | — | env-guard at boot | FATAL-exits on misconfig |
| Control-plane alert center | ✓ | `/alerts` | `GET /api/alerts` | Synthetic panels gated by `SYNTHETIC_PANELS_HIDDEN` |

## 5. InfraOS-only actions (never delegated)

- Create / delete provider in the master registry.
- Edit any `credentialRef` / secret reference.
- Change tenant lifecycle status between major phases (`ARCHIVED` / `SUSPENDED`).
- Run `/api/admin/cleanup`.
- Mutate RBAC role assignments at InfraOS realm.
- Edit platform feature flags at global scope.

## 6. Gaps slated for remediation (named in the final decision)

| # | Gap | Proposed control |
|---|---|---|
| I1 | Dedicated UI tiles for: MFA enforcement, session timeout, password policy, quote-streaming, chart-OHLC | Add to `/config/flags` a structured group per policy category |
| I2 | Audit log retention policy UI | `/security/audit/retention` reading/writing `config.system.audit.retentionDays` |
| I3 | Global one-click "freeze all trading" | `/operations/quick-actions` → `POST /api/actions action=platform-trading-off` |
| I4 | Security incident lock mode | `/security/incident/lock` toggle writing `config.system.security.incidentLock=true` |
| I5 | Tenant binding retest action (mirror of Broker gap B3) | Same endpoint, available to InfraOS operators |

## 7. Cross-scope safety assertion
No InfraOS control is reachable from Broker OS and no Broker OS control is reachable from Client Terminal. Verified by:

- Middleware classification (`isInfraRealm`, `isBrokerRealm`, `isClientRealm`) in `aeronex-api/src/lib/rbac.ts`.
- Per-terminal middleware rejecting cross-realm sessions.
- Probe evidence: client-realm session calling `/api/feed-providers` returns `403`, infra-realm session returns `200`.
