"use client";
import * as React from "react";
import {
  Crosshair, Maximize2, Minus, Plus, LineChart, CandlestickChart as CandleIcon,
  PencilRuler, MousePointer2, Bell, Settings2, BarChart2,
} from "lucide-react";
import { CandlestickChart } from "@/components/chart/candlestick-chart";
import { useShell } from "@/components/shell/shell-context";
import { TradeTicket } from "./trade-ticket";
import { useSSE } from "@/lib/use-sse";
import { useApi } from "@/lib/use-api";
import type { Candle, ChartAnnotation, ChartPoint } from "@/types";

type QuoteTick = { symbol: string; bid: number; ask: number; t: number };
type WindowLayout = "single" | "tile" | "cascade";

// Helper for control button styling
const cBtn = (active: boolean) => ({
  borderRadius: 4,
  padding: "2px 6px",
  fontSize: 10,
  background: active ? "var(--accent-dim)" : "transparent",
  color: active ? "var(--accent)" : "var(--fg-2)",
  border: active ? "1px solid oklch(0.72 0.17 45 / .35)" : "1px solid transparent",
  cursor: "pointer" as const,
});

// Map UI timeframe labels to API tf parameter values
const TF_MAP: Record<string, string> = {
  M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1d",
};

type DrawingTool = "pointer" | "crosshair" | "trendline" | "hline" | "rect" | "fib";

export function ChartPanel() {
  const { activeSymbol, timeframe, setTimeframe, setActiveSymbol } = useShell();
  const { data: symbolsData } = useApi<Array<{ code: string; description: string; digits?: number }>>("/api/symbols");
  const symMeta = symbolsData?.find((s) => s.code === activeSymbol);
  const [tickets, setTickets] = React.useState<string[]>([activeSymbol]);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [ticketSide, setTicketSide] = React.useState<"BUY" | "SELL" | undefined>(undefined);
  const [drawingTool, setDrawingTool] = React.useState<DrawingTool>("pointer");
  const [chartMode, setChartMode] = React.useState<"candles" | "line" | "bar">("candles");
  const [showSma, setShowSma] = React.useState(false);
  const [showEma, setShowEma] = React.useState(false);
  const [visibleBars, setVisibleBars] = React.useState(120);
  const [alertMarkers, setAlertMarkers] = React.useState<Array<{ price: number; kind: "ALERT"; label?: string }>>([]);
  const [toast, setToast] = React.useState<string | null>(null);
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [alertOpen, setAlertOpen] = React.useState(false);
  const [indicatorOpen, setIndicatorOpen] = React.useState(false);
  const [alertPrice, setAlertPrice] = React.useState("");
  const [calcVolume, setCalcVolume] = React.useState("0.10");
  const [calcLeverage, setCalcLeverage] = React.useState("200");
  const [live, setLive] = React.useState<{ bid: number; ask: number; t: number } | null>(null);
  const [windowLayout, setWindowLayout] = React.useState<WindowLayout>("single");
  const [maximizedTicket, setMaximizedTicket] = React.useState<string | null>(null);
  const [annotationsBySymbol, setAnnotationsBySymbol] = React.useState<Record<string, ChartAnnotation[]>>({});
  const [hoverPoint, setHoverPoint] = React.useState<ChartPoint | null>(null);
  const [draftAnnotation, setDraftAnnotation] = React.useState<ChartAnnotation | null>(null);

  // Fetch OHLC candles from API — re-fetches when symbol or timeframe changes
  const apiTf = TF_MAP[timeframe] ?? "1h";
  const { data: ohlcData } = useApi<{ symbol: string; tf: string; bars: Candle[] }>(
    `/api/ohlc?symbol=${activeSymbol}&tf=${apiTf}&limit=200`
  );
  const [candles, setCandles] = React.useState<Candle[]>([]);
  React.useEffect(() => {
    setCandles(ohlcData?.bars ?? []);
  }, [ohlcData]);

  // Listen for global toolbar/menu events
  React.useEffect(() => {
    const mapTf: Record<string, typeof timeframe> = {
      "1m": "M1", "5m": "M5", "15m": "M15", "1h": "H1", "4h": "H4", "1d": "D1",
    };

    const onTradeTicket = (e: Event) => {
      const detail = (e as CustomEvent<{ side?: "buy" | "sell" } | undefined>).detail;
      if (detail?.side === "buy") setTicketSide("BUY");
      else if (detail?.side === "sell") setTicketSide("SELL");
      else setTicketSide(undefined);
      setTicketOpen(true);
    };
    const onChartMode = (e: Event) => {
      const mode = (e as CustomEvent<"candle" | "line" | "bar">).detail;
      if (!mode) return;
      setChartMode(mode === "candle" ? "candles" : mode);
    };
    const onChartZoom = (e: Event) => {
      const dir = (e as CustomEvent<"in" | "out">).detail;
      if (dir === "in") setVisibleBars((v) => Math.max(40, v - 20));
      if (dir === "out") setVisibleBars((v) => Math.min(200, v + 20));
    };
    const onChartCrosshair = () => {
      setDrawingTool((t) => (t === "crosshair" ? "pointer" : "crosshair"));
    };
    const onChartAlert = () => {
      const p = live ? Number(((live.bid + live.ask) / 2).toFixed(5)) : (candles[candles.length - 1]?.c ?? 0);
      setAlertPrice(p > 0 ? p.toFixed(5) : "");
      setAlertOpen(true);
    };
    const onChartIndicator = () => setIndicatorOpen(true);
    const onChartTf = (e: Event) => {
      const tf = (e as CustomEvent<string>).detail;
      if (tf && mapTf[tf]) setTimeframe(mapTf[tf]);
    };
    const onOpenCalc = () => setCalcOpen(true);
    const onOpenAlerts = () => setAlertOpen(true);
    const onWindowLayout = (e: Event) => {
      const layout = (e as CustomEvent<WindowLayout>).detail;
      if (!layout) return;
      setWindowLayout(layout);
      setMaximizedTicket(null);
    };
    const onChartDraw = () => {
      setDrawingTool((t) => {
        const tools: DrawingTool[] = ["trendline", "hline", "rect", "fib", "pointer"];
        const idx = tools.indexOf(t);
        return idx >= 0 && idx < tools.length - 1 ? tools[idx + 1] : tools[0];
      });
    };
    const onChartFullscreen = () => {
      const el = document.querySelector("[data-chart-root]");
      if (el && document.fullscreenElement !== el) {
        el.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };
    const onWindowMax = () => {
      setMaximizedTicket(activeSymbol);
    };
    const onWindowRestore = () => {
      setMaximizedTicket(null);
      setWindowLayout("single");
    };

    window.addEventListener("open-trade-ticket", onTradeTicket as EventListener);
    window.addEventListener("chart-mode", onChartMode as EventListener);
    window.addEventListener("chart-zoom", onChartZoom as EventListener);
    window.addEventListener("chart-crosshair", onChartCrosshair as EventListener);
    window.addEventListener("chart-add-alert", onChartAlert as EventListener);
    window.addEventListener("chart-indicator", onChartIndicator as EventListener);
    window.addEventListener("chart-tf", onChartTf as EventListener);
    window.addEventListener("open-trade-calculator", onOpenCalc as EventListener);
    window.addEventListener("open-alert-manager", onOpenAlerts as EventListener);
    window.addEventListener("chart-draw", onChartDraw as EventListener);
    window.addEventListener("chart-fullscreen", onChartFullscreen as EventListener);
    window.addEventListener("window-layout", onWindowLayout as EventListener);
    window.addEventListener("window-maximize-active", onWindowMax as EventListener);
    window.addEventListener("window-restore-all", onWindowRestore as EventListener);

    return () => {
      window.removeEventListener("open-trade-ticket", onTradeTicket as EventListener);
      window.removeEventListener("chart-mode", onChartMode as EventListener);
      window.removeEventListener("chart-zoom", onChartZoom as EventListener);
      window.removeEventListener("chart-crosshair", onChartCrosshair as EventListener);
      window.removeEventListener("chart-add-alert", onChartAlert as EventListener);
      window.removeEventListener("chart-indicator", onChartIndicator as EventListener);
      window.removeEventListener("chart-tf", onChartTf as EventListener);
      window.removeEventListener("open-trade-calculator", onOpenCalc as EventListener);
      window.removeEventListener("open-alert-manager", onOpenAlerts as EventListener);
      window.removeEventListener("chart-draw", onChartDraw as EventListener);
      window.removeEventListener("chart-fullscreen", onChartFullscreen as EventListener);
      window.removeEventListener("window-layout", onWindowLayout as EventListener);
      window.removeEventListener("window-maximize-active", onWindowMax as EventListener);
      window.removeEventListener("window-restore-all", onWindowRestore as EventListener);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSymbol, live, setTimeframe, timeframe]);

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

  const zoomIn = () => setVisibleBars((v) => Math.max(40, v - 20));
  const zoomOut = () => setVisibleBars((v) => Math.min(200, v + 20));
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

  const displayCandles = candles.slice(-visibleBars);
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
    const cascadePositions = [
      { left: 8, top: 8, zIndex: 30 },
      { left: 32, top: 28, zIndex: 40 },
      { left: 56, top: 48, zIndex: 50 },
      { left: 80, top: 64, zIndex: 60 },
    ];
    const cascadePos = cascadePositions[index] ?? cascadePositions[0];

    const cardStyle = windowLayout === "cascade"
      ? {
          position: "absolute" as const,
          overflow: "hidden",
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-0)",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
          left: cascadePos.left,
          top: cascadePos.top,
          zIndex: cascadePos.zIndex,
          height: `calc(100% - ${14 + (cascadePos.left - 8)}px)`,
          width: `calc(100% - ${14 + (cascadePos.left - 8)}px)`,
        }
      : windowLayout === "tile"
      ? {
          position: "relative" as const,
          overflow: "hidden",
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-0)",
        }
      : {
          position: "relative" as const,
          height: "100%",
          overflow: "hidden",
        };

    return (
      <div key={symbol} style={cardStyle}>
        {(windowLayout !== "single" || maximizedTicket) && (
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid var(--line)",
            padding: "4px 8px",
            fontSize: 10,
            background: isActive ? "var(--bg-2)" : "var(--bg-1)",
            color: isActive ? "var(--fg-0)" : "var(--fg-2)",
          }}>
            <button
              onClick={() => setActiveSymbol(symbol)}
              style={{
                fontWeight: 600,
                background: "transparent",
                border: "none",
                color: "inherit",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "var(--fg-0)")}
              onMouseLeave={(e) => (e.currentTarget.style.color = isActive ? "var(--fg-0)" : "var(--fg-2)")}
              title="Activate chart"
            >
              {symbol} {timeframe}
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                onClick={() => { setActiveSymbol(symbol); setMaximizedTicket(symbol); }}
                style={{
                  borderRadius: 4,
                  padding: 4,
                  background: "transparent",
                  border: "none",
                  color: "inherit",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-3)"; e.currentTarget.style.color = "var(--fg-0)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = isActive ? "var(--fg-0)" : "var(--fg-2)"; }}
                title="Maximize"
              >
                □
              </button>
              {maximizedTicket && (
                <button
                  onClick={() => setMaximizedTicket(null)}
                  style={{
                    borderRadius: 4,
                    padding: 4,
                    background: "transparent",
                    border: "none",
                    color: "inherit",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-3)"; e.currentTarget.style.color = "var(--fg-0)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = isActive ? "var(--fg-0)" : "var(--fg-2)"; }}
                  title="Restore"
                >
                  ▣
                </button>
              )}
            </div>
          </div>
        )}
        {displayCandles.length > 0 ? (
          <CandlestickChart
            candles={displayCandles}
            markers={isActive ? markers : []}
            annotations={isActive ? activeAnnotations : []}
            draftAnnotation={isActive ? draftAnnotation : null}
            crosshair={isActive && drawingTool === "crosshair"}
            activePoint={isActive ? hoverPoint : null}
            onPointSelect={isActive ? handleChartPointSelect : undefined}
            onPointHover={isActive ? handleChartPointHover : undefined}
            height={chartHeight}
            mode={chartMode}
            showSma={showSma && isActive}
          />
        ) : (
          <div style={{
            display: "flex",
            height: "100%",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 12,
            color: "var(--fg-2)",
          }}>
            Loading chart data…
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-chart-root style={{ display: "flex", height: "100%", flexDirection: "column" }}>
      {/* Symbol tabs */}
      <div style={{
        display: "flex",
        alignItems: "center",
        borderBottom: "1px solid var(--line)",
        background: "var(--bg-1)",
      }}>
        {tickets.map((t) => (
          <button
            key={t}
            onClick={() => setActiveSymbol(t)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              borderRight: "1px solid var(--line)",
              padding: "6px 12px",
              fontSize: 12,
              background: t === activeSymbol ? "var(--bg-0)" : "transparent",
              color: t === activeSymbol ? "var(--fg-0)" : "var(--fg-2)",
              border: "none",
              cursor: "pointer",
              transition: "color 0.2s",
            }}
            onMouseEnter={(e) => {
              if (t !== activeSymbol) e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              if (t !== activeSymbol) e.currentTarget.style.color = "var(--fg-2)";
            }}
          >
            {t}
            <span style={{ fontSize: 10, color: "var(--fg-2)" }}>{timeframe}</span>
            {tickets.length > 1 && (
              <span
                onClick={(e) => closeTab(t, e)}
                style={{
                  marginLeft: 4,
                  borderRadius: 4,
                  padding: 4,
                  color: "var(--fg-2)",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-2)"; e.currentTarget.style.color = "var(--fg-0)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--fg-2)"; }}
                title="Close tab"
              >×</span>
            )}
          </button>
        ))}
        <button
          style={{
            padding: "0 8px",
            color: "var(--fg-2)",
            background: "transparent",
            border: "none",
            cursor: "pointer",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--fg-0)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = "var(--fg-2)"; }}
          title="Add tab — pick next popular symbol"
          onClick={() => {
            const next = symbolsData?.find((s) => !tickets.includes(s.code));
            if (next) { setTickets((t) => [...t, next.code]); setActiveSymbol(next.code); }
          }}
        >+</button>
      </div>

      {/* Toolbar */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid var(--line)",
        background: "var(--bg-0)",
        padding: "4px 8px",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{activeSymbol}</span>
            {symMeta && <span style={{ fontSize: 10, color: "var(--fg-2)" }}>{symMeta.description}</span>}
            <span style={{ color: "var(--sell)" }}>{live ? live.bid.toFixed(symMeta?.digits ?? 5) : "—"}</span>
            <span style={{ color: "var(--buy)" }}>{live ? live.ask.toFixed(symMeta?.digits ?? 5) : "—"}</span>
            <span
              style={{
                marginLeft: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                borderRadius: 4,
                padding: "2px 6px",
                fontSize: 10,
                background:
                  sseStatus === "open"
                    ? "var(--buy-dim)"
                    : sseStatus === "connecting"
                    ? "var(--accent-dim)"
                    : "var(--sell-dim)",
                color:
                  sseStatus === "open"
                    ? "var(--buy)"
                    : sseStatus === "connecting"
                    ? "var(--accent)"
                    : "var(--sell)",
              }}
              title={`stream ${sseStatus}`}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background:
                    sseStatus === "open"
                      ? "var(--buy)"
                      : sseStatus === "connecting"
                      ? "var(--accent)"
                      : "var(--sell)",
                }}
              />
              {sseStatus === "open" ? "LIVE" : sseStatus === "connecting" ? "…" : "OFF"}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button onClick={() => setChartMode("candles")} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: chartMode === "candles" ? "var(--accent-dim)" : "transparent",
            color: chartMode === "candles" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (chartMode !== "candles") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (chartMode !== "candles") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Candles"><CandleIcon className="h-3.5 w-3.5" /></button>
          <button onClick={() => setChartMode("line")} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: chartMode === "line" ? "var(--accent-dim)" : "transparent",
            color: chartMode === "line" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (chartMode !== "line") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (chartMode !== "line") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Line"><LineChart className="h-3.5 w-3.5" /></button>
          <button onClick={() => setChartMode("bar")} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: chartMode === "bar" ? "var(--accent-dim)" : "transparent",
            color: chartMode === "bar" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (chartMode !== "bar") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (chartMode !== "bar") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Bar"><BarChart2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool((t) => (t === "crosshair" ? "pointer" : "crosshair"))} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: drawingTool === "crosshair" ? "var(--accent-dim)" : "transparent",
            color: drawingTool === "crosshair" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (drawingTool !== "crosshair") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "crosshair") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Crosshair"><Crosshair className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("trendline")} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: drawingTool === "trendline" ? "var(--accent-dim)" : "transparent",
            color: drawingTool === "trendline" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (drawingTool !== "trendline") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "trendline") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Trendline"><PencilRuler className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("pointer")} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: drawingTool === "pointer" ? "var(--accent-dim)" : "transparent",
            color: drawingTool === "pointer" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (drawingTool !== "pointer") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "pointer") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Pointer"><MousePointer2 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool("hline")} style={cBtn(drawingTool === "hline")}
            onMouseEnter={(e) => {
              if (drawingTool !== "hline") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "hline") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Horizontal line">H-Line</button>
          <button onClick={() => setDrawingTool("rect")} style={cBtn(drawingTool === "rect")}
            onMouseEnter={(e) => {
              if (drawingTool !== "rect") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "rect") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Rectangle">Rect</button>
          <button onClick={() => setDrawingTool("fib")} style={cBtn(drawingTool === "fib")}
            onMouseEnter={(e) => {
              if (drawingTool !== "fib") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "fib") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Fibonacci retracement">Fib</button>
          <button onClick={() => { setAnnotationsBySymbol((prev) => ({ ...prev, [activeSymbol]: [] })); setDraftAnnotation(null); setToast("Chart drawings cleared"); }} style={{
            borderRadius: 4,
            padding: "2px 6px",
            fontSize: 10,
            background: "transparent",
            color: "var(--fg-2)",
            border: "none",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Clear drawings">Clear</button>
          <button onClick={zoomIn} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
          <button onClick={zoomOut} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
          <button onClick={() => { const p = live ? Number(((live.bid + live.ask) / 2).toFixed(5)) : (candles[candles.length - 1]?.c ?? 0); setAlertPrice(p > 0 ? p.toFixed(5) : ""); setAlertOpen(true); }} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Alert"><Bell className="h-3.5 w-3.5" /></button>
          <button onClick={() => setIndicatorOpen(true)} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: (showSma || showEma) ? "var(--accent-dim)" : "transparent",
            color: (showSma || showEma) ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (!showSma && !showEma) {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (!showSma && !showEma) {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Indicators"><Settings2 className="h-3.5 w-3.5" /></button>
          <button onClick={enterFullscreen} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Full screen"><Maximize2 className="h-3.5 w-3.5" /></button>
          <div style={{ margin: "0 4px", width: 1, height: 16, background: "var(--line)" }} />
          <button style={{
            borderRadius: 4,
            padding: "2px 8px",
            fontSize: 12,
            fontWeight: 600,
            background: "var(--accent)",
            color: "white",
            border: "none",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = "0.9";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = "1";
            }}
            onClick={() => setTicketOpen(true)}>New Order</button>
        </div>
      </div>

      {/* Chart windows */}
      <div style={{
        position: "relative",
        flex: 1,
        overflow: "hidden",
        cursor: drawingTool !== "pointer" ? "crosshair" : "default",
      }}>
        <div style={{
          position: "absolute",
          right: 8,
          top: 8,
          zIndex: 30,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-1)",
          opacity: 0.95,
          padding: 4,
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
        }}>
          <button onClick={zoomIn} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
          <button onClick={zoomOut} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
          <button onClick={() => setDrawingTool((t) => (t === "crosshair" ? "pointer" : "crosshair"))} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: drawingTool === "crosshair" ? "var(--accent-dim)" : "transparent",
            color: drawingTool === "crosshair" ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (drawingTool !== "crosshair") {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (drawingTool !== "crosshair") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Crosshair"><Crosshair className="h-3.5 w-3.5" /></button>
          <button onClick={() => { const p = live ? Number(((live.bid + live.ask) / 2).toFixed(5)) : (candles[candles.length - 1]?.c ?? 0); setAlertPrice(p > 0 ? p.toFixed(5) : ""); setAlertOpen(true); }} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: "transparent",
            color: "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--bg-2)";
              e.currentTarget.style.color = "var(--fg-0)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--fg-2)";
            }}
            title="Alert"><Bell className="h-3.5 w-3.5" /></button>
          <button onClick={() => setIndicatorOpen(true)} style={{
            borderRadius: 4,
            padding: 4,
            border: "none",
            background: (showSma || showEma) ? "var(--accent-dim)" : "transparent",
            color: (showSma || showEma) ? "var(--accent)" : "var(--fg-2)",
            cursor: "pointer",
          }}
            onMouseEnter={(e) => {
              if (!showSma && !showEma) {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (!showSma && !showEma) {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }
            }}
            title="Indicator"><Settings2 className="h-3.5 w-3.5" /></button>
        </div>

        {windowLayout === "tile" && !maximizedTicket ? (
          <div style={{
            display: "grid",
            height: "100%",
            gridTemplateColumns: "repeat(auto-fit, minmax(50%, 1fr))",
            gap: 8,
            padding: 8,
          }}>
            {visibleWindowSymbols.map((symbol, index) => renderChartWindow(symbol, index))}
          </div>
        ) : windowLayout === "cascade" && !maximizedTicket ? (
          <div style={{
            position: "relative",
            height: "100%",
            padding: 8,
          }}>
            {visibleWindowSymbols.map((symbol, index) => renderChartWindow(symbol, index))}
          </div>
        ) : (
          renderChartWindow(visibleWindowSymbols[0], 0)
        )}
        {toast && (
          <div style={{
            position: "absolute",
            left: 12,
            top: 12,
            borderRadius: 4,
            border: "1px solid var(--line)",
            background: "var(--bg-1)",
            padding: "4px 8px",
            fontSize: 10,
            color: "var(--fg-0)",
          }}>
            {toast}
          </div>
        )}
        {drawingTool !== "pointer" && (
          <div style={{
            pointerEvents: "none",
            position: "absolute",
            bottom: 8,
            right: 8,
            borderRadius: 4,
            border: "1px solid oklch(0.72 0.17 45 / .35)",
            background: "var(--accent-dim)",
            padding: "2px 8px",
            fontSize: 10,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--accent)",
          }}>
            {drawingTool} tool active — click on chart to place
          </div>
        )}
      </div>

      {ticketOpen && <TradeTicket symbol={activeSymbol} initialSide={ticketSide} onClose={() => setTicketOpen(false)} />}

      {calcOpen && (
        <div style={{
          position: "absolute",
          right: 16,
          top: 80,
          zIndex: 20,
          width: 288,
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-1)",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid var(--line)",
            background: "var(--bg-2)",
            padding: "8px 12px",
            fontSize: 12,
            fontWeight: 600,
          }}>
            <span>Trade Calculator</span>
            <button style={{
              color: "var(--fg-2)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
            }}
              onMouseEnter={(e) => { e.currentTarget.style.color = "var(--fg-0)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--fg-2)"; }}
              onClick={() => setCalcOpen(false)}>×</button>
          </div>
          <div style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: 12,
            fontSize: 12,
          }}>
            <label style={{ display: "block" }}>
              <span style={{ color: "var(--fg-2)" }}>Volume (lots)</span>
              <input value={calcVolume} onChange={(e) => setCalcVolume(e.target.value)} style={{
                marginTop: 4,
                width: "100%",
                borderRadius: 4,
                border: "1px solid var(--line)",
                background: "var(--bg-2)",
                padding: "4px 8px",
                color: "var(--fg-0)",
              }} />
            </label>
            <label style={{ display: "block" }}>
              <span style={{ color: "var(--fg-2)" }}>Leverage</span>
              <input value={calcLeverage} onChange={(e) => setCalcLeverage(e.target.value)} style={{
                marginTop: 4,
                width: "100%",
                borderRadius: 4,
                border: "1px solid var(--line)",
                background: "var(--bg-2)",
                padding: "4px 8px",
                color: "var(--fg-0)",
              }} />
            </label>
            <div style={{
              borderRadius: 4,
              border: "1px solid var(--line)",
              background: "var(--bg-0)",
              padding: "8px",
              color: "var(--fg-2)",
            }}>
              Est. Margin: <span style={{ color: "var(--fg-0)" }}>${((Number(calcVolume) || 0) * 100000 / Math.max(Number(calcLeverage) || 1, 1)).toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {alertOpen && (
        <div style={{
          position: "absolute",
          right: 16,
          top: 224,
          zIndex: 20,
          width: 320,
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-1)",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid var(--line)",
            background: "var(--bg-2)",
            padding: "8px 12px",
            fontSize: 12,
            fontWeight: 600,
          }}>
            <span>Alert Manager</span>
            <button style={{
              color: "var(--fg-2)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
            }}
              onMouseEnter={(e) => { e.currentTarget.style.color = "var(--fg-0)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--fg-2)"; }}
              onClick={() => setAlertOpen(false)}>×</button>
          </div>
          <div style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            borderBottom: "1px solid var(--line)",
            padding: 8,
            fontSize: 12,
          }}>
            <label style={{ display: "block" }}>
              <span style={{ color: "var(--fg-2)" }}>Price</span>
              <input
                value={alertPrice}
                onChange={(e) => setAlertPrice(e.target.value)}
                placeholder="Enter alert price"
                style={{
                  marginTop: 4,
                  width: "100%",
                  borderRadius: 4,
                  border: "1px solid var(--line)",
                  background: "var(--bg-2)",
                  padding: "4px 8px",
                  color: "var(--fg-0)",
                }}
              />
            </label>
            <button
              onClick={() => addAlert(alertPrice)}
              style={{
                width: "100%",
                borderRadius: 4,
                border: "1px solid oklch(0.72 0.17 45 / .35)",
                background: "var(--accent-dim)",
                padding: "4px 8px",
                color: "var(--accent)",
                cursor: "pointer",
                fontSize: 12,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "oklch(0.72 0.17 45 / .15)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "var(--accent-dim)"; }}
            >
              Add Price Alert
            </button>
          </div>
          <div style={{
            maxHeight: 192,
            overflow: "auto",
            padding: 8,
            fontSize: 12,
          }}>
            {alertMarkers.length === 0 ? (
              <div style={{
                padding: "12px 8px",
                color: "var(--fg-2)",
              }}>No alerts set. Use toolbar bell to add one.</div>
            ) : (
              <ul style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                listStyle: "none",
              }}>
                {alertMarkers.map((m, i) => (
                  <li key={`${m.price}-${i}`} style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderRadius: 4,
                    border: "1px solid oklch(0.25 0.005 250 / .25)",
                    background: "var(--bg-0)",
                    padding: "4px 8px",
                  }}>
                    <span>{m.label ?? activeSymbol} @ {m.price.toFixed(5)}</span>
                    <button
                      style={{
                        color: "var(--sell)",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        textDecoration: "underline",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.opacity = "0.8"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.opacity = "1"; }}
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
        <div style={{
          position: "absolute",
          right: 16,
          top: 128,
          zIndex: 20,
          width: 320,
          borderRadius: 4,
          border: "1px solid var(--line)",
          background: "var(--bg-1)",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid var(--line)",
            background: "var(--bg-2)",
            padding: "8px 12px",
            fontSize: 12,
            fontWeight: 600,
          }}>
            <span>Indicator Selector</span>
            <button style={{
              color: "var(--fg-2)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
            }}
              onMouseEnter={(e) => { e.currentTarget.style.color = "var(--fg-0)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--fg-2)"; }}
              onClick={() => setIndicatorOpen(false)}>×</button>
          </div>
          <div style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: 12,
            fontSize: 12,
          }}>
            <label style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 4,
              border: "1px solid var(--line)",
              background: "var(--bg-0)",
              padding: "8px",
            }}>
              <span>Simple Moving Average (SMA)</span>
              <input type="checkbox" checked={showSma} onChange={(e) => setShowSma(e.target.checked)} />
            </label>
            <label style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 4,
              border: "1px solid oklch(0.25 0.005 250 / .2)",
              background: "rgba(0, 0, 0, 0.3)",
              padding: "8px",
              color: "var(--fg-2)",
            }} title="Not enabled in this phase">
              <span>Exponential Moving Average (EMA)</span>
              <input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} disabled />
            </label>
            <div style={{
              borderRadius: 4,
              border: "1px solid oklch(0.25 0.005 250 / .2)",
              background: "rgba(0, 0, 0, 0.3)",
              padding: "4px 8px",
              fontSize: 10,
              color: "var(--fg-2)",
            }}>
              EMA is not enabled in this phase.
            </div>
            <button
              onClick={() => setIndicatorOpen(false)}
              style={{
                width: "100%",
                borderRadius: 4,
                border: "1px solid var(--line)",
                padding: "4px 8px",
                color: "var(--fg-2)",
                background: "transparent",
                cursor: "pointer",
                fontSize: 12,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg-2)";
                e.currentTarget.style.color = "var(--fg-0)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--fg-2)";
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
