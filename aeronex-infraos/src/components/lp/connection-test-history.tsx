/**
 * LpConnectionTestHistory — read-only timeline of recent probe outcomes for a
 * single Liquidity Provider. Fetched lazily on mount + refreshable via the
 * `refreshSignal` prop so the LP detail page can re-pull after the operator
 * triggers a fresh probe from the CredentialPanel.
 *
 * Backed by GET /api/lps/:id/connection-tests (newest-first, default limit=20).
 * Rows expose: testedAt, status badge, ok flag, detail, providerKey snapshot,
 * actor (who triggered the probe), and an expandable protocolDetail JSON view.
 */
"use client";
import * as React from "react";
import { apiGet, ApiError } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { History, RefreshCw, ChevronDown, ChevronRight } from "lucide-react";

export type LpConnectionTestHistoryRow = {
  id: string;
  lpId: string;
  testedAt: string;
  status: string;
  ok: boolean;
  detail: string;
  providerKey: string | null;
  protocolDetail: unknown;
  actorUserId: string | null;
  actorLabel: string | null;
};

export type LpConnectionTestHistoryProps = {
  lpId: string;
  /** Bump to force a re-fetch (e.g. after a fresh probe is triggered elsewhere). */
  refreshSignal?: number;
  /** Initial page size. Hard-capped at 100 server-side. */
  limit?: number;
};

function statusTone(status: string, ok: boolean): "good" | "warn" | "bad" | "info" {
  if (ok) return "good";
  const s = status.toUpperCase();
  if (s === "MISCONFIGURED") return "warn";
  if (s === "UNSUPPORTED") return "info";
  return "bad";
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

export function LpConnectionTestHistory(props: LpConnectionTestHistoryProps) {
  const { lpId, refreshSignal = 0, limit = 20 } = props;
  const [rows, setRows] = React.useState<LpConnectionTestHistoryRow[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});

  const load = React.useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const data = await apiGet<LpConnectionTestHistoryRow[]>(
        `/api/lps/${encodeURIComponent(lpId)}/connection-tests?limit=${limit}`,
      );
      setRows(data);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Failed to load history");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [lpId, limit]);

  React.useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const toggleRow = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-brand-400" />
        <span className="text-sm font-medium text-fg">Connection Test History</span>
        <span className="text-2xs text-fgdim">
          {rows ? `${rows.length} of last ${limit}` : "loading…"}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
          className="ml-auto"
        >
          <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      {err && (
        <div className="rounded border border-bad/40 bg-bad/10 p-2 text-2xs text-bad">{err}</div>
      )}

      {rows && rows.length === 0 && !err && (
        <div className="rounded border border-line bg-ink-900 p-3 text-2xs text-fgdim">
          No connection tests have been run yet. Trigger one from the credential panel above.
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="overflow-hidden rounded border border-line bg-ink-900">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
              <tr>
                <th className="w-6 p-2"></th>
                <th className="p-2 text-left">When</th>
                <th className="p-2 text-left">Status</th>
                <th className="p-2 text-left">Adapter</th>
                <th className="p-2 text-left">Actor</th>
                <th className="p-2 text-left">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const open = !!expanded[r.id];
                const hasProtocol = r.protocolDetail !== null && r.protocolDetail !== undefined;
                return (
                  <React.Fragment key={r.id}>
                    <tr className="border-b border-line last:border-none hover:bg-ink-800">
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => toggleRow(r.id)}
                          disabled={!hasProtocol}
                          className="text-fgdim hover:text-fg disabled:opacity-30"
                          title={hasProtocol ? "Toggle adapter diagnostics" : "No adapter diagnostics"}
                        >
                          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        </button>
                      </td>
                      <td className="p-2 mono-tab whitespace-nowrap">{formatTimestamp(r.testedAt)}</td>
                      <td className="p-2">
                        <Badge tone={statusTone(r.status, r.ok)}>{r.status}</Badge>
                      </td>
                      <td className="p-2 mono-tab text-fgdim">{r.providerKey ?? "—"}</td>
                      <td className="p-2 text-fgdim">
                        {r.actorLabel ?? r.actorUserId ?? "—"}
                      </td>
                      <td className="p-2 text-fg">{r.detail}</td>
                    </tr>
                    {open && hasProtocol && (
                      <tr className="border-b border-line bg-ink-800/50">
                        <td></td>
                        <td colSpan={5} className="p-2">
                          <div className="text-2xs uppercase tracking-wider text-fgdim">Adapter diagnostics</div>
                          <pre className="mt-1 overflow-x-auto rounded bg-ink-900 p-2 font-mono text-2xs text-fg">
                            {JSON.stringify(r.protocolDetail, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
