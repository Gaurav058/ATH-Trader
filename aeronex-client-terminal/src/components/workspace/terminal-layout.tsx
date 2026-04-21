"use client";
/**
 * TerminalLayout
 * ──────────────
 * Full-screen trading terminal — composes shell chrome (UtilityHeader,
 * execution toolbar) with workspace panels (market watch, chart,
 * account strip, blotter, status bar, AI fab).
 *
 * Grid rows:
 *   44px  UtilityHeader
 *   40px  WorkspaceToolbar
 *   1fr   content (left rail + chart + account strip + blotter)
 *   20px  StatusBar
 */
import { UtilityHeader } from "@/components/shell/utility-header";
import { CommandPalette } from "@/components/shell/command-palette";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";
import { WorkspaceToolbar } from "./workspace-toolbar";
import { MarketWatch } from "./market-watch";
import { NavigatorPanel } from "./navigator-panel";
import { ChartPanel } from "./chart-panel";
import { AccountStrip } from "./account-strip";
import { BottomTabs } from "./bottom-tabs";
import { StatusBar } from "./status-bar";
import { AIFab } from "./ai-fab";
import { BarChart3, CandlestickChart, CreditCard, FileClock, LifeBuoy, ListOrdered, Settings2, Wallet } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

const LEFT_RAIL_KEY = "aeronex.client.terminal.leftRailWidth";
const LEFT_RAIL_PANELS_KEY = "aeronex.client.terminal.leftRailPanels";
const LEFT_RAIL_DEFAULT = 308;
const LEFT_RAIL_MIN = 260;
const LEFT_RAIL_MAX = 420;
const WORKSPACE_PANEL_DEFAULT = 170;
const NAVIGATOR_PANEL_DEFAULT = 220;
const WORKSPACE_PANEL_MIN = 130;
const NAVIGATOR_PANEL_MIN = 140;
const MARKET_PANEL_MIN = 180;
const H_SPLITTER_SIZE = 4;

const WORKSPACE_NAV = [
  { label: "Trading Terminal", path: "/terminal", icon: CandlestickChart },
  { label: "Dashboard", path: "/accounts/performance", icon: BarChart3 },
  { label: "Positions", path: "/positions", icon: ListOrdered },
  { label: "Orders", path: "/orders", icon: CreditCard },
  { label: "History", path: "/history", icon: FileClock },
  { label: "Funds", path: "/funds/deposit", icon: Wallet },
  { label: "Settings", path: "/settings/preferences", icon: Settings2 },
  { label: "Support", path: "/support/help", icon: LifeBuoy },
] as const;

function readLeftRailWidth(): number {
  if (typeof window === "undefined") return LEFT_RAIL_DEFAULT;
  const raw = localStorage.getItem(LEFT_RAIL_KEY);
  if (!raw) return LEFT_RAIL_DEFAULT;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return LEFT_RAIL_DEFAULT;
  return Math.min(LEFT_RAIL_MAX, Math.max(LEFT_RAIL_MIN, parsed));
}

function readLeftRailPanels(): { workspaceHeight: number; navigatorHeight: number } {
  if (typeof window === "undefined") {
    return { workspaceHeight: WORKSPACE_PANEL_DEFAULT, navigatorHeight: NAVIGATOR_PANEL_DEFAULT };
  }
  try {
    const raw = localStorage.getItem(LEFT_RAIL_PANELS_KEY);
    if (!raw) return { workspaceHeight: WORKSPACE_PANEL_DEFAULT, navigatorHeight: NAVIGATOR_PANEL_DEFAULT };
    const parsed = JSON.parse(raw) as { workspaceHeight?: unknown; navigatorHeight?: unknown };
    const workspaceHeight = Number(parsed.workspaceHeight);
    const navigatorHeight = Number(parsed.navigatorHeight);
    return {
      workspaceHeight: Number.isFinite(workspaceHeight) ? workspaceHeight : WORKSPACE_PANEL_DEFAULT,
      navigatorHeight: Number.isFinite(navigatorHeight) ? navigatorHeight : NAVIGATOR_PANEL_DEFAULT,
    };
  } catch {
    return { workspaceHeight: WORKSPACE_PANEL_DEFAULT, navigatorHeight: NAVIGATOR_PANEL_DEFAULT };
  }
}

export function TerminalLayout() {
  const pathname = usePathname();
  const router = useRouter();
  const [leftRailWidth, setLeftRailWidth] = React.useState<number>(readLeftRailWidth);
  const dragStartRef = React.useRef<{ x: number; width: number } | null>(null);
  const panelSeeds = React.useMemo(() => readLeftRailPanels(), []);
  const [workspaceHeight, setWorkspaceHeight] = React.useState<number>(panelSeeds.workspaceHeight);
  const [navigatorHeight, setNavigatorHeight] = React.useState<number>(panelSeeds.navigatorHeight);
  const [railHeight, setRailHeight] = React.useState<number>(900);
  const leftRailRef = React.useRef<HTMLDivElement | null>(null);
  const hSplitStartRef = React.useRef<{ y: number; workspaceHeight: number; navigatorHeight: number; mode: "top" | "bottom" } | null>(null);

  const onResizeStart = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragStartRef.current = { x: e.clientX, width: leftRailWidth };

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!dragStartRef.current) return;
      const delta = moveEvent.clientX - dragStartRef.current.x;
      const next = Math.min(LEFT_RAIL_MAX, Math.max(LEFT_RAIL_MIN, dragStartRef.current.width + delta));
      setLeftRailWidth(next);
    };

    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      dragStartRef.current = null;
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [leftRailWidth]);

  React.useEffect(() => {
    localStorage.setItem(LEFT_RAIL_KEY, String(leftRailWidth));
  }, [leftRailWidth]);

  React.useEffect(() => {
    localStorage.setItem(
      LEFT_RAIL_PANELS_KEY,
      JSON.stringify({ workspaceHeight: Math.round(workspaceHeight), navigatorHeight: Math.round(navigatorHeight) }),
    );
  }, [workspaceHeight, navigatorHeight]);

  React.useEffect(() => {
    const el = leftRailRef.current;
    if (!el) return;
    const update = () => setRailHeight(el.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clampWorkspace = React.useCallback((value: number, navHeight: number) => {
    const max = Math.max(
      WORKSPACE_PANEL_MIN,
      railHeight - navHeight - MARKET_PANEL_MIN - H_SPLITTER_SIZE * 2,
    );
    return Math.max(WORKSPACE_PANEL_MIN, Math.min(max, value));
  }, [railHeight]);

  const clampNavigator = React.useCallback((value: number, workHeight: number) => {
    const max = Math.max(
      NAVIGATOR_PANEL_MIN,
      railHeight - workHeight - MARKET_PANEL_MIN - H_SPLITTER_SIZE * 2,
    );
    return Math.max(NAVIGATOR_PANEL_MIN, Math.min(max, value));
  }, [railHeight]);

  const onHSplitStart = React.useCallback((e: React.MouseEvent<HTMLDivElement>, mode: "top" | "bottom") => {
    e.preventDefault();
    hSplitStartRef.current = {
      y: e.clientY,
      workspaceHeight,
      navigatorHeight,
      mode,
    };

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!hSplitStartRef.current) return;
      const delta = moveEvent.clientY - hSplitStartRef.current.y;

      if (hSplitStartRef.current.mode === "top") {
        const nextWorkspace = clampWorkspace(hSplitStartRef.current.workspaceHeight + delta, navigatorHeight);
        setWorkspaceHeight(nextWorkspace);
        return;
      }

      const nextNavigator = clampNavigator(hSplitStartRef.current.navigatorHeight - delta, workspaceHeight);
      setNavigatorHeight(nextNavigator);
    };

    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      hSplitStartRef.current = null;
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [clampNavigator, clampWorkspace, navigatorHeight, workspaceHeight]);

  return (
    <>
      <div
        className="grid h-screen w-screen overflow-hidden"
        style={{
          gridTemplateRows: "44px 40px 1fr 20px",
          background: "var(--bg-0)",
        }}
      >
        {/* Row 1 — Essential global chrome */}
        <UtilityHeader />

        {/* Row 2 — Execution controls */}
        <WorkspaceToolbar />

        {/* Row 3 — Main workspace area */}
        <div className="flex min-h-0 overflow-hidden">
          {/* ── Left rail ── */}
          <div
            data-testid="left-rail"
            ref={leftRailRef}
            className="relative flex shrink-0 flex-col"
            style={{
              width: leftRailWidth,
              minWidth: LEFT_RAIL_MIN,
              borderRight: "1px solid var(--line)",
              background: "var(--bg-1)",
            }}
          >
            <div data-testid="workspace-nav" className="shrink-0 border-b border-line px-2.5 py-2.5" style={{ height: workspaceHeight, background: "var(--bg-2)" }}>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fgdim">Workspace</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WORKSPACE_NAV.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.path === "/terminal" ? pathname === "/terminal" : pathname.startsWith(item.path);
                  return (
                    <button
                      key={item.path}
                      onClick={() => router.push(item.path)}
                      className={[
                        "flex items-center gap-2 rounded px-2.5 py-2 text-[11px] leading-4",
                        isActive ? "bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/40" : "bg-ink-800 text-fgdim hover:bg-ink-700 hover:text-fg",
                      ].join(" ")}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize workspace and market watch"
              onMouseDown={(e) => onHSplitStart(e, "top")}
              className="h-1 shrink-0 cursor-row-resize bg-transparent hover:bg-brand-500/25"
              data-testid="resize-workspace-market"
            />

            {/* Market Watch — fills available space */}
            <PanelErrorBoundary label="Market Watch">
              <div className="min-h-0 flex-1 overflow-hidden" style={{ minHeight: MARKET_PANEL_MIN }} data-testid="market-watch-panel">
                <MarketWatch />
              </div>
            </PanelErrorBoundary>

            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize market watch and navigator"
              onMouseDown={(e) => onHSplitStart(e, "bottom")}
              className="h-1 shrink-0 cursor-row-resize bg-transparent hover:bg-brand-500/25"
              data-testid="resize-market-navigator"
            />

            {/* Navigator — fixed bottom section */}
            <div
              className="shrink-0 overflow-hidden"
              style={{
                height: navigatorHeight,
                borderTop: "1px solid var(--line)",
              }}
              data-testid="navigator-panel"
            >
              <PanelErrorBoundary label="Navigator">
                <NavigatorPanel />
              </PanelErrorBoundary>
            </div>

            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize left rail"
              onMouseDown={onResizeStart}
              className="absolute right-0 top-0 z-20 h-full w-2.5 cursor-ew-resize bg-transparent hover:bg-brand-500/25"
              title="Drag to resize left rail"
              data-testid="resize-left-rail"
            />
          </div>

          {/* ── Main content area ── */}
          <div className="flex flex-1 flex-col min-w-0 min-h-0">
            {/* Chart zone — fills remaining height */}
            <PanelErrorBoundary label="Chart">
              <div className="relative flex-1 min-h-0 overflow-hidden">
                <ChartPanel />
              </div>
            </PanelErrorBoundary>

            {/* Account summary strip */}
            <AccountStrip />

            {/* Bottom blotter — positions, orders, history, tx, notices */}
            <PanelErrorBoundary label="Blotter">
              <div
                className="shrink-0 overflow-hidden"
                style={{ height: 200 }}
              >
                <BottomTabs />
              </div>
            </PanelErrorBoundary>
          </div>
        </div>

        {/* Row 4 — Status bar */}
        <StatusBar />
      </div>

      {/* Floating overlays — outside grid */}
      <AIFab />
      <CommandPalette />
    </>
  );
}
