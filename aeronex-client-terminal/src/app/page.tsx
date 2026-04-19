import { MarketWatch } from "@/components/workspace/market-watch";
import { ChartPanel } from "@/components/workspace/chart-panel";
import { BottomTabs } from "@/components/workspace/bottom-tabs";
import { WorkspaceToolbar } from "@/components/workspace/workspace-toolbar";
import { NavigatorPanel } from "@/components/workspace/navigator-panel";

export default function TradingWorkspace() {
  return (
    <div className="flex h-full flex-col">
      <WorkspaceToolbar />
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[270px_1fr] md:grid-rows-[1fr_260px]">
        <div className="hidden min-h-0 md:grid md:grid-rows-[1fr_280px]">
          <MarketWatch />
          <NavigatorPanel />
        </div>
        <div className="flex-1 md:min-h-0 md:order-2 sm:hidden">
          <MarketWatch />
        </div>
        <div className="flex-1 md:min-h-0 md:order-3">
          <ChartPanel />
        </div>
        <div className="min-h-0 border-t border-line md:order-4">
          <BottomTabs />
        </div>
      </div>
    </div>
  );
}
