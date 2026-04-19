"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { Eye } from "lucide-react";

type Notice = { id: string; severity: "INFO" | "WARN" | "CRIT"; title: string; body?: string; createdAt?: string; publishedAt?: string; tenantId: string | null; tenant?: { id: string; name: string } | null };
type Tenant = { id: string; name: string };

const TEMPLATES = [
  { key: "WELCOME",           name: "Welcome email",            channel: "EMAIL", trigger: "Client onboarded" },
  { key: "DEPOSIT_SETTLED",   name: "Deposit settled",          channel: "EMAIL", trigger: "Deposit → SETTLED" },
  { key: "WITHDRAWAL_PAID",   name: "Withdrawal paid",          channel: "EMAIL", trigger: "Withdrawal → SETTLED" },
  { key: "MARGIN_CALL",       name: "Margin call alert",        channel: "SMS",   trigger: "Account equity < margin-call %" },
  { key: "STOP_OUT",          name: "Stop-out executed",        channel: "SMS",   trigger: "Auto-liquidation fired" },
  { key: "TICKET_UPDATE",     name: "Ticket update",            channel: "EMAIL", trigger: "Ticket status change" },
  { key: "KYC_REMINDER",      name: "KYC reminder",             channel: "WHATSAPP", trigger: "KYC incomplete > 7d" },
  { key: "LOGIN_NEW_DEVICE",  name: "New device sign-in",       channel: "EMAIL", trigger: "SecurityEvent NEW_DEVICE" },
  { key: "PRICE_ALERT",       name: "Price alert",              channel: "PUSH",  trigger: "User-defined threshold" },
];

const PREVIEWS: Record<string, { subject: string; from: string; body: string }> = {
  WELCOME: {
    subject: "Welcome to {{broker_name}} — Your account is ready",
    from: "onboarding@{{domain}}",
    body: `Hi {{client_name}},

Welcome to {{broker_name}}! Your trading account has been created and is ready to use.

Account ID:  {{account_id}}
Platform:    {{broker_name}} WebTrader
Login:       {{client_email}}

To get started:
1. Complete your identity verification (KYC)
2. Fund your account via card or bank transfer
3. Start trading on 200+ instruments

If you have any questions, our support team is available 24/5.

Best regards,
{{broker_name}} Team`,
  },
  DEPOSIT_SETTLED: {
    subject: "Deposit confirmed — ${{amount}} credited to {{account_id}}",
    from: "finance@{{domain}}",
    body: `Hi {{client_name}},

Your deposit has been settled and credited to your account.

Transaction:  {{transaction_id}}
Amount:       ${"$"}{{amount}}
Method:       {{method}}
Account:      {{account_id}}
Balance:      ${"$"}{{new_balance}}
Settled:      {{settled_at}}

Funds are now available for trading.

— {{broker_name}} Finance`,
  },
  WITHDRAWAL_PAID: {
    subject: "Withdrawal processed — ${{amount}} sent",
    from: "finance@{{domain}}",
    body: `Hi {{client_name}},

Your withdrawal has been processed and sent to your registered payment method.

Transaction:  {{transaction_id}}
Amount:       ${"$"}{{amount}}
Method:       {{method}}
Destination:  ****{{last4}}
ETA:          1–3 business days

If you did not request this withdrawal, contact support immediately.

— {{broker_name}} Finance`,
  },
  MARGIN_CALL: {
    subject: "⚠ Margin Call — Action Required",
    from: "alerts@{{domain}}",
    body: `MARGIN CALL ALERT

Account:       {{account_id}}
Margin Level:  {{margin_level}}%
Equity:        ${"$"}{{equity}}
Free Margin:   ${"$"}{{free_margin}}

Your margin level has fallen below the required threshold. Please deposit funds or close positions to avoid automatic liquidation.

Liquidation triggers at {{stop_out_level}}% margin level.`,
  },
  STOP_OUT: {
    subject: "🔴 Stop-Out Executed — Positions Closed",
    from: "alerts@{{domain}}",
    body: `STOP-OUT NOTICE

Account:        {{account_id}}
Margin Level:   {{margin_level}}% (below {{stop_out_level}}%)
Positions Closed: {{positions_closed}}
Realized P/L:   ${"$"}{{realized_pnl}}

Automatic liquidation was triggered to protect your account from negative balance. Please review your account and contact support if needed.`,
  },
  TICKET_UPDATE: {
    subject: "Ticket {{ticket_id}} — Status: {{new_status}}",
    from: "support@{{domain}}",
    body: `Hi {{client_name}},

Your support ticket has been updated.

Ticket:    {{ticket_id}}
Subject:   {{ticket_subject}}
Status:    {{old_status}} → {{new_status}}
Assignee:  {{assignee}}
Updated:   {{updated_at}}

{{comment}}

Reply to this email to add a comment, or view your ticket in the client portal.

— {{broker_name}} Support`,
  },
  KYC_REMINDER: {
    subject: "Complete your verification to start trading",
    from: "WhatsApp via WATI",
    body: `Hi {{client_name}} 👋

Your identity verification is still incomplete. You've had your account for {{days_since}} days but haven't finished KYC.

What's needed:
• Government-issued photo ID
• Proof of address (utility bill / bank statement)

Complete it now: {{kyc_link}}

Without verification, deposits and trading remain locked.

— {{broker_name}}`,
  },
  LOGIN_NEW_DEVICE: {
    subject: "New sign-in detected on your account",
    from: "security@{{domain}}",
    body: `Hi {{client_name}},

We detected a new sign-in to your account from an unrecognized device.

Device:    {{device_info}}
IP:        {{ip_address}}
Location:  {{geo_location}}
Time:      {{login_time}}

If this was you, no action is needed.

If you don't recognize this activity, change your password immediately and enable 2FA.

— {{broker_name}} Security`,
  },
  PRICE_ALERT: {
    subject: "Price Alert: {{symbol}} hit {{price}}",
    from: "Push via OneSignal",
    body: `🔔 PRICE ALERT

{{symbol}} has reached your target price.

Symbol:     {{symbol}}
Price:      {{price}}
Direction:  {{direction}}
Alert Set:  {{alert_set_at}}
Triggered:  {{triggered_at}}

Open the app to trade now.`,
  },
};

const CHANNELS = [
  { name: "EMAIL",    provider: "Postmark",  queue: 124, lagMs: 380,  state: "HEALTHY" },
  { name: "SMS",      provider: "Twilio",    queue: 38,  lagMs: 520,  state: "HEALTHY" },
  { name: "WHATSAPP", provider: "WATI",      queue: 8,   lagMs: 1250, state: "DEGRADED" },
  { name: "PUSH",     provider: "OneSignal", queue: 420, lagMs: 180,  state: "HEALTHY" },
];

export default function Page() {
  const [recent, setRecent] = React.useState<Notice[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [tenants, setTenants] = React.useState<Tenant[]>([]);
  const [form, setForm] = React.useState({ severity: "INFO" as "INFO" | "WARN" | "CRIT", title: "", body: "", tenantId: "" });
  const [busy, setBusy] = React.useState(false);
  const [ok, setOk] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<typeof TEMPLATES[0] | null>(null);

  const load = React.useCallback(() => {
    apiGet<Notice[]>("/api/notices?limit=50").then(setRecent).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => {
    load();
    apiGet<Tenant[]>("/api/tenants").then((rows) => setTenants(rows.map((t) => ({ id: t.id, name: t.name })))).catch(() => {});
  }, [load]);

  async function publish() {
    if (!form.title.trim() || !form.body.trim() || !form.tenantId) { setErr("Title, body and tenant are required"); return; }
    setBusy(true); setErr(null); setOk(null);
    try {
      await apiPost("/api/notices", form);
      setOk("Notice published");
      setForm({ severity: "INFO", title: "", body: "", tenantId: "" });
      load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Publish failed"); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Operations", "Notification Center"]} title="Notification Center" actions={<Badge tone="neutral">{TEMPLATES.length} templates</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      {ok && <div className="rounded border border-good/40 bg-good/10 p-2 text-xs text-good">{ok}</div>}

      <Card>
        <CardHeader title="Publish notice" subtitle="Fan out to a tenant's Broker + Client portals" />
        <CardBody className="grid grid-cols-12 gap-2 text-xs">
          <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as "INFO" | "WARN" | "CRIT" })} className="col-span-2 rounded border border-line bg-ink-900 p-1">
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="CRIT">CRIT</option>
          </select>
          <select value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value })} className="col-span-3 rounded border border-line bg-ink-900 p-1">
            <option value="">Select tenant…</option>
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title" className="col-span-7 rounded border border-line bg-ink-900 p-1" />
          <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Body" rows={3} className="col-span-10 rounded border border-line bg-ink-900 p-1" />
          <div className="col-span-2 flex items-start">
            <Button variant="brand" onClick={publish} disabled={busy}>{busy ? "…" : "Publish"}</Button>
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-4 gap-3">
        {CHANNELS.map((c) => (
          <Card key={c.name}>
            <CardBody className="p-3">
              <div className="flex items-center justify-between">
                <span className="text-2xs uppercase text-fgdim">{c.name}</span>
                <Badge tone={c.state === "HEALTHY" ? "good" : c.state === "DEGRADED" ? "warn" : "bad"}>{c.state}</Badge>
              </div>
              <div className="mt-1 text-sm">{c.provider}</div>
              <div className="mt-1 flex justify-between text-2xs text-fgdim"><span>Queue</span><span className="mono-tab">{c.queue}</span></div>
              <div className="flex justify-between text-2xs text-fgdim"><span>Lag</span><span className="mono-tab">{c.lagMs}ms</span></div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Template Catalog" subtitle="Each template maps a platform event to a delivery channel" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Key</th><th className="p-2 text-left">Name</th><th className="p-2 text-left">Channel</th><th className="p-2 text-left">Trigger</th><th className="p-2 text-right"></th></tr>
            </thead>
            <tbody>
              {TEMPLATES.map((t) => (
                <tr key={t.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{t.key}</td>
                  <td className="p-2">{t.name}</td>
                  <td className="p-2"><Badge tone="info">{t.channel}</Badge></td>
                  <td className="p-2 text-fgdim">{t.trigger}</td>
                  <td className="p-2 text-right">
                    <button onClick={() => setPreview(t)}
                      className="inline-flex items-center gap-1 rounded border border-line bg-ink-800 px-2 py-0.5 text-2xs text-fgdim hover:border-brand-500/40 hover:bg-brand-500/10 hover:text-brand-300 transition-colors">
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      {/* Template Preview Modal */}
      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Template Preview — ${preview?.key ?? ""}`} width={640}>
        {preview && (() => {
          const p = PREVIEWS[preview.key];
          const isEmail = preview.channel === "EMAIL";
          const isSMS = preview.channel === "SMS";
          const isWhatsApp = preview.channel === "WHATSAPP";
          return (
            <div className="space-y-3">
              {/* Header */}
              <div className="flex items-center justify-between">
                <Badge tone="info">{preview.channel}</Badge>
                <span className="text-2xs text-fgdim">Trigger: {preview.trigger}</span>
              </div>

              {/* Email-style envelope */}
              {isEmail && p && (
                <div className="space-y-1 rounded border border-line bg-ink-900 px-3 py-2 text-xs">
                  <div className="flex gap-2"><span className="w-14 text-fgdim">From:</span><span>{p.from}</span></div>
                  <div className="flex gap-2"><span className="w-14 text-fgdim">To:</span><span>{"{{client_email}}"}</span></div>
                  <div className="flex gap-2"><span className="w-14 text-fgdim">Subject:</span><span className="font-medium">{p.subject}</span></div>
                </div>
              )}

              {/* SMS / WhatsApp / Push header */}
              {!isEmail && p && (
                <div className="space-y-1 rounded border border-line bg-ink-900 px-3 py-2 text-xs">
                  <div className="flex gap-2"><span className="w-14 text-fgdim">Via:</span><span>{p.from}</span></div>
                  {isSMS && <div className="flex gap-2"><span className="w-14 text-fgdim">To:</span><span>{"{{client_phone}}"}</span></div>}
                  {isWhatsApp && <div className="flex gap-2"><span className="w-14 text-fgdim">To:</span><span>{"{{client_phone}}"}</span></div>}
                  <div className="flex gap-2"><span className="w-14 text-fgdim">Title:</span><span className="font-medium">{p.subject}</span></div>
                </div>
              )}

              {/* Body preview */}
              {p ? (
                <div className="rounded border border-line bg-ink-900 p-4">
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-fg">{p.body}</pre>
                </div>
              ) : (
                <div className="rounded border border-line bg-ink-900 p-4 text-xs text-fgdim">No preview available for this template.</div>
              )}

              {/* Variable legend */}
              {p && (() => {
                const vars = [...p.body.matchAll(/\{\{(\w+)\}\}/g), ...p.subject.matchAll(/\{\{(\w+)\}\}/g)];
                const unique = [...new Set(vars.map((m) => m[1]))];
                if (unique.length === 0) return null;
                return (
                  <div className="text-2xs text-fgdim">
                    <span className="font-medium">Variables: </span>
                    {unique.map((v, i) => (
                      <span key={v}>
                        <code className="rounded bg-ink-800 px-1 py-0.5">{`{{${v}}}`}</code>
                        {i < unique.length - 1 && " "}
                      </span>
                    ))}
                  </div>
                );
              })()}

              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => setPreview(null)}>Close</Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Card>
        <CardHeader title="Recent Notices" subtitle="Last 50 notices published across all tenants" right={<Link href="/tenants/registry" className="text-brand-400 hover:underline text-xs">Filter by tenant →</Link>} />
        <CardBody className="p-0">
          {recent === null ? (
            <div className="p-4 text-xs text-fgdim">Loading…</div>
          ) : recent.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No recent notices.</div>
          ) : (
            <ul className="divide-y divide-line text-xs">
              {recent.map((n) => (
                <li key={n.id} className="flex items-center justify-between px-3 py-2">
                  <span className="flex-1">
                    <span className="font-medium">{n.title}</span>
                    {n.tenant && <span className="ml-2 text-2xs text-fgdim">· {n.tenant.name}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info"}>{n.severity}</Badge>
                    <span className="text-2xs text-fgdim">{new Date(n.publishedAt ?? n.createdAt ?? Date.now()).toLocaleString()}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
