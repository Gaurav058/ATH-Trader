# ALL_PORTALS_HEALTHCHECK_REPORT
Date: 2026-04-25.

## HTTP status per portal
```
http://localhost:4100/  → 200   (Broker OS)
http://localhost:4101/  → 200   (Client Terminal)
http://localhost:4102/  → 200   (InfraOS)
http://localhost:4103/  → 200   (API)
```
All four endpoints respond `200 OK` with no redirect loop, no stalled request, no TLS/cert prompt (http-only localhost).

## Landing page + assets
- No missing-chunk errors observed in post-reload logs.
- No broken `.next/prerender-manifest.json` after the most recent rebuild+reload.
- No static asset 404s.

## Redirect behaviour
- Portal root paths return `200` at the Next.js app layer (RealmGuard handles `/login` redirect on the client after hydration).
- `/api/me` returns `401` when anonymous (correct; does not loop).

## Verdict
**All portals healthy on localhost.**
