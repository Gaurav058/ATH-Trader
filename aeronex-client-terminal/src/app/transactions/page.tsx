"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet } from "@/lib/api-client";
import { useShell } from "@/components/shell/shell-context";

type TxRow = {
  id: string;
  kind: string;
  amount: number | string;
  balanceAfter: number | string;
  createdAt: string;
  description?: string | null;
  refType?: string | null;
  account?: { id?: string; currency?: string } | null;
};

const KINDS = ["ALL", "DEPOSIT", "WITHDRAWAL", "TRANSFER_IN", "TRANSFER_OUT", "CREDIT_ADJUSTMENT", "FEE", "TRADE_PNL"] as const;

export default function Page() {
  const { account } = useShell();
  const [rows, setRows] = React.useState<TxRow[] | null>(null);
  const [kind, setKind] = React.useState<(typeof KINDS)[number]>("ALL");
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (kind !== "ALL") params.set("kind", kind);
    if (account) params.set("accountId", account);
    params.set("limit", "500");
    apiGet<TxRow[]>(`/api/transactions?${params.toString()}`)
      .then((data) => setRows(data ?? []))
      .catch((e: Error) => { setRows([]); setErr(e.message); });
  }, [kind, account]);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trading", "Transactions"]} title="Transactions" />
      <Card>
        <CardHeader
          title={`Ledger${rows ? ` · ${rows.length}` : ""}`}
          right={err ? <Badge tone="warn">API offline</Badge> : null}
        />
        <CardBody className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="text-fgdim uppercase tracking-wider">Kind</span>
            {KINDS.map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={
                  "rounded border px-2 py-0.5 " +
                  (kind === k ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")
                }
              >
                {k}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="mono-tab w-full text-xs">
              <thead className="text-fgdim">
                <tr>
                  <Th>ID</Th>
                  <Th>Kind</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Balance after</Th>
                  <Th>Description</Th>
                  <Th>Account</Th>
                  <Th>Time</Th>
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).map((r) => {
                  const amt = Number(r.amount);
                  return (
                    <tr key={r.id} className="border-t border-line/60">
                      <Td>{r.id.slice(0, 8)}</Td>
                      <Td><Badge tone={amt >= 0 ? "brand" : "warn"}>{r.kind}</Badge></Td>
                      <Td className={"text-right " + (amt >= 0 ? "text-emerald-300" : "text-rose-300")}>
                        {amt >= 0 ? "+" : ""}{amt.toLocaleString()}
                      </Td>
                      <Td className="text-right text-fgdim">{Number(r.balanceAfter).toLocaleString()}</Td>
                      <Td className="text-fgdim">{r.description ?? "—"}</Td>
                      <Td>{r.account?.id ?? "—"}</Td>
                      <Td className="text-fgdim">{new Date(r.createdAt).toLocaleString()}</Td>
                    </tr>
                  );
                })}
                {rows && !rows.length && (
                  <tr><td className="p-6 text-center text-fgdim" colSpan={7}>No transactions match this filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <th className={"px-2 py-1 text-left font-normal " + className}>{children}</th>;
}
function Td({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <td className={"px-2 py-1 align-middle " + className}>{children}</td>;
}
