"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet } from "@/lib/api-client";
import { transactions as mockTx } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";

type TxRow = {
  id: string;
  kind: string;
  amount: number | string;
  balanceAfter: number | string;
  createdAt: string;
  description?: string | null;
  refType?: string | null;
  account?: { id?: string; currency?: string; client?: { name?: string } } | null;
};

const MONEY_KINDS = new Set(["DEPOSIT", "WITHDRAWAL", "TRANSFER_IN", "TRANSFER_OUT", "CREDIT_ADJUSTMENT", "FEE"]);

export default function Page() {
  const { account } = useShell();
  const [rows, setRows] = React.useState<TxRow[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const params = new URLSearchParams({ limit: "200" });
    if (account) params.set("accountId", account);
    apiGet<TxRow[]>(`/api/transactions?${params.toString()}`)
      .then((data) => setRows(data ?? []))
      .catch((e: Error) => setErr(e.message));
  }, [account]);

  const moneyRows = rows
    ? rows.filter((r) => MONEY_KINDS.has(r.kind))
    : mockTx.map((t, i): TxRow => ({
        id: t.id,
        kind: t.type === "WITHDRAW" ? "WITHDRAWAL" : t.type === "TRANSFER" ? "TRANSFER_OUT" : t.type === "CREDIT" ? "CREDIT_ADJUSTMENT" : "DEPOSIT",
        amount: t.type === "WITHDRAW" ? -t.amount : t.amount,
        balanceAfter: 50000 + i * 100,
        createdAt: t.time,
        description: t.method,
      }));

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Funds", "History"]}
        title="Transaction History"
        actions={err ? <Badge tone="warn">API offline · showing mock</Badge> : rows ? <Badge tone="brand">Live</Badge> : null}
      />
      <Card>
        <CardHeader title={`Recent money operations (${moneyRows.length})`} />
        <CardBody>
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
                {moneyRows.map((r) => {
                  const amt = Number(r.amount);
                  return (
                    <tr key={r.id} className="border-t border-line/60">
                      <Td>{r.id.slice(0, 8)}</Td>
                      <Td>
                        <Badge tone={amt >= 0 ? "brand" : "warn"}>{r.kind}</Badge>
                      </Td>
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
                {!moneyRows.length && (
                  <tr><Td className="p-6 text-center text-fgdim" >No transactions yet.</Td></tr>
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
  return <td className={"px-2 py-1 align-middle " + className} colSpan={className.includes("p-6") ? 7 : undefined}>{children}</td>;
}
