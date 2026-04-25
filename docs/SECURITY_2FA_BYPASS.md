# Security: 2FA Bypass Triple-Gate

## What it is

Local development needs to bypass TOTP to allow seeded test accounts to log in
quickly. Production must never allow this. We enforce a **triple-gate** that
must *all* be satisfied for the bypass to take effect; any one of them being
false closes the gate.

## The Three Gates (all must be true)

1. **`isProdHost === false`**
   - `NODE_ENV !== "production"` **OR** `NEXTAUTH_URL` points at `localhost`/`127.0.0.1`/`[::1]`.
2. **`AERONEX_ENV !== "prod"`**
   - Operations-defined env tag (`dev` / `stage` / `prod`). Set `AERONEX_ENV=prod`
     in any environment that should never accept the bypass — even if it is
     temporarily reachable on `localhost`.
3. **`requestIsLocalhost(req) === true`**
   - Per-request inspection of the `Host` header. The header must match
     `^(localhost|127\.0\.0\.1|\[?::1\]?)(:\d+)?$`. A request received from a
     remote browser cannot satisfy this even if the boot-time URL was localhost.

Plus the explicit opt-in:

- **`DISABLE_2FA_FOR_LOCAL_TESTING === "1"`** must be set on the API service.

If any gate is false → 2FA is enforced as normal (TOTP required).

## Threat Model

| Threat | Mitigation |
| --- | --- |
| Operator forgets to unset bypass before deploy | `env-guard.ts` refuses to boot under `AERONEX_ENV=prod` with bypass enabled. |
| Reverse-proxy exposes a "localhost-bound" instance to the public Internet | Per-request Host check rejects any request whose `Host` is not `localhost`. |
| Subdomain hijack causes `NEXTAUTH_URL` to resolve unexpectedly | `AERONEX_ENV=prod` short-circuits regardless of URL. |
| Code-path drift re-enables bypass at runtime | `shouldSkipTotp(req)` is a single function, called from `authorize()` only. Greppable. |

## How to disable explicitly (production)

Set in the API process environment:

```bash
AERONEX_ENV=prod
# (leave DISABLE_2FA_FOR_LOCAL_TESTING unset, or set to "0")
```

Boot will refuse if `DISABLE_2FA_FOR_LOCAL_TESTING=1` is also present.

## How to enable for local dev

```bash
NODE_ENV=development
NEXTAUTH_URL=http://localhost:4103
AERONEX_ENV=dev
DISABLE_2FA_FOR_LOCAL_TESTING=1
NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING=1   # shows amber DevBypassBanner in portals
```

## UI Indicator

When the bypass is active, all three portals render an amber `DevBypassBanner`
at the top of every page. The banner is shown only when the browser is on
`localhost` AND `NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING === "1"`. It cannot
be hidden by CSS overrides (z-index 9999, position fixed).

## Code References

- API gate: [aeronex-api/src/lib/auth.ts](../aeronex-api/src/lib/auth.ts) → `shouldSkipTotp(req)`
- Boot guard: [aeronex-api/src/lib/env-guard.ts](../aeronex-api/src/lib/env-guard.ts)
- UI banner (×3): `src/components/dev-bypass-banner.tsx` in each portal
