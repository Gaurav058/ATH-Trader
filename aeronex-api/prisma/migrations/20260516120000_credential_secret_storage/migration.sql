-- Credential-secret-storage migration
-- ────────────────────────────────────
-- Adds an encrypted at-rest column for LP and FP provider credentials so the
-- InfraOS admin can paste a raw API key into the form instead of editing .env
-- and entering a pointer.
--
-- The existing `credentialRef` column stays — it's the pointer-resolution path
-- (env:/secret://env/, file://, bare-name) used for Docker secrets and other
-- production-grade secret stores.
--
-- The new `credentialSecret` column stores AES-256-GCM ciphertext produced by
-- `aeronex-api/src/lib/crypto/credential-cipher.ts`. Format is a single string
-- "v1:<iv>:<tag>:<ct>" (base64) so we can rotate the wire format later without
-- changing the column type.
--
-- Read precedence at runtime: credentialSecret (decrypted) → credentialRef
-- (resolved). Either path produces the same `credentialValue` for adapters.

ALTER TABLE "LiquidityProvider"
  ADD COLUMN "credentialSecret" TEXT;

ALTER TABLE "FeedProvider"
  ADD COLUMN "credentialSecret" TEXT;

COMMENT ON COLUMN "LiquidityProvider"."credentialSecret" IS
  'AES-256-GCM ciphertext (v1:iv:tag:ct base64) of the raw provider credential. Decrypted at runtime by credential-cipher.ts. NULL means no inline secret stored; runtime falls back to credentialRef pointer resolution.';

COMMENT ON COLUMN "FeedProvider"."credentialSecret" IS
  'AES-256-GCM ciphertext (v1:iv:tag:ct base64) of the raw provider credential. Decrypted at runtime by credential-cipher.ts. NULL means no inline secret stored; runtime falls back to credentialRef pointer resolution.';
