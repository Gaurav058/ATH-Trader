/**
 * Tenant onboarding notification email
 * ────────────────────────────────────
 * Sent to the platform super-admin (PLATFORM_SUPERADMIN_EMAIL) every time
 * an InfraOS operator successfully creates a new broker tenant. The intent
 * is operational awareness — every onboarding lands in the inbox of the
 * person responsible for the platform, with the full record of who created
 * what (so the super-admin can audit / intervene without polling the UI).
 *
 * What's INCLUDED:
 *   - Tenant id, name, legal entity, region, primary domain
 *   - Operational contact (phone, address)
 *   - Commercial profile (plan, environment, billing cycle)
 *   - Initial admin email + name
 *   - Operator who created the tenant
 *   - Timestamp + InfraOS deep-link
 *
 * What's DELIBERATELY EXCLUDED:
 *   - The one-time temporary password. That's surfaced ONCE in the create
 *     response for the operator to relay over a secure side-channel. Putting
 *     it in an email — even to the super-admin — would persist it in a
 *     mail server we don't control. The super-admin can reset via InfraOS
 *     if they ever need to log in as that broker's admin.
 *
 * Failure semantics: the caller wraps `sendOnboardingNotification` in a
 * try/catch and audits on failure. A mail outage must NOT roll back a
 * tenant creation that already succeeded in the database.
 */
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";

export type OnboardingNotificationInput = {
  tenant: {
    id: string;
    name: string;
    legalEntity: string | null;
    region: string;
    primaryDomain: string | null;
    contactPhone: string | null;
    contactAddress: string | null;
    plan: string;
    environment: string;
    billingCycle: string;
    lifecycle: string;
    createdAt: Date;
  };
  initialAdmin: {
    email: string;
    name: string;
  };
  createdBy: {
    userId: string;
    label: string; // "InfraOS" operator label or email
  };
};

export type OnboardingNotificationResult =
  | { sent: true; messageId: string; to: string }
  | { sent: false; reason: string };

/**
 * Send the onboarding notification. Returns a result object instead of
 * throwing so callers can audit-log both branches uniformly.
 */
export async function sendOnboardingNotification(
  input: OnboardingNotificationInput,
): Promise<OnboardingNotificationResult> {
  const to = env.PLATFORM_SUPERADMIN_EMAIL;
  if (!to) {
    return { sent: false, reason: "PLATFORM_SUPERADMIN_EMAIL not configured" };
  }

  const portalUrl = env.INFRAOS_PORTAL_URL || "";
  const tenantUrl = portalUrl ? `${portalUrl.replace(/\/+$/, "")}/registry?broker=${encodeURIComponent(input.tenant.id)}` : null;

  const subject = `[AVORA CAPITAL] New broker onboarded — ${input.tenant.name} (${input.tenant.id})`;
  const html = buildHtml(input, tenantUrl);

  try {
    const res = await sendMail({
      tenantId: null, // Sent from InfraOS — uses SMTP_FALLBACK_*
      to,
      subject,
      html,
    });
    return { sent: true, messageId: res.messageId, to };
  } catch (err) {
    return {
      sent: false,
      reason: (err as Error).message || "sendMail threw",
    };
  }
}

// ── HTML template ────────────────────────────────────────────────────────
// Inline styles only — many corporate mail clients strip <style> tags.
// Layout: header band, key-value table, footer with portal link.
function buildHtml(input: OnboardingNotificationInput, tenantUrl: string | null): string {
  const t = input.tenant;
  const a = input.initialAdmin;
  const by = input.createdBy;
  const createdAtIso = t.createdAt.toISOString().replace("T", " ").slice(0, 16) + " UTC";

  const row = (label: string, value: string | null | undefined) =>
    `<tr>
       <td style="padding:6px 12px;border-bottom:1px solid #eef0f3;color:#64748b;font-size:12px;letter-spacing:.04em;text-transform:uppercase;width:170px;">${escapeHtml(label)}</td>
       <td style="padding:6px 12px;border-bottom:1px solid #eef0f3;color:#0f172a;font-size:14px;">${value ? escapeHtml(value) : "<span style=\"color:#94a3b8\">—</span>"}</td>
     </tr>`;

  const cta = tenantUrl
    ? `<p style="margin:18px 0 0;font-size:13px;color:#475569;">
         <a href="${tenantUrl}" style="display:inline-block;background:#087BFF;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600;font-size:13px;">Open in InfraOS Registry →</a>
       </p>`
    : `<p style="margin:18px 0 0;font-size:12px;color:#94a3b8;">INFRAOS_PORTAL_URL is not configured — no deep-link generated.</p>`;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <tr><td style="background:#05070B;padding:18px 24px;color:#FFFFFF;border-bottom:2px solid #087BFF;">
          <img src="https://api.avoracapital.co.in/avora-logo.png" alt="AVORA CAPITAL" height="32" style="display:block;margin-bottom:8px;border:0;" />
          <div style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#A7B0C0;">AVORA CAPITAL · InfraOS · Tenant Lifecycle</div>
          <div style="font-size:20px;font-weight:700;margin-top:4px;">New broker onboarded</div>
        </td></tr>

        <tr><td style="padding:20px 24px 8px;">
          <div style="font-size:14px;color:#334155;">
            A new tenant was successfully created in <strong>${escapeHtml(t.environment)}</strong> by
            <strong>${escapeHtml(by.label)}</strong> at <strong>${escapeHtml(createdAtIso)}</strong>.
            The initial broker-admin account has been provisioned and a one-time temporary password
            was displayed to the operator for secure relay.
          </div>
        </td></tr>

        <tr><td style="padding:8px 24px 0;">
          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:14px 0 6px;">Tenant</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Broker ID", t.id)}
            ${row("Name", t.name)}
            ${row("Legal Entity", t.legalEntity)}
            ${row("Region", t.region)}
            ${row("Primary Domain", t.primaryDomain)}
            ${row("Contact Phone", t.contactPhone)}
            ${row("Physical Address", t.contactAddress)}
            ${row("Lifecycle", t.lifecycle)}
          </table>

          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 6px;">Commercial</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Plan", t.plan)}
            ${row("Environment", t.environment)}
            ${row("Billing Cycle", t.billingCycle)}
          </table>

          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 6px;">Initial Broker Admin</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Name", a.name)}
            ${row("Email", a.email)}
            ${row("First Login", "Required to change temp password")}
          </table>

          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 6px;">Provisioning</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Created By", by.label)}
            ${row("Operator User ID", by.userId)}
            ${row("Created At (UTC)", createdAtIso)}
          </table>

          ${cta}
        </td></tr>

        <tr><td style="padding:18px 24px 22px;border-top:1px solid #eef0f3;margin-top:18px;">
          <div style="font-size:11px;color:#94a3b8;line-height:1.5;">
            This is an automated notification from AVORA CAPITAL InfraOS. The temporary password is intentionally
            omitted from this email — it was shown to the operator once at creation time for secure handoff.
            If the broker admin loses it, reset via Identity → Users in InfraOS.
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
