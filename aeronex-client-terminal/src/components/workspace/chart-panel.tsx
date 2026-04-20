"use client";
import * as React from "react";
import {
  Crosshair, Maximize2, Minus, Plus, LineChart, CandlestickChart as CandleIcon,
  PencilRuler, MousePointer2, Bell, Settings2,
} from "lucide-react";
import { CandlestickChart } from "@/components/chart/candlestick-chart";
import { useShell } from "@/components/shell/shell-context";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { TradeTicket } from "./trade-ticket";
import { useSSE } from "@/lib/use-sse";
import { apiGet } from "@/lib/api-client";
import type { Candle } from "@/types";

type QuoteTick = { symbol: string; bid: number; ask: number; t: number };
type ApiSymbol = { code: string; description: string; group: string; pipSize: number; digits: number };
type ApiTrade = { id: string; symbol: string; side: string; openPrice: number; sl?: number | null; tp?: number | null; status: string };

const TIMEFRAMES = ["M1","M5","M15","H1","H4","D1","W1"] as const;
const TF_API_MAP: Record<string, string> = { M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1w" };

type DrawingTool = "pointer" | "crosshair" | "trendline" | "hline" | "rect" | "fib";

export function ChartPanel() {
  const { activeSymbol, timeframe, setTimeframe, setActiveSymbol, account } = useShell();
  const [tickets, setTickets] = React.useState<string[]>([activeSymbol]);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [drawingTool, setDrawingTool] = React.useState<DrawingTool>("pointer");

  // Live OHLC candles from API
  const [candles, setCandles] = React.useState<Candle[]>([]);
  const [symMeta, setSymMeta] = React.useState<{ name: string; bid: number; ask: number; changePct: number } | null>(null);

  // Fetch OHLC bars when symbol or timeframe changes
  React.useEffect(() => {
    let alive = true;
    const tf = TF_API_MAP[timeframe] ?? "1h";
    apiGet<{ bars: Candle[] }>(`/api/ohlc?symbol=${activeSymbol}&tf=${tf}&limit=200`)
      .then((res) => { if (alive) setCandles(res.bars); })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeSymbol, timeframe]);

  // Fetch symbol metadata for display
  React.useEffect(() => {
    let alive = true;
    apiGet<ApiSymbol>(`/api/symbols/${activeSymbol}`)
      .then((s) => { if (alive) setSymMeta({ name: s.description, bid: 0, ask: 0, changePct: 0 }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeSymbol]);

  // Fetch user's live open positions for chart markers
  const [markers, setMarkers] = React.useState<{ price: number; kind: "ENTRY" | "SL" | "TP" }[]>([]);
  React.useEffect(() => {
    if (!account) return;
    let alive = true;
    apiGet<ApiTrade[]>(`/api/trades?status=OPEN&accountId=${account}`)
      .then((trades) => {
        if (!alive) return;
        const m: { price: number; kind: "ENTRY" | "SL" | "TP" }[] = [];
        for (const t of trades) {
          if (t.symbol !== activeSymbol) continue;
          m.push({ price: Number(t.openPrice), kind: "ENTRY" });
          if (t.sl) m.push({ price: Number(t.sl), kind: "SL" });
          if (t.tp) m.push({ price: Number(t.tp), kind: "TP" });
        }
        setMarkers(m);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeSymbol, account]);

  // Listen for menu-bar "open-trade-ticket" event
  React.useEffect(() => {
    const handler = () => setTicketOpen(true);
    window.addEventListener("open-trade-ticket", handler);
    return () => window.removeEventListener("open-trade-ticket", handler);
  }, []);

  React.useEffect(() => {
    setTickets((t) => (t.includes(activeSymbol) ? t : [...t, activeSymbol]));
  }, [activeSymbol]);

  function closeTab(sym: string, e: React.MouseEvent) {
    e.stopPropagation();
    setTickets((t) => {
      const next = t.filter((x) => x !== sym);
      if (sym === activeSymbol && next.length > 0) setActiveSymbol?.(next[next.length - 1]);
      return next.length > 0 ? next : t; // always keep at least one tab
    });
  }

  // Live quotes via SSE — latest tick for the active symbol.
  const { data: tick, status: sseStatus } = useSSE<QuoteTick>("/api/quotes/stream", "tick");
  const [live, setLive] = React.useState<{ bid: number; ask: number; t: number } | null>(null);
  React.useEffect(() => {
    if (!tick) return;
    if (tick.symbol === activeSymbol) setLive({ bid: tick.bid, ask: tick.ask, t: tick.t });
  }, [tick, activeSymbol]);

  // Refresh markers when a trade is created/closed
  React.useEffect(() => {
    const handler = () => {
      if (!account) return;
      apiGet<ApiTrade[]>(`/api/trades?status=OPEN&accountId=${account}`)
        .then((trades) => {
          const m: { price: number; kind: "ENTRY" | "SL" | "TP" }[] = [];
          for (const t of trades) {
            if (t.symbol !== activeSymbol) continue;
            m.push({ price: Number(t.openPrice), kind: "ENTRY" });
            if (t.sl) m.push({ price: Number(t.sl), kind: "SL" });
            if (t.tp) m.push({ price: Number(t.tp), kind: "TP" });
          }
          setMarkers(m);
        })
        .catch(() => {});
    };
    window.addEventListener("trades-created", handler);
    return () => window.removeEventListener("trades-created", handler);
  }, [activeSymbol, account]);

  const displayName = symMeta?.name ?? activeSymbol;
  const displayBid = live ? live.bid.toFixed(5) : "—";
  const displayAsk = live ? live.ask.toFixed(5) : "—";

  return (
    <div className="flex h-full flex-col">
      {/* Symbol tabs */}
      <div className="flex items-center border-b border-line bg-ink-800">
        {tickets.map((t) => (
          <button
            key={t}
            onClick={() => setActiveSymbol(t)}
            className={cn(
              "mono-tab flex items-center gap-2 border-r border-line px-3 py-1.5 text-xs",
              t === activeSymbol ? "bg-ink-900 text-fg" : "text-fgdim hover:text-fg"
            )}
          >
            {t}
            <span className="text-2xs text-fgdim">{timeframe}</span>
            {tickets.length > 1 && (
              <span
                onClick={(e) => closeTab(t, e)}
                className="ml-1 rounded px-1 text-fgdim hover:bg-ink-700 hover:text-fg"
                title="Close tab"
              >×</span>
            )}
          </button>
        ))}
        <button
          className="px-2 text-fgdim hover:text-fg"
          title="Add tab — pick next symbol"
          onClick={() => {
            const defaults = ["XAUUSD","EURUSD","GBPUSD","USDJPY","BTCUSD","NAS100","US30","ETHUSD","XAGUSD","WTI"];
            const next = defaults.find((s) => !tickets.includes(s));
            if (next) { setTickets((t) => [...t, next]); setActiveSymbol(next); }
          }}
        >+</button>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-line bg-ink-900 px-2 py-1">
        <div className="flex items-center gap-2">
          <div className="mono-tab flex items-baseline gap-2">
            <span className="text-sm font-semibold">{activeSymbol}</span>
            <span className="text-2xs text-fgdim">{displayName}</span>
            <span className="text-bad">{displayBid}</span>
            <span className="text-good">{displayAsk}</span>
            <span className={cn("text-2xs", (symMeta?.changePct ?? 0) >= 0 ? "text-good" : "text-bad")}>
              {(symMeta?.changePct ?? 0) >= 0 ? "+" : ""}
              {(symMeta?.changePct ?? 0).toFixed(2)}%
            </span>
            <span
              className={cn(
                "ml-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs",
                sseStatus === "open" ? "bg-good/10 text-good" : sseStatus === "connecting" ? "bg-warn/10 text-warn" : "bg-bad/10 text-bad",
              )}
              title={`stream ${sseStatus}`}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", sseStatus === "open" ? "bg-good" : sseStatus === "connecting" ? "bg-warn" : "bg-bad")} />
              {sseStatus === "open" ? "LIVE" : sseStatus === "connecting" ? "…" : "OFF"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={cn(
                "rounded border px-1.5 py-0.5 text-2xs",
                timeframe === tf
                  ? "border-brand-500/40 bg-brand-500/10 text-brand-400"
                  : "border-line bg-ink-700 text-fgdim hover:text-fg"
              )}
            >
              {tf}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-line" />
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Candles"><CandleIcon className="h-3.5 w-3.5" /></button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Line"><LineChart className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("crosshair")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "crosshair" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Crosshair"><Crosshair className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("trendline")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "trendline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Trendline"><PencilRuler className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("pointer")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "pointer" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Pointer"><MousePointer2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("hline")} className={cn("rounded px-1.5 py-0.5 text-2xs hover:bg-ink-700 hover:text-fg", drawingTool === "hline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Horizontal line">H-Line</button>
          <button onClick={() => setDrawingTool("rect")} className={cn("rounded px-1.5 py-0.5 text-2xs hover:bg-ink-700 hover:text-fg", drawingTool === "rect" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Rectangle">Rect</button>
          <button onClick={() => setDrawingTool("fib")} className={cn("rounded px-1.5 py-0.5 text-2xs hover:bg-ink-700 hover:text-fg", drawingTool === "fib" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Fibonacci retracement">Fib</button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Alert"><Bell className="h-3.5 w-3.5" /></button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Indicators"><Settings2 className="h-3.5 w-3.5" /></button>
          <button className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Full screen"><Maximize2 className="h-3.5 w-3.5" /></button>
          <div className="mx-1 h-4 w-px bg-line" />
          <Button variant="brand" size="sm" onClick={() => setTicketOpen(true)}>New Order</Button>
        </div>
      </div>

      {/* Chart */}
      <div className={cn("relative flex-1 overflow-hidden", drawingTool !== "pointer" && "cursor-crosshair")}>
        <CandlestickChart candles={candles} markers={markers} height={460} />
        {drawingTool !== "pointer" && (
          <div className="pointer-events-none absolute bottom-2 right-2 rounded border border-brand-500/40 bg-brand-500/10 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wider text-brand-300">
            {drawingTool} tool active — click-drag on chart
          </div>
        )}
      </div>

      {ticketOpen && <TradeTicket symbol={activeSymbol} onClose={() => setTicketOpen(false)} />}
    </div>
  );
}
