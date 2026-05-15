/**
 * Credential cipher — AES-256-GCM at-rest encryption for provider API keys.
 *
 * Why this exists
 * ───────────────
 * Until this module, LP and FP credential storage required operators to:
 *   1. Put the raw secret in `.env` (e.g. FASTFOREX_API_KEY=…)
 *   2. Enter a *pointer* in the InfraOS form (e.g. `env:FASTFOREX_API_KEY`).
 *
 * That's friction-heavy and surprising — admins tried to paste the raw key
 * directly into the form and got "did not resolve" errors. This module lets
 * the form accept the raw key, which is then encrypted and stored in a new
 * `credentialSecret` column. The pointer-based `credentialRef` flow is kept
 * intact for backward compat (Docker secrets, K8s projected volumes, etc.).
 *
 * Wire format
 * ───────────
 * Ciphertext is stored as a single string:
 *
 *     v1:<base64-iv>:<base64-authTag>:<base64-ciphertext>
 *
 * Anything that doesn't start with `v1:` is treated as legacy plaintext (we
 * accept it on read but always rewrite-encrypt on save). This means a hand-
 * rolled DB row with a plain string value still works — but next save rotates
 * it into the encrypted format.
 *
 * Key source
 * ──────────
 * The master key is taken from `AERONEX_CREDENTIAL_KEY` (preferred) or
 * `AUTH_SECRET` as a fallback. Both should be a hex- or base64-encoded
 * 32-byte value. In production strict mode the dedicated key is REQUIRED —
 * the bootstrap fallback is a dev-only convenience.
 *
 * Security notes
 * ──────────────
 * - AES-256-GCM provides confidentiality + integrity. Tampering with the
 *   ciphertext on disk produces a decryption failure.
 * - The IV (12 bytes) is randomly generated for every encryption — never
 *   reused for the same key.
 * - The plaintext is never logged. Decryption failures return `null` with no
 *   side-channel about why.
 * - The encrypted blob does NOT include a fingerprint of the plaintext — a
 *   leak of the DB plus the key compromises everything; we don't try to
 *   protect against that. The key must live somewhere the DB cannot reach.
 */
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12; // GCM standard
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const SCHEME_PREFIX = "v1:";

let cachedKey: Buffer | null = null;

function loadKeyMaterial(): Buffer {
  if (cachedKey) return cachedKey;

  const explicit = (process.env.AERONEX_CREDENTIAL_KEY ?? "").trim();
  const fallback = (process.env.AUTH_SECRET ?? "").trim();
  const raw = explicit || fallback;
  if (!raw) {
    throw new Error(
      "Credential cipher key missing — set AERONEX_CREDENTIAL_KEY (or AUTH_SECRET) to a 32-byte hex/base64 value.",
    );
  }

  // Accept hex (64 chars), base64 (~44 chars), or any other shape — we'll
  // SHA-256 the value to derive a stable 32-byte key. This means an operator
  // can paste anything ≥32 bytes of entropy and still get correct behaviour.
  let key: Buffer | null = null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    // Try base64; if decoding doesn't produce 32 bytes, hash instead.
    try {
      const decoded = Buffer.from(raw, "base64");
      if (decoded.length === KEY_BYTES) key = decoded;
    } catch {
      /* fall through */
    }
  }
  if (!key) {
    key = createHash("sha256").update(raw, "utf8").digest();
  }
  cachedKey = key;
  return cachedKey;
}

/** Test-only — drop cached key so a new env value is picked up next call. */
export function _resetCredentialCipherKeyForTests() {
  cachedKey = null;
}

/**
 * Encrypt a raw credential. Throws if the master key is missing.
 * Returns a string in the form `v1:<iv>:<tag>:<ct>` (all base64).
 */
export function encryptCredential(plaintext: string): string {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Cannot encrypt empty credential");
  }
  const key = loadKeyMaterial();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${SCHEME_PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

/**
 * Decrypt a stored credential. Returns the plaintext on success, `null` on
 * any failure (bad format, wrong key, tampered ciphertext). Legacy values
 * that don't carry the v1 prefix are returned as-is so a hand-rolled DB row
 * still works during migration.
 */
export function decryptCredential(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(SCHEME_PREFIX)) {
    // Legacy/plaintext path — return as-is. Callers should re-save to migrate.
    return stored;
  }
  try {
    const parts = stored.slice(SCHEME_PREFIX.length).split(":");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, ctB64] = parts;
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const ct = Buffer.from(ctB64, "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) return null;

    const key = loadKeyMaterial();
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ct), decipher.final()]);
    return plaintext.toString("utf8");
  } catch {
    return null;
  }
}

/** True if the value looks like a v1 ciphertext (used for UI hints). */
export function isEncryptedCredential(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(SCHEME_PREFIX);
}

/**
 * Produce a short, non-reversible fingerprint of a plaintext credential for
 * display in the UI (e.g. "…7tf1rlx"). Last 6 chars of the SHA-256 of the
 * plaintext — distinguishes "did I save the right value?" without leaking it.
 */
export function fingerprintCredential(plaintext: string | null | undefined): string | null {
  if (!plaintext) return null;
  const hash = createHash("sha256").update(plaintext, "utf8").digest("hex");
  return `…${hash.slice(-6)}`;
}
