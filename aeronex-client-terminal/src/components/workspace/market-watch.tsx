"use client";
import { useShell } from "@/components/shell/shell-context";
import { apiGet, apiPost } from "@/lib/api-client";
import type { Account as ApiAccount } from "@/lib/api-types";
import { useApi } from "@/lib/use-api";
import { Filter, MoreHorizontal, Search, Star } from "lucide-react";
import * as React from "react";

const VOLUME_OPTIONS = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0];
const QUOTE_POLL_MS = 3000;

function getStoredVolume(): number {
  try {
    const v = parseFloat(localStorage.getItem("aeronex.oneclick.volume") ?? "");
    return VOLUME_OPTIONS.includes(v) ? v : 0.1;
  } catch {
    return 0.1;
  }
}

type ApiSymbol = {
  id: string;
  code: string;
  description: string;
  group: string;
  status: string;
  digits?: number;
};
type QuoteRow = { symbol: string; bid: number; ask: number; t?: number };

type DisplayRow = {
  symbol: string;
  name: string;
  bid: number;
  ask: number;
  prevBid: number;
  changePct: number;
  group: string;
  favorite: boolean;
  digits: number;
};

const GROUP_LABELS: Record<string, string> = {
  FX: "FX",
  METALS: "Metals",
  INDICES: "Indices",
  CRYPTO: "Crypto",
  COMMODITIES: "Commodities",
  EQUITY: "Equity",
};

const fmtPx = (n: number, digits: number) => {
  if (n <= 0) return "—";
  return n.toFixed(digits);
};

export function MarketWatch() {
  const { activeSymbol, setActiveSymbol, oneClickTrading, account } =
    useShell();
  const [q, setQ] = React.useState("");
  const [group, setGroup] = React.useState<string>("All");
  const [toast, setToast] = React.useState<string | null>(null);
  const [favorites, setFavorites] = React.useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(
          typeof window !== "undefined"
            ? (window.localStorage.getItem("mw-favs") ?? "[]")
            : "[]",
        ),
      );
    } catch {
      return new Set();
    }
  });
  const [quotes, setQuotes] = React.useState<Record<string, QuoteRow>>({});
  const [prevQuotes, setPrevQuotes] = React.useState<Record<string, number>>(
    {},
  );
  const [accountId, setAccountId] = React.useState<string>("");
  const [oneClickVolume, setOneClickVolume] =
    React.useState<number>(getStoredVolume);
  const [pendingTrade, setPendingTrade] = React.useState<{
    symbol: string;
    side: "BUY" | "SELL";
  } | null>(null);

  const { data: symbolsData } = useApi<ApiSymbol[]>("/api/symbols");
  const { data: accountsData } = useApi<ApiAccount[]>("/api/accounts");
  const activeSymbols = (symbolsData ?? []).filter(
    (s) => s.status === "ACTIVE",
  );

  React.useEffect(() => {
    const accts = accountsData ?? [];
    if (accts.length === 0) {
      setAccountId("");
      return;
    }
    const match = accts.find((a) => a.id === account);
    setAccountId(match?.id ?? accts[0]?.id ?? "");
  }, [account, accountsData]);

  React.useEffect(() => {
    if (!activeSymbols.length) return;
    const codes = activeSymbols.map((s) => s.code).join(",");
    const poll = async () => {
      try {
        const rows = await apiGet<QuoteRow[]>(`/api/quotes?symbols=${codes}`);
        setPrevQuotes((prev) => {
          const next: Record<string, number> = { ...prev };
          rows.forEach((r) => {
            if (!next[r.symbol]) next[r.symbol] = r.bid;
          });
          return next;
        });
        setQuotes(() => {
          const m: Record<string, QuoteRow> = {};
          rows.forEach((r) => {
            m[r.symbol] = r;
          });
          return m;
        });
      } catch {}
    };
    poll();
    const t = setInterval(poll, QUOTE_POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsData]);

  const toggleFav = (sym: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) next.delete(sym);
      else next.add(sym);
      try {
        window.localStorage.setItem(
          "mw-favs",
          JSON.stringify(Array.from(next)),
        );
      } catch {}
      return next;
    });
  };

  const displayGroups = [
    "All",
    "Favorites",
    "FX",
    "Crypto",
    "Indices",
    "Commodities",
    "Metals",
    "AI",
  ];

  const rows: DisplayRow[] = activeSymbols
    .filter((s) => {
      const label = GROUP_LABELS[s.group] ?? s.group;
      if (group === "Favorites" && !favorites.has(s.code)) return false;
      if (
        group !== "All" &&
        group !== "Favorites" &&
        group !== "AI" &&
        label !== group
      )
        return false;
      if (!q) return true;
      return (s.code + s.description).toLowerCase().includes(q.toLowerCase());
    })
    .map((s) => {
      const q_ = quotes[s.code];
      const prev = prevQuotes[s.code] ?? 0;
      const bid = q_?.bid ?? 0;
      const ask = q_?.ask ?? 0;
      const chg = prev > 0 ? ((bid - prev) / prev) * 100 : 0;
      return {
        symbol: s.code,
        name: s.description,
        bid,
        ask,
        prevBid: prev,
        changePct: chg,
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
      if (!accountId) {
        setToast("Select an account first");
        return;
      }
      setPendingTrade({ symbol, side });
      const q = quotes[symbol];
      const openPrice = side === "BUY" ? q?.ask : q?.bid;
      const body: Record<string, unknown> = {
        accountId,
        symbol,
        side,
        volume: oneClickVolume,
      };
      if (openPrice && openPrice > 0) body.openPrice = openPrice;
      await apiPost("/api/trades", body);
      window.dispatchEvent(new CustomEvent("trades-created"));
      setToast(`${side} ${symbol} · ${oneClickVolume} lots`);
    } catch (e) {
      setToast(`Trade failed: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setPendingTrade(null);
    }
  };

  const updateVolume = (v: number) => {
    setOneClickVolume(v);
    try {
      localStorage.setItem("aeronex.oneclick.volume", String(v));
    } catch {}
  };

  return (
    <div className="panel" style={{ minHeight: 0, height: "100%" }}>
      {/* Panel header */}
      <div className="p-head">
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 11h10M3 9V5.5M6 9V3M9 9V6M12 9V4" />
        </svg>
        <span className="t">Market Watch</span>
        <span
          style={{
            fontFamily: "var(--mono)",
            fontSize: 10,
            color: "var(--fg-3)",
            marginLeft: 6,
          }}
        >
          {rows.length}
        </span>
        <span className="sp" />
        <button
          style={{
            color: "var(--fg-3)",
            display: "grid",
            placeItems: "center",
          }}
          title="Filter"
        >
          <Filter size={12} />
        </button>
        <button
          style={{
            color: "var(--fg-3)",
            display: "grid",
            placeItems: "center",
          }}
          title="More"
        >
          <MoreHorizontal size={12} />
        </button>
      </div>

      {/* Search */}
      <div
        style={{
          display: "flex",
          gap: 6,
          padding: "6px 8px",
          borderBottom: "1px solid var(--line)",
          flexShrink: 0,
        }}
      >
        <div style={{ position: "relative", flex: 1 }}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search symbol…"
            className="w-full rounded-[4px] text-[11px] font-medium"
            style={{
              height: 24,
              padding: "0 10px 0 28px",
              background: "var(--bg-2)",
              border: "1px solid var(--line)",
              color: "var(--fg-0)",
              outline: "none",
            }}
          />
          <span
            style={{
              position: "absolute",
              left: 10,
              top: 7,
              color: "var(--fg-3)",
            }}
          >
            <Search size={12} />
          </span>
        </div>
      </div>

      {/* Category tabs */}
      <div
        style={{
          display: "flex",
          gap: 3,
          padding: "5px 8px",
          borderBottom: "1px solid var(--line)",
          flexWrap: "wrap",
          flexShrink: 0,
        }}
      >
        {displayGroups.map((g) => (
          <button
            key={g}
            onClick={() => setGroup(g)}
            style={{
              height: 18,
              padding: "0 6px",
              borderRadius: 3,
              fontSize: 9.5,
              letterSpacing: "0.03em",
              background: group === g ? "var(--accent-dim)" : "var(--bg-2)",
              color: group === g ? "var(--accent)" : "var(--fg-3)",
              border:
                group === g
                  ? "1px solid oklch(0.72 0.17 45 / .35)"
                  : "1px solid var(--line)",
              display: "inline-grid",
              placeItems: "center",
              cursor: "default",
            }}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Volume control (one-click mode) */}
      {oneClickTrading && (
        <div
          style={{
            padding: "4px 8px",
            borderBottom: "1px solid var(--line)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 10, color: "var(--fg-3)" }}>Vol:</span>
          <select
            value={oneClickVolume}
            onChange={(e) => updateVolume(parseFloat(e.target.value))}
            style={{
              height: 20,
              borderRadius: 3,
              padding: "0 4px",
              fontSize: 10,
              background: "var(--bg-2)",
              border: "1px solid var(--line)",
              color: "var(--fg-0)",
              outline: "none",
            }}
            aria-label="One-click trade volume"
          >
            {VOLUME_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v.toFixed(2)}
              </option>
            ))}
          </select>
          <span style={{ fontSize: 10, color: "var(--fg-3)" }}>lots</span>
        </div>
      )}

      {/* Table */}
      <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {!symbolsData && (
          <div
            style={{
              padding: 16,
              textAlign: "center",
              fontSize: 11,
              color: "var(--fg-3)",
            }}
          >
            Loading symbols…
          </div>
        )}
        {symbolsData && rows.length === 0 && (
          <div
            style={{
              padding: 16,
              textAlign: "center",
              fontSize: 11,
              color: "var(--fg-3)",
            }}
          >
            No symbols match filter.
          </div>
        )}
        {rows.length > 0 && (
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Symbol</th>
                <th>Bid</th>
                <th>Ask</th>
                <th>%</th>
                {oneClickTrading && <th>Trade</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const isActive = s.symbol === activeSymbol;
                const up = s.changePct >= 0;
                return (
                  <tr
                    key={s.symbol}
                    onClick={() =>
                      !oneClickTrading && setActiveSymbol(s.symbol)
                    }
                    className={isActive ? "active" : ""}
                    style={{ cursor: oneClickTrading ? "default" : "pointer" }}
                  >
                    <td style={{ textAlign: "left" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          minWidth: 0,
                        }}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFav(s.symbol);
                          }}
                          style={{
                            color: s.favorite ? "var(--accent)" : "var(--fg-3)",
                            fontSize: 10,
                            flexShrink: 0,
                          }}
                          title={
                            s.favorite
                              ? "Remove from favourites"
                              : "Add to favourites"
                          }
                        >
                          <Star
                            size={10}
                            fill={s.favorite ? "currentColor" : "none"}
                          />
                        </button>
                        <div style={{ minWidth: 0, overflow: "hidden" }}>
                          <div
                            style={{
                              fontFamily: "var(--ui)",
                              fontWeight: 600,
                              fontSize: 10.5,
                              color: "var(--fg-0)",
                              lineHeight: 1.15,
                            }}
                          >
                            {s.symbol}
                          </div>
                          <div
                            style={{
                              fontFamily: "var(--ui)",
                              fontSize: 9,
                              color: "var(--fg-3)",
                              lineHeight: 1.15,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {s.name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: up ? "var(--buy)" : "var(--sell)" }}>
                      {fmtPx(s.bid, s.digits)}
                    </td>
                    <td style={{ color: up ? "var(--buy)" : "var(--sell)" }}>
                      {fmtPx(s.ask, s.digits)}
                    </td>
                    <td style={{ color: up ? "var(--buy)" : "var(--sell)" }}>
                      {s.bid > 0
                        ? `${up ? "+" : ""}${s.changePct.toFixed(2)}%`
                        : "—"}
                    </td>
                    {oneClickTrading && (
                      <td>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 4,
                          }}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              executeTrade(s.symbol, "BUY");
                            }}
                            disabled={!!pendingTrade}
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: 10,
                              fontWeight: 600,
                              background: "var(--buy-dim)",
                              color: "var(--buy)",
                            }}
                          >
                            {pendingTrade?.symbol === s.symbol &&
                            pendingTrade?.side === "BUY"
                              ? "…"
                              : "BUY"}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              executeTrade(s.symbol, "SELL");
                            }}
                            disabled={!!pendingTrade}
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: 10,
                              fontWeight: 600,
                              background: "var(--sell-dim)",
                              color: "var(--sell)",
                            }}
                          >
                            {pendingTrade?.symbol === s.symbol &&
                            pendingTrade?.side === "SELL"
                              ? "…"
                              : "SELL"}
                          </button>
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

      {/* Toast */}
      {toast && (
        <div
          style={{
            borderTop: "1px solid var(--line)",
            background: "var(--bg-2)",
            padding: "4px 8px",
            fontSize: 10,
            color: "var(--fg-2)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
