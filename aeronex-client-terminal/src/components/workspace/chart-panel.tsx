"use client";
import * as React from "react";
import {
  Crosshair, Minus, Plus, LineChart, CandlestickChart as CandleIcon,
  PencilRuler, MousePointer2, Settings2, BarChart2, AreaChart,
} from "lucide-react";
import { CandlestickChart, type ChartMode } from "@/components/chart/candlestick-chart";
import { useShell } from "@/components/shell/shell-context";
import { cn } from "@/lib/cn";
import { TradeTicket } from "./trade-ticket";
import { useSSE } from "@/lib/use-sse";
import { useApi } from "@/lib/use-api";
import type { Candle, ChartAnnotation, ChartPoint } from "@/types";

type QuoteTick = { symbol: string; bid: number; ask: number; t: number };
type WindowLayout = "single" | "tile" | "cascade";

const TIMEFRAMES = ["M1","M5","M15","H1","H4","D1","W1"] as const;

// Map UI timeframe labels to API tf parameter values
const TF_MAP: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1w",
};

type DrawingTool = "pointer" | "crosshair" | "trendline" | "hline" | "rect" | "fib";

export function ChartPanel() {
  const { activeSymbol, timeframe, setTimeframe, setActiveSymbol } = useShell();
  const canonicalSymbol = React.useMemo(() => activeSymbol.toUpperCase(), [activeSymbol]);
  const { data: symbolsData } = useApi<Array<{ code: string; description: string; digits?: number }>>("/api/symbols");
  const symMeta = symbolsData?.find((s) => s.code === canonicalSymbol);
  const [tickets, setTickets] = React.useState<string[]>([activeSymbol]);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [ticketSide, setTicketSide] = React.useState<"BUY" | "SELL" | undefined>(undefined);
  const [cardSide, setCardSide] = React.useState<"BUY" | "SELL">("BUY");
  const [cardVolume, setCardVolume] = React.useState("0.10");
  const [cardTp, setCardTp] = React.useState("");
  const [cardSl, setCardSl] = React.useState("");
  const [drawingTool, setDrawingTool] = React.useState<DrawingTool>("pointer");
  const [chartMode, setChartMode] = React.useState<ChartMode>("candles");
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
  // Fetch OHLC candles from API.
  //
  // Why we DON'T use `useApi` for this anymore:
  //   useApi is one-shot — it only re-fires when its `path` argument changes.
  //   That means the chart loads on mount and then never updates, even though
  //   the underlying market is moving every second. We now run an explicit
  //   poll every CHART_REFRESH_MS so the last bar advances live and the
  //   "Loading chart data…" placeholder also has a chance to recover after a
  //   transient 503 (which used to leave the chart stuck until the user
  //   manually changed symbol/timeframe).
  //
  // 30s cadence matches the mobile `useOhlc` hook (aeronex-mobile-v2/
  // src/hooks/use-quotes.ts: OHLC_POLL_MS = 30_000) and is consistent with
  // Twelve Data basic-tier's 1-minute bar cadence — polling faster would
  // just burn credits without returning a new candle.
  const apiTf = TF_MAP[timeframe] ?? "1h";
  const CHART_REFRESH_MS = 30_000;
  const [candles, setCandles] = React.useState<Candle[]>([]);

  // Clear candles immediately when symbol or timeframe changes so stale data
  // is not shown while the next fetch is in flight.
  React.useEffect(() => {
    setCandles([]);
  }, [canonicalSymbol, apiTf]);

  React.useEffect(() => {
    let alive = true;
    const url = `/api/ohlc?symbol=${canonicalSymbol}&tf=${apiTf}&limit=200`;
    const fetchOnce = async () => {
      try {
        const r = await fetch(url, { cache: "no-store", credentials: "include" });
        if (!alive) return;
        if (!r.ok) return;
        const body = (await r.json()) as { symbol: string; tf: string; bars: Candle[] };
        if (alive && body?.bars?.length) setCandles(body.bars);
      } catch {
        /* network blip — next tick will retry */
      }
    };
    fetchOnce();
    const id = setInterval(fetchOnce, CHART_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [canonicalSymbol, apiTf]);

  React.useEffect(() => {
    setTickets((t) => (t.includes(activeSymbol) ? t : [...t, activeSymbol]));
  }, [activeSymbol]);

  React.useEffect(() => {
    setHoverPoint(null);
    setDraftAnnotation(null);
  }, [canonicalSymbol, drawingTool]);

  function closeTab(sym: string, e: React.MouseEvent) {
    e.stopPropagation();
    setTickets((t) => {
      const next = t.filter((x) => x !== sym);
      if (sym === activeSymbol && next.length > 0) setActiveSymbol?.(next[next.length - 1]);
      return next.length > 0 ? next : t; // always keep at least one tab
    });
  }

  // Live quotes via SSE — latest tick for the active symbol.
  const { data: ticks, status: sseStatus } = useSSE<QuoteTick[]>(`/api/quotes/stream?symbols=${encodeURIComponent(canonicalSymbol)}&hz=2`, "quote");
  React.useEffect(() => {
    if (!ticks || ticks.length === 0) return;
    const tick = ticks.find((x) => x.symbol === canonicalSymbol);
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
  }, [ticks, canonicalSymbol]);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const markers = [...alertMarkers];
  const activeAnnotations = annotationsBySymbol[canonicalSymbol] ?? [];
  const pendingSupported = false;
  const spread = live ? Math.max(0, live.ask - live.bid) : null;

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

  const openTradeFromPostcard = React.useCallback(() => {
    setTicketSide(cardSide);
    setTicketOpen(true);
    setToast(`${cardSide === "BUY" ? "Buy" : "Sell"} context ready for ${activeSymbol}`);
  }, [activeSymbol, cardSide]);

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
      [canonicalSymbol]: [...(prev[canonicalSymbol] ?? []), annotation],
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
    const chartHeight = compact ? 260 : 540;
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
        : "relative h-full";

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
            crosshair={isActive && (drawingTool === "crosshair" || drawingTool === "pointer")}
            activePoint={isActive ? hoverPoint : null}
            viewCommand={isActive ? viewCommand ?? undefined : undefined}
            onPointSelect={isActive ? handleChartPointSelect : undefined}
            onPointHover={isActive ? handleChartPointHover : undefined}
            height={chartHeight}
            timeframeLabel={timeframe}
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
      <div className="flex items-center overflow-x-auto border-b border-line bg-ink-800 whitespace-nowrap">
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

      {/* Chart header strip (Slice A) */}
      <div data-testid="chart-header-strip" className="flex items-center justify-between border-b border-line bg-ink-900 px-3 py-2">
        <div className="min-w-0 flex items-baseline gap-2 whitespace-nowrap">
          <span className="text-[15px] font-semibold leading-5 text-fg">{activeSymbol}</span>
          {symMeta?.description ? (
            <span className="max-w-[260px] truncate text-[11px] leading-4 text-fgdim" title={symMeta.description}>
              {symMeta.description}
            </span>
          ) : null}
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-3 whitespace-nowrap">
          <span className="text-[11px] text-fgdim">
            Bid <span className="text-[12px] font-medium text-bad">{live ? live.bid.toFixed(symMeta?.digits ?? 5) : "—"}</span>
          </span>
          <span className="text-[11px] text-fgdim">
            Ask <span className="text-[12px] font-medium text-good">{live ? live.ask.toFixed(symMeta?.digits ?? 5) : "—"}</span>
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] leading-4",
              sseStatus === "open"
                ? "border-good/30 bg-good/10 text-good"
                : sseStatus === "connecting"
                ? "border-warn/30 bg-warn/10 text-warn"
                : "border-bad/30 bg-bad/10 text-bad"
            )}
            title={`stream ${sseStatus}`}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", sseStatus === "open" ? "bg-good" : sseStatus === "connecting" ? "bg-warn" : "bg-bad")} />
            {sseStatus === "open" ? "LIVE" : sseStatus === "connecting" ? "SYNC" : "OFF"}
          </span>
        </div>
      </div>

      {/* Toolbar controls */}
      <div data-testid="chart-toolbar" className="flex items-center justify-start border-b border-line bg-ink-900 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={cn(
                "rounded border px-2 py-0.5 text-xs",
                timeframe === tf
                  ? "border-brand-500/40 bg-brand-500/10 text-brand-400"
                  : "border-line bg-ink-700 text-fgdim hover:text-fg"
              )}
            >
              {tf}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-line" />
          <button onClick={() => setChartMode("candles")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "candles" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Candles"><CandleIcon className="h-4 w-4" /></button>
          <button onClick={() => setChartMode("line")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "line" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Line"><LineChart className="h-4 w-4" /></button>
          <button onClick={() => setChartMode("bar")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "bar" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Bars"><BarChart2 className="h-4 w-4" /></button>
          <button onClick={() => setChartMode("heikin")} className={cn("rounded px-1.5 py-0.5 text-xs font-semibold hover:bg-ink-700 hover:text-fg", chartMode === "heikin" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Heikin Ashi">HA</button>
          <button onClick={() => setChartMode("area")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", chartMode === "area" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Area"><AreaChart className="h-4 w-4" /></button>
          <button onClick={() => setDrawingTool((t) => (t === "crosshair" ? "pointer" : "crosshair"))} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "crosshair" ? "bg-brand-500/20 text-brand-300 ring-1 ring-brand-500/40" : "text-fgdim")} title="Crosshair"><Crosshair className="h-4 w-4" /></button>
          <button onClick={() => setDrawingTool("trendline")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "trendline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Trendline"><PencilRuler className="h-4 w-4" /></button>
          <button onClick={() => setDrawingTool("pointer")} className={cn("rounded p-1 hover:bg-ink-700 hover:text-fg", drawingTool === "pointer" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Pointer"><MousePointer2 className="h-4 w-4" /></button>
          <button onClick={() => setDrawingTool("hline")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "hline" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Horizontal line">H-Line</button>
          <button onClick={() => setDrawingTool("rect")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "rect" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Rectangle">Rect</button>
          <button onClick={() => setDrawingTool("fib")} className={cn("rounded px-1.5 py-0.5 text-xs hover:bg-ink-700 hover:text-fg", drawingTool === "fib" ? "bg-brand-500/20 text-brand-300" : "text-fgdim")} title="Fibonacci retracement">Fib</button>
          <button onClick={() => { setAnnotationsBySymbol((prev) => ({ ...prev, [activeSymbol]: [] })); setDraftAnnotation(null); setToast("Chart drawings cleared"); }} className="rounded px-1.5 py-0.5 text-xs text-fgdim hover:bg-ink-700 hover:text-fg" title="Clear drawings">Clear</button>
          <button onClick={zoomIn} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom in"><Plus className="h-4 w-4" /></button>
          <button onClick={zoomOut} className="rounded p-1 text-fgdim hover:bg-ink-700 hover:text-fg" title="Zoom out"><Minus className="h-4 w-4" /></button>
        </div>
      </div>

      {/* Chart windows + utility rail + trade context */}
      <div className="flex flex-1 min-h-0 gap-2 overflow-hidden px-2 pb-2 pt-2.5">
        <aside
          data-testid="chart-icon-rail"
          className="chart-mini-rail mt-1.5 flex w-10 shrink-0 flex-col items-center gap-1 rounded border border-line bg-ink-900/95 px-1 py-2"
          aria-label="Chart indicator rail"
        >
          <button
            onClick={() => setIndicatorOpen(true)}
            title="Indicators"
            aria-label="Indicators"
            className={cn(
              "chart-mini-rail-btn flex h-7 w-7 items-center justify-center rounded border border-line/80 text-fgdim transition-colors hover:bg-ink-700 hover:text-fg",
              (showSma || showEma) && "border-brand-500/40 bg-brand-500/10 text-brand-300"
            )}
          >
            <Settings2 className="h-[17px] w-[17px]" />
          </button>
          <span className={cn("mt-1 h-1.5 w-1.5 rounded-full", (showSma || showEma) ? "bg-brand-400" : "bg-fgdim/60")} />
        </aside>

        <div className={cn("relative min-w-0 flex-1 overflow-x-hidden overflow-y-visible rounded border border-line bg-ink-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]", drawingTool !== "pointer" && "cursor-crosshair")}>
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
            <div className="pointer-events-none absolute right-2 top-2 rounded border border-brand-500/40 bg-brand-500/10 px-2 py-0.5 text-2xs font-semibold uppercase tracking-wider text-brand-300">
              {drawingTool} tool active — click on chart to place
            </div>
          )}
        </div>

        <aside
          data-testid="trade-context-postcard"
          // overflow-y-auto + min-h-0 = panel scrolls internally when the
          // browser is zoomed and the content (Buy/Sell, volume, TP/SL,
          // Place Buy button) would otherwise be clipped below the
          // workspace. Without this, the bottom of the form became
          // unreachable at >= 110% zoom. The min-h-0 is required for
          // overflow to work on a flex child whose parent uses h-full.
          className="trade-context-card mt-2.5 hidden min-h-0 w-[248px] shrink-0 overflow-y-auto rounded border border-line bg-ink-900/90 p-2 lg:flex"
          aria-label="Trade context postcard"
        >
          <div className="trade-context-card__inner flex h-full w-full flex-col rounded border border-line/80 bg-gradient-to-b from-ink-800 to-ink-900 px-2.5 py-2">
            <div className="trade-context-card__header mb-2 border-b border-line/70 pb-1.5">
              <div className="trade-context-card__eyebrow text-[10px] font-semibold uppercase tracking-[0.12em] text-fgdim">Trade Context</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="trade-context-card__symbol truncate text-[15px] font-semibold text-fg">{activeSymbol}</span>
                <span className="trade-context-card__timeframe rounded border border-line/80 bg-ink-900 px-1.5 py-0.5 text-[10px] text-fgdim">{timeframe}</span>
              </div>
            </div>

            <div className="trade-context-card__mode-row mb-2 grid grid-cols-2 rounded border border-line/80 bg-ink-900 p-0.5">
              <button
                type="button"
                className="trade-context-card__mode-button trade-context-card__mode-button--active rounded border border-brand-500/30 bg-brand-500/10 px-2 py-1 text-[11px] font-semibold text-brand-300"
              >
                Market
              </button>
              <button
                type="button"
                disabled
                title="Pending orders stay in the canonical order ticket and are not enabled from this panel."
                className="trade-context-card__mode-button rounded px-2 py-1 text-[11px] font-semibold text-fgdim/70 opacity-70"
              >
                Pending
              </button>
            </div>

            <div className="trade-context-card__side-row mb-2 grid grid-cols-2 rounded border border-line/80 bg-ink-900 p-0.5">
              <button
                onClick={() => setCardSide("BUY")}
                className={cn(
                  "trade-context-card__side-button rounded px-2 py-1 text-[11.5px] font-semibold transition-colors",
                  cardSide === "BUY" ? "border border-good/30 bg-good/15 text-good trade-context-card__side-button--active-buy" : "text-fgdim hover:text-fg"
                )}
              >
                Buy
              </button>
              <button
                onClick={() => setCardSide("SELL")}
                className={cn(
                  "trade-context-card__side-button rounded px-2 py-1 text-[11.5px] font-semibold transition-colors",
                  cardSide === "SELL" ? "border border-bad/30 bg-bad/15 text-bad trade-context-card__side-button--active-sell" : "text-fgdim hover:text-fg"
                )}
              >
                Sell
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block">
                <span className="trade-context-card__label mb-0.5 block text-[11px] text-fgdim">Volume (lots)</span>
                <input
                  value={cardVolume}
                  onChange={(e) => setCardVolume(e.target.value)}
                  inputMode="decimal"
                  className="trade-context-card__input h-7.5 w-full rounded border border-line bg-ink-900 px-2 text-[12px] text-fg outline-none"
                />
                <div className="mt-1 flex items-center gap-1">
                  {['0.10', '0.50', '1.00'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCardVolume(preset)}
                      className={cn(
                        "trade-context-card__preset rounded border px-1.5 py-0.5 text-[10px]",
                        cardVolume === preset ? "border-brand-500/40 bg-brand-500/10 text-brand-300" : "border-line bg-ink-800 text-fgdim hover:text-fg"
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </label>

              <div className="trade-context-card__bracket rounded border border-line/70 bg-ink-900/60 p-1.5">
                <div className="mb-1 flex items-center justify-between text-[10px] text-fgdim">
                  <span className="trade-context-card__label uppercase tracking-[0.08em]">Bracket Controls</span>
                  <span className="trade-context-card__helper mono-tab">Ticket review</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 items-start">
                  <label className="block">
                  <span className="trade-context-card__label mb-0.5 block text-[11px] text-fgdim">TP</span>
                  <input
                    value={cardTp}
                    onChange={(e) => setCardTp(e.target.value)}
                    className="trade-context-card__input h-7.5 w-full rounded border border-line bg-ink-900 px-2 text-[12px] text-fg outline-none"
                    placeholder="Optional"
                  />
                  </label>
                  <label className="block">
                  <span className="trade-context-card__label mb-0.5 block text-[11px] text-fgdim">SL</span>
                  <input
                    value={cardSl}
                    onChange={(e) => setCardSl(e.target.value)}
                    className="trade-context-card__input h-7.5 w-full rounded border border-line bg-ink-900 px-2 text-[12px] text-fg outline-none"
                    placeholder="Optional"
                  />
                  </label>
                </div>
                <p className="trade-context-card__helper mt-1 text-[10px] leading-4 text-fgdim">SL and TP stay optional here. Final validation happens in the order ticket.</p>
              </div>
            </div>

            <button
              onClick={openTradeFromPostcard}
              className={cn(
                "trade-context-card__cta mt-2 h-8 rounded border text-[12px] font-semibold tracking-[0.01em] transition-colors",
                cardSide === "BUY"
                  ? "border-good/40 bg-good/12 text-good hover:bg-good/20"
                  : "border-bad/40 bg-bad/12 text-bad hover:bg-bad/20"
              )}
            >
              {cardSide === "BUY" ? "Place Buy" : "Place Sell"}
            </button>

            <div className="trade-context-card__footer mt-1 space-y-1 text-[10.5px] text-fgdim">
              <p className="trade-context-card__helper">Review and confirm in the canonical order ticket.</p>
              <div className="trade-context-card__meta flex items-center justify-between gap-2 rounded border border-line/70 bg-ink-900/60 px-2 py-1">
                <span>{pendingSupported ? "Pending available" : "Pending opens only in ticket"}</span>
                <span className="mono-tab">{spread != null ? `Spread ${spread.toFixed(symMeta?.digits ?? 5)}` : "Spread —"}</span>
              </div>
            </div>
          </div>
        </aside>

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
        <div className="absolute left-14 top-32 z-20 w-80 rounded border border-line bg-ink-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2 text-xs font-semibold">
            <span>Indicator Selector</span>
            <button className="text-fgdim hover:text-fg" onClick={() => setIndicatorOpen(false)}>×</button>
          </div>
          <div className="space-y-2 p-3 text-xs">
            <div className="rounded border border-line/70 bg-ink-900 px-2 py-1.5 text-2xs text-fgdim">
              Available now: SMA. EMA is reserved for a later phase.
            </div>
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
