"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accounts as mockAccounts, trades as mockTrades } from "@/lib/mock-data";
import { useApi } from "@/lib/use-api";
import { toAccount, toTrade } from "@/lib/adapters";
import type { Account as ApiAccount, Trade as ApiTrade } from "@/lib/api-types";
import type { Account, Trade } from "@/types";
import * as React from "react";
import { Download } from "lucide-react";

type ReportType = "account-wise" | "symbol-wise" | "manager-wise";

interface AccountReport {
  account: string;
  client: string;
  group: string;
  tradeCount: number;
  volume: number;
  pnl: number;
  winRate: number;
  avgHoldTime: string;
}

interface SymbolReport {
  symbol: string;
  tradeCount: number;
  volume: number;
  pnl: number;
  winRate: number;
  avgHoldTime: string;
  lastTrade: string;
}

interface ManagerReport {
  manager: string;
  clientCount: number;
  aum: number;
  pnl: number;
  tradeCount: number;
  avgAcctEquity: number;
}

// Mock manager data - maps accounts to managers
const managerMapping: Record<string, string> = {
  "100234": "Desk A",
  "100891": "Desk B",
  "102938": "Desk A",
  "103455": "Desk C",
  "104102": "Desk B",
  "104588": "Desk A",
};

export default function ReportsPage() {
  const [reportType, setReportType] = React.useState<ReportType>("account-wise");
  const [fromDate, setFromDate] = React.useState("2024-04-01");
  const [toDate, setToDate] = React.useState("2024-04-18");
  const [toast, setToast] = React.useState<string | null>(null);

  const { data: accountsData } = useApi<(ApiAccount & { client?: { code: string; name: string } | null })[]>(
    `/api/accounts`
  );
  const { data: tradesData } = useApi<(ApiTrade & { account?: { client?: { name: string } | null } | null })[]>(
    `/api/trades`
  );

  const accounts: Account[] = accountsData ? accountsData.map(toAccount) : mockAccounts;
  const trades: Trade[] = tradesData ? tradesData.map(toTrade) : mockTrades;

  React.useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 2500);
      return () => clearTimeout(t);
    }
  }, [toast]);

  // Generate Account-Wise Report
  const accountWiseReport: AccountReport[] = React.useMemo(() => {
    const grouped: Record<string, AccountReport> = {};
    trades.forEach((t) => {
      const account = accounts.find((a) => a.id === t.account);
      if (!account) return;

      const key = t.account;
      if (!grouped[key]) {
        grouped[key] = {
          account: t.account,
          client: account.client,
          group: account.group,
          tradeCount: 0,
          volume: 0,
          pnl: 0,
          winRate: 0,
          avgHoldTime: "0h",
        };
      }
      grouped[key].tradeCount += 1;
      grouped[key].volume += t.volume;
      grouped[key].pnl += t.pnl;
    });

    // Calculate win rates
    Object.keys(grouped).forEach((key) => {
      const accountTrades = trades.filter((t) => t.account === key);
      const winCount = accountTrades.filter((t) => t.pnl >= 0).length;
      grouped[key].winRate = accountTrades.length > 0 ? Math.round((winCount / accountTrades.length) * 100) : 0;
      grouped[key].avgHoldTime = "2.5h"; // Mock value
    });

    return Object.values(grouped).sort((a, b) => b.pnl - a.pnl);
  }, [trades, accounts]);

  // Generate Symbol-Wise Report
  const symbolWiseReport: SymbolReport[] = React.useMemo(() => {
    const grouped: Record<string, SymbolReport> = {};
    trades.forEach((t) => {
      const key = t.symbol;
      if (!grouped[key]) {
        grouped[key] = {
          symbol: t.symbol,
          tradeCount: 0,
          volume: 0,
          pnl: 0,
          winRate: 0,
          avgHoldTime: "0h",
          lastTrade: t.openTime,
        };
      }
      grouped[key].tradeCount += 1;
      grouped[key].volume += t.volume;
      grouped[key].pnl += t.pnl;
      grouped[key].lastTrade = t.openTime;
    });

    Object.keys(grouped).forEach((key) => {
      const symbolTrades = trades.filter((t) => t.symbol === key);
      const winCount = symbolTrades.filter((t) => t.pnl >= 0).length;
      grouped[key].winRate = symbolTrades.length > 0 ? Math.round((winCount / symbolTrades.length) * 100) : 0;
      grouped[key].avgHoldTime = "2.2h"; // Mock value
    });

    return Object.values(grouped).sort((a, b) => b.pnl - a.pnl);
  }, [trades]);

  // Generate Manager-Wise Report
  const managerWiseReport: ManagerReport[] = React.useMemo(() => {
    const grouped: Record<string, ManagerReport> = {};

    accounts.forEach((account) => {
      const manager = managerMapping[account.id] || "Unassigned";
      if (!grouped[manager]) {
        grouped[manager] = {
          manager,
          clientCount: 0,
          aum: 0,
          pnl: 0,
          tradeCount: 0,
          avgAcctEquity: 0,
        };
      }
      grouped[manager].aum += account.equity;
      grouped[manager].clientCount = 1; // Simplified
    });

    trades.forEach((t) => {
      const account = accounts.find((a) => a.id === t.account);
      if (!account) return;
      const manager = managerMapping[account.id] || "Unassigned";
      if (grouped[manager]) {
        grouped[manager].pnl += t.pnl;
        grouped[manager].tradeCount += 1;
      }
    });

    Object.keys(grouped).forEach((key) => {
      const managerAccounts = accounts.filter((a) => managerMapping[a.id] === key);
      grouped[key].clientCount = managerAccounts.length;
      if (managerAccounts.length > 0) {
        grouped[key].avgAcctEquity = Math.round(grouped[key].aum / managerAccounts.length);
      }
    });

    return Object.values(grouped).sort((a, b) => b.aum - a.aum);
  }, [accounts, trades]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getReportData = (): { data: any[]; totals: Record<string, number> } => {
    switch (reportType) {
      case "account-wise":
        return {
          data: accountWiseReport,
          totals: {
            accounts: accountWiseReport.length,
            totalVolume: accountWiseReport.reduce((sum, r) => sum + r.volume, 0),
            totalPnl: accountWiseReport.reduce((sum, r) => sum + r.pnl, 0),
            avgWinRate: Math.round(
              accountWiseReport.reduce((sum, r) => sum + r.winRate, 0) / (accountWiseReport.length || 1)
            ),
          },
        };
      case "symbol-wise":
        return {
          data: symbolWiseReport,
          totals: {
            symbols: symbolWiseReport.length,
            totalVolume: symbolWiseReport.reduce((sum, r) => sum + r.volume, 0),
            totalPnl: symbolWiseReport.reduce((sum, r) => sum + r.pnl, 0),
            avgWinRate: Math.round(
              symbolWiseReport.reduce((sum, r) => sum + r.winRate, 0) / (symbolWiseReport.length || 1)
            ),
          },
        };
      case "manager-wise":
        return {
          data: managerWiseReport,
          totals: {
            managers: managerWiseReport.length,
            totalAum: managerWiseReport.reduce((sum, r) => sum + r.aum, 0),
            totalPnl: managerWiseReport.reduce((sum, r) => sum + r.pnl, 0),
            totalTrades: managerWiseReport.reduce((sum, r) => sum + r.tradeCount, 0),
          },
        };
      default:
        return { data: [], totals: {} };
    }
  };

  const reportData = getReportData();

  const exportCSV = () => {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportType === "account-wise") {
      const data = reportData.data as AccountReport[];
      headers = ["Account", "Client", "Group", "Trade Count", "Volume", "P&L", "Win Rate %", "Avg Hold Time"];
      rows = data.map((r) => [r.account, r.client, r.group, r.tradeCount, r.volume.toFixed(2), r.pnl.toFixed(2), r.winRate, r.avgHoldTime]);
    } else if (reportType === "symbol-wise") {
      const data = reportData.data as SymbolReport[];
      headers = ["Symbol", "Trade Count", "Volume", "P&L", "Win Rate %", "Avg Hold Time", "Last Trade"];
      rows = data.map((r) => [r.symbol, r.tradeCount, r.volume.toFixed(2), r.pnl.toFixed(2), r.winRate, r.avgHoldTime, r.lastTrade]);
    } else {
      const data = reportData.data as ManagerReport[];
      headers = ["Manager", "Client Count", "AUM", "P&L", "Trade Count", "Avg Acct Equity"];
      rows = data.map((r) => [r.manager, r.clientCount, r.aum.toFixed(2), r.pnl.toFixed(2), r.tradeCount, r.avgAcctEquity]);
    }

    const csvContent = [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    setToast("Report exported successfully");
  };

  const getColumnsForReportType = () => {
    if (reportType === "account-wise") {
      return [
        { key: "account", header: "Account", render: (r: AccountReport) => <span className="font-mono">{r.account}</span> },
        { key: "client", header: "Client" },
        { key: "group", header: "Group" },
        { key: "tradeCount", header: "Trades", align: "right" as const },
        { key: "volume", header: "Volume", align: "right" as const, render: (r: AccountReport) => r.volume.toFixed(2) },
        { key: "pnl", header: "P&L", align: "right" as const, render: (r: AccountReport) => (
          <span className={r.pnl >= 0 ? "text-good" : "text-bad"}>
            {r.pnl >= 0 ? "+" : ""}{r.pnl.toFixed(2)}
          </span>
        )},
        { key: "winRate", header: "Win %", align: "right" as const, render: (r: AccountReport) => `${r.winRate}%` },
        { key: "avgHoldTime", header: "Avg Hold", align: "right" as const },
      ];
    } else if (reportType === "symbol-wise") {
      return [
        { key: "symbol", header: "Symbol", render: (r: SymbolReport) => <span className="font-mono text-brand-400">{r.symbol}</span> },
        { key: "tradeCount", header: "Trades", align: "right" as const },
        { key: "volume", header: "Volume", align: "right" as const, render: (r: SymbolReport) => r.volume.toFixed(2) },
        { key: "pnl", header: "P&L", align: "right" as const, render: (r: SymbolReport) => (
          <span className={r.pnl >= 0 ? "text-good" : "text-bad"}>
            {r.pnl >= 0 ? "+" : ""}{r.pnl.toFixed(2)}
          </span>
        )},
        { key: "winRate", header: "Win %", align: "right" as const, render: (r: SymbolReport) => `${r.winRate}%` },
        { key: "avgHoldTime", header: "Avg Hold", align: "right" as const },
        { key: "lastTrade", header: "Last Trade", align: "right" as const },
      ];
    } else {
      return [
        { key: "manager", header: "Manager / Desk" },
        { key: "clientCount", header: "Clients", align: "right" as const },
        { key: "aum", header: "AUM", align: "right" as const, render: (r: ManagerReport) => `$${r.aum.toLocaleString()}` },
        { key: "pnl", header: "P&L", align: "right" as const, render: (r: ManagerReport) => (
          <span className={r.pnl >= 0 ? "text-good" : "text-bad"}>
            {r.pnl >= 0 ? "+" : ""}{r.pnl.toFixed(2)}
          </span>
        )},
        { key: "tradeCount", header: "Trades", align: "right" as const },
        { key: "avgAcctEquity", header: "Avg Acct Equity", align: "right" as const, render: (r: ManagerReport) => `$${r.avgAcctEquity.toLocaleString()}` },
      ];
    }
  };

  return (
    <div className="space-y-3">
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">
          {toast}
        </div>
      )}
      <PageHeader
        crumbs={["Reports", "Advanced Reports"]}
        title="Advanced Reports Hub"
        actions={
          <>
            <Button variant="outline" onClick={exportCSV}>
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
          </>
        }
      />

      {/* Report Type Selector */}
      <Card>
        <CardHeader title="Report Type" />
        <CardBody className="p-3">
          <div className="flex gap-3">
            {([
              { id: "account-wise", label: "Account-wise Report" },
              { id: "symbol-wise", label: "Symbol-wise Report" },
              { id: "manager-wise", label: "Manager-wise Report" },
            ] as const).map((rt) => (
              <Button
                key={rt.id}
                variant={reportType === rt.id ? "brand" : "outline"}
                onClick={() => setReportType(rt.id)}
              >
                {rt.label}
              </Button>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Date Range Filter */}
      <Card>
        <CardHeader title="Filters" />
        <CardBody className="p-3">
          <div className="flex gap-3 items-center">
            <div className="flex flex-col gap-1">
              <label className="text-2xs font-semibold text-fgdim">From</label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFromDate(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-2xs font-semibold text-fgdim">To</label>
              <Input
                type="date"
                value={toDate}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setToDate(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="text-xs text-fgdim">
              {fromDate} to {toDate}
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Summary Row */}
      <div className="grid grid-cols-4 gap-3">
        {reportType === "account-wise" && (
          <>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Accounts</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.accounts}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total Volume</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.totalVolume.toFixed(2)}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total P&L</div>
                <div className={`text-2xl font-bold ${reportData.totals.totalPnl >= 0 ? "text-good" : "text-bad"}`}>
                  {reportData.totals.totalPnl >= 0 ? "+" : ""}{reportData.totals.totalPnl.toFixed(2)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Avg Win Rate</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.avgWinRate}%</div>
              </CardBody>
            </Card>
          </>
        )}
        {reportType === "symbol-wise" && (
          <>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Symbols</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.symbols}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total Volume</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.totalVolume.toFixed(2)}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total P&L</div>
                <div className={`text-2xl font-bold ${reportData.totals.totalPnl >= 0 ? "text-good" : "text-bad"}`}>
                  {reportData.totals.totalPnl >= 0 ? "+" : ""}{reportData.totals.totalPnl.toFixed(2)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Avg Win Rate</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.avgWinRate}%</div>
              </CardBody>
            </Card>
          </>
        )}
        {reportType === "manager-wise" && (
          <>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Managers</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.managers}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total AUM</div>
                <div className="text-2xl font-bold text-fg">${reportData.totals.totalAum.toLocaleString()}</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total P&L</div>
                <div className={`text-2xl font-bold ${reportData.totals.totalPnl >= 0 ? "text-good" : "text-bad"}`}>
                  {reportData.totals.totalPnl >= 0 ? "+" : ""}{reportData.totals.totalPnl.toFixed(2)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-2xs font-semibold uppercase text-fgdim mb-1">Total Trades</div>
                <div className="text-2xl font-bold text-fg">{reportData.totals.totalTrades}</div>
              </CardBody>
            </Card>
          </>
        )}
      </div>

      {/* Data Table */}
      <Card>
        <CardHeader
          title={
            reportType === "account-wise"
              ? "Account-wise Report"
              : reportType === "symbol-wise"
              ? "Symbol-wise Report"
              : "Manager-wise Report"
          }
          right={<span className="text-2xs text-fgdim">{reportData.data.length} rows</span>}
        />
        <CardBody className="p-0">
          <DataGrid
            rows={reportData.data}
            columns={getColumnsForReportType() as Column<typeof reportData.data[number]>[]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
