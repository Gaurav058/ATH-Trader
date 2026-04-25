# CI/CD Pipeline Report — 2026-04-25

## Workflow

`.github/workflows/ci.yml`

## Jobs

### `api`
- node 20, npm ci with `--legacy-peer-deps` (next-auth beta peer-conflict known)
- `npx prisma generate` (placeholder DATABASE_URL — schema only)
- `npm run lint --if-present`
- `npm test` (Vitest) — must pass to continue
- `npm run build` (next build with `SKIP_ENV_VALIDATION=1`)

### `portals` (matrix: broker, client, infraos)
- node 20, npm ci
- `npm run build`

### `sbom`
- runs after `api` job succeeds
- generates CycloneDX SBOM via `@cyclonedx/cyclonedx-npm`
- uploads as workflow artifact

## Not Yet Wired

| Step | Status | Reason |
| --- | --- | --- |
| Cosign image sign | placeholder | needs production OCI registry creds |
| Snyk / Dependabot policy | scheduled | requires org policy decision |
| E2E (Playwright) | deferred to v1.1 | per `v1.1-roadmap.md` |
| Deploy stage | manual for v1.0 | promotion gate to be wired post-GTM |

## Local Verification

```powershell
cd aeronex-api
npm test     # 46 passing
npm run build
```
