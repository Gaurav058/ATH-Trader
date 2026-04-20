"use client";
/**
 * TerminalLayout
 * ──────────────
 * Full-screen trading terminal — composes shell chrome (UtilityHeader,
 * CommandMenu) with workspace panels (toolbar, market watch, chart,
 * account strip, blotter, status bar, AI fab).
 *
 * Grid rows:
 *   44px  UtilityHeader
 *   26px  CommandMenu
 *   40px  WorkspaceToolbar
 *   1fr   content (left rail + chart + account strip + blotter)
 *   20px  StatusBar
 */
import { UtilityHeader } from "@/components/shell/utility-header";
import { CommandMenu } from "@/components/shell/command-menu";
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

export function TerminalLayout() {
  return (
    <>
      <div
        className="grid h-screen w-screen overflow-hidden"
        style={{
          gridTemplateRows: "44px 26px 40px 1fr 20px",
          background: "var(--bg-0)",
        }}
      >
        {/* Row 1 — Top navigation */}
        <UtilityHeader />

        {/* Row 2 — Menu bar (File, View, Trade …) */}
        <CommandMenu />

        {/* Row 3 — Trade toolbar (buy/sell, chart type, timeframes …) */}
        <WorkspaceToolbar />

        {/* Row 4 — Main workspace area */}
        <div className="flex min-h-0 overflow-hidden">
          {/* ── Left rail ── */}
          <div
            className="flex flex-col"
            style={{
              width: 220,
              minWidth: 180,
              borderRight: "1px solid var(--line)",
              background: "var(--bg-1)",
            }}
          >
            {/* Market Watch — fills available space */}
            <PanelErrorBoundary label="Market Watch">
              <div className="flex-1 min-h-0 overflow-hidden">
                <MarketWatch />
              </div>
            </PanelErrorBoundary>

            {/* Navigator — fixed bottom section */}
            <div
              className="shrink-0 overflow-hidden"
              style={{
                height: 200,
                borderTop: "1px solid var(--line)",
              }}
            >
              <PanelErrorBoundary label="Navigator">
                <NavigatorPanel />
              </PanelErrorBoundary>
            </div>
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

        {/* Row 5 — Status bar */}
        <StatusBar />
      </div>

      {/* Floating overlays — outside grid */}
      <AIFab />
      <CommandPalette />
    </>
  );
}
