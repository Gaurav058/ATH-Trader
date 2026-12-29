/**
 * Email-Draft system (R5)
 * ───────────────────────
 * The portal never sends transactional email automatically. Instead every
 * notification — welcome, renewal, KYC, account activity — is materialized
 * as an `EmailDraft` row that an InfraOS operator reviews, copies into
 * their own mail client, and marks as sent.
 *
 * Why this shape:
 *   - One source of truth (the EmailDraft table) for everything that would
 *     normally be transactional mail. Search/filter/audit work uniformly.
 *   - The operator controls cadence + tone; the portal just authors copy.
 *   - When/if we later add real SMTP relay, the only thing that changes
 *     is a "Send now" button on this same row — the authoring layer stays.
 *
 * This module exposes one generic createDraft(...) and one specialized
 * helper for each kind (welcome, renewal, ...). Each helper is responsible
 * for rendering the HTML + plaintext body and choosing the correct kind.
 */
import { prisma } from "@/lib/prisma";
import type { EmailDraftKind } from "@prisma/client";
import { env } from "@/lib/env";

export type CreateDraftInput = {
  tenantId: string | null;
  kind: EmailDraftKind;
  toEmail: string;
  toName?: string | null;
  subject: string;
  htmlBody: string;
  textBody?: string;
  context?: Record<string, unknown>;
  createdBy?: string | null;
};

export async function createDraft(input: CreateDraftInput) {
  return prisma.emailDraft.create({
    data: {
      tenantId: input.tenantId,
      kind: input.kind,
      toEmail: input.toEmail,
      toName: input.toName ?? null,
      subject: input.subject,
      htmlBody: input.htmlBody,
      textBody: input.textBody ?? htmlToPlainText(input.htmlBody),
      context: input.context as never,
      createdBy: input.createdBy ?? null,
    },
  });
}

// ── Broker admin welcome — R3-aware portal URL ──────────────────────────
export type BrokerWelcomeDraftInput = {
  tenant: {
    id: string;
    name: string;
    legalEntity: string | null;
    environment: string;
    brokerPortalHost: string | null;
    brokerPortalPath: string | null;
    domainStatus: string; // PENDING_DNS | VERIFYING | LIVE | FAILED
  };
  admin: { email: string; name: string; tempPassword: string };
  createdBy?: string | null;
};

/**
 * Build the broker portal URL using the tenant's own host + path slug.
 * Falls back to <tenantId>.broker.aeronexsoftsolutions.com (served from
 * the existing wildcard) while DNS is still propagating.
 */
function resolveBrokerLoginUrl(t: BrokerWelcomeDraftInput["tenant"]): string {
  const host = t.domainStatus === "LIVE" && t.brokerPortalHost
    ? t.brokerPortalHost
    : `broker.avoracapital.co.in`;
  const path = t.brokerPortalPath ? `/${t.brokerPortalPath.replace(/^\/+/, "")}` : "";
  return `https://${host}${path}`;
}

export async function createBrokerWelcomeDraft(input: BrokerWelcomeDraftInput) {
  const loginUrl = resolveBrokerLoginUrl(input.tenant);
  const subject = `Welcome to AVORA CAPITAL — your ${input.tenant.name} broker portal access`;
  const html = renderBrokerWelcomeHtml(input, loginUrl);

  return createDraft({
    tenantId: input.tenant.id,
    kind: "WELCOME_BROKER_ADMIN",
    toEmail: input.admin.email,
    toName: input.admin.name,
    subject,
    htmlBody: html,
    context: {
      portalUrl: loginUrl,
      domainStatus: input.tenant.domainStatus,
      // tempPassword is in the draft body too, but storing it in context
      // lets the operator regenerate the draft (e.g. after typo fix) without
      // having to also re-trigger the password generator.
      tempPassword: input.admin.tempPassword,
    },
    createdBy: input.createdBy ?? null,
  });
}

function renderBrokerWelcomeHtml(input: BrokerWelcomeDraftInput, loginUrl: string): string {
  const t = input.tenant;
  const a = input.admin;
  const dnsNotice = t.domainStatus !== "LIVE"
    ? `<div style="margin-top:14px;padding:10px 12px;background:#fef3c7;border:1px solid #fcd34d;border-radius:4px;font-size:12px;color:#78350f;line-height:1.5;">
         <strong>Note from the AVORA CAPITAL team:</strong> your custom domain ${escapeHtml(t.brokerPortalHost ?? "")}
         is still propagating. Until it goes live (typically &lt; 24 h), please use the temporary URL above
         (${escapeHtml(loginUrl)}). Once DNS is verified you'll be able to sign in at
         <strong>https://${escapeHtml(t.brokerPortalHost ?? "")}${t.brokerPortalPath ? "/" + escapeHtml(t.brokerPortalPath) : ""}</strong>.
       </div>`
    : "";

  const credRow = (label: string, value: string, mono?: boolean) =>
    `<tr>
       <td style="padding:8px 14px;border-bottom:1px solid #eef0f3;color:#64748b;font-size:11px;letter-spacing:.06em;text-transform:uppercase;width:160px;vertical-align:top;">${escapeHtml(label)}</td>
       <td style="padding:8px 14px;border-bottom:1px solid #eef0f3;color:#0f172a;font-size:14px;${mono ? "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;background:#f8fafc;letter-spacing:.04em;" : ""}">${escapeHtml(value)}</td>
     </tr>`;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <tr><td style="background:#05070B;padding:22px 26px;color:#FFFFFF;border-bottom:2px solid #087BFF;">
          <img src="https://api.avoracapital.co.in/avora-logo.png" alt="AVORA CAPITAL" height="36" style="display:block;margin-bottom:10px;border:0;" />
          <div style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#A7B0C0;">AVORA CAPITAL · Broker Portal</div>
          <div style="font-size:22px;font-weight:700;margin-top:6px;">Welcome to ${escapeHtml(t.name)}</div>
        </td></tr>

        <tr><td style="padding:22px 26px 6px;">
          <div style="font-size:15px;color:#0f172a;margin-bottom:8px;">Hi ${escapeHtml(a.name.split(" ")[0] || a.name)},</div>
          <div style="font-size:14px;color:#334155;line-height:1.55;">
            Your broker tenant <strong>${escapeHtml(t.name)}</strong> has been provisioned on AVORA CAPITAL in the
            <strong>${escapeHtml(t.environment)}</strong> environment. You're set up as the broker administrator —
            sign in below to start configuring your liquidity providers, feeds, clients, and accounts.
          </div>
          ${dnsNotice}
        </td></tr>

        <tr><td style="padding:8px 26px 0;">
          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 8px;">Your sign-in</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${credRow("Portal URL",         loginUrl)}
            ${credRow("Email (username)",   a.email)}
            ${credRow("Temporary password", a.tempPassword, true)}
          </table>

          <p style="margin:20px 0 0;">
            <a href="${escapeHtml(loginUrl)}/login" style="display:inline-block;background:#087BFF;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:600;font-size:14px;">Open the broker portal →</a>
          </p>

          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:22px 0 8px;">What happens next</div>
          <ol style="margin:0 0 8px 18px;padding:0;font-size:13px;color:#334155;line-height:1.7;">
            <li>Open the portal and sign in with the email + temporary password above.</li>
            <li>You'll be required to set a new password before you can access the dashboard.</li>
            <li>From the broker portal you can invite teammates, configure your LPs and feeds, and onboard your first clients.</li>
          </ol>
        </td></tr>

        <tr><td style="padding:18px 26px 22px;border-top:1px solid #eef0f3;background:#f8fafc;">
          <div style="font-size:11px;color:#64748b;line-height:1.55;">
            <strong style="color:#0f172a;">Security:</strong> This temporary password is one-time use and must be changed on first sign-in.
            If you didn't expect this email, or if the broker tenant <strong>${escapeHtml(t.id)}</strong> wasn't requested by your organization,
            please contact AVORA CAPITAL platform operations at <a href="mailto:${escapeHtml(env.PLATFORM_SUPERADMIN_EMAIL)}" style="color:#087BFF;">${escapeHtml(env.PLATFORM_SUPERADMIN_EMAIL)}</a>
            and do not sign in.
          </div>
          <div style="font-size:10px;color:#94a3b8;line-height:1.5;margin-top:10px;">
            AVORA CAPITAL InfraOS · Tenant ${escapeHtml(t.id)}${t.legalEntity ? ` · ${escapeHtml(t.legalEntity)}` : ""}
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

// ── Pre-expiry renewal draft (called by Vercel cron in R4) ──────────────
export type RenewalDraftInput = {
  tenant: {
    id: string;
    name: string;
    brokerSupportEmail: string | null;
    plan: string;
    billingCycle: string;
  };
  /** ISO date of the period end the operator is reminding the broker about. */
  periodEnd: Date;
  /** Days until the period ends (positive integer when called pre-expiry). */
  daysToExpiry: number;
  recipientEmail: string;
  recipientName?: string | null;
  createdBy?: string | null;
};

export async function createRenewalDraft(input: RenewalDraftInput) {
  const fmt = input.periodEnd.toISOString().slice(0, 10);
  const subject = `[Action required] ${input.tenant.name} — AVORA CAPITAL plan renews on ${fmt}`;
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <tr><td style="background:#05070B;padding:22px 26px;color:#FFFFFF;border-bottom:2px solid #087BFF;">
          <img src="https://api.avoracapital.co.in/avora-logo.png" alt="AVORA CAPITAL" height="32" style="display:block;margin-bottom:8px;border:0;" />
          <div style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#A7B0C0;">AVORA CAPITAL · Billing</div>
          <div style="font-size:22px;font-weight:700;margin-top:6px;">Your ${escapeHtml(input.tenant.plan)} plan renews soon</div>
        </td></tr>
        <tr><td style="padding:22px 26px;font-size:14px;color:#334155;line-height:1.6;">
          <p>Hi ${escapeHtml((input.recipientName ?? "").split(" ")[0] || "there")},</p>
          <p>
            Your AVORA CAPITAL subscription for <strong>${escapeHtml(input.tenant.name)}</strong> (plan
            <strong>${escapeHtml(input.tenant.plan)}</strong>, billed <strong>${escapeHtml(input.tenant.billingCycle.toLowerCase())}</strong>)
            is due to renew on <strong>${fmt}</strong> — that's <strong>${input.daysToExpiry} day${input.daysToExpiry === 1 ? "" : "s"}</strong> away.
          </p>
          <p>
            Please reply to this email to confirm your renewal payment method, or reach us at
            <a href="mailto:${escapeHtml(env.PLATFORM_SUPERADMIN_EMAIL)}" style="color:#087BFF;">${escapeHtml(env.PLATFORM_SUPERADMIN_EMAIL)}</a>
            if you'd like to discuss changes to your plan.
          </p>
          <p style="margin-top:24px;color:#64748b;font-size:12px;">
            AVORA CAPITAL InfraOS · Tenant ${escapeHtml(input.tenant.id)}
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return createDraft({
    tenantId: input.tenant.id,
    kind: "RENEWAL_REMINDER",
    toEmail: input.recipientEmail,
    toName: input.recipientName,
    subject,
    htmlBody: html,
    context: { periodEnd: input.periodEnd.toISOString(), daysToExpiry: input.daysToExpiry },
    createdBy: input.createdBy ?? null,
  });
}

// ── helpers ─────────────────────────────────────────────────────────────
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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
