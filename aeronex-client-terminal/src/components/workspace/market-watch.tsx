"use client";
import * as React from "react";
import { Star, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { symbols } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";
import { apiPost } from "@/lib/api-client";

const DEFAULT_VOLUME = 0.10;

export function MarketWatch() {
  const { activeSymbol, setActiveSymbol, oneClickTrading } = useShell();
  const [q, setQ] = React.useState("");
  const [group, setGroup] = React.useState<string>("All");
  const [toast, setToast] = React.useState<string | null>(null);
  const groups = ["All", "Fav", "FX", "Metals", "Indices", "Crypto", "Commodities"];
  const filtered = symbols.filter((s) => {
    if (group === "Fav" && !s.favorite) return false;
    if (group !== "All" && group !== "Fav" && s.group !== group) return false;
    if (!q) return true;
    return (s.symbol + s.name).toLowerCase().includes(q.toLowerCase());
  });

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const executeTrade = async (symbol: string, side: "BUY" | "SELL") => {
    try {
      await apiPost("/api/trades", {
        symbol,
        side,
        volume: DEFAULT_VOLUME,
        orderType: "MARKET",
      });
      setToast(`${side} ${symbol} for ${DEFAULT_VOLUME} lots`);
    } catch (e) {
      setToast(`Trade failed: ${e instanceof Error ? e.message : "Unknown error"}`);
    }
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
          {groups.map((g) => (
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
      </div>

      <div className="flex-1 overflow-y-auto">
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
            {filtered.map((s) => {
              const active = s.symbol === activeSymbol;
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
                      {s.favorite && <Star className="h-3 w-3 text-warn" fill="#f5a524" />}
                      <div>
                        <div className="font-semibold">{s.symbol}</div>
                        <div className="text-2xs text-fgdim">{s.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-right text-bad">{s.bid}</td>
                  <td className="px-2 py-1.5 text-right text-good">{s.ask}</td>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      s.changePct >= 0 ? "text-good" : "text-bad"
                    )}
                  >
                    {s.changePct >= 0 ? "+" : ""}
                    {s.changePct.toFixed(2)}%
                  </td>
                  {oneClickTrading && (
                    <td className="px-2 py-1.5 text-right">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); executeTrade(s.symbol, "BUY"); }}
                          className="rounded bg-good/20 px-1.5 py-0.5 text-2xs text-good hover:bg-good/30"
                        >
                          BUY
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); executeTrade(s.symbol, "SELL"); }}
                          className="rounded bg-bad/20 px-1.5 py-0.5 text-2xs text-bad hover:bg-bad/30"
                        >
                          SELL
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {toast && (
        <div className="border-t border-line bg-ink-800 px-2 py-1.5 text-2xs text-fgdim">
          {toast}
        </div>
      )}
    </div>
  );
}
