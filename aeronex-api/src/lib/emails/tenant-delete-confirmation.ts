/**
 * Tenant delete confirmation email
 * ────────────────────────────────
 * Sent to the platform super-admin (PLATFORM_SUPERADMIN_EMAIL) when an
 * InfraOS operator requests deletion of a broker tenant. The email is the
 * second factor — the request alone does NOT delete; only a click on the
 * signed link in this email finishes the deletion.
 *
 * Token lifecycle:
 *   1. operator hits POST /api/tenants/[id]/delete-request → row created in
 *      TenantDeleteToken with sha256(rawToken), TTL = 30 minutes.
 *   2. raw token is embedded in the link sent to super-admin via this email.
 *   3. super-admin clicks → InfraOS /confirm-delete/[token] page → calls
 *      POST /api/tenants/[id]/delete-confirm with the raw token.
 *   4. confirm endpoint verifies sha256(rawToken) matches a non-expired,
 *      non-consumed, non-cancelled row, then performs the cascade delete.
 *
 * What's INCLUDED:
 *   - Tenant identity (id, name, region, environment, lifecycle)
 *   - Why the operator wants to delete (free-text reason)
 *   - Who requested + when
 *   - Big "Confirm Deletion" CTA button + a smaller "Cancel" link
 *   - Token expiry timestamp so super-admin knows the window
 *
 * What's DELIBERATELY EXCLUDED:
 *   - Raw token outside of the signed URL — embedding it elsewhere risks
 *     accidental copy/paste leakage in mail-forwarding scenarios.
 */
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";

export type DeleteConfirmationInput = {
  tenant: {
    id: string;
    name: string;
    legalEntity: string | null;
    region: string;
    environment: string;
    lifecycle: string;
    primaryDomain: string | null;
  };
  requestedBy: {
    userId: string;
    label: string;
  };
  reason: string;
  rawToken: string;       // single-use, embedded in confirm link
  expiresAt: Date;
};

export type DeleteConfirmationResult =
  | { sent: true; messageId: string; to: string }
  | { sent: false; reason: string };

export async function sendDeleteConfirmation(
  input: DeleteConfirmationInput,
): Promise<DeleteConfirmationResult> {
  const to = env.PLATFORM_SUPERADMIN_EMAIL;
  if (!to) return { sent: false, reason: "PLATFORM_SUPERADMIN_EMAIL not configured" };

  const portalUrl = env.INFRAOS_PORTAL_URL;
  if (!portalUrl) {
    return { sent: false, reason: "INFRAOS_PORTAL_URL not configured — cannot build confirm link" };
  }

  const base = portalUrl.replace(/\/+$/, "");
  // `broker` is repeated as a query param so the confirm page knows the
  // tenantId to POST to without an extra round-trip. The server still
  // independently verifies that the token's tenantId matches the URL.
  const confirmUrl = `${base}/confirm-delete/${encodeURIComponent(input.rawToken)}?broker=${encodeURIComponent(input.tenant.id)}`;
  const cancelUrl  = `${base}/tenants/registry?broker=${encodeURIComponent(input.tenant.id)}`;

  const subject = `[AVORA CAPITAL] ACTION REQUIRED — Confirm deletion of ${input.tenant.name} (${input.tenant.id})`;
  const html = buildHtml(input, confirmUrl, cancelUrl);

  try {
    const res = await sendMail({
      tenantId: null,
      to,
      subject,
      html,
    });
    return { sent: true, messageId: res.messageId, to };
  } catch (err) {
    return { sent: false, reason: (err as Error).message || "sendMail threw" };
  }
}

// ── HTML template ────────────────────────────────────────────────────────
// Inline styles only (corporate clients strip <style>). Visually distinct
// from the onboarding notification — red accent band + bold warning copy.
function buildHtml(
  input: DeleteConfirmationInput,
  confirmUrl: string,
  cancelUrl: string,
): string {
  const t = input.tenant;
  const reqBy = input.requestedBy;
  const expiresIso = input.expiresAt.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const ttlMin = Math.max(
    1,
    Math.round((input.expiresAt.getTime() - Date.now()) / 60000),
  );

  const row = (label: string, value: string | null | undefined) =>
    `<tr>
       <td style="padding:6px 12px;border-bottom:1px solid #eef0f3;color:#64748b;font-size:12px;letter-spacing:.04em;text-transform:uppercase;width:170px;">${escapeHtml(label)}</td>
       <td style="padding:6px 12px;border-bottom:1px solid #eef0f3;color:#0f172a;font-size:14px;">${value ? escapeHtml(value) : "<span style=\"color:#94a3b8\">—</span>"}</td>
     </tr>`;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <tr><td style="background:#7f1d1d;padding:18px 24px;color:#fef2f2;">
          <div style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#fecaca;">AVORA CAPITAL · InfraOS · Destructive Action</div>
          <div style="font-size:20px;font-weight:700;margin-top:4px;">Confirm tenant deletion</div>
        </td></tr>

        <tr><td style="padding:20px 24px 8px;">
          <div style="background:#fff7ed;border:1px solid #fdba74;border-radius:6px;padding:12px 14px;font-size:13px;color:#7c2d12;line-height:1.5;">
            <strong>An InfraOS operator has requested permanent deletion of a broker tenant.</strong><br/>
            Clicking the button below will permanently delete the tenant, its users, clients,
            accounts, trades, invoices, bindings, and all other tenant-scoped data. Audit log
            entries will be preserved with the tenant reference set to null.
            This action cannot be undone.
          </div>
        </td></tr>

        <tr><td style="padding:8px 24px 0;">
          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:14px 0 6px;">Tenant to be deleted</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Broker ID", t.id)}
            ${row("Name", t.name)}
            ${row("Legal Entity", t.legalEntity)}
            ${row("Region", t.region)}
            ${row("Environment", t.environment)}
            ${row("Lifecycle", t.lifecycle)}
            ${row("Primary Domain", t.primaryDomain)}
          </table>

          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;margin:18px 0 6px;">Request</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:separate;border-spacing:0;">
            ${row("Requested By", reqBy.label)}
            ${row("Operator User ID", reqBy.userId)}
            ${row("Reason", input.reason)}
            ${row("Link Expires", `${expiresIso} (in ${ttlMin} min)`)}
          </table>

          <div style="margin:22px 0 8px;text-align:center;">
            <a href="${confirmUrl}" style="display:inline-block;background:#b91c1c;color:#fff;padding:14px 22px;border-radius:6px;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:.02em;">Confirm Deletion →</a>
          </div>
          <div style="text-align:center;font-size:12px;color:#64748b;margin-bottom:6px;">
            Or <a href="${cancelUrl}" style="color:#475569;text-decoration:underline;">open the broker in InfraOS</a> to review before confirming.
          </div>
        </td></tr>

        <tr><td style="padding:18px 24px 22px;border-top:1px solid #eef0f3;margin-top:18px;">
          <div style="font-size:11px;color:#94a3b8;line-height:1.6;">
            <strong style="color:#475569;">Security notes:</strong><br/>
            • Link is single-use and expires at the timestamp above.<br/>
            • You will be required to sign in to InfraOS with your super-admin account before the deletion executes.<br/>
            • If you did not expect this email, do nothing — the link will expire on its own. Investigate the operator account immediately.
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
