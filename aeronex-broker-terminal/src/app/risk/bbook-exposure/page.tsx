"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type ExposureRow = {
  symbol: string;
  buyVol: number; sellVol: number; net: number;
  notional: number; trades: number;
};

type BbookResponse = {
  enabled: boolean;
  switchOn: boolean;
  tenantExecutionMode: string;
  bboundLp: boolean;
  summary: {
    rows: ExposureRow[];
    totalNotional: number;
    totalTrades: number;
    topConcentrationPct: number;
  };
};

export default function Page() {
  const [data, setData] = React.useState<BbookResponse | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<BbookResponse>("/api/risk/bbook-exposure")
      .then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const rows = data?.summary.rows ?? [];
  const totalNotional = data?.summary.totalNotional ?? 0;
  const concentrationPct = Math.round(data?.summary.topConcentrationPct ?? 0);

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Risk & Monitoring", "B-book Exposure"]}
        title="B-book Exposure"
        actions={
          data ? (
            <div className="flex gap-2">
              <Badge tone={data.enabled ? "good" : "warn"}>
                {data.enabled ? "ACTIVE" : "INACTIVE"}
              </Badge>
              <Badge tone="neutral">Mode · {data.tenantExecutionMode}</Badge>
            </div>
          ) : null
        }
      />
      {err && (
        <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>
      )}

      {data && !data.enabled && (
        <Card>
          <CardHeader title="B-book is currently disabled" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <div>
              Master switch <code>bbook_execution_enabled</code>:{" "}
              <Badge tone={data.switchOn ? "good" : "bad"}>{data.switchOn ? "ON" : "OFF"}</Badge>
            </div>
            <div>
              Tenant execution mode:{" "}
              <Badge tone={data.tenantExecutionMode === "B-book" ? "good" : "info"}>
                {data.tenantExecutionMode}
              </Badge>
            </div>
            <div>
              INTERNAL_BBOOK binding present:{" "}
              <Badge tone={data.bboundLp ? "good" : "bad"}>{data.bboundLp ? "YES" : "NO"}</Badge>
            </div>
            <div className="pt-2">
              All three conditions (master switch ON, tenant or LP-binding in B-book mode) must
              align before this view aggregates open-trade exposure.
            </div>
          </CardBody>
        </Card>
      )}

      {data?.enabled && (
        <>
          <div className="grid grid-cols-4 gap-3">
            <Card>
              <CardBody className="p-3">
                <div className="text-2xs uppercase text-fgdim">B-book Trades</div>
                <div className="text-lg mono-tab">{data.summary.totalTrades}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-3">
                <div className="text-2xs uppercase text-fgdim">Symbols</div>
                <div className="text-lg mono-tab">{rows.length}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-3">
                <div className="text-2xs uppercase text-fgdim">Total Notional (USD)</div>
                <div className="text-lg mono-tab">{Math.round(totalNotional).toLocaleString()}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-3">
                <div className="text-2xs uppercase text-fgdim">Top Concentration</div>
                <div className="text-lg mono-tab">{concentrationPct}%</div>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Per-Symbol B-book Exposure"
              subtitle="Buy / Sell / Net volume + notional · alert tones at 20% / 40% concentration"
            />
            <CardBody className="p-0">
              {rows.length === 0 ? (
                <div className="p-4 text-xs text-fgdim">No open B-book trades.</div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b border-line text-2xs uppercase text-fgdim">
                    <tr>
                      <th className="p-2 text-left">Symbol</th>
                      <th className="p-2 text-right">Buy Vol</th>
                      <th className="p-2 text-right">Sell Vol</th>
                      <th className="p-2 text-right">Net</th>
                      <th className="p-2 text-right">Notional (USD)</th>
                      <th className="p-2 text-right">Trades</th>
                      <th className="p-2 text-left">Concentration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const pct = totalNotional ? (Math.abs(r.notional) / totalNotional) * 100 : 0;
                      const tone: "good" | "warn" | "bad" = pct > 40 ? "bad" : pct > 20 ? "warn" : "good";
                      return (
                        <tr key={r.symbol} className="border-b border-line last:border-none">
                          <td className="p-2 mono-tab">{r.symbol}</td>
                          <td className="p-2 mono-tab text-right">{r.buyVol.toFixed(2)}</td>
                          <td className="p-2 mono-tab text-right">{r.sellVol.toFixed(2)}</td>
                          <td className={`p-2 mono-tab text-right ${r.net > 0 ? "text-good" : r.net < 0 ? "text-bad" : ""}`}>
                            {r.net.toFixed(2)}
                          </td>
                          <td className="p-2 mono-tab text-right">{Math.round(r.notional).toLocaleString()}</td>
                          <td className="p-2 mono-tab text-right">{r.trades}</td>
                          <td className="p-2"><Badge tone={tone}>{pct.toFixed(1)}%</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
