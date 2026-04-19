"use client";
import * as React from "react";
import {
  Crosshair, Maximize2, Minus, Plus, LineChart, CandlestickChart as CandleIcon,
  PencilRuler, MousePointer2, Bell, Settings2,
} from "lucide-react";
import { CandlestickChart } from "@/components/chart/candlestick-chart";
import { positions, symbols } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { TradeTicket } from "./trade-ticket";
import { useSSE } from "@/lib/use-sse";
import { useApi } from "@/lib/use-api";
import type { Candle } from "@/types";

type QuoteTick = { symbol: string; bid: number; ask: number; t: number };

const TIMEFRAMES = ["M1","M5","M15","H1","H4","D1","W1"] as const;

// Map UI timeframe labels to API tf parameter values
const TF_MAP: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1d",
};

type DrawingTool = "pointer" | "crosshair" | "trendline" | "hline" | "rect" | "fib";

export function ChartPanel() {
  const { activeSymbol, timeframe, setTimeframe, setActiveSymbol } = useShell();
  const sym = symbols.find((s) => s.symbol === activeSymbol)!;
  const [tickets, setTickets] = React.useState<string[]>([activeSymbol]);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [drawingTool, setDrawingTool] = React.useState<DrawingTool>("pointer");

  // Fetch OHLC candles from API — re-fetches when symbol or timeframe changes
  const apiTf = TF_MAP[timeframe] ?? "1h";
  const { data: ohlcData } = useApi<{ symbol: string; tf: string; bars: Candle[] }>(
    `/api/ohlc?symbol=${activeSymbol}&tf=${apiTf}&limit=200`
  );
  const candles = ohlcData?.bars ?? [];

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

  const pos = positions.find((p) => p.symbol === activeSymbol);
  const markers = pos
    ? [
        { price: pos.openPrice, kind: "ENTRY" as const },
        ...(pos.sl ? [{ price: pos.sl, kind: "SL" as const }] : []),
        ...(pos.tp ? [{ price: pos.tp, kind: "TP" as const }] : []),
      ]
    : [];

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
          title="Add tab — pick next popular symbol"
          onClick={() => {
            const next = symbols.find((s) => !tickets.includes(s.symbol));
            if (next) { setTickets((t) => [...t, next.symbol]); setActiveSymbol(next.symbol); }
          }}
        >+</button>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-line bg-ink-900 px-2 py-1">
        <div className="flex items-center gap-2">
          <div className="mono-tab flex items-baseline gap-2">
            <span className="text-sm font-semibold">{sym.symbol}</span>
            <span className="text-2xs text-fgdim">{sym.name}</span>
            <span className="text-bad">{live ? live.bid.toFixed(5) : sym.bid}</span>
            <span className="text-good">{live ? live.ask.toFixed(5) : sym.ask}</span>
            <span className={cn("text-2xs", sym.changePct >= 0 ? "text-good" : "text-bad")}>
              {sym.changePct >= 0 ? "+" : ""}
              {sym.changePct.toFixed(2)}%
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
        {candles.length > 0 ? (
          <CandlestickChart candles={candles} markers={markers} height={460} />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-fgdim">Loading chart data…</div>
        )}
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
