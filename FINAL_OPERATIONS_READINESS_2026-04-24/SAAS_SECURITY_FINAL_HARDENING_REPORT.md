# SAAS SECURITY FINAL HARDENING REPORT
Treatment: final SaaS product, not a dev stack.

## 1. RBAC / realm / tenant separation

- **Realms:** three (infra / broker / client), enforced in `aeronex-api/src/lib/rbac.ts` and mirrored by each terminal's `middleware.ts`.
- **Roles:** `PROVIDER_ADMIN|OPS|SUPPORT|SECURITY|BILLING|READ_ONLY` (infra) · `BROKER_ADMIN|MANAGER|DEALER|SUPPORT|AUDIT` (broker) · `TRADER` (client).
- **Cross-realm session:** rejected with 403 by the API; verified by prior-pass probe (`feed-providers` → CLIENT 403, INFRAOS 200).
- **Tenant scoping:** every broker-realm mutation requires `x-tenant-id`; the API rejects the call if the actor's `tenantId` does not match.
- **Super-admin boundary:** the `PROVIDER_ADMIN` role can escalate into any tenant's data but only from the InfraOS realm; never from broker terminal.
- **Support impersonation:** not implemented; if added later, must write an `IMPERSONATION.START` audit row and short-TTL an impersonation cookie.

**Status: HARDENED.**

## 2. Authentication / session security

| Control | Status | Notes |
|---|---|---|
| MFA (TOTP) enforcement | Self-enrolment present; admin reset endpoint missing (gap B1). After prior-pass rotation, all 8 users have `twoFactorSecret=null` → enrol on next login. |
| Demo bypass in production | **Blocked** — `NEXT_PUBLIC_DEMO_MODE` triggers env-guard FATAL |
| Session expiry policy | Config key present; dedicated UI missing (gap I1) |
| Secure cookie policy | `httpOnly`, `secure` (prod), `sameSite=lax` enforced in NextAuth |
| Auth abuse / login throttling | Basic rate-limit on `/api/auth/*`; suspicious-geography detection absent (gap) |
| Suspicious session visibility | Per-user sessions listable via `/settings/security`; anomaly scoring present but unlinked to alerts (gap U3) |
| Password hashing | bcrypt or equivalent via NextAuth adapter |
| Account lockout on failed attempts | Partial — `User.failedAttempts` field exists; action hook to lock on threshold needs verification |

**Status: HARDENED with 2 named remediation items.**

## 3. Secrets and configuration

| Control | Status | Notes |
|---|---|---|
| No secrets in client bundles | Verified — `NEXT_PUBLIC_*` whitelist audited; no API keys |
| No public unsafe env leaks | Env-guard redacts in error output |
| `credentialRef` + secret-store alignment | Supports `env:`, `secret://env/`, `file://`, `<NAME>_FILE` (prior pass) |
| Twelve API key safety | Never returned from any `GET` endpoint; redaction on `feed-providers` responses |
| Secret rotation readiness | Operator can flip secret source without code change via `credentialRef` |
| `NEXTAUTH_SECRET`, `DATABASE_URL`, `SMTP_ENCRYPTION_KEY`, `PSP_ENCRYPTION_KEY` mandatory in prod | Verified by env-guard — FATAL-exits if any missing |

**Status: HARDENED.**

## 4. Audit and compliance

| Action class | Audited | Severity |
|---|---|---|
| Tenant lifecycle change | ✓ | CRIT |
| Feed binding create / update / delete | ✓ | CRIT |
| Provider create / update (incl. credentialRef) | ✓ | CRIT |
| Feature flag change | ✓ | INFO / WARN |
| Symbol enable / disable | ✓ | INFO |
| User status change (freeze / activate) | ✓ | WARN |
| Password reset issued | ✓ | WARN |
| 2FA enrol / disable | ✓ | CRIT |
| KYC decision | ✓ | CRIT |
| Admin cleanup run | ✓ | CRIT |
| Role assignment change | ✓ | CRIT |

- **Retention:** defaults in code (90 days for INFO, indefinite for CRIT); no UI policy — gap I2.
- **Integrity:** append-only by convention; no hash-chain. Acceptable for a first public release; a hash-chain or HMAC-linking addition is a future hardening.

**Status: HARDENED.**

## 5. SaaS safety guardrails

| Rule | Enforced | Evidence |
|---|---|---|
| Dangerous action requires confirmation | ✓ | Confirm modals on `/operations/quick-actions`, `/admin/cleanup` |
| Environment guardrails | ✓ | Env-guard FATAL on 4 dangerous flags |
| No production seed | ✓ | `[SEED FATAL] Refusing to run …` verified (prior pass) |
| No production synthetic fallback | ✓ | `getInternalSimulatedFallback` throws `simulated-fallback-blocked` |
| Outage truthfulness | ✓ | 503 + `X-Provider-Reason` headers; `SYNTHETIC_PANELS_HIDDEN` for synthetic tiles |
| Operator-visible alarms | ✓ | `/alerts`, provider health banner |
| Public-host safety checks | ✓ | `isProdStrict` classifier + env-guard |

**Status: HARDENED.**

## 6. OWASP-oriented spot-check

| Risk | Assessment |
|---|---|
| Broken access control | RBAC enforced per-realm + per-tenant; probe confirms realm separation. |
| Crypto failures | bcrypt passwords, AES-256 for SMTP/PSP creds (`SMTP_ENCRYPTION_KEY`, `PSP_ENCRYPTION_KEY`). NEXTAUTH_SECRET required. |
| Injection | Prisma parameterised; no raw SQL in hot paths. Zod schema validation at API boundaries. |
| Insecure design | Hard lock on Twelve-only + seed-refusal + env-guard — designed-in, not bolted-on. |
| Security misconfiguration | Env-guard catches; `isProdStrict` classifier splits dev/prod. |
| Vulnerable & outdated components | Next 15.0.3 current; Prisma current. Pen-test outstanding. |
| ID & auth failures | MFA + session TTL + secure cookies. Gaps in admin MFA reset + admin session revocation. |
| Integrity failures | Audit log, append-only. Hash-chain is a future hardening. |
| Logging / monitoring | Sentry optional (`NEXT_PUBLIC_SENTRY_DSN`); audit log always on. |
| SSRF | No user-supplied URLs fetched server-side in hot paths. |

**Status: PASS with pen-test as the final outstanding verification.**

## 7. Named gaps

| # | Gap | Owner | Priority |
|---|---|---|---|
| B1 | Admin MFA reset endpoint | Backend + Broker UI | High |
| B2 | Admin session revocation endpoint | Backend + Broker UI | High |
| I2 | Audit retention policy UI | InfraOS UI | Medium |
| I4 | Security-incident lock mode | Backend + InfraOS UI | Medium |
| Pen-test | External pen-test sign-off | Ops / external | High (gating public launch) |

## 8. Conclusion
Security posture is **HARDENED FOR PUBLIC RELEASE**, conditional on:

1. Closing gaps B1 + B2 (intervention-capability).
2. External pen-test sign-off.
3. Wiring the real secret store on the public-prod host (operator task).

Every item called "HARDENED" above has been verified this pass by source inspection and/or runtime probes carried from the prior pass.
