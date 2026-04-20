"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, api, ApiError } from "@/lib/api-client";

type Me = { id: string; email: string; name: string; realm: string; role: string; tenantId: string | null };
type TwoFa = { enabled: boolean; enrolledAt: string | null };
type EnrolResp = { secret: string; otpauthUrl: string };
type SessionRow = { id: string; tokenPrefix: string; expires: string; ip: string | null; userAgent: string | null };
type LoginEvent = { id: string; outcome: string; ip: string | null; userAgent: string | null; geoHint: string | null; realm: string | null; createdAt: string };

export default function Page() {
  const [me, setMe] = React.useState<Me | null>(null);
  const [twofa, setTwofa] = React.useState<TwoFa | null>(null);
  const [enrol, setEnrol] = React.useState<EnrolResp | null>(null);
  const [code, setCode] = React.useState("");
  const [disableCode, setDisableCode] = React.useState("");
  const [sessions, setSessions] = React.useState<SessionRow[]>([]);
  const [events, setEvents] = React.useState<LoginEvent[]>([]);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const reload = React.useCallback(async () => {
    try {
      const [m, t, s, e] = await Promise.all([
        apiGet<Me>("/api/me"),
        apiGet<TwoFa>("/api/me/2fa"),
        apiGet<SessionRow[]>("/api/me/sessions"),
        apiGet<LoginEvent[]>("/api/me/login-events?limit=20"),
      ]);
      setMe(m); setTwofa(t); setSessions(s); setEvents(e);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Load failed");
    }
  }, []);
  React.useEffect(() => { reload(); }, [reload]);

  async function doEnrol() {
    setBusy(true); setErr(null);
    try {
      const res = await apiPost<EnrolResp>("/api/me/2fa", { action: "enrol" });
      setEnrol(res); setCode("");
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Enrol failed"); }
    finally { setBusy(false); }
  }
  async function doVerify() {
    setBusy(true); setErr(null);
    try {
      await apiPost("/api/me/2fa", { action: "verify", code });
      setEnrol(null); setCode("");
      await reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Verify failed"); }
    finally { setBusy(false); }
  }
  async function doDisable() {
    setBusy(true); setErr(null);
    try {
      await apiPost("/api/me/2fa", { action: "disable", code: disableCode });
      setDisableCode("");
      await reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Disable failed"); }
    finally { setBusy(false); }
  }
  async function revokeSession(id: string) {
    if (!confirm("Revoke this session? If it's your current session, you'll be signed out.")) return;
    setBusy(true);
    try {
      await api(`/api/me/sessions/${id}`, { method: "DELETE" });
      await reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Revoke failed"); }
    finally { setBusy(false); }
  }

  const qr = enrol ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(enrol.otpauthUrl)}` : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Security", "My Account"]} title="My Account Security" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{err}</div>}

      <div className="grid gap-3 lg:grid-cols-2">
        {/* 2FA card */}
        <Card>
          <CardHeader
            title="Two-factor authentication"
            subtitle="TOTP via Google Authenticator, 1Password, Authy, etc."
            right={twofa?.enabled ? <Badge tone="good">ENABLED</Badge> : <Badge tone="warn">NOT ENROLLED</Badge>}
          />
          <CardBody className="space-y-3 text-xs">
            <Row k="Signed in as" v={me?.email ?? "—"} />
            <Row k="Enrolled at" v={twofa?.enrolledAt ? new Date(twofa.enrolledAt).toLocaleString() : "—"} />

            {!twofa?.enabled && !enrol && (
              <Button size="sm" variant="brand" disabled={busy} onClick={doEnrol}>Start 2FA enrolment</Button>
            )}

            {enrol && (
              <div className="space-y-2 rounded border border-line bg-ink-900 p-3">
                <div className="text-2xs uppercase text-fgdim">1. Scan QR or paste secret</div>
                {qr && <img src={qr} alt="Scan with your authenticator app" width={160} height={160} className="rounded bg-white p-1" />}
                <div className="mono-tab break-all rounded bg-ink-800 px-2 py-1">{enrol.secret}</div>
                <div className="text-2xs uppercase text-fgdim">2. Enter the 6-digit code</div>
                <div className="flex items-center gap-2">
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" className="mono-tab w-28" />
                  <Button size="sm" variant="brand" disabled={busy || code.length !== 6} onClick={doVerify}>Verify & enable</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEnrol(null); setCode(""); }}>Cancel</Button>
                </div>
              </div>
            )}

            {twofa?.enabled && (
              <div className="space-y-2 rounded border border-line bg-ink-900 p-3">
                <div className="text-2xs uppercase text-fgdim">Disable 2FA</div>
                <div className="flex items-center gap-2">
                  <Input value={disableCode} onChange={(e) => setDisableCode(e.target.value)} placeholder="Current TOTP code" className="mono-tab w-32" />
                  <Button size="sm" variant="outline" disabled={busy || disableCode.length !== 6} onClick={doDisable}>Disable</Button>
                </div>
                <div className="text-2xs text-fgdim">Disabling 2FA is audited at the critical severity level.</div>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Active sessions card */}
        <Card>
          <CardHeader title="Signed-in devices" subtitle={`${sessions.length} active · revoking one you\u2019re on ends that session`} />
          <CardBody className="p-0">
            {sessions.length === 0
              ? <div className="p-4 text-xs text-fgdim">No database-tracked sessions found. JWT-only sessions don&apos;t appear here.</div>
              : (
                <ul className="divide-y divide-line text-xs">
                  {sessions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="mono-tab truncate text-brand-300">{s.tokenPrefix}…</div>
                        <div className="text-2xs text-fgdim">
                          {s.ip ?? "unknown IP"} · {s.userAgent ? s.userAgent.slice(0, 60) : "unknown UA"}
                        </div>
                        <div className="text-2xs text-fgdim">expires {new Date(s.expires).toLocaleString()}</div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => revokeSession(s.id)}>Revoke</Button>
                    </li>
                  ))}
                </ul>
              )
            }
          </CardBody>
        </Card>
      </div>

      {/* Login history */}
      <Card>
        <CardHeader title="Recent sign-in activity" subtitle="Your last 20 login attempts · success + failure" />
        <CardBody className="p-0">
          {events.length === 0
            ? <div className="p-4 text-xs text-fgdim">No login history yet.</div>
            : (
              <table className="w-full text-xs">
                <thead className="text-left text-2xs uppercase text-fgdim">
                  <tr className="border-b border-line">
                    <th className="px-3 py-1">When</th>
                    <th className="px-3 py-1">Outcome</th>
                    <th className="px-3 py-1">IP</th>
                    <th className="px-3 py-1">Geo</th>
                    <th className="px-3 py-1">Agent</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => {
                    const tone: "good" | "warn" | "bad" = e.outcome === "SUCCESS" ? "good" : e.outcome === "TOTP_REQUIRED" ? "warn" : "bad";
                    return (
                      <tr key={e.id} className="border-b border-line last:border-none">
                        <td className="px-3 py-1 mono-tab text-fgdim">{new Date(e.createdAt).toLocaleString()}</td>
                        <td className="px-3 py-1"><Badge tone={tone}>{e.outcome.replace(/_/g, " ")}</Badge></td>
                        <td className="px-3 py-1 mono-tab">{e.ip ?? "—"}</td>
                        <td className="px-3 py-1 text-fgdim">{e.geoHint ?? "—"}</td>
                        <td className="px-3 py-1 text-fgdim truncate max-w-xs">{e.userAgent ? e.userAgent.slice(0, 60) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          }
        </CardBody>
      </Card>

      <div className="text-2xs text-fgdim">
        Need help with account security? <Link href="/support/tickets" className="text-brand-400 hover:underline">Open a support ticket</Link>.
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
