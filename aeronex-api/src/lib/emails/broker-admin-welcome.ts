/**
 * Broker-admin welcome email
 * ──────────────────────────
 * Sent to a newly-provisioned BROKER_ADMIN immediately after their tenant
 * is created in InfraOS. Delivers the three things they need to get into
 * the broker portal on first login:
 *
 *   1. Portal URL — the single shared broker terminal
 *      (https://broker.aeronexsoftsolutions.com by default, or whatever
 *      BROKER_PORTAL_URL_DEFAULT is set to).
 *   2. Login email — the same address this notification is sent to.
 *   3. Auto-generated temporary password — must be changed on first login.
 *
 * Why we email the temp password (vs. a magic-link / set-password flow):
 *   - Server-side, the new user has `mustChangePassword: true`, which means
 *     RealmGuard in the broker terminal forces them to /change-password
 *     before any other route is accessible (see realm-guard.tsx).
 *   - So the temp password's lifetime is bounded by the broker's first
 *     login — they cannot use it for anything else, ever.
 *   - A magic-link approach would add a signed-token table, a new endpoint,
 *     and token-expiry semantics — meaningful complexity. We can layer that
 *     later as a "Resend invite" feature without changing this contract.
 *
 * Failure semantics: like the super-admin notification, the caller wraps
 * sendBrokerAdminWelcome in try/catch and audits both branches. A mail
 * outage MUST NOT roll back a tenant that's already committed to the DB —
 * the operator can still relay the temp password manually from the create
 * dialog (which displays it one-time).
 */
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";

export type BrokerAdminWelcomeInput = {
  tenant: {
    id: string;
    name: string;
    legalEntity: string | null;
    environment: string;
  };
  admin: {
    email: string;
    name: string;
    /** Plaintext temp password — surfaced ONCE, must be reset on first login. */
    tempPassword: string;
  };
};

export type BrokerAdminWelcomeResult =
  | { sent: true; messageId: string; to: string; portalUrl: string }
  | { sent: false; reason: string };

/**
 * Resolve the broker portal URL using the single-portal-for-all-brokers
 * model. We deliberately DO NOT consult tenant.primaryDomain here: brokers
 * all share https://broker.aeronexsoftsolutions.com, and tenant scoping is
 * derived server-side from /api/me. primaryDomain remains in the schema
 * for display + future custom-domain support, but is not the login URL.
 */
function resolveBrokerPortalUrl(): string | null {
  const u = env.BROKER_PORTAL_URL_DEFAULT;
  if (!u) return null;
  return u.replace(/\/+$/, "");
}

export async function sendBrokerAdminWelcome(
  input: BrokerAdminWelcomeInput,
): Promise<BrokerAdminWelcomeResult> {
  const portalUrl = resolveBrokerPortalUrl();
  if (!portalUrl) {
    return {
      sent: false,
      reason: "BROKER_PORTAL_URL_DEFAULT not configured — cannot build login link",
    };
  }

  const subject = `Welcome to AVORA CAPITAL — your ${input.tenant.name} broker portal access`;
  const html = buildHtml(input, portalUrl);

  try {
    const res = await sendMail({
      // tenantId: null → use SMTP_FALLBACK_* (InfraOS-side mail). We can't
      // use the tenant's own SmtpConfig here because the tenant was just
      // created and almost certainly hasn't configured outbound SMTP yet.
      tenantId: null,
      to: input.admin.email,
      subject,
      html,
    });
    return { sent: true, messageId: res.messageId, to: input.admin.email, portalUrl };
  } catch (err) {
    return { sent: false, reason: (err as Error).message || "sendMail threw" };
  }
}

// ── HTML template ────────────────────────────────────────────────────────
// Inline styles only — corporate mail clients strip <style> tags. Layout:
// dark header band, friendly intro, credentials card (monospace password),
// big CTA, security footer with what-to-do-if-not-you.
function buildHtml(input: BrokerAdminWelcomeInput, portalUrl: string): string {
  const t = input.tenant;
  const a = input.admin;

  const credRow = (label: string, value: string, mono?: boolean) =>
    `<tr>
       <td style="padding:8px 14px;border-bottom:1px solid #eef0f3;color:#64748b;font-size:11px;letter-spacing:.06em;text-transform:uppercase;width:160px;vertical-align:top;">${escapeHtml(label)}</td>
       <td style="padding:8px 14px;border-bottom:1px solid #eef0f3;color:#0f172a;font-size:${mono ? "14px" : "14px"};${mono ? "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;background:#f8fafc;letter-spacing:.04em;" : ""}">${escapeHtml(value)}</td>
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
        </td></tr>

        <tr><td style="padding:8px 26px 0;">
          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 8px;">Your sign-in</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${credRow("Portal URL",         portalUrl)}
            ${credRow("Email (username)",   a.email)}
            ${credRow("Temporary password", a.tempPassword, true)}
          </table>

          <p style="margin:20px 0 0;">
            <a href="${escapeHtml(portalUrl)}/login" style="display:inline-block;background:#087BFF;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:600;font-size:14px;">Open the broker portal →</a>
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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
