"use client";
import * as React from "react";
import {
  Crosshair, Maximize2, Minus, Plus, LineChart, CandlestickChart as CandleIcon,
  PencilRuler, MousePointer2, Bell, Settings2, BarChart2,
} from "lucide-react";
import { CandlestickChart } from "@/components/chart/candlestick-chart";
import { useShell } from "@/components/shell/shell-context";
import { cn } from "@/lib/cn";
import { TradeTicket } from "./trade-ticket";
import { useSSE } from "@/lib/use-sse";
import { useApi } from "@/lib/use-api";
import { apiPost } from "@/lib/api-client";
import type { Candle, ChartAnnotation, ChartPoint } from "@/types";

type QuoteTick = { symbol: string; bid: number; ask: number; t: number };
type WindowLayout = "single" | "tile" | "cascade";

const TIMEFRAMES = ["M1","M5","M15","H1","H4","D1","W1"] as const;

// Map UI timeframe labels to API tf parameter values
const TF_MAP: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1d",
};

type DrawingTool = "pointer" | "crosshair" | "trendline" | "hline" | "rect" | "fib";

export function ChartPanel() {
  const { activeSymbol, timeframe, setTimeframe, setActiveSymbol, oneClickTrading, setOneClickTrading, account } = useShell();
  const { data: symbolsData } = useApi<Array<{ code: string; description: string; digits?: number }>>("/api/symbols");
  const { data: accountsData } = useApi<Array<{ id: string }>>("/api/accounts");
  const symMeta = symbolsData?.find((s) => s.code === activeSymbol);
  const [tickets, setTickets] = React.useState<string[]>([activeSymbol]);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [ticketSide, setTicketSide] = React.useState<"BUY" | "SELL" | undefined>(undefined);
  const [drawingTool, setDrawingTool] = React.useState<DrawingTool>("pointer");
  const [chartMode, setChartMode] = React.useState<"candles" | "line" | "bar">("candles");
  const [showSma, setShowSma] = React.useState(false);
  const [showEma, setShowEma] = React.useState(false);
  const [viewCommand, setViewCommand] = React.useState<{ seq: number; action: "zoomIn" | "zoomOut" | "live" } | null>(null);
  const [alertMarkers, setAlertMarkers] = React.useState<Array<{ price: number; kind: "ALERT"; label?: string }>>([]);
  const [toast, setToast] = React.useState<string | null>(null);
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [alertOpen, setAlertOpen] = React.useState(false);
  const [indicatorOpen, setIndicatorOpen] = React.useState(false);
  const [alertPrice, setAlertPrice] = React.useState("");
  const [calcVolume, setCalcVolume] = React.useState("0.10");
  const [calcLeverage, setCalcLeverage] = React.useState("200");
  const [live, setLive] = React.useState<{ bid: number; ask: number; t: number } | null>(null);
  const [windowLayout] = React.useState<WindowLayout>("single");
  const [maximizedTicket, setMaximizedTicket] = React.useState<string | null>(null);
  const [annotationsBySymbol, setAnnotationsBySymbol] = React.useState<Record<string, ChartAnnotation[]>>({});
  const [hoverPoint, setHoverPoint] = React.useState<ChartPoint | null>(null);
  const [draftAnnotation, setDraftAnnotation] = React.useState<ChartAnnotation | null>(null);
  const resolvedAccountId = React.useMemo(() => {
    const rows = accountsData ?? [];
    if (rows.length === 0) return "";
    const exact = rows.find((row) => row.id === account);
    if (exact) return exact.id;
    const partial = rows.find((row) => row.id.includes(account));
    return partial?.id ?? rows[0].id;
  }, [account, accountsData]);

  // Fetch OHLC candles from API — re-fetches when symbol or timeframe changes
  const apiTf = TF_MAP[timeframe] ?? "1h";
  const { data: ohlcData } = useApi<{ symbol: string; tf: string; bars: Candle[] }>(
    `/api/ohlc?symbol=${activeSymbol}&tf=${apiTf}&limit=200`
  );
  const [candles, setCandles] = React.useState<Candle[]>([]);
  React.useEffect(() => {
    setCandles(ohlcData?.bars ?? []);
  }, [ohlcData]);

  const openTradeTicket = React.useCallback((side?: "BUY" | "SELL") => {
    setTicketSide(side);
    setTicketOpen(true);
  }, []);

  const runQuickTrade = React.useCallback(async (side: "BUY" | "SELL") => {
    if (!resolvedAccountId) {
      setToast("Select a trading account first");
      return;
    }
    if (!oneClickTrading) {
      openTradeTicket(side);
      return;
    }
    try {
      await apiPost("/api/trades", {
        accountId: resolvedAccountId,
        symbol: activeSymbol,
        side,
        volume: 0.1,
      });
      window.dispatchEvent(new CustomEvent("trades-created"));
      setToast(`${side} ${activeSymbol} · 0.10 lots`);
    } catch {
      setToast("One-click order failed");
    }
  }, [activeSymbol, oneClickTrading, openTradeTicket, resolvedAccountId]);

  React.useEffect(() => {
    setTickets((t) => (t.includes(activeSymbol) ? t : [...t, activeSymbol]));
  }, [activeSymbol]);

  React.useEffect(() => {
    setHoverPoint(null);
    setDraftAnnotation(null);
  }, [activeSymbol, drawingTool]);

  function closeTab(sym: string, e: React.MouseEvent) {
    e.stopPropagation();
    setTickets((t) => {
      const next = t.filter((x) => x !== sym);
      if (sym === activeSymbol && next.length > 0) setActiveSymbol?.(next[next.length - 1]);
      return next.length > 0 ? next : t; // always keep at least one tab
    });
  }

  // Live quotes via SSE — latest tick for the active symbol.
  const { data: ticks, status: sseStatus } = useSSE<QuoteTick[]>(`/api/quotes/stream?symbols=${encodeURIComponent(activeSymbol)}&hz=2`, "quote");
  React.useEffect(() => {
    if (!ticks || ticks.length === 0) return;
    const tick = ticks.find((x) => x.symbol === activeSymbol);
    if (!tick) return;
    const t = Date.now();
    const mid = Number(((tick.bid + tick.ask) / 2).toFixed(5));
    setLive({ bid: tick.bid, ask: tick.ask, t });
    setCandles((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const last = { ...next[next.length - 1] };
      last.c = mid;
      last.h = Math.max(last.h, mid);
      last.l = Math.min(last.l, mid);
      next[next.length - 1] = last;
      return next;
    });
  }, [ticks, activeSymbol]);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const markers = [...alertMarkers];
  const activeAnnotations = annotationsBySymbol[activeSymbol] ?? [];

  const zoomIn = () => setViewCommand({ seq: Date.now(), action: "zoomIn" });
  const zoomOut = () => setViewCommand({ seq: Date.now(), action: "zoomOut" });
  const addAlert = (rawPrice?: string) => {
    const fallback = live ? Number(((live.bid + live.ask) / 2).toFixed(5)) : (candles[candles.length - 1]?.c ?? 0);
    const parsed = rawPrice ? Number.parseFloat(rawPrice) : fallback;
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setToast("Enter a valid alert price");
      return;
    }
    setAlertMarkers((m) => [...m, { price: parsed, kind: "ALERT", label: activeSymbol }]);
    setAlertOpen(false);
    setToast(`Alert added at ${parsed.toFixed(5)}`);
  };

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      setToast("Fullscreen is blocked by browser policy");
    }
  };

  const focusCandle = hoverPoint && candles[hoverPoint.index] ? candles[hoverPoint.index] : candles[candles.length - 1] ?? null;
  const focusTime = focusCandle
    ? new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(focusCandle.t))
    : "—";
  const windowSymbols = React.useMemo(() => {
    const base = tickets.slice(0, 4);
    if (base.includes(activeSymbol)) return base;
    return [activeSymbol, ...base].slice(0, 4);
  }, [activeSymbol, tickets]);

  const visibleWindowSymbols = React.useMemo(() => {
    if (maximizedTicket) return [maximizedTicket];
    if (windowLayout === "single") return [activeSymbol];
    return windowSymbols;
  }, [activeSymbol, maximizedTicket, windowLayout, windowSymbols]);

  function addAnnotation(annotation: ChartAnnotation) {
    setAnnotationsBySymbol((prev) => ({
      ...prev,
      [activeSymbol]: [...(prev[activeSymbol] ?? []), annotation],
    }));
  }

  function handleChartPointSelect(point: ChartPoint) {
    if (drawingTool === "pointer" || drawingTool === "crosshair") return;

    if (drawingTool === "hline") {
      addAnnotation({
        id: `${activeSymbol}-hline-${Date.now()}`,
        kind: "hline",
        start: point,
      });
      setToast(`Horizontal line added at ${point.price.toFixed(5)}`);
      return;
    }

    if (!draftAnnotation || draftAnnotation.kind !== drawingTool) {
      setDraftAnnotation({
        id: `${activeSymbol}-${drawingTool}-${Date.now()}`,
        kind: drawingTool,
        start: point,
        end: point,
      });
      setToast(`Select the second point for ${drawingTool}`);
      return;
    }

    addAnnotation({ ...draftAnnotation, end: point });
    setDraftAnnotation(null);
    setToast(`${drawingTool} added to chart`);
  }

  function handleChartPointHover(point: ChartPoint | null) {
    setHoverPoint(point);
    setDraftAnnotation((prev) => {
      if (!prev || !point || prev.kind === "hline") return prev;
      return { ...prev, end: point };
    });
  }

  function renderChartWindow(symbol: string, index: number) {
    const isActive = symbol === activeSymbol;
    const compact = windowLayout !== "single" && !maximizedTicket;
    const chartHeight = compact ? 230 : 460;
    const cascadeSlotClass = [
      "left-2 top-2 z-30 h-[calc(100%-14px)] w-[calc(100%-14px)]",
      "left-8 top-7 z-40 h-[calc(100%-24px)] w-[calc(100%-24px)]",
      "left-14 top-12 z-50 h-[calc(100%-34px)] w-[calc(100%-34px)]",
      "left-20 top-16 z-[60] h-[calc(100%-42px)] w-[calc(100%-42px)]",
    ][index] ?? "left-2 top-2 z-30 h-[calc(100%-14px)] w-[calc(100%-14px)]";

    const cardClass =
      windowLayout === "tile"
        ? "relative overflow-hidden rounded border border-line bg-ink-900"
        : windowLayout === "cascade"
        ? cn("absolute overflow-hidden rounded border border-line bg-ink-900 shadow-xl", cascadeSlotClass)
        : "relative h-full overflow-hidden";

    return (
      <div
        key={symbol}
        className={cardClass}
      >
        {(windowLayout !== "single" || maximizedTicket) && (
          <div className={cn("flex items-center justify-between border-b border-line px-2 py-1 text-2xs", isActive ? "bg-ink-700 text-fg" : "bg-ink-800 text-fgdim")}>
            <button
              onClick={() => setActiveSymbol(symbol)}
              className="font-semibold hover:text-fg"
              title="Activate chart"
            >
              {symbol} {timeframe}
            </button>
            <div className="flex items-center gap-1">
              <button
                onClick={() => { setActiveSymbol(symbol); setMaximizedTicket(symbol); }}
                className="rounded px-1 hover:bg-ink-600 hover:text-fg"
                title="Maximize"
              >
                □
              </button>
              {maximizedTicket && (
                <button
                  onClick={() => setMaximizedTicket(null)}
                  className="rounded px-1 hover:bg-ink-600 hover:text-fg"
                  title="Restore"
                >
                  ▣
                </button>
              )}
            </div>
          </div>
        )}
        {candles.length > 0 ? (
          <CandlestickChart
            candles={candles}
            markers={isActive ? markers : []}
            annotations={isActive ? activeAnnotations : []}
            draftAnnotation={isActive ? draftAnnotation : null}
            crosshair={isActive && drawingTool === "crosshair"}
            activePoint={isActive ? hoverPoint : null}
            viewCommand={isActive ? viewCommand ?? undefined : undefined}
            onPointSelect={isActive ? handleChartPointSelect : undefined}
            onPointHover={isActive ? handleChartPointHover : undefined}
            height={chartHeight}
            mode={chartMode}
            showSma={showSma && isActive}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-fgdim">Loading chart data…</div>
        )}
      </div>
    );
  }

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
            const next = symbolsData?.find((s) => !tickets.includes(s.code));
            if (next) { setTickets((t) => [...t, next.code]); setActiveSymbol(next.code); }
          }}
        >+</button>
      </div>

      {/* Toolbar */}
      <div data-testid="chart-toolbar" className="flex items-center justify-between border-b border-line bg-ink-900 px-2 py-1">
        <div className="flex items-center gap-2">
          <div className="mono-tab flex items-baseline gap-2">
            <span className="text-sm font-semibold">{activeSymbol}</span>
            {symMeta && <span className="text-2xs text-fgdim">{symMeta.description}</span>}
            <span className="text-bad">{live ? live.bid.toFixed(symMeta?.digits ?? 5) : "—"}</span>
            <span className="text-good">{live ? live.ask.toFixed(symMeta?.digits ?? 5) : "—"}</span>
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
          {focusCandle && (
            <div className="hidden items-center gap-2 rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fgdim lg:flex">
              <span>{focusTime}</span>
              <span>O <span className="text-fg">{focusCandle.o.toFixed(symMeta?.digits ?? 5)}</span></span>
              <span>H <span className="text-fg">{focusCandle.h.toFixed(symMeta?.digits ?? 5)}</span></span>
              <span>L <span className="text-fg">{focusCandle.l.toFixed(symMeta?.digits ?? 5)}</span></span>
              <span>C <span className="text-fg">{focusCandle.c.toFixed(symMeta?.digits ?? 5)}</span></span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={cn(
                "rounded border px-1.5 py-0.5 text-xs",
                timeframe === tf
                  ? "border-brand-500/40 bg-brand-500/10 text-brand-400"
                  : "border-line bg-ink-700 text-fgdim hover:text-fg"
              )}
            >
              {tf}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-line" />
          <button onClick={() => setChartMode("candles")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "candles" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Candles"><CandleIcon className="h-3.5 w-3.5" /></button>
          <button onClick={() => setChartMode("line")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "line" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Line"><LineChart className="h-3.5 w-3.5" /></button>
          <button onClick={() => setChartMode("bar")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "bar" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Bars"><BarChart2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool((t) => (t === "crosshair" ? "pointer" : "crosshair"))} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "crosshair" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Crosshair"><Crosshair className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("trendline")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "trendline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Trendline"><PencilRuler className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("pointer")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "pointer" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Pointer"><MousePointer2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("hline")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "hline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Horizontal line">H-Line</button>
          <button onClick={() => setDrawingTool("rect")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "rect" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Rectangle">Rect</button>
          <button onClick={() => setDrawingTool("fib")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "fib" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Fibonacci retracement">Fib</button>
          <button onClick={() => { setAnnotationsBySymbol((prev) => ({ ...prev, [activeSymbol]: [] })); setDraftAnnotation(null); setToast("Chart drawings cleared"); }} className="rounded px-1.5 py-0.5 text-xs text-fgdim hover:bg-ink-700 hover:text-fg" title="Clear drawings">Clear</button>
          <button onClick={zoomIn} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
          <button onClick={zoomOut} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
          <button onClick={() => { const p = live ? Number(((live.bid + live.ask) / 2).toFixed(5)) : (candles[candles.length - 1]?.c ?? 0); setAlertPrice(p > 0 ? p.toFixed(5) : ""); setAlertOpen(true); }} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Alert"><Bell className="h-3.5 w-3.5" /></button>
          <button onClick={() => setIndicatorOpen(true)} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", (showSma || showEma) ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Indicators"><Settings2 className="h-3.5 w-3.5" /></button>
          <button onClick={enterFullscreen} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Full screen"><Maximize2 className="h-3.5 w-3.5" /></button>

          <div className="mx-1 h-4 w-px bg-line" />

          <button
            onClick={() => setOneClickTrading(!oneClickTrading)}
            className={cn(
              "rounded border px-2 py-0.5 text-[11px] font-semibold",
              oneClickTrading ? "border-brand-500/40 bg-brand-500/12 text-brand-300" : "border-line bg-ink-700 text-fgdim hover:text-fg"
            )}
            title="Enable one-click execution"
          >
            1-Click {oneClickTrading ? "On" : "Off"}
          </button>
          <button
            onClick={() => runQuickTrade("BUY")}
            className="rounded border border-good/45 bg-good/12 px-2 py-0.5 text-[11px] font-semibold text-good hover:bg-good/18"
            title="Buy active symbol"
          >
            Buy
          </button>
          <button
            onClick={() => runQuickTrade("SELL")}
            className="rounded border border-bad/45 bg-bad/12 px-2 py-0.5 text-[11px] font-semibold text-bad hover:bg-bad/18"
            title="Sell active symbol"
          >
            Sell
          </button>
          <button
            onClick={() => openTradeTicket()}
            className="rounded border border-line bg-ink-700 px-2 py-0.5 text-[11px] text-fgdim hover:bg-ink-600 hover:text-fg"
            title="Open order ticket"
          >
            New Order
          </button>
        </div>
      </div>

      {/* Chart windows */}
      <div className={cn("relative flex-1 overflow-hidden", drawingTool !== "pointer" && "cursor-crosshair")}>
        {windowLayout === "tile" && !maximizedTicket ? (
          <div className="grid h-full grid-cols-1 gap-2 p-2 md:grid-cols-2">
            {visibleWindowSymbols.map((symbol, index) => renderChartWindow(symbol, index))}
          </div>
        ) : windowLayout === "cascade" && !maximizedTicket ? (
          <div className="relative h-full p-2">
            {visibleWindowSymbols.map((symbol, index) => renderChartWindow(symbol, index))}
          </div>
        ) : (
          renderChartWindow(visibleWindowSymbols[0], 0)
        )}
        {toast && (
          <div className="absolute left-3 top-3 rounded border border-line bg-ink-800 px-2 py-1 text-2xs text-fg">
            {toast}
          </div>
        )}
        {drawingTool !== "pointer" && (
          <div className="pointer-events-none absolute bottom-2 right-2 rounded border border-brand-500/40 bg-brand-500/10 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wider text-brand-300">
            {drawingTool} tool active — click on chart to place
          </div>
        )}
      </div>

      {ticketOpen && <TradeTicket symbol={activeSymbol} initialSide={ticketSide} onClose={() => setTicketOpen(false)} />}

      {calcOpen && (
        <div className="absolute right-4 top-20 z-20 w-72 rounded border border-line bg-ink-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2 text-xs font-semibold">
            <span>Trade Calculator</span>
            <button className="text-fgdim hover:text-fg" onClick={() => setCalcOpen(false)}>×</button>
          </div>
          <div className="space-y-2 p-3 text-xs">
            <label className="block">
              <span className="text-fgdim">Volume (lots)</span>
              <input value={calcVolume} onChange={(e) => setCalcVolume(e.target.value)} className="mt-1 w-full rounded border border-line bg-ink-700 px-2 py-1" />
            </label>
            <label className="block">
              <span className="text-fgdim">Leverage</span>
              <input value={calcLeverage} onChange={(e) => setCalcLeverage(e.target.value)} className="mt-1 w-full rounded border border-line bg-ink-700 px-2 py-1" />
            </label>
            <div className="rounded border border-line bg-ink-900 px-2 py-2 text-fgdim">
              Est. Margin: <span className="mono-tab text-fg">${((Number(calcVolume) || 0) * 100000 / Math.max(Number(calcLeverage) || 1, 1)).toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {alertOpen && (
        <div className="absolute right-4 top-56 z-20 w-80 rounded border border-line bg-ink-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2 text-xs font-semibold">
            <span>Alert Manager</span>
            <button className="text-fgdim hover:text-fg" onClick={() => setAlertOpen(false)}>×</button>
          </div>
          <div className="space-y-2 border-b border-line p-2 text-xs">
            <label className="block">
              <span className="text-fgdim">Price</span>
              <input
                value={alertPrice}
                onChange={(e) => setAlertPrice(e.target.value)}
                placeholder="Enter alert price"
                className="mt-1 w-full rounded border border-line bg-ink-700 px-2 py-1"
              />
            </label>
            <button
              onClick={() => addAlert(alertPrice)}
              className="w-full rounded border border-brand-500/40 bg-brand-500/10 px-2 py-1 text-brand-300 hover:bg-brand-500/20"
            >
              Add Price Alert
            </button>
          </div>
          <div className="max-h-48 overflow-auto p-2 text-xs">
            {alertMarkers.length === 0 ? (
              <div className="px-2 py-3 text-fgdim">No alerts set. Use toolbar bell to add one.</div>
            ) : (
              <ul className="space-y-1">
                {alertMarkers.map((m, i) => (
                  <li key={`${m.price}-${i}`} className="flex items-center justify-between rounded border border-line/70 bg-ink-900 px-2 py-1">
                    <span>{m.label ?? activeSymbol} @ {m.price.toFixed(5)}</span>
                    <button
                      className="text-bad hover:underline"
                      onClick={() => setAlertMarkers((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {indicatorOpen && (
        <div className="absolute right-4 top-32 z-20 w-80 rounded border border-line bg-ink-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2 text-xs font-semibold">
            <span>Indicator Selector</span>
            <button className="text-fgdim hover:text-fg" onClick={() => setIndicatorOpen(false)}>×</button>
          </div>
          <div className="space-y-2 p-3 text-xs">
            <label className="flex items-center justify-between rounded border border-line bg-ink-900 px-2 py-2">
              <span>Simple Moving Average (SMA)</span>
              <input type="checkbox" checked={showSma} onChange={(e) => setShowSma(e.target.checked)} />
            </label>
            <label className="chart-disabled-surface flex items-center justify-between rounded border border-line px-2 py-2 text-fgdim" title="Not enabled in this phase">
              <span>Exponential Moving Average (EMA)</span>
              <input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} disabled />
            </label>
            <div className="chart-disabled-surface rounded border border-line px-2 py-1 text-2xs text-fgdim">
              EMA is not enabled in this phase.
            </div>
            <button
              onClick={() => setIndicatorOpen(false)}
              className="w-full rounded border border-line px-2 py-1 text-fgdim hover:bg-ink-700 hover:text-fg"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
