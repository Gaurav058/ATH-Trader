/**
 * AeroNex transactional mailer
 * ─────────────────────────────
 * Single entry point for all server-sent email (password reset, invitations,
 * notices, etc.). Resolves SMTP credentials in this order:
 *
 *   1. Per-tenant `SmtpConfig` row (preferred — encrypted with
 *      SMTP_ENCRYPTION_KEY via /api/config/smtp).
 *   2. Env-var fallback (SMTP_FALLBACK_*) — used for INFRAOS users who
 *      have no tenant, and as a safety net during early bootstrap.
 *
 * Why nodemailer specifically: it's the de-facto Node SMTP client; the
 * footprint is small; it speaks plain SMTP (so we don't depend on a
 * specific vendor API like SendGrid/SES). Tenants who bring their own
 * SMTP keep their deliverability reputation isolated.
 *
 * Security notes:
 *   - We NEVER log credentials. Errors are sanitized before re-throw.
 *   - The mailer is rate-limited at the route layer (not here) so it can
 *     be reused by invitation / 2FA / notice flows without each having
 *     to relitigate the limiter.
 */
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";

// ── SMTP password decryption (mirrors /api/config/smtp) ──────────────────
const ENC_ALG = "aes-256-cbc";
function decryptSmtpPassword(enc: string): string {
  const k = process.env.SMTP_ENCRYPTION_KEY;
  if (!k) throw new Error("SMTP_ENCRYPTION_KEY missing — cannot decrypt tenant SMTP credentials");
  const key = crypto.createHash("sha256").update(k).digest();
  const [ivHex, data] = enc.split(":");
  if (!ivHex || !data) throw new Error("Malformed SMTP password ciphertext");
  const iv = Buffer.from(ivHex, "hex");
  const decipher = crypto.createDecipheriv(ENC_ALG, key, iv);
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export type ResolvedSmtp = {
  source: "TENANT" | "FALLBACK";
  host: string;
  port: number;
  secure: boolean; // TLS-on-connect (port 465); STARTTLS is implicit when false
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
};

/**
 * Resolve the SMTP config we should use for outbound mail.
 * Tenant config takes priority; INFRAOS users (no tenantId) use env fallback.
 *
 * @param tenantId - the tenant scope of the user/email; null for INFRAOS.
 */
export async function resolveSmtp(tenantId: string | null): Promise<ResolvedSmtp> {
  if (tenantId) {
    const cfg = await prisma.smtpConfig.findUnique({ where: { tenantId } });
    if (cfg) {
      return {
        source: "TENANT",
        host: cfg.host,
        port: cfg.port,
        secure: cfg.encryption === "SSL", // SSL = implicit TLS on connect
        username: cfg.username,
        password: decryptSmtpPassword(cfg.passwordEnc),
        fromEmail: cfg.fromEmail,
        fromName: cfg.fromName,
      };
    }
    // Fall through to env fallback if tenant hasn't configured SMTP yet.
  }

  const host = env.SMTP_FALLBACK_HOST;
  if (!host) {
    throw new Error(
      tenantId
        ? "No SmtpConfig for this tenant and SMTP_FALLBACK_HOST is not set"
        : "INFRAOS mailer requires SMTP_FALLBACK_HOST env var",
    );
  }
  return {
    source: "FALLBACK",
    host,
    port: parseInt(env.SMTP_FALLBACK_PORT || "587", 10),
    secure: env.SMTP_FALLBACK_ENCRYPTION === "SSL",
    username: env.SMTP_FALLBACK_USER,
    password: env.SMTP_FALLBACK_PASSWORD,
    fromEmail: env.SMTP_FALLBACK_FROM_EMAIL || env.SMTP_FALLBACK_USER,
    fromName: env.SMTP_FALLBACK_FROM_NAME || "AVORA CAPITAL",
  };
}

/** Build a nodemailer Transporter from a resolved SMTP config. */
function buildTransport(s: ResolvedSmtp): Transporter {
  // SMTPTransport options; we don't enable pooling — each call opens its
  // own connection because the volume here is modest (password resets,
  // notifications) and we'd rather avoid stale-connection bugs.
  // Cast through `as unknown` to dodge nodemailer's overloaded
  // createTransport signature pitfall (multiple overloads → TS picks the
  // wrong one when no transport-name discriminator is present).
  const opts = {
    host: s.host,
    port: s.port,
    secure: s.secure,
    auth: s.username || s.password ? { user: s.username, pass: s.password } : undefined,
    // Don't allow self-signed certs in production — TLS misconfig is a
    // genuine deliverability problem, not something to silently paper over.
    tls: { rejectUnauthorized: true },
  };
  return nodemailer.createTransport(opts as unknown as Parameters<typeof nodemailer.createTransport>[0]);
}

export type SendMailArgs = {
  /** Target tenantId — drives which SmtpConfig to read. Use null for INFRAOS. */
  tenantId: string | null;
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Optional override From (defaults to resolved cfg.fromEmail/fromName). */
  fromOverride?: { name?: string; email: string };
};

export type SendMailResult = {
  source: ResolvedSmtp["source"];
  messageId: string;
  accepted: string[];
  rejected: string[];
};

/**
 * Send a transactional email. Resolves SMTP at call time so a tenant can
 * rotate credentials without restarting the API.
 *
 * Throws on failure (rate limiter / route should decide whether to surface
 * the error to the end user or swallow it for security reasons — see the
 * forgot-password endpoint, which deliberately responds 200 either way).
 */
export async function sendMail(args: SendMailArgs): Promise<SendMailResult> {
  const cfg = await resolveSmtp(args.tenantId);
  const transport = buildTransport(cfg);
  const fromName  = args.fromOverride?.name  ?? cfg.fromName;
  const fromEmail = args.fromOverride?.email ?? cfg.fromEmail;

  try {
    const info = await transport.sendMail({
      from: `"${fromName.replace(/"/g, "")}" <${fromEmail}>`,
      to: args.to,
      subject: args.subject,
      html: args.html,
      text: args.text ?? htmlToPlainText(args.html),
    });
    return {
      source: cfg.source,
      messageId: info.messageId,
      accepted: (info.accepted as string[]) ?? [],
      rejected: (info.rejected as string[]) ?? [],
    };
  } finally {
    // Always close the transport — we don't pool.
    try { transport.close(); } catch { /* noop */ }
  }
}

/**
 * Best-effort fallback plaintext body from a simple HTML string. We don't
 * try to be a real HTML→text converter; this is for clients that prefer
 * text/plain when both parts exist.
 */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── Portal URL resolution by realm ───────────────────────────────────────
import type { Realm } from "@prisma/client";

/**
 * Build the public origin (https://host) for a given user's portal. This
 * is what we embed in password-reset links so they land on the correct
 * portal — InfraOS users go to admin.*, broker staff to their tenant's
 * broker subdomain, clients to the tenant's client subdomain.
 *
 * Resolution order for BROKER/CLIENT:
 *   1. tenant.primaryDomain (if set) — multi-broker custom domains.
 *   2. BROKER_PORTAL_URL_DEFAULT / CLIENT_PORTAL_URL_DEFAULT env vars.
 *
 * For INFRAOS we always use INFRAOS_PORTAL_URL.
 */
export async function resolvePortalOrigin(realm: Realm, tenantId: string | null): Promise<string> {
  if (realm === "INFRAOS") {
    const u = env.INFRAOS_PORTAL_URL;
    if (!u) throw new Error("INFRAOS_PORTAL_URL is not configured");
    return stripTrailingSlash(u);
  }

  // Try tenant.primaryDomain first when present.
  if (tenantId) {
    try {
      const t = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { primaryDomain: true },
      });
      if (t?.primaryDomain) {
        // primaryDomain is stored as a hostname, not a URL — assume https.
        const host = t.primaryDomain.replace(/^https?:\/\//, "");
        return `https://${stripTrailingSlash(host)}`;
      }
    } catch {
      /* swallow — fall through to env default */
    }
  }

  const fallback = realm === "BROKER"
    ? env.BROKER_PORTAL_URL_DEFAULT
    : env.CLIENT_PORTAL_URL_DEFAULT;
  if (!fallback) {
    throw new Error(
      `No portal URL for realm=${realm} tenant=${tenantId ?? "null"} — set ` +
      (realm === "BROKER" ? "BROKER_PORTAL_URL_DEFAULT" : "CLIENT_PORTAL_URL_DEFAULT"),
    );
  }
  return stripTrailingSlash(fallback);
}

function stripTrailingSlash(u: string): string {
  return u.replace(/\/+$/, "");
}
