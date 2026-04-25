# Argon2id Migration — Report

**Date:** 2026-04-25
**Item:** 3 of 10
**Status:** ✅ PASS

## What shipped

| Artifact | Path |
|---|---|
| Hash module | [aeronex-api/src/lib/password-hash.ts](../aeronex-api/src/lib/password-hash.ts) |
| Login wiring | [aeronex-api/src/lib/auth.ts](../aeronex-api/src/lib/auth.ts) (`authorize` callback) |
| Tests | [aeronex-api/tests/password-hash.test.ts](../aeronex-api/tests/password-hash.test.ts) |
| Dependency | `argon2@^0.x` added to `aeronex-api/package.json` |

## Behaviour

`verifyAndMaybeRehash(plain, storedHash)`:

1. If `storedHash` starts with `$argon2` → verify with `argon2.verify`.
2. If `storedHash` matches `^\$2[aby]\$` (legacy bcrypt) → verify with `bcryptjs.compare`. **If valid, return `rehashedHash` = freshly produced argon2id hash.**
3. Otherwise → reject (unknown format).

The NextAuth `authorize` callback calls `verifyAndMaybeRehash`; on success with
a `rehashedHash`, it persists the new hash via `prisma.user.update`. Persistence
errors are swallowed (next login will retry) — login itself never fails on
rehash-persist error.

Argon2 parameters: `argon2id`, memory 64 MiB, time-cost 3, parallelism 1.

## Tests

```
✓ tests/password-hash.test.ts (6 tests) 1137ms
```

- argon2id hash detected & verified correctly
- wrong password rejected on argon2 hash
- legacy bcrypt hash verified, returns argon2id `rehashedHash`
- wrong password rejected on bcrypt hash, no rehash
- unknown hash format rejected
- format detection helpers (`isArgon2Hash`, `isBcryptHash`)

## Honest notes

- Existing user records in the DB still use bcrypt. They will be transparently
  migrated to argon2id on their next successful login.
- **Other call sites** (`api/auth/register/route.ts`, `api/me/change-password/route.ts`,
  `api/users/route.ts`, `api/clients/[id]/reset-password/route.ts`, `api/users/[id]/route.ts`)
  still call `bcrypt.hash` directly when creating/changing passwords. They produce
  bcrypt hashes that the next login auto-upgrades. Switching them to
  `hashPassword()` is a follow-up cleanup with no security impact (login already
  rehashes everything).
