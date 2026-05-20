"use client";

/**
 * G3 (Phase 2D) — InfraOS Tenant Branding Revert History
 *
 * Lists the TenantBrandingVersion snapshots for a tenant and lets an
 * InfraOS operator revert the live branding to any prior version.
 *
 * Backed by:
 *   GET  /api/config/branding/versions   (with X-Tenant-Id pin)
 *   POST /api/config/branding/revert     (with X-Tenant-Id pin, { version })
 */

import * as React from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";

type BrandingSnapshot = {
  name: string;
  subtitle: string | null;
  primary: string | null;
  domain: string | null;
  wordmark: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  cssVariables: string | null;
  preset: string | null;
};

type Version = {
  id: string;
  tenantId: string;
  version: number;
  snapshot: BrandingSnapshot;
  createdAt: string;
  createdById: string | null;
  note: string | null;
};

type VersionsResponse = { items: Version[] };

export default function Page() {
  const params = useParams<{ tenantId: string }>();
  const tenantId = params?.tenantId;

  const [rows, setRows] = React.useState<Version[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [confirmOn, setConfirmOn] = React.useState<Version | null>(null);
  const [busy, setBusy] = React.useState<number | null>(null);
  const [okMsg, setOkMsg] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!tenantId) return;
    try {
      const data = await apiGet<VersionsResponse>("/api/config/branding/versions", { tenantId });
      setRows(data.items ?? []);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to load branding history");
      setRows([]);
    }
  }, [tenantId]);

  React.useEffect(() => { void load(); }, [load]);

  async function revert(v: Version) {
    if (!tenantId) return;
    setBusy(v.version);
    setOkMsg(null);
    try {
      const res = await apiPost<{ ok: boolean; newVersion: number }>(
        "/api/config/branding/revert",
        { version: v.version },
        { tenantId },
      );
      setConfirmOn(null);
      setOkMsg(`Reverted to v${v.version} · new history row v${res.newVersion}`);
      await load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Revert failed");
    } finally {
      setBusy(null);
    }
  }

  const live = rows && rows.length ? rows[0] : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "Tenant Branding", tenantId ?? "—", "History"]}
        title="Branding Revert History"
        actions={
          <div className="flex items-center gap-2">
            {live && <Badge tone="good">Live · v{live.version}</Badge>}
            <Badge tone="neutral">{rows?.length ?? 0} versions</Badge>
          </div>
        }
      />

      {err && (
        <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{err}</div>
      )}
      {okMsg && (
        <div className="rounded border border-good/40 bg-good/10 p-2 text-xs text-good">{okMsg}</div>
      )}

      <Card>
        <CardHeader
          title="Versions"
          subtitle="Every save and every revert appends a new row · click Revert to restore that snapshot live"
        />
        <CardBody className="p-0">
          {rows === null ? (
            <div className="p-4 text-xs text-fgdim">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No branding history for this tenant.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr>
                  <th className="p-2 text-left">Version</th>
                  <th className="p-2 text-left">Name</th>
                  <th className="p-2 text-left">Preset</th>
                  <th className="p-2 text-left">Primary</th>
                  <th className="p-2 text-left">Note</th>
                  <th className="p-2 text-left">Saved</th>
                  <th className="p-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v, i) => {
                  const isLive = i === 0;
                  return (
                    <tr key={v.id} className="border-b border-line last:border-none">
                      <td className="p-2 mono-tab">
                        <div className="flex items-center gap-1">
                          v{v.version}
                          {isLive && <Badge tone="good">live</Badge>}
                        </div>
                      </td>
                      <td className="p-2">{v.snapshot.name}</td>
                      <td className="p-2 text-fgdim">{v.snapshot.preset ?? "—"}</td>
                      <td className="p-2">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="inline-block h-3 w-3 rounded-sm border border-line"
                            style={{ background: v.snapshot.primary ?? "transparent" }}
                          />
                          <span className="mono-tab">{v.snapshot.primary ?? "—"}</span>
                        </span>
                      </td>
                      <td className="p-2 text-fgdim">{v.note ?? "—"}</td>
                      <td className="p-2 text-fgdim mono-tab">{new Date(v.createdAt).toLocaleString()}</td>
                      <td className="p-2 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isLive || busy === v.version}
                          onClick={() => setConfirmOn(v)}
                          title={isLive ? "This is already the live version" : `Revert to v${v.version}`}
                        >
                          Revert
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {confirmOn && (
        <Modal
          open
          onClose={() => setConfirmOn(null)}
          title={`Revert tenant branding to v${confirmOn.version}?`}
        >
          <div className="space-y-3 text-xs">
            <p>
              This will restore the snapshot from v{confirmOn.version} (<span className="text-fg">{confirmOn.snapshot.name}</span>)
              onto the live branding for tenant <span className="mono-tab">{tenantId}</span>.
              A new history row will be appended capturing the revert.
            </p>
            <div className="rounded border border-line p-2 text-fgdim">
              <div>Preset: <span className="text-fg">{confirmOn.snapshot.preset ?? "—"}</span></div>
              <div>Primary: <span className="text-fg mono-tab">{confirmOn.snapshot.primary ?? "—"}</span></div>
              <div>Domain: <span className="text-fg mono-tab">{confirmOn.snapshot.domain ?? "—"}</span></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmOn(null)}>Cancel</Button>
              <Button size="sm" variant="brand" onClick={() => revert(confirmOn)} disabled={busy === confirmOn.version}>
                {busy === confirmOn.version ? "Reverting…" : `Confirm Revert to v${confirmOn.version}`}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
