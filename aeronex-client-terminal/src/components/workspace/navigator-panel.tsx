"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, FolderTree } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount, Trade as ApiTrade } from "@/lib/api-types";

type ApiNotice = {
  id: string;
  severity: "INFO" | "WARN" | "CRIT";
  title: string;
};

const SHORTCUTS = [
  { id: "positions", label: "Open Positions", href: "/positions" },
  { id: "orders", label: "Pending Orders", href: "/orders" },
  { id: "history", label: "Trade History", href: "/history" },
  { id: "deposit", label: "Deposit Funds", href: "/funds/deposit" },
  { id: "withdraw", label: "Withdraw Funds", href: "/funds/withdraw" },
  { id: "transfer", label: "Transfer Funds", href: "/funds/transfer" },
  { id: "notices", label: "Account Notices", href: "/accounts/notices" },
  { id: "prefs", label: "Preferences", href: "/settings/preferences" },
] as const;

export function NavigatorPanel() {
  const router = useRouter();
  const { account, setAccount } = useShell();
  const [workspaceOpen, setWorkspaceOpen] = React.useState(true);
  const [accountsOpen, setAccountsOpen] = React.useState(true);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(true);
  const { data: accountsData } = useApi<ApiAccount[]>("/api/accounts");
  const selectedAccount = (accountsData ?? []).find((item) => item.id === account) ?? (accountsData ?? [])[0] ?? null;
  const accountQuery = selectedAccount ? `&accountId=${selectedAccount.id}` : "";
  const { data: positions } = useApi<ApiTrade[]>(selectedAccount ? `/api/trades?status=OPEN${accountQuery}` : null);
  const { data: orders } = useApi<ApiTrade[]>(selectedAccount ? `/api/trades?status=PENDING${accountQuery}` : null);
  const { data: notices } = useApi<ApiNotice[]>("/api/notices?limit=4");

  const shortcutCounts: Record<string, number | null> = {
    positions: positions?.length ?? null,
    orders: orders?.length ?? null,
    history: null,
    deposit: null,
    withdraw: null,
    transfer: null,
    notices: notices?.length ?? null,
    prefs: null,
  };

  const accountTone = selectedAccount?.status === "ACTIVE"
    ? "good"
    : selectedAccount?.status === "READ_ONLY"
    ? "warn"
    : "bad";

  const accountSummary = selectedAccount
    ? {
        balance: Number(selectedAccount.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        equity: Number(selectedAccount.equity).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        freeMargin: Number(selectedAccount.freeMargin).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        marginLevel: selectedAccount.marginLevel != null ? `${Number(selectedAccount.marginLevel).toFixed(2)}%` : "—",
      }
    : null;

  return (
    <section className="relative flex min-h-0 flex-col border-t border-line bg-ink-900">
      <div className="border-b border-line bg-ink-800 px-2.5 py-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-fgdim">Navigator</div>
      <div className="tree flex-1 overflow-auto px-2 py-2.5 text-[12px]">
        <button
          className="node w-full rounded text-left"
          onClick={() => setWorkspaceOpen((v) => !v)}
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${workspaceOpen ? "rotate-0" : "-rotate-90"}`} />
          <FolderTree className="h-3.5 w-3.5 text-brand-400" />
          <span className="font-semibold text-fg">Workspace</span>
        </button>

        {workspaceOpen && (
          <>
            <button
              className="node indent-1 w-full rounded text-left"
              onClick={() => setAccountsOpen((v) => !v)}
            >
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountsOpen ? "rotate-0" : "-rotate-90"}`} />
              <span className="font-medium text-fg">Accounts</span>
              <span className="ml-auto text-[11px] text-fgdim">{accountsData?.length ?? 0}</span>
            </button>

            {accountsOpen && (
              <div className="space-y-1">
                {(accountsData ?? []).map((item) => {
                  const isActive = item.id === selectedAccount?.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setAccount(item.id);
                        router.push(`/accounts/${item.id}`);
                      }}
                      className={[
                        "navigator-list-button indent-2 rounded px-2.5 py-2 text-left transition-colors",
                        isActive ? "ring-1 ring-brand-500/40" : "",
                      ].join(" ")}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-fg">{item.id}</div>
                          <div className="navigator-meta mt-0.5 text-[11px]">{item.type} · {item.server} · {item.leverage}</div>
                        </div>
                        <Badge tone={item.status === "ACTIVE" ? "good" : item.status === "READ_ONLY" ? "warn" : "bad"}>{item.status}</Badge>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3 text-[11px]">
                        <span className="mono-tab text-fg">Eq {Number(item.equity).toFixed(2)}</span>
                        <span className="mono-tab navigator-meta">Free {Number(item.freeMargin).toFixed(2)}</span>
                        <span className="mono-tab navigator-meta">ML {item.marginLevel != null ? `${Number(item.marginLevel).toFixed(0)}%` : "—"}</span>
                      </div>
                    </button>
                  );
                })}
                {(accountsData ?? []).length === 0 && (
                  <div className="indent-2 rounded border border-line bg-ink-800 px-2.5 py-2 text-[11px] text-fgdim">No live accounts available for this client.</div>
                )}
              </div>
            )}

            <button
              className="node indent-1 mt-1 w-full rounded text-left"
              onClick={() => setShortcutsOpen((v) => !v)}
            >
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${shortcutsOpen ? "rotate-0" : "-rotate-90"}`} />
              <span className="font-medium text-fg">Shortcuts</span>
            </button>

            {shortcutsOpen && (
              <div className="space-y-1">
                {SHORTCUTS.map((shortcut) => (
                  <button
                    key={shortcut.id}
                    onClick={() => router.push(shortcut.href)}
                    className="navigator-list-button indent-2 flex items-center justify-between rounded px-2.5 py-1.5 text-left transition-colors"
                  >
                    <span className="text-[12px] font-medium text-fg">{shortcut.label}</span>
                    {shortcutCounts[shortcut.id] != null ? <Badge tone="brand">{shortcutCounts[shortcut.id]}</Badge> : <span className="navigator-meta text-[11px]">Open</span>}
                  </button>
                ))}
              </div>
            )}

            {selectedAccount && accountSummary && (
              <div className="navigator-card mt-2 rounded px-2.5 py-2 text-[11px]">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-fgdim">Active Account</span>
                  <Badge tone={accountTone}>{selectedAccount.status}</Badge>
                </div>
                <div className="text-fg">
                  <div className="mono-tab text-[12px] font-semibold">{selectedAccount.id}</div>
                  <div className="navigator-meta text-[11px]">{selectedAccount.server} · {selectedAccount.currency} · {selectedAccount.leverage}</div>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-y-1 text-[11px]">
                  <span className="navigator-meta">Balance</span><span className="mono-tab text-right text-fg">{accountSummary.balance}</span>
                  <span className="navigator-meta">Equity</span><span className="mono-tab text-right text-fg">{accountSummary.equity}</span>
                  <span className="navigator-meta">Free Margin</span><span className="mono-tab text-right text-fg">{accountSummary.freeMargin}</span>
                  <span className="navigator-meta">Margin Level</span><span className="mono-tab text-right text-fg">{accountSummary.marginLevel}</span>
                </div>
              </div>
            )}

            {notices && notices.length > 0 && (
              <div className="navigator-card mt-2 rounded px-2.5 py-2 text-[11px]">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-fgdim">Latest Notices</div>
                <div className="space-y-1.5">
                  {notices.slice(0, 3).map((notice) => (
                    <button
                      key={notice.id}
                      onClick={() => router.push(`/accounts/notices/${notice.id}`)}
                      className="flex w-full items-start gap-2 rounded px-1.5 py-1 text-left hover:bg-ink-700"
                    >
                      <Badge tone={notice.severity === "CRIT" ? "bad" : notice.severity === "WARN" ? "warn" : "info"}>{notice.severity}</Badge>
                      <span className="line-clamp-2 text-fg">{notice.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
