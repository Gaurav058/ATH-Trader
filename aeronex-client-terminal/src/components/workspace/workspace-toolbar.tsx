"use client";
/**
 * MT5-style configurable workspace toolbar.
 * Users can pin/unpin toolbar items via the ⚙ menu.
 * State is persisted in localStorage under "aeronex.toolbar".
 */
import * as React from "react";
import {
  TrendingUp, TrendingDown, CandlestickChart, LineChart as LineIcon,
  BarChart2, Clock, Crosshair, AlarmCheck, SlidersHorizontal,
  ZoomIn, ZoomOut, Target, BarChart3, Settings2, Plus, X,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";

type ToolbarItemId =
  | "buy" | "sell" | "newOrder" | "chartLine" | "chartCandle" | "chartBar"
  | "tf1m" | "tf5m" | "tf15m" | "tf1h" | "tf4h" | "tf1d"
  | "zoomIn" | "zoomOut" | "crosshair" | "alert" | "indicator"
  | "positions" | "orders" | "history";

type ToolbarItem = { id: ToolbarItemId; label: string; icon: React.ComponentType<{ className?: string }> };

const ALL_ITEMS: ToolbarItem[] = [
  { id: "buy",        label: "Buy",          icon: TrendingUp },
  { id: "sell",       label: "Sell",         icon: TrendingDown },
  { id: "newOrder",   label: "New Order",    icon: Target },
  { id: "chartCandle",label: "Candle",       icon: CandlestickChart },
  { id: "chartLine",  label: "Line",         icon: LineIcon },
  { id: "chartBar",   label: "Bar",          icon: BarChart2 },
  { id: "tf1m",       label: "M1",           icon: Clock },
  { id: "tf5m",       label: "M5",           icon: Clock },
  { id: "tf15m",      label: "M15",          icon: Clock },
  { id: "tf1h",       label: "H1",           icon: Clock },
  { id: "tf4h",       label: "H4",           icon: Clock },
  { id: "tf1d",       label: "D1",           icon: Clock },
  { id: "zoomIn",     label: "Zoom In",      icon: ZoomIn },
  { id: "zoomOut",    label: "Zoom Out",     icon: ZoomOut },
  { id: "crosshair",  label: "Crosshair",    icon: Crosshair },
  { id: "alert",      label: "Alert",        icon: AlarmCheck },
  { id: "indicator",  label: "Indicator",    icon: BarChart3 },
  { id: "positions",  label: "Positions",    icon: SlidersHorizontal },
  { id: "orders",     label: "Orders",       icon: BarChart3 },
  { id: "history",    label: "History",      icon: Clock },
];

const DEFAULT_PINNED: ToolbarItemId[] = [
  "buy", "sell", "newOrder",
  "chartCandle", "chartLine",
  "tf1m", "tf5m", "tf15m", "tf1h", "tf4h", "tf1d",
  "zoomIn", "zoomOut", "crosshair", "indicator", "alert",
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

type TF = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
type ChartType = "candle" | "line" | "bar";

const TF_MAP: Record<ToolbarItemId, TF | undefined> = {
  tf1m: "1m", tf5m: "5m", tf15m: "15m", tf1h: "1h", tf4h: "4h", tf1d: "1d",
  buy: undefined, sell: undefined, newOrder: undefined,
  chartLine: undefined, chartCandle: undefined, chartBar: undefined,
  zoomIn: undefined, zoomOut: undefined, crosshair: undefined,
  alert: undefined, indicator: undefined, positions: undefined, orders: undefined, history: undefined,
};

export function WorkspaceToolbar() {
  const { timeframe } = useShell();
  const rootRef = React.useRef<HTMLDivElement>(null);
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
    const map: Record<string, TF> = { M1: "1m", M5: "5m", M15: "15m", H1: "1h", H4: "4h", D1: "1d", W1: "1d" };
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
    else if (id === "positions")   emit("open-bottom-tab", "Positions");
    else if (id === "orders")      emit("open-bottom-tab", "Orders");
    else if (id === "history")     emit("open-bottom-tab", "History");
    else {
      const tf = TF_MAP[id];
      if (tf) { setActiveTf(tf); emit("chart-tf", tf); }
    }
  };

  const tfItems: ToolbarItemId[] = ["tf1m", "tf5m", "tf15m", "tf1h", "tf4h", "tf1d"];
  const chartItems: ToolbarItemId[] = ["chartCandle", "chartLine", "chartBar"];

  const pinnedItems = ALL_ITEMS.filter((x) => pinned.includes(x.id));

  return (
    <div ref={rootRef} className="relative flex min-h-[36px] flex-wrap items-center gap-px border-b border-line bg-ink-800/90 px-2">
      {pinnedItems.map((item) => {
        const Icon = item.icon;
        const isTf = tfItems.includes(item.id);
        const isChart = chartItems.includes(item.id);
        const isActiveTf = isTf && activeTf === (TF_MAP[item.id] as TF);
        const isActiveChart = isChart && activeChart === item.id.replace("chart", "").toLowerCase();
        const isBuy = item.id === "buy";
        const isSell = item.id === "sell";
        return (
          <React.Fragment key={item.id}>
            {/* Separator: before tf group and chart group */}
            {(item.id === "tf1m" || item.id === "chartCandle" || item.id === "zoomIn" || item.id === "positions") && (
              <span className="mx-1 h-4 w-px bg-line/70" />
            )}
            <button
              onClick={() => handleAction(item.id)}
              title={item.label}
              className={cn(
                "flex h-7 items-center gap-1 rounded px-2 text-xs font-medium transition-colors",
                isBuy  && "text-good hover:bg-good/10",
                isSell && "text-bad hover:bg-bad/10",
                !isBuy && !isSell && (isActiveTf || isActiveChart)
                  ? "bg-brand-500/20 text-brand-300"
                  : !isBuy && !isSell
                  ? "text-fgdim hover:bg-ink-700 hover:text-fg"
                  : ""
              )}
            >
              <Icon className={cn("h-3.5 w-3.5", isBuy && "text-good", isSell && "text-bad")} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          </React.Fragment>
        );
      })}

      {/* Customize button — always at end */}
      <span className="ml-auto" />
      <button
        onClick={() => setCustomizeOpen((v) => !v)}
        title="Customize toolbar"
        className="flex h-7 items-center gap-1 rounded px-2 text-xs text-fgdim hover:bg-ink-700 hover:text-fg"
      >
        <Settings2 className="h-3.5 w-3.5" />
        <ChevronDown className={cn("h-3 w-3 transition-transform", customizeOpen && "rotate-180")} />
      </button>

      {/* Customize dropdown */}
      {customizeOpen && (
        <div className="absolute right-0 top-full z-50 w-72 rounded-md border border-line bg-ink-800 p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-fgdim">
            <span>Customize Toolbar</span>
            <button title="Close" onClick={() => setCustomizeOpen(false)}><X className="h-3.5 w-3.5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {ALL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pinned.includes(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => togglePin(item.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded px-2 py-1.5 text-xs transition-colors",
                    active ? "bg-brand-500/15 text-fg" : "text-fgdim hover:bg-ink-700 hover:text-fg"
                  )}
                >
                  {active ? <X className="h-3 w-3 text-bad" /> : <Plus className="h-3 w-3 text-good" />}
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1">
            <button
              onClick={() => { setPinned(DEFAULT_PINNED); savePinned(DEFAULT_PINNED); }}
              className="flex-1 rounded border border-line px-2 py-1 text-xs text-fgdim hover:bg-ink-700 hover:text-fg"
            >
              Reset to defaults
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
