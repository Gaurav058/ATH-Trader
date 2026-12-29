"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFeature } from "@/lib/features";
import { useApi } from "@/lib/use-api";
import type { Trade as ApiTrade } from "@/lib/api-types";

export default function Page() {
  const state = useFeature("COPY_TRADING");
  const enabled = state === "ENABLED" || state === "RESTRICTED";
  const { data: trades } = useApi<ApiTrade[]>(
    enabled ? "/api/trades?status=OPEN" : null
  );

  const openTrades = trades ?? [];

  return (
    <div className="portal-page portal-page-stack">
      <PageHeader
        crumbs={["Trading", "Copy Trading"]}
        title="Copy Trading"
        subtitle="Provider access, copied exposure, and disclosures in the same shell language as the rest of AVORA CAPITAL."
        actions={<Badge tone={enabled ? "good" : "warn"}>{state}</Badge>}
      />

      <Card>
        <CardHeader
          title="About Copy Trading"
          subtitle="Mirror trades from a strategy provider into your own account"
        />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>
            Copy Trading lets you automatically mirror the trades of a strategy provider into your
            own account. You remain in control of your funds — you can pause, stop, or close copied
            positions at any time.
          </p>
          <p>
            {enabled
              ? "Copy Trading is enabled for your tenant. The provider catalogue and your active copy relationships will appear here as the broker publishes them."
              : "Copy Trading is not currently enabled on your tenant. Once your broker flips the entitlement in InfraOS, this page will light up with available strategy providers, performance, and your active copy relationships."}
          </p>
          <p className="text-2xs">
            AVORA CAPITAL does not recommend which strategy provider to follow. Past performance does not
            guarantee future results. Copy Trading involves risk of loss.
          </p>
        </CardBody>
      </Card>

      {enabled && openTrades.length > 0 && (
        <Card>
          <CardHeader
            title="Open Copy Positions"
            subtitle={`You have ${openTrades.length} open position${openTrades.length === 1 ? "" : "s"}`}
          />
          <CardBody className="text-xs">
            <div className="space-y-2">
              {openTrades.map((trade) => (
                <div
                  key={trade.id}
                  className="flex items-center justify-between rounded border border-line/50 bg-ink-900/50 p-2"
                >
                  <div>
                    <div className="font-medium text-fg">
                      {trade.side} {trade.volume} {trade.symbol}
                    </div>
                    <div className="text-2xs text-fgdim">
                      Entry: {trade.openPrice.toFixed(5)} |{" "}
                      {new Date(trade.openedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge
                      tone={trade.pnl && trade.pnl > 0 ? "good" : "bad"}
                    >
                      {trade.pnl ? `$${Number(trade.pnl).toFixed(2)}` : "—"}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader title="When enabled, you'll see" />
          <CardBody className="text-xs text-fgdim">
            <ul className="list-disc pl-4 space-y-1">
              <li>A catalogue of strategy providers with win-rate, drawdown, and fee schedule</li>
              <li>Your active copy relationships and performance attributable to each</li>
              <li>Fee statements and disclosure documents per provider</li>
              <li>Allocation controls — per-trade size, stop-copy triggers, exposure caps</li>
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Disclosures" />
          <CardBody className="text-2xs text-fgdim space-y-1">
            <p>Strategy providers may be paid performance fees deducted from copier accounts.</p>
            <p>
              Copying does not guarantee identical fills — slippage, balance, and leverage
              differences apply.
            </p>
            <p>Your broker may restrict copy trading for certain account types or jurisdictions.</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
