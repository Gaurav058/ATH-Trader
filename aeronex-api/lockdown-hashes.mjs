// One-off: generate argon2id hashes for 6 throwaway lockdown passwords.
// We discard the plaintext intentionally — these accounts should become
// unloggable until manually re-rotated.
import argon2 from "argon2";
import crypto from "node:crypto";

const ARGON_OPTS = {
  type: argon2.argon2id,
  memoryCost: 64 * 1024,
  timeCost: 3,
  parallelism: 1,
};

const emails = [
  "admin@aeronex.io",
  "security@aeronex.io",
  "support@aeronex.io",
  "admin@halcyonfx.com",
  "manager@halcyonfx.com",
  "trader@example.com",
];

const results = [];
for (const email of emails) {
  // 48 bytes of urandom → ~64 char base64 password. Never logged.
  const plain = crypto.randomBytes(48).toString("base64");
  const hash = await argon2.hash(plain, ARGON_OPTS);
  results.push({ email, hash });
}

console.log(JSON.stringify(results, null, 2));
