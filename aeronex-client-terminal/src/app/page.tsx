import { MarketWatch } from "@/components/workspace/market-watch";
import { ChartPanel } from "@/components/workspace/chart-panel";
import { BottomTabs } from "@/components/workspace/bottom-tabs";

export default function TradingWorkspace() {
  return (
    <div className="flex flex-col md:grid h-full md:grid-cols-[240px_1fr] md:grid-rows-[1fr_260px]">
      <div className="hidden md:flex w-full md:row-span-2">
        <MarketWatch />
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
  );
}
