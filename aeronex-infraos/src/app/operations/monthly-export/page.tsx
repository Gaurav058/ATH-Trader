"use client";
/**
 * Monthly Export — InfraOS-only operator page.
 *
 * Picks a target month and downloads a single CSV (Excel-compatible)
 * that stitches together three "sheets" with `## section ##` headers:
 *   - Tenants snapshot (current state at export time)
 *   - Payments recorded during the chosen month
 *   - Email-draft activity for the chosen month
 *
 * The browser handles the actual file download via the
 * Content-Disposition: attachment header set by the API. We fetch
 * with `credentials: "include"` so the session cookie + CSRF cookie
 * travel along with the request.
 */
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { API_URL } from "@/lib/api-client";

function defaultMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function Page() {
  const [month, setMonth]   = React.useState(defaultMonth());
  const [busy, setBusy]     = React.useState(false);
  const [err, setErr]       = React.useState<string | null>(null);
  const [ok, setOk]         = React.useState<string | null>(null);

  async function download() {
    setErr(null); setOk(null); setBusy(true);
    try {
      const url = `${API_URL}/api/exports/monthly?month=${encodeURIComponent(month)}`;
      const res = await fetch(url, { credentials: "include", cache: "no-store" });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Export failed (${res.status})`);
      }
      // Trigger native browser download via blob.
      const blob = await res.blob();
      const a = document.createElement("a");
      const objUrl = URL.createObjectURL(blob);
      a.href = objUrl;
      a.download = `avora-capital-monthly-${month}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setOk(`Downloaded avora-capital-monthly-${month}.csv`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "Monthly Export"]}
        title="Monthly Export"
        actions={<Badge tone="info">CSV · Excel-compatible</Badge>}
      />

      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{err}</div>}
      {ok  && <div className="rounded border border-good/40 bg-good/10 p-2 text-xs text-good">{ok}</div>}

      <Card>
        <CardHeader title="Pick a month" subtitle="Generates a one-file workbook covering the calendar month" />
        <CardBody className="space-y-3">
          <div className="flex items-end gap-3">
            <div>
              <label className="text-2xs uppercase text-fgdim">Month</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1 rounded border border-line bg-ink-900 p-2 text-xs mono-tab"
              />
            </div>
            <Button variant="brand" onClick={download} disabled={busy || !month}>
              {busy ? "Generating…" : "Download CSV"}
            </Button>
          </div>

          <div className="rounded border border-line bg-ink-900 p-3 text-xs">
            <div className="mb-1 text-2xs uppercase text-fgdim">What&apos;s included</div>
            <ul className="space-y-1 text-fgdim">
              <li>
                <strong className="text-fg">Tenants</strong> — current snapshot of every tenant: plan,
                lifecycle, payment state, region, broker/client host, domain status, support engineer.
              </li>
              <li>
                <strong className="text-fg">Payments</strong> — every <code className="rounded bg-ink-800 px-1">TenantPayment</code>
                row recorded during the chosen month (amount, currency, method, period covered, recorded-at).
              </li>
              <li>
                <strong className="text-fg">Email drafts</strong> — kind, status, recipient, subject, created/sent timestamps
                for every draft authored during the month.
              </li>
            </ul>
          </div>

          <div className="text-2xs text-fgdim">
            Sections are separated by <code className="rounded bg-ink-800 px-1">## Section ##</code> rows.
            Excel parses each block as its own table — paste into separate sheets if you prefer.
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
