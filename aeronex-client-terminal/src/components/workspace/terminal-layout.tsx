"use client";
/**
 * TerminalLayout
 * ──────────────
 * Full-screen trading terminal — composes shell chrome (UtilityHeader,
 * chart action layer) with workspace panels (market watch, chart,
 * account strip, blotter, status bar, AI fab).
 *
 * Grid rows:
 *   44px  UtilityHeader
 *   1fr   content (left rail + chart + account strip + blotter)
 *   20px  StatusBar
 */
import { UtilityHeader } from "@/components/shell/utility-header";
import { CommandPalette } from "@/components/shell/command-palette";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";
import { MarketWatch } from "./market-watch";
import { NavigatorPanel } from "./navigator-panel";
import { ChartPanel } from "./chart-panel";
import { AccountStrip } from "./account-strip";
import { BottomTabs } from "./bottom-tabs";
import { StatusBar } from "./status-bar";
import { AIFab } from "./ai-fab";
import * as React from "react";

const LEFT_RAIL_KEY = "aeronex.client.terminal.leftRailWidth";
const LEFT_RAIL_NAVIGATOR_KEY = "aeronex.client.terminal.navigatorHeight";
const LEFT_RAIL_DEFAULT = 395;
const LEFT_RAIL_MIN = 300;
const LEFT_RAIL_MAX = 420;
const NAVIGATOR_PANEL_DEFAULT = 330;
const NAVIGATOR_PANEL_MIN = 200;
const MARKET_PANEL_MIN = 250;
const H_SPLITTER_SIZE = 4;

function readLeftRailWidth(): number {
  if (typeof window === "undefined") return LEFT_RAIL_DEFAULT;
  const raw = localStorage.getItem(LEFT_RAIL_KEY);
  if (!raw) return LEFT_RAIL_DEFAULT;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return LEFT_RAIL_DEFAULT;
  return Math.min(LEFT_RAIL_MAX, Math.max(LEFT_RAIL_MIN, parsed));
}

function readNavigatorHeight(): number {
  if (typeof window === "undefined") return NAVIGATOR_PANEL_DEFAULT;
  const raw = localStorage.getItem(LEFT_RAIL_NAVIGATOR_KEY);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return NAVIGATOR_PANEL_DEFAULT;
  return Math.max(NAVIGATOR_PANEL_MIN, parsed);
}

export function TerminalLayout() {
  const [leftRailWidth, setLeftRailWidth] = React.useState<number>(readLeftRailWidth);
  const dragStartRef = React.useRef<{ x: number; width: number } | null>(null);
  const [navigatorHeight, setNavigatorHeight] = React.useState<number>(readNavigatorHeight);
  const [railHeight, setRailHeight] = React.useState<number>(900);
  const leftRailRef = React.useRef<HTMLDivElement | null>(null);
  const hSplitStartRef = React.useRef<{ y: number; navigatorHeight: number } | null>(null);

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
    localStorage.setItem(LEFT_RAIL_NAVIGATOR_KEY, String(Math.round(navigatorHeight)));
  }, [navigatorHeight]);

  React.useEffect(() => {
    const el = leftRailRef.current;
    if (!el) return;
    const update = () => setRailHeight(el.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clampNavigator = React.useCallback((value: number) => {
    const max = Math.max(
      NAVIGATOR_PANEL_MIN,
      railHeight - MARKET_PANEL_MIN - H_SPLITTER_SIZE,
    );
    return Math.max(NAVIGATOR_PANEL_MIN, Math.min(max, value));
  }, [railHeight]);

  const onHSplitStart = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    hSplitStartRef.current = {
      y: e.clientY,
      navigatorHeight,
    };

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!hSplitStartRef.current) return;
      const delta = moveEvent.clientY - hSplitStartRef.current.y;

      const nextNavigator = clampNavigator(hSplitStartRef.current.navigatorHeight - delta);
      setNavigatorHeight(nextNavigator);
    };

    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      hSplitStartRef.current = null;
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [clampNavigator, navigatorHeight]);

  return (
    <>
      <div
        className="grid h-screen w-screen overflow-hidden"
        style={{
          gridTemplateRows: "63px 1fr 20px",
          background: "var(--bg-0)",
        }}
      >
        {/* Row 1 — Essential global chrome (63px header) */}
        <UtilityHeader />

        {/* Row 2 — Main workspace area */}
        <div className="terminal-shell-main flex min-h-0 overflow-hidden">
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
              onMouseDown={onHSplitStart}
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

        {/* Row 3 — Status bar */}
        <StatusBar />
      </div>

      {/* Floating overlays — outside grid */}
      <AIFab />
      <CommandPalette />
    </>
  );
}
