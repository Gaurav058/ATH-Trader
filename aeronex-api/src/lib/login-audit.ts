import { prisma } from "@/lib/prisma";
import type { LoginOutcome, Realm } from "@prisma/client";

/**
 * Record a login attempt (success or failure) into the LoginEvent table.
 * Called from the NextAuth authorize() hook; non-fatal — logs to console on
 * DB error so the login flow never breaks because of audit writes.
 */
export async function recordLoginEvent(opts: {
  userId?: string | null;
  email: string;
  realm?: Realm | null;
  outcome: LoginOutcome;
  ip?: string | null;
  userAgent?: string | null;
  geoHint?: string | null;
}): Promise<void> {
  try {
    await prisma.loginEvent.create({
      data: {
        userId: opts.userId ?? undefined,
        email: opts.email.toLowerCase(),
        realm: opts.realm ?? undefined,
        outcome: opts.outcome,
        ip: opts.ip ?? undefined,
        userAgent: opts.userAgent ?? undefined,
        geoHint: opts.geoHint ?? undefined,
      },
    });
    if (opts.userId && opts.outcome === "SUCCESS") {
      await prisma.user.update({
        where: { id: opts.userId },
        data: {
          lastLoginAt: new Date(),
          lastLoginIp: opts.ip ?? null,
          lastLoginUa: opts.userAgent ?? null,
        },
      });
    }
  } catch (e) {
    // Log but never throw — we don't want auth flows to break because of audit failures.
    console.warn("[login-audit] failed:", e instanceof Error ? e.message : e);
  }
}

/**
 * Derive a coarse geo hint from an IP. We don't ship a GeoIP DB, so this is
 * a best-effort: returns "local" for loopback/RFC1918 and "public" otherwise.
 * A real deployment would front this with a Cloudflare / MaxMind lookup.
 */
export function coarseGeoHint(ip: string | null | undefined): string | null {
  if (!ip) return null;
  if (ip === "::1" || ip === "127.0.0.1") return "local";
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return "local";
  return "public";
}
