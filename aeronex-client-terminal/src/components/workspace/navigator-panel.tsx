"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";
import { ChevronDown, Gauge, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

export function NavigatorPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const { account, setAccount } = useShell();
  const [accountsOpen, setAccountsOpen] = React.useState(true);
  const { data: accountsData } = useApi<ApiAccount[]>("/api/accounts");
  const selectedAccount = (accountsData ?? []).find((item) => item.id === account) ?? (accountsData ?? [])[0] ?? null;

  const isDashboard = pathname === "/accounts/performance";
  const isTerminal = pathname === "/terminal";

  return (
    <section className="relative flex min-h-0 flex-col border-t border-line bg-ink-900">
      <div className="border-b border-line bg-ink-800 px-2.5 py-2 text-[12px] font-semibold text-fg">Navigator</div>
      <div className="tree flex-1 overflow-auto px-2 py-2.5 text-[13px]">
        
        {/* ── WORKSPACE SECTION ── */}
        <div className="mb-3">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-fgdim">Workspace</div>
          
          {/* Dashboard Item */}
          <button
            onClick={() => router.push("/accounts/performance")}
            className={`node w-full flex items-center gap-2 rounded px-2 py-1.5 text-left transition-colors ${
              isDashboard ? "bg-brand-500/10 text-brand-400" : "text-fg hover:bg-ink-700"
            }`}
          >
            <Gauge className="h-4 w-4 flex-shrink-0" />
            <span className="text-[13px] font-medium">Dashboard</span>
          </button>

          {/* Trading Terminal Item */}
          <button
            onClick={() => router.push("/terminal")}
            className={`node w-full flex items-center gap-2 rounded px-2 py-1.5 text-left transition-colors ${
              isTerminal ? "bg-brand-500/10 text-brand-400" : "text-fg hover:bg-ink-700"
            }`}
          >
            <TrendingUp className="h-4 w-4 flex-shrink-0" />
            <span className="text-[13px] font-medium">Trading Terminal</span>
          </button>
        </div>

        {/* ── ACCOUNTS SECTION ── */}
        <div>
          <button
            className="node w-full flex items-center justify-between rounded px-2 py-1.5 text-left transition-colors"
            onClick={() => setAccountsOpen((v) => !v)}
          >
            <div className="flex items-center gap-2">
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountsOpen ? "rotate-0" : "-rotate-90"}`} />
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-fgdim">Accounts</span>
            </div>
            <span className="text-[11px] font-semibold text-fgdim">{accountsData?.length ?? 0}</span>
          </button>

          {accountsOpen && (
            <div className="mt-1 space-y-1">
              {(accountsData ?? []).map((item) => {
                const isActive = item.id === selectedAccount?.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setAccount(item.id);
                    }}
                    className={`navigator-list-button w-full rounded px-2.5 py-1.5 text-left transition-colors text-[13px] ${
                      isActive
                        ? "bg-brand-500/10 ring-1 ring-brand-500/40 text-fg"
                        : "text-fg hover:bg-ink-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[13px] text-fg">{item.id}</div>
                        <div className="text-[11px] text-fgdim">{item.type} · {item.server}</div>
                      </div>
                      <Badge tone={item.status === "ACTIVE" ? "good" : item.status === "READ_ONLY" ? "warn" : "bad"} className="text-[10px] flex-shrink-0">
                        {item.status}
                      </Badge>
                    </div>
                  </button>
                );
              })}
              {(accountsData ?? []).length === 0 && (
                <div className="rounded border border-line bg-ink-800 px-2 py-1.5 text-[11px] text-fgdim">
                  No live accounts available
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
