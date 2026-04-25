import crypto from "crypto";

/**
 * Lightweight TOTP (RFC 6238) helper for AeroNex self-serve 2FA enrolment.
 * No external dependencies — uses Node's crypto.createHmac.
 * Algorithm: HMAC-SHA1, 6 digits, 30-second steps.
 */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateBase32Secret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let out = "";
  let bits = 0;
  let val = 0;
  for (const b of buf) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 0x1f];
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/g, "").toUpperCase().replace(/\s+/g, "");
  const out: number[] = [];
  let bits = 0;
  let val = 0;
  for (const c of clean) {
    const idx = B32.indexOf(c);
    if (idx < 0) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Compute the 6-digit HOTP code for a given counter. (Internal — used by totp/verifyTotp) */
function hotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  // 64-bit big-endian counter
  for (let i = 7; i >= 0; i--) {
    buf[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }
  const h = crypto.createHmac("sha1", key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  const bin =
    ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return (bin % 1_000_000).toString().padStart(6, "0");
}

/** Current TOTP code for a base32 secret. */
export function totp(secret: string, nowSec: number = Math.floor(Date.now() / 1000), step = 30): string {
  return hotp(secret, Math.floor(nowSec / step));
}

/**
 * Verify a 6-digit code against the secret, allowing ±1 step (±30s) drift.
 * Returns true on match.
 */
export function verifyTotp(secret: string, code: string, nowSec: number = Math.floor(Date.now() / 1000), step = 30): boolean {
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6) return false;
  const counter = Math.floor(nowSec / step);
  for (const delta of [-1, 0, 1]) {
    if (hotp(secret, counter + delta) === clean) return true;
  }
  return false;
}

/**
 * Build the otpauth:// URL for a given secret / label / issuer.
 * QR rendering happens client-side via a chart library or qrserver URL.
 */
export function otpauthUrl(opts: { label: string; issuer: string; secret: string }): string {
  const params = new URLSearchParams({
    secret: opts.secret,
    issuer: opts.issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  const label = `${encodeURIComponent(opts.issuer)}:${encodeURIComponent(opts.label)}`;
  return `otpauth://totp/${label}?${params.toString()}`;
}
