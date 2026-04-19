import { MarketWatch } from "@/components/workspace/market-watch";
import { ChartPanel } from "@/components/workspace/chart-panel";
import { BottomTabs } from "@/components/workspace/bottom-tabs";
import { WorkspaceToolbar } from "@/components/workspace/workspace-toolbar";
import { NavigatorPanel } from "@/components/workspace/navigator-panel";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";

export default function TradingWorkspace() {
  return (
    <div className="flex h-full flex-col">
      <WorkspaceToolbar />
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[270px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)_260px]">
        <div className="hidden min-h-0 md:grid md:row-span-2 md:grid-rows-[minmax(0,1fr)_280px]">
          <PanelErrorBoundary label="Market Watch">
            <MarketWatch />
          </PanelErrorBoundary>
          <PanelErrorBoundary label="Navigator">
            <NavigatorPanel />
          </PanelErrorBoundary>
        </div>
        <div className="flex-1 md:hidden">
          <PanelErrorBoundary label="Market Watch">
            <MarketWatch />
          </PanelErrorBoundary>
        </div>
        <div className="flex-1 md:col-start-2 md:row-start-1 md:min-h-0">
          <PanelErrorBoundary label="Chart">
            <ChartPanel />
          </PanelErrorBoundary>
        </div>
        <div className="min-h-0 border-t border-line md:col-start-2 md:row-start-2">
          <PanelErrorBoundary label="Trade Panel">
            <BottomTabs />
          </PanelErrorBoundary>
        </div>
      </div>
    </div>
  );
}
