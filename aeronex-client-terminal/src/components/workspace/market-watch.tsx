"use client";
import * as React from "react";
import { Star, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";
import { apiGet } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

const QUOTE_POLL_MS = 3000;

type ApiSymbol = { id: string; code: string; description: string; group: string; status: string; digits?: number };
type QuoteRow  = { symbol: string; bid: number; ask: number; t?: number };

type DisplayRow = {
  symbol: string; name: string; bid: number; ask: number;
  prevBid: number; changePct: number; group: string; favorite: boolean; digits: number;
};

const GROUP_LABELS: Record<string, string> = {
  FX: "FX", METALS: "Metals", INDICES: "Indices", CRYPTO: "Crypto",
  COMMODITIES: "Commodities", EQUITY: "Equity",
};

export function MarketWatch() {
  const { activeSymbol, setActiveSymbol, account } = useShell();
  const [q, setQ] = React.useState("");
  const [group, setGroup] = React.useState<string>("All");
  const [toast, setToast] = React.useState<string | null>(null);
  const [favorites, setFavorites] = React.useState<Set<string>>(() => {
    try { return new Set(JSON.parse(typeof window !== "undefined" ? (window.localStorage.getItem("mw-favs") ?? "[]") : "[]")); }
    catch { return new Set(); }
  });
  const [quotes, setQuotes] = React.useState<Record<string, QuoteRow>>({});
  const [prevQuotes, setPrevQuotes] = React.useState<Record<string, number>>({});
  const [accountId, setAccountId] = React.useState<string>("");

  const { data: symbolsData } = useApi<ApiSymbol[]>("/api/symbols");
  const { data: accountsData } = useApi<ApiAccount[]>("/api/accounts");
  const activeSymbols = (symbolsData ?? []).filter((s) => s.status === "ACTIVE");
  const apiGroups = Array.from(new Set(activeSymbols.map((s) => s.group)));

  React.useEffect(() => {
    const accts = accountsData ?? [];
    if (accts.length === 0) {
      setAccountId("");
      return;
    }
    const match = accts.find((a) => a.id === account || a.id.includes(account));
    setAccountId(match?.id ?? accts[0]?.id ?? "");
  }, [account, accountsData]);

  // Poll quotes every 3s
  React.useEffect(() => {
    if (!activeSymbols.length) return;
    const codes = activeSymbols.map((s) => s.code).join(",");
    const poll = async () => {
      try {
        const rows = await apiGet<QuoteRow[]>(`/api/quotes?symbols=${codes}`);
        setPrevQuotes((prev) => {
          const next: Record<string, number> = { ...prev };
          rows.forEach((r) => { if (!next[r.symbol]) next[r.symbol] = r.bid; });
          return next;
        });
        setQuotes(() => {
          const m: Record<string, QuoteRow> = {};
          rows.forEach((r) => { m[r.symbol] = r; });
          return m;
        });
      } catch { /* offline — keep stale */ }
    };
    poll();
    const t = setInterval(poll, QUOTE_POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsData]);

  const toggleFav = (sym: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) next.delete(sym); else next.add(sym);
      try { window.localStorage.setItem("mw-favs", JSON.stringify(Array.from(next))); } catch {}
      return next;
    });
  };

  const displayGroups = ["All", "Fav", ...apiGroups.map((g) => GROUP_LABELS[g] ?? g)];

  const rows: DisplayRow[] = activeSymbols
    .filter((s) => {
      const label = GROUP_LABELS[s.group] ?? s.group;
      if (group === "Fav" && !favorites.has(s.code)) return false;
      if (group !== "All" && group !== "Fav" && label !== group) return false;
      if (!q) return true;
      return (s.code + s.description).toLowerCase().includes(q.toLowerCase());
    })
    .map((s) => {
      const q_ = quotes[s.code];
      const prev = prevQuotes[s.code] ?? 0;
      const bid  = q_?.bid ?? 0;
      const ask  = q_?.ask ?? 0;
      const chg  = prev > 0 ? ((bid - prev) / prev) * 100 : 0;
      return {
        symbol: s.code, name: s.description,
        bid, ask, prevBid: prev, changePct: chg,
        group: GROUP_LABELS[s.group] ?? s.group,
        favorite: favorites.has(s.code),
        digits: s.digits ?? 5,
      };
    });

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="flex h-full flex-col border-r border-line bg-ink-900">
      <div className="border-b border-line bg-ink-800 p-2">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-fgdim">
          <span>Watch List</span>
          {accountId ? <span className="mono-tab text-[11px] normal-case tracking-normal text-fgdim">Acct {accountId.slice(0, 8)}</span> : null}
        </div>
        <div className="flex items-center gap-1 rounded border border-line bg-ink-700 px-2">
          <Search className="h-3 w-3 text-fgdim" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search symbol…"
            className="h-6 flex-1 bg-transparent text-[12px] focus:outline-none"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {displayGroups.map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={cn(
                "rounded border px-1.5 py-0.5 text-[11px]",
                group === g
                  ? "border-brand-500/40 bg-brand-500/10 text-brand-400"
                  : "border-line bg-ink-700 text-fgdim hover:text-fg"
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {!symbolsData && (
          <div className="p-4 text-center text-xs text-fgdim">Loading symbols…</div>
        )}
        {symbolsData && rows.length === 0 && (
          <div className="p-4 text-center text-xs text-fgdim">No symbols match filter.</div>
        )}
        {rows.length > 0 && (
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-ink-700 text-[11px] uppercase tracking-wider text-fgdim">
              <tr>
                <th className="px-2 py-1 text-left">Symbol</th>
                <th className="px-2 py-1 text-right">Bid</th>
                <th className="px-2 py-1 text-right">Ask</th>
                <th className="px-2 py-1 text-right">Chg%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const active = s.symbol === activeSymbol;
                const digits = s.digits;
                return (
                  <tr
                    key={s.symbol}
                    onClick={() => setActiveSymbol(s.symbol)}
                    className={cn(
                      "mono-tab border-b border-line/40 transition-colors",
                      "cursor-pointer hover:bg-ink-700",
                      active ? "bg-brand-500/10" : ""
                    )}
                  >
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleFav(s.symbol); }}
                          className="flex-shrink-0"
                          title={s.favorite ? "Remove from favourites" : "Add to favourites"}
                        >
                          <Star className={cn("h-3 w-3", s.favorite ? "text-warn" : "text-fgdim/40")}
                            fill={s.favorite ? "#f5a524" : "transparent"} />
                        </button>
                        <div>
                          <div className="text-[12.5px] font-semibold">{s.symbol}</div>
                          <div className="text-[11px] text-fgdim">{s.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-right text-bad">
                      {s.bid > 0 ? s.bid.toFixed(digits) : "—"}
                    </td>
                    <td className="px-2 py-1.5 text-right text-good">
                      {s.ask > 0 ? s.ask.toFixed(digits) : "—"}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right", s.changePct >= 0 ? "text-good" : "text-bad")}>
                      {s.bid > 0 ? `${s.changePct >= 0 ? "+" : ""}${s.changePct.toFixed(2)}%` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {toast && (
        <div className="border-t border-line bg-ink-800 px-2 py-1.5 text-2xs text-fgdim">
          {toast}
        </div>
      )}
    </div>
  );
}
