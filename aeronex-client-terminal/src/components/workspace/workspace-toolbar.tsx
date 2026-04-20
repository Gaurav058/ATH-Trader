"use client";
/**
 * MT5-style configurable workspace toolbar — restyled to match terminal design v2.
 */
import * as React from "react";
import {
  CandlestickChart, LineChart as LineIcon,
  BarChart2, Clock, Crosshair, AlarmCheck,
  ZoomIn, ZoomOut, Target, Settings2, Plus, X,
  ChevronDown, Activity, Pencil, Maximize2, RotateCw, HelpCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";

type ToolbarItemId =
  | "buy" | "sell" | "newOrder" | "chartLine" | "chartCandle" | "chartBar"
  | "tf1m" | "tf5m" | "tf15m" | "tf30m" | "tf1h" | "tf4h" | "tf1d" | "tf1w" | "tfMN"
  | "zoomIn" | "zoomOut" | "crosshair" | "alert" | "indicator"
  | "draw" | "expand";

type ToolbarItem = { id: ToolbarItemId; label: string; icon: React.ComponentType<{ className?: string; size?: number }> };

const ALL_ITEMS: ToolbarItem[] = [
  { id: "buy",         label: "Buy",          icon: Plus },
  { id: "sell",        label: "Sell",         icon: Plus },
  { id: "newOrder",    label: "New Order",    icon: Target },
  { id: "chartCandle", label: "Candle",       icon: CandlestickChart },
  { id: "chartLine",   label: "Line",         icon: LineIcon },
  { id: "chartBar",    label: "Bars",         icon: BarChart2 },
  { id: "tf1m",        label: "M1",           icon: Clock },
  { id: "tf5m",        label: "M5",           icon: Clock },
  { id: "tf15m",       label: "M15",          icon: Clock },
  { id: "tf30m",       label: "M30",          icon: Clock },
  { id: "tf1h",        label: "H1",           icon: Clock },
  { id: "tf4h",        label: "H4",           icon: Clock },
  { id: "tf1d",        label: "D1",           icon: Clock },
  { id: "tf1w",        label: "W1",           icon: Clock },
  { id: "tfMN",        label: "MN",           icon: Clock },
  { id: "indicator",   label: "Indicator",    icon: Activity },
  { id: "alert",       label: "Alert",        icon: AlarmCheck },
  { id: "crosshair",   label: "Crosshair",    icon: Crosshair },
  { id: "draw",        label: "Draw",         icon: Pencil },
  { id: "zoomIn",      label: "Zoom",         icon: ZoomIn },
  { id: "zoomOut",     label: "Out",          icon: ZoomOut },
  { id: "expand",      label: "Expand",       icon: Maximize2 },
];

const DEFAULT_PINNED: ToolbarItemId[] = [
  "buy", "sell", "newOrder",
  "chartCandle", "chartLine", "chartBar",
  "tf1m", "tf5m", "tf15m", "tf30m", "tf1h", "tf4h", "tf1d", "tf1w", "tfMN",
  "indicator", "alert", "crosshair", "draw",
  "zoomIn", "zoomOut", "expand",
];

const LS_KEY = "aeronex.toolbar";

function loadPinned(): ToolbarItemId[] {
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem(LS_KEY) : null;
    if (raw) return JSON.parse(raw) as ToolbarItemId[];
  } catch {}
  return DEFAULT_PINNED;
}

function savePinned(items: ToolbarItemId[]) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(items)); } catch {}
}

function emit(name: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

type TF = "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1d" | "1w" | "MN";
type ChartType = "candle" | "line" | "bar";

const TF_MAP: Partial<Record<ToolbarItemId, TF>> = {
  tf1m: "1m", tf5m: "5m", tf15m: "15m", tf30m: "30m", tf1h: "1h", tf4h: "4h", tf1d: "1d", tf1w: "1w", tfMN: "MN",
};

const tfItems: ToolbarItemId[] = ["tf1m", "tf5m", "tf15m", "tf30m", "tf1h", "tf4h", "tf1d", "tf1w", "tfMN"];
const chartItems: ToolbarItemId[] = ["chartCandle", "chartLine", "chartBar"];

export function WorkspaceToolbar() {
  const { timeframe } = useShell();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [ping, setPing] = React.useState<number | null>(null);

  // Poll API health every 10s for real latency — broadcast to StatusBar
  React.useEffect(() => {
    const check = async () => {
      const start = performance.now();
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const elapsed = Math.round(performance.now() - start);
        const ok = res.ok;
        setPing(ok ? elapsed : null);
        window.dispatchEvent(new CustomEvent("health-ping", { detail: { ping: ok ? elapsed : null, ok } }));
      } catch {
        setPing(null);
        window.dispatchEvent(new CustomEvent("health-ping", { detail: { ping: null, ok: false } }));
      }
    };
    check();
    const t = setInterval(check, 10_000);
    return () => clearInterval(t);
  }, []);
  const [pinned, setPinned] = React.useState<ToolbarItemId[]>(DEFAULT_PINNED);
  const [customizeOpen, setCustomizeOpen] = React.useState(false);
  const [activeTf, setActiveTf] = React.useState<TF>("1h");
  const [activeChart, setActiveChart] = React.useState<ChartType>("candle");

  React.useEffect(() => { setPinned(loadPinned()); }, []);
  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setCustomizeOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  React.useEffect(() => {
    const map: Record<string, TF> = { M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1w" };
    setActiveTf(map[timeframe] ?? "1h");
  }, [timeframe]);

  const togglePin = (id: ToolbarItemId) => {
    setPinned((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      savePinned(next);
      return next;
    });
  };

  const handleAction = (id: ToolbarItemId) => {
    if (id === "buy") emit("open-trade-ticket", { side: "buy" });
    else if (id === "sell") emit("open-trade-ticket", { side: "sell" });
    else if (id === "newOrder") emit("open-trade-ticket");
    else if (id === "chartCandle") { setActiveChart("candle"); emit("chart-mode", "candle"); }
    else if (id === "chartLine")   { setActiveChart("line");   emit("chart-mode", "line"); }
    else if (id === "chartBar")    { setActiveChart("bar");    emit("chart-mode", "bar"); }
    else if (id === "zoomIn")      emit("chart-zoom", "in");
    else if (id === "zoomOut")     emit("chart-zoom", "out");
    else if (id === "crosshair")   emit("chart-crosshair");
    else if (id === "alert")       emit("chart-add-alert");
    else if (id === "indicator")   emit("chart-indicator");
    else if (id === "draw")        emit("chart-draw");
    else if (id === "expand")      emit("chart-fullscreen");
    else {
      const tf = TF_MAP[id];
      if (tf) { setActiveTf(tf); emit("chart-tf", tf); }
    }
  };

  const pinnedItems = ALL_ITEMS.filter((x) => pinned.includes(x.id));

  const isGroupStart = (id: ToolbarItemId): boolean => {
    return id === "chartCandle" || id === "tf1m" || id === "indicator" || id === "zoomIn";
  };

  return (
    <div
      ref={rootRef}
      className="relative flex items-center gap-[3px] overflow-hidden px-2"
      style={{ background: "var(--bg-1)", borderBottom: "1px solid var(--line)", boxShadow: "var(--panel-glow)" }}
    >
      {pinnedItems.map((item) => {
        const Icon = item.icon;
        const isTf = tfItems.includes(item.id);
        const isChart = chartItems.includes(item.id);
        const isActiveTf = isTf && activeTf === TF_MAP[item.id];
        const isActiveChart = isChart && activeChart === item.id.replace("chart", "").toLowerCase();
        const isBuy = item.id === "buy";
        const isSell = item.id === "sell";

        return (
          <React.Fragment key={item.id}>
            {isGroupStart(item.id) && (
              <span className="mx-1.5 h-[18px] w-px" style={{ background: "var(--line)" }} />
            )}
            {isTf ? (
              /* Timeframe chips */
              <button
                onClick={() => handleAction(item.id)}
                title={item.label}
                className={`t-chip ${isActiveTf ? "active" : ""}`}
              >
                {item.label}
              </button>
            ) : (
              /* Regular toolbar buttons */
              <button
                onClick={() => handleAction(item.id)}
                title={item.label}
                className={cn(
                  "t-btn",
                  isBuy && "buy-btn",
                  isSell && "sell-btn",
                  !isBuy && !isSell && isActiveChart && "active",
                )}
              >
                <Icon size={13} />
                <span className="hidden md:inline">{item.label}</span>
              </button>
            )}
          </React.Fragment>
        );
      })}

      <div style={{ flex: 1 }} />

      {/* Right side: latency + AI assist */}
      <div className="flex items-center gap-1">
        <span className="t-btn" style={{ cursor: "default" }} title="Connection latency">
          <RotateCw size={13} /> <span className="hidden md:inline">{ping != null ? `${ping}ms` : "—"}</span>
        </span>
        <button className="t-btn ghost" onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette"))} title="AI Assist">
          <HelpCircle size={13} /> <span className="hidden md:inline">AI Assist</span>
        </button>
        <button
          onClick={() => setCustomizeOpen((v) => !v)}
          title="Customize toolbar"
          className="t-btn"
        >
          <Settings2 size={13} />
          <ChevronDown className={cn("h-3 w-3 transition-transform", customizeOpen && "rotate-180")} />
        </button>
      </div>

      {/* Customize dropdown */}
      {customizeOpen && (
        <div className="absolute right-0 top-full z-50 w-72 rounded-md p-3 shadow-xl" style={{ border: "1px solid var(--line)", background: "var(--bg-1)" }}>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-2)" }}>
            <span>Customize Toolbar</span>
            <button title="Close" onClick={() => setCustomizeOpen(false)}><X size={14} /></button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {ALL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pinned.includes(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => togglePin(item.id)}
                  className="flex items-center gap-1.5 rounded px-2 py-1.5 text-xs transition-colors"
                  style={{
                    background: active ? "var(--accent-dim)" : "transparent",
                    color: active ? "var(--fg-0)" : "var(--fg-2)",
                  }}
                >
                  {active ? <X size={12} style={{ color: "var(--sell)" }} /> : <Plus size={12} style={{ color: "var(--buy)" }} />}
                  <Icon size={14} />
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1">
            <button
              onClick={() => { setPinned(DEFAULT_PINNED); savePinned(DEFAULT_PINNED); }}
              className="flex-1 rounded px-2 py-1 text-xs"
              style={{ border: "1px solid var(--line)", color: "var(--fg-2)" }}
            >
              Reset to defaults
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
