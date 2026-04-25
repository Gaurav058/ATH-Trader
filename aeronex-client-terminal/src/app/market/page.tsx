"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { apiGet, apiPost, api, ApiError } from "@/lib/api-client";
import { useSSE } from "@/lib/use-sse";
import { Star, StarOff, Plus, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/cn";

type Quote = {
  symbol: string;
  bid: number; ask: number; last: number;
  dailyHigh: number; dailyLow: number;
  changePct: number; volume24h: number | null;
  updatedAt: string;
};

type Watchlist = { id: string; name: string; symbols: string[] };

const FALLBACK_QUOTES_SRC: Quote[] = [
  ["EURUSD", 1.0874, 1.0875, 1.0875, 1.0912, 1.0840,  0.15],
  ["GBPUSD", 1.2512, 1.2513, 1.2513, 1.2560, 1.2480, -0.12],
  ["USDJPY", 152.34, 152.36, 152.35, 152.80, 151.90,  0.22],
  ["XAUUSD", 2344.2, 2344.7, 2344.5, 2360.1, 2330.8,  0.42],
  ["XAGUSD", 27.82,  27.85,  27.84,  28.10,  27.60, -0.08],
  ["US500",  5234.1, 5234.6, 5234.3, 5252.4, 5210.9,  0.35],
  ["NAS100", 18234,  18237,  18236,  18320,  18100,  0.52],
  ["BTCUSD", 64210,  64245,  64228,  65100,  63400,  1.12],
].map(([symbol, bid, ask, last, dailyHigh, dailyLow, changePct]) => ({
  symbol: String(symbol), bid: Number(bid), ask: Number(ask), last: Number(last),
  dailyHigh: Number(dailyHigh), dailyLow: Number(dailyLow), changePct: Number(changePct),
  volume24h: null, updatedAt: new Date().toISOString(),
}));

// In production the terminal must never render fabricated prices or synthetic jitter.
// Opt-in via NEXT_PUBLIC_ALLOW_MOCK=1 for demo / offline rehearsal only.
const ALLOW_MOCK =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PUBLIC_ALLOW_MOCK === "1";
const FALLBACK_QUOTES: Quote[] = ALLOW_MOCK ? FALLBACK_QUOTES_SRC : [];

export default function Page() {
  const [quotes, setQuotes] = React.useState<Quote[]>(FALLBACK_QUOTES);
  const [live, setLive] = React.useState(false);
  const [wl, setWl] = React.useState<Watchlist | null>(null);
  const [onlyFavs, setOnlyFavs] = React.useState(false);
  const [add, setAdd] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);

  const loadQuotes = React.useCallback(async () => {
    try {
      const rows = await apiGet<Quote[]>("/api/quotes");
      if (rows && rows.length) { setQuotes(rows); setLive(true); setErr(null); }
    } catch (e) {
      setLive(false);
      setErr(e instanceof ApiError ? `API ${e.status}` : "offline");
      // Jitter mock prices so the tape still "moves" — disabled in production to
      // avoid rendering synthetic movement when the API is actually failing.
      if (!ALLOW_MOCK) return;
      setQuotes((prev) => prev.map((q) => {
        const d = (Math.random() - 0.5) * q.last * 0.0008;
        return { ...q, last: +(q.last + d).toFixed(5), bid: +(q.bid + d).toFixed(5), ask: +(q.ask + d).toFixed(5), updatedAt: new Date().toISOString() };
      }));
    }
  }, []);

  React.useEffect(() => {
    loadQuotes();
    apiGet<Watchlist>("/api/watchlist").then(setWl).catch(() => {
      // Only fall back to an in-memory demo watchlist when mocks are allowed.
      if (ALLOW_MOCK) setWl({ id: "mock", name: "Default", symbols: ["EURUSD", "XAUUSD", "BTCUSD"] });
      else setWl(null);
    });
  }, [loadQuotes]);

  // Live tick stream (SSE) — merges into the quotes table as ticks arrive.
  const { data: tick, status: sseStatus } = useSSE<Array<{
    symbol: string; bid: number; ask: number; last: number; changePct: number; updatedAt: string;
  }>>("/api/quotes/stream?hz=2", "quote");
  React.useEffect(() => {
    if (!tick || !tick.length) return;
    setLive(true); setErr(null);
    setQuotes((prev) => {
      const map = new Map(prev.map((q) => [q.symbol, q]));
      for (const t of tick) {
        const cur = map.get(t.symbol);
        if (!cur) continue;
        map.set(t.symbol, { ...cur, bid: t.bid, ask: t.ask, last: t.last, changePct: t.changePct, updatedAt: t.updatedAt });
      }
      return Array.from(map.values());
    });
  }, [tick]);

  // If SSE can't connect (e.g. offline/logged out), fall back to polling.
  React.useEffect(() => {
    if (sseStatus === "open") return;
    const t = setInterval(loadQuotes, 2500);
    return () => clearInterval(t);
  }, [sseStatus, loadQuotes]);

  const favSet = new Set(wl?.symbols ?? []);

  async function toggleFav(sym: string) {
    if (!wl) return;
    const prevSymbols = [...wl.symbols];
    if (favSet.has(sym)) {
      // Optimistic remove
      setWl({ ...wl, symbols: wl.symbols.filter((s) => s !== sym) });
      try {
        const updated = await api<Watchlist>(`/api/watchlist/${sym}`, { method: "DELETE" });
        setWl(updated);
      } catch {
        // Revert on failure
        setWl({ ...wl, symbols: prevSymbols });
        setErr("Failed to update watchlist");
        setTimeout(() => setErr(null), 3000);
      }
    } else {
      // Optimistic add
      setWl({ ...wl, symbols: [...wl.symbols, sym] });
      try {
        const updated = await apiPost<Watchlist>("/api/watchlist", { symbol: sym });
        setWl(updated);
      } catch {
        // Revert on failure
        setWl({ ...wl, symbols: prevSymbols });
        setErr("Failed to update watchlist");
        setTimeout(() => setErr(null), 3000);
      }
    }
  }

  async function addSymbol() {
    const sym = add.trim().toUpperCase();
    if (!sym) return;
    setAdd("");
    try {
      const updated = await apiPost<Watchlist>("/api/watchlist", { symbol: sym });
      setWl(updated);
    } catch {
      setErr("Failed to add symbol to watchlist");
      setTimeout(() => setErr(null), 3000);
    }
  }

  const rowsAll = onlyFavs ? quotes.filter((q) => favSet.has(q.symbol)) : quotes;

  // Group the tape by asset class so FX / METALS / INDICES / CRYPTO are visually grouped.
  const [group, setGroup] = React.useState<"ALL" | "FX" | "METALS" | "INDICES" | "CRYPTO" | "OTHER">("ALL");
  const classify = (sym: string): "FX" | "METALS" | "INDICES" | "CRYPTO" | "OTHER" => {
    const s = sym.toUpperCase();
    if (/^(XAU|XAG|XPD|XPT)/.test(s)) return "METALS";
    if (/^(BTC|ETH|SOL|XRP|DOGE|ADA|DOT|BNB|LTC|AVAX|LINK|TRX|USDT)/.test(s) || /USD[TC]?$/.test(s) && /^(BTC|ETH|SOL|XRP|DOGE|ADA|DOT|BNB|LTC|AVAX|LINK|TRX)/.test(s)) return "CRYPTO";
    if (/^(US|NAS|SPX|UK|GER|JPN|FRA|HK|JP|AUS|IN)/.test(s) || /100$|500$|30$|225$|40$/.test(s)) return "INDICES";
    if (/^[A-Z]{6}$/.test(s)) return "FX";
    return "OTHER";
  };
  const groupsOrder: Array<"FX" | "METALS" | "INDICES" | "CRYPTO" | "OTHER"> = ["FX", "METALS", "INDICES", "CRYPTO", "OTHER"];
  const byGroup: Record<string, Quote[]> = { FX: [], METALS: [], INDICES: [], CRYPTO: [], OTHER: [] };
  for (const q of rowsAll) byGroup[classify(q.symbol)].push(q);
  const rows = group === "ALL" ? rowsAll : byGroup[group];

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading", "Market Watch"]}
        title="Market Watch"
        actions={
          <div className="flex items-center gap-2">
            {sseStatus === "open" ? <Badge tone="brand">Live · stream</Badge>
              : live ? <Badge tone="brand">Live</Badge>
              : ALLOW_MOCK
                ? <Badge tone="warn">Offline · synthetic tick</Badge>
                : <Badge tone="warn">Market data degraded — retrying…</Badge>}
            {err && !live && <span className="text-2xs text-fgdim">{err}</span>}
            {!live && !ALLOW_MOCK && (
              <button
                onClick={() => loadQuotes()}
                className="rounded border border-line bg-ink-800 px-2 py-0.5 text-2xs hover:bg-ink-700"
              >Retry</button>
            )}
          </div>
        }
      />

      <div className="flex items-center gap-1 text-2xs">
        {(["ALL", ...groupsOrder] as const).map((g) => {
          const count = g === "ALL" ? rowsAll.length : byGroup[g].length;
          return (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={cn(
                "rounded border px-2 py-1",
                group === g ? "border-brand-500/40 bg-brand-500/10 text-brand-300" : "border-line bg-ink-800 text-fgdim hover:text-fg",
              )}
            >
              {g}
              <span className="ml-1.5 text-fgdim">{count}</span>
            </button>
          );
        })}
      </div>

      <Card>
        <CardHeader
          title={`Quotes (${rows.length})${group !== "ALL" ? ` · ${group}` : ""}`}
          right={
            <div className="flex items-center gap-2">
              <button
                onClick={() => setOnlyFavs((v) => !v)}
                className={cn(
                  "rounded border px-2 py-0.5 text-2xs",
                  onlyFavs ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700"
                )}
              >
                {onlyFavs ? "Showing favourites" : "All symbols"}
              </button>
              <div className="flex items-center gap-1">
                <Input
                  value={add}
                  onChange={(e) => setAdd(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addSymbol(); }}
                  placeholder="Add symbol…"
                  className="mono-tab h-7 w-28 text-xs"
                />
                <Button size="sm" variant="ghost" onClick={addSymbol}><Plus className="h-3 w-3" /></Button>
              </div>
            </div>
          }
        />
        <CardBody>
          <div className="overflow-x-auto">
            <table className="mono-tab w-full text-xs">
              <thead className="text-fgdim">
                <tr>
                  <Th>★</Th>
                  <Th>Symbol</Th>
                  <Th className="text-right">Bid</Th>
                  <Th className="text-right">Ask</Th>
                  <Th className="text-right">Last</Th>
                  <Th className="text-right">Chg %</Th>
                  <Th className="text-right">Hi</Th>
                  <Th className="text-right">Lo</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((q) => {
                  const fav = favSet.has(q.symbol);
                  const up = q.changePct >= 0;
                  return (
                    <tr key={q.symbol} className="border-t border-line/60">
                      <Td>
                        <button onClick={() => toggleFav(q.symbol)} className={cn("p-0.5", fav ? "text-amber-300" : "text-fgdim hover:text-fg")}>
                          {fav ? <Star className="h-3.5 w-3.5" /> : <StarOff className="h-3.5 w-3.5" />}
                        </button>
                      </Td>
                      <Td className="font-semibold">
                        <Link href={`/market/${encodeURIComponent(q.symbol)}`} className="hover:text-brand-300 hover:underline">{q.symbol}</Link>
                      </Td>
                      <Td className="text-right">{q.bid}</Td>
                      <Td className="text-right">{q.ask}</Td>
                      <Td className={"text-right " + (up ? "text-emerald-300" : "text-rose-300")}>{q.last}</Td>
                      <Td className={"text-right " + (up ? "text-emerald-300" : "text-rose-300")}>
                        {up ? <TrendingUp className="mr-1 inline h-3 w-3" /> : <TrendingDown className="mr-1 inline h-3 w-3" />}
                        {q.changePct.toFixed(2)}%
                      </Td>
                      <Td className="text-right text-fgdim">{q.dailyHigh}</Td>
                      <Td className="text-right text-fgdim">{q.dailyLow}</Td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr><td className="p-6 text-center text-fgdim" colSpan={8}>No symbols in this view.</td></tr>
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
