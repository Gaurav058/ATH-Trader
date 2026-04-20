"use client";

import * as React from "react";
import { MarketWatch } from "@/components/workspace/market-watch";
import { ChartPanel } from "@/components/workspace/chart-panel";
import { BottomTabs } from "@/components/workspace/bottom-tabs";
import { WorkspaceToolbar } from "@/components/workspace/workspace-toolbar";
import { NavigatorPanel } from "@/components/workspace/navigator-panel";
import { AccountStrip } from "@/components/workspace/account-strip";
import { StatusBar } from "@/components/workspace/status-bar";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";

/**
 * QuotesColumn — left rail with Market Watch + Navigator, separated by a draggable divider.
 */
function QuotesColumn() {
  const colRef = React.useRef<HTMLDivElement>(null);

  const onDividerMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const col = colRef.current;
    if (!col) return;
    const rect = col.getBoundingClientRect();

    const onMove = (ev: MouseEvent) => {
      const y = Math.max(60, Math.min(rect.height - 80, ev.clientY - rect.top));
      col.style.setProperty("--mw-h", y + "px");
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "ns-resize";
  };

  return (
    <div ref={colRef} className="quotes-col">
      <PanelErrorBoundary label="Market Watch">
        <MarketWatch />
      </PanelErrorBoundary>
      <div className="quotes-divider" onMouseDown={onDividerMouseDown} title="Drag to resize" />
      <PanelErrorBoundary label="Navigator">
        <NavigatorPanel />
      </PanelErrorBoundary>
    </div>
  );
}

/**
 * TradingWorkspace — the main terminal layout.
 *
 * Grid structure:
 *   ┌──────────────────┬────────────────────────────────┐
 *   │ Toolbar (spans full width — rendered by ShellFrame)│
 *   ├──────────────────┼────────────────────────────────┤
 *   │  Market Watch    │  Chart (tabs + header + canvas) │
 *   │  ─── divider ──  │                                │
 *   │  Navigator       │                                │
 *   │                  ├────────────────────────────────┤
 *   │                  │  Account Strip                 │
 *   │                  ├────────────────────────────────┤
 *   │                  │  Blotter (positions/orders)    │
 *   ├──────────────────┴────────────────────────────────┤
 *   │  Status Bar                                       │
 *   └──────────────────────────────────────────────────┘
 */
export default function TradingWorkspace() {
  return (
    <div
      className="flex flex-col"
      style={{ height: "100%", minHeight: 0 }}
    >
      {/* Toolbar row */}
      <WorkspaceToolbar />

      {/* Main content grid */}
      <div
        className="flex-1 min-h-0"
        style={{
          display: "grid",
          gridTemplateColumns: "240px 1fr",
          gridTemplateRows: "1fr 38px 164px",
          gridTemplateAreas: `
            "quotes chart"
            "quotes strip"
            "quotes blot"
          `,
        }}
      >
        {/* Left: Market Watch + Navigator */}
        <div className="hidden md:block" style={{ gridArea: "quotes", minHeight: 0, minWidth: 0 }}>
          <QuotesColumn />
        </div>

        {/* Center: Chart */}
        <div style={{ gridArea: "chart", position: "relative", minHeight: 0, minWidth: 0, overflow: "hidden" }}>
          <PanelErrorBoundary label="Chart">
            <ChartPanel />
          </PanelErrorBoundary>
        </div>

        {/* Account Strip */}
        <div style={{ gridArea: "strip" }}>
          <PanelErrorBoundary label="Account Strip">
            <AccountStrip />
          </PanelErrorBoundary>
        </div>

        {/* Blotter */}
        <div style={{ gridArea: "blot", borderTop: "1px solid var(--line)", minHeight: 0 }}>
          <PanelErrorBoundary label="Trade Panel">
            <BottomTabs />
          </PanelErrorBoundary>
        </div>
      </div>

      {/* Status Bar */}
      <div style={{ height: 22, flexShrink: 0 }}>
        <StatusBar />
      </div>

      {/* Mobile: show market watch above chart on small screens */}
      <div className="flex-1 flex flex-col md:hidden overflow-auto" style={{ display: "none" }}>
        <MarketWatch />
        <ChartPanel />
        <BottomTabs />
      </div>
    </div>
  );
}
