import { describe, it, expect } from "vitest";
import bcrypt from "bcryptjs";
import { hashPassword, verifyAndMaybeRehash, isArgon2Hash, isBcryptHash } from "@/lib/password-hash";

describe("password-hash", () => {
  it("hashPassword returns argon2id hash", async () => {
    const h = await hashPassword("pw-correct-horse");
    expect(isArgon2Hash(h)).toBe(true);
    expect(h).toMatch(/^\$argon2id\$/);
  });

  it("verifies a fresh argon2 hash", async () => {
    const h = await hashPassword("pw-1");
    const r = await verifyAndMaybeRehash("pw-1", h);
    expect(r.ok).toBe(true);
    expect(r.rehashedHash).toBeUndefined();
  });

  it("rejects wrong password against argon2 hash", async () => {
    const h = await hashPassword("pw-2");
    const r = await verifyAndMaybeRehash("nope", h);
    expect(r.ok).toBe(false);
  });

  it("verifies a legacy bcrypt hash and returns rehashedHash", async () => {
    const bcryptHash = await bcrypt.hash("legacy-pw", 8);
    expect(isBcryptHash(bcryptHash)).toBe(true);
    const r = await verifyAndMaybeRehash("legacy-pw", bcryptHash);
    expect(r.ok).toBe(true);
    expect(r.rehashedHash).toBeDefined();
    expect(isArgon2Hash(r.rehashedHash!)).toBe(true);
  });

  it("rejects wrong password against bcrypt hash and does not rehash", async () => {
    const bcryptHash = await bcrypt.hash("legacy-pw", 8);
    const r = await verifyAndMaybeRehash("wrong", bcryptHash);
    expect(r.ok).toBe(false);
    expect(r.rehashedHash).toBeUndefined();
  });

  it("refuses unknown hash format", async () => {
    const r = await verifyAndMaybeRehash("anything", "not-a-real-hash");
    expect(r.ok).toBe(false);
  });
});
