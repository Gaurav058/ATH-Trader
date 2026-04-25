/**
 * Password hashing — argon2id primary, bcrypt legacy verifier with rehash-on-login.
 *
 * - hashPassword: always argon2id for new hashes.
 * - verifyAndMaybeRehash: detects bcrypt ($2a/$2b/$2y prefix) hashes, verifies
 *   with bcryptjs, and if valid returns a fresh argon2id hash for the caller
 *   to persist. Argon2 hashes ($argon2id$) verified directly.
 */
import argon2 from "argon2";
import bcrypt from "bcryptjs";

const ARGON_OPTS: argon2.Options = {
  type: argon2.argon2id,
  // Conservative defaults: ~64MB memory, 3 iterations, 1 lane.
  memoryCost: 64 * 1024,
  timeCost: 3,
  parallelism: 1,
};

export function isBcryptHash(hash: string): boolean {
  return /^\$2[aby]\$/.test(hash);
}

export function isArgon2Hash(hash: string): boolean {
  return hash.startsWith("$argon2");
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, ARGON_OPTS);
}

export interface VerifyResult {
  ok: boolean;
  /** Present when the stored hash was legacy bcrypt and login succeeded. */
  rehashedHash?: string;
}

export async function verifyAndMaybeRehash(plain: string, storedHash: string): Promise<VerifyResult> {
  if (!storedHash) return { ok: false };
  if (isArgon2Hash(storedHash)) {
    try {
      const ok = await argon2.verify(storedHash, plain);
      return { ok };
    } catch {
      return { ok: false };
    }
  }
  if (isBcryptHash(storedHash)) {
    const ok = await bcrypt.compare(plain, storedHash);
    if (!ok) return { ok: false };
    const rehashedHash = await hashPassword(plain);
    return { ok: true, rehashedHash };
  }
  // Unknown format — refuse.
  return { ok: false };
}
