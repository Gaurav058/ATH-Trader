"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
const DEPOSIT_KINDS = new Set(["DEPOSIT", "TRANSFER_IN", "CREDIT_ADJUSTMENT"]);
const WITHDRAWAL_KINDS = new Set(["WITHDRAWAL", "TRANSFER_OUT", "FEE"]);

export default function Page() {
  const { account } = useShell();
  const [rows, setRows] = React.useState<TxRow[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<"ALL" | "DEPOSIT" | "WITHDRAWAL" | "TRANSFER">("ALL");

  React.useEffect(() => {
    const params = new URLSearchParams({ limit: "500" });
    if (account) params.set("accountId", account);
    apiGet<TxRow[]>(`/api/transactions?${params.toString()}`)
      .then((data) => setRows(data ?? []))
      .catch((e: Error) => setErr(e.message));
  }, [account]);

  const allMoneyRows: TxRow[] = rows
    ? rows.filter((r) => MONEY_KINDS.has(r.kind))
    : mockTx.map((t, i): TxRow => ({
        id: t.id,
        kind: t.type === "WITHDRAW" ? "WITHDRAWAL" : t.type === "TRANSFER" ? "TRANSFER_OUT" : t.type === "CREDIT" ? "CREDIT_ADJUSTMENT" : "DEPOSIT",
        amount: t.type === "WITHDRAW" ? -t.amount : t.amount,
        balanceAfter: 50000 + i * 100,
        createdAt: t.time,
        description: t.method,
      }));

  // Filter by type
  const filteredByType = allMoneyRows.filter((r) => {
    if (typeFilter === "ALL") return true;
    if (typeFilter === "DEPOSIT") return DEPOSIT_KINDS.has(r.kind);
    if (typeFilter === "WITHDRAWAL") return WITHDRAWAL_KINDS.has(r.kind);
    if (typeFilter === "TRANSFER") return r.kind.includes("TRANSFER");
    return true;
  });

  // Filter by date range
  const filtered = filteredByType.filter((r) => {
    const rDate = new Date(r.createdAt);
    if (fromDate && rDate < new Date(fromDate)) return false;
    if (toDate) {
      const toDateTime = new Date(toDate);
      toDateTime.setHours(23, 59, 59, 999);
      if (rDate > toDateTime) return false;
    }
    return true;
  });

  // Calculate summary
  const totalDeposited = filtered
    .filter((r) => DEPOSIT_KINDS.has(r.kind))
    .reduce((a, r) => a + Number(r.amount), 0);

  const totalWithdrawn = Math.abs(
    filtered
      .filter((r) => WITHDRAWAL_KINDS.has(r.kind))
      .reduce((a, r) => a + Number(r.amount), 0)
  );

  const netFlow = totalDeposited - totalWithdrawn;

  const handleExportCSV = () => {
    let csv = "ID,Type,Amount,Balance After,Description,Account,Date\n";
    for (const r of filtered) {
      const amt = Number(r.amount);
      const desc = (r.description || "").replace(/"/g, '""');
      const acct = r.account?.id || "";
      csv += `${r.id},"${r.kind}",${amt},${r.balanceAfter},"${desc}",${acct},"${new Date(r.createdAt).toLocaleString()}"\n`;
    }

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deposit-withdrawal-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Funds", "Reports"]}
        title="Deposit & Withdrawal Reports"
        actions={
          <>
            <Button variant="outline" onClick={handleExportCSV} disabled={filtered.length === 0}>
              Export CSV
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardBody className="flex flex-col items-center justify-center p-4">
            <div className="text-2xs uppercase tracking-wider text-fgdim">Total Deposited</div>
            <div className="mono-tab mt-2 text-xl font-semibold text-good">+${totalDeposited.toLocaleString()}</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex flex-col items-center justify-center p-4">
            <div className="text-2xs uppercase tracking-wider text-fgdim">Total Withdrawn</div>
            <div className="mono-tab mt-2 text-xl font-semibold text-bad">-${totalWithdrawn.toLocaleString()}</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex flex-col items-center justify-center p-4">
            <div className="text-2xs uppercase tracking-wider text-fgdim">Net Flow</div>
            <div className={`mono-tab mt-2 text-xl font-semibold ${netFlow >= 0 ? "text-good" : "text-bad"}`}>
              {netFlow >= 0 ? "+" : ""}{netFlow.toLocaleString()}
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Filters" />
        <CardBody className="grid grid-cols-4 gap-3">
          <div>
            <label className="block text-xs uppercase tracking-wider text-fgdim mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-fgdim mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-fgdim mb-1">Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg focus:border-brand-500 focus:outline-none"
            >
              <option value="ALL">All Types</option>
              <option value="DEPOSIT">Deposits</option>
              <option value="WITHDRAWAL">Withdrawals</option>
              <option value="TRANSFER">Transfers</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setTypeFilter("ALL");
              }}
            >
              Reset Filters
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`Transactions (${filtered.length})`} />
        <CardBody>
          {err && <div className="text-xs text-warn mb-2">API offline · showing mock data</div>}
          <div className="overflow-x-auto">
            <table className="mono-tab w-full text-xs">
              <thead className="text-fgdim">
                <tr>
                  <Th>ID</Th>
                  <Th>Type</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Balance After</Th>
                  <Th>Description</Th>
                  <Th>Account</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <Td className="p-6 text-center text-fgdim" colSpan={7}>
                      No transactions match the selected filters.
                    </Td>
                  </tr>
                )}
                {filtered.map((r) => {
                  const amt = Number(r.amount);
                  return (
                    <tr key={r.id} className="border-t border-line/60">
                      <Td>{r.id.slice(0, 8)}</Td>
                      <Td>
                        <Badge
                          tone={
                            DEPOSIT_KINDS.has(r.kind)
                              ? "good"
                              : WITHDRAWAL_KINDS.has(r.kind)
                              ? "bad"
                              : "warn"
                          }
                        >
                          {r.kind}
                        </Badge>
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
function Td({ children, className = "", colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return (
    <td className={"px-2 py-1 align-middle " + className} colSpan={colSpan}>
      {children}
    </td>
  );
}
