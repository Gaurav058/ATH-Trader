"use client";
import * as React from "react";
import { Star, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";
import { apiPost, apiGet } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

const VOLUME_OPTIONS = [0.01, 0.05, 0.10, 0.25, 0.50, 1.00, 2.00, 5.00];
const QUOTE_POLL_MS = 3000;

function getStoredVolume(): number {
  try {
    const v = parseFloat(localStorage.getItem("aeronex.oneclick.volume") ?? "");
    return VOLUME_OPTIONS.includes(v) ? v : 0.10;
  } catch { return 0.10; }
}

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
  const { activeSymbol, setActiveSymbol, oneClickTrading, account } = useShell();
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
  const [oneClickVolume, setOneClickVolume] = React.useState<number>(getStoredVolume);
  const [pendingTrade, setPendingTrade] = React.useState<{ symbol: string; side: "BUY" | "SELL" } | null>(null);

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

  const executeTrade = async (symbol: string, side: "BUY" | "SELL") => {
    try {
      if (!accountId) { setToast("Select an account first"); return; }
      setPendingTrade({ symbol, side });
      await apiPost("/api/trades", { accountId, symbol, side, volume: oneClickVolume });
      window.dispatchEvent(new CustomEvent("trades-created"));
      setToast(`✓ ${side} ${symbol} · ${oneClickVolume} lots`);
    } catch (e) {
      setToast(`Trade failed: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setPendingTrade(null);
    }
  };

  const updateVolume = (v: number) => {
    setOneClickVolume(v);
    try { localStorage.setItem("aeronex.oneclick.volume", String(v)); } catch {}
  };

  return (
    <div className="flex h-full flex-col border-r border-line bg-ink-900">
      <div className="border-b border-line bg-ink-800 p-2">
        <div className="flex items-center gap-1 rounded border border-line bg-ink-700 px-2">
          <Search className="h-3 w-3 text-fgdim" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search symbol…"
            className="h-6 flex-1 bg-transparent text-xs focus:outline-none"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {displayGroups.map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={cn(
                "rounded border px-1.5 py-0.5 text-2xs",
                group === g
                  ? "border-brand-500/40 bg-brand-500/10 text-brand-400"
                  : "border-line bg-ink-700 text-fgdim hover:text-fg"
              )}
            >
              {g}
            </button>
          ))}
        </div>
        {oneClickTrading && (
          <div className="mt-2 flex items-center gap-1.5">
            <span className="text-2xs text-fgdim">Vol:</span>
            <select
              value={oneClickVolume}
              onChange={(e) => updateVolume(parseFloat(e.target.value))}
              className="h-5 rounded border border-line bg-ink-700 px-1 text-2xs text-fg focus:outline-none"
              aria-label="One-click trade volume"
            >
              {VOLUME_OPTIONS.map((v) => (
                <option key={v} value={v}>{v.toFixed(2)}</option>
              ))}
            </select>
            <span className="text-2xs text-fgdim">lots</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {!symbolsData && (
          <div className="p-4 text-center text-xs text-fgdim">Loading symbols…</div>
        )}
        {symbolsData && rows.length === 0 && (
          <div className="p-4 text-center text-xs text-fgdim">No symbols match filter.</div>
        )}
        {rows.length > 0 && (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-ink-700 text-2xs uppercase tracking-wider text-fgdim">
              <tr>
                <th className="px-2 py-1 text-left">Symbol</th>
                <th className="px-2 py-1 text-right">Bid</th>
                <th className="px-2 py-1 text-right">Ask</th>
                <th className="px-2 py-1 text-right">Chg%</th>
                {oneClickTrading && <th className="px-2 py-1 text-right">Trade</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const active = s.symbol === activeSymbol;
                const digits = s.digits;
                return (
                  <tr
                    key={s.symbol}
                    onClick={() => !oneClickTrading && setActiveSymbol(s.symbol)}
                    className={cn(
                      "mono-tab border-b border-line/40 transition-colors",
                      oneClickTrading ? "hover:bg-ink-700" : "cursor-pointer",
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
                          <div className="font-semibold">{s.symbol}</div>
                          <div className="text-2xs text-fgdim">{s.name}</div>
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
                    {oneClickTrading && (
                      <td className="px-2 py-1.5 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); executeTrade(s.symbol, "BUY"); }}
                            disabled={!!pendingTrade}
                            className={cn("rounded bg-good/20 px-1.5 py-0.5 text-2xs text-good hover:bg-good/30", pendingTrade?.symbol === s.symbol && pendingTrade?.side === "BUY" && "animate-pulse")}
                          >{pendingTrade?.symbol === s.symbol && pendingTrade?.side === "BUY" ? "…" : "BUY"}</button>
                          <button
                            onClick={(e) => { e.stopPropagation(); executeTrade(s.symbol, "SELL"); }}
                            disabled={!!pendingTrade}
                            className={cn("rounded bg-bad/20 px-1.5 py-0.5 text-2xs text-bad hover:bg-bad/30", pendingTrade?.symbol === s.symbol && pendingTrade?.side === "SELL" && "animate-pulse")}
                          >{pendingTrade?.symbol === s.symbol && pendingTrade?.side === "SELL" ? "…" : "SELL"}</button>
                        </div>
                      </td>
                    )}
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
