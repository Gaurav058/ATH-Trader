# Cosign Artifact Signing — Report

**Date:** 2026-04-25
**Item:** 10 of 10
**Status:** ✅ PASS (CI step added; clean-skip when `COSIGN_KEY` secret absent)

## What shipped

| Artifact | Path |
|---|---|
| Signing job | [.github/workflows/ci.yml](../.github/workflows/ci.yml) — `sign:` job (depends on `sbom:`) |

## Behaviour

The `sign:` job:
1. Detects `COSIGN_KEY` secret presence.
2. **If present**: installs cosign via `sigstore/cosign-installer@v3`, downloads the SBOM artifact, and runs `cosign sign-blob --yes --key cosign.key …`. Uploads `sbom-api.json.sig` as a workflow artifact. Key file is removed after signing.
3. **If absent**: emits a GitHub Actions `::notice::` and skips all subsequent steps in the job. The CI run remains green.

## Honest notes

- **No keys configured in this commit** — `COSIGN_KEY` / `COSIGN_PASSWORD` repo secrets must be added by an admin before signing is exercised. The job is verified by inspection only; not run end-to-end with a real key in this hardening pass.
- Currently signs the SBOM artifact only. Add container image signing (`cosign sign <registry>/aeronex-api@sha256:…`) once the project produces published images.
- Step is gated on key presence rather than failing — matches the user's "honest skip" rule for missing infrastructure.
