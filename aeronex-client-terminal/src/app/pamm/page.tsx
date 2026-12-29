"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFeature } from "@/lib/features";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

export default function Page() {
  const state = useFeature("PAMM_MAM");
  const enabled = state === "ENABLED" || state === "RESTRICTED";
  const { data: accounts } = useApi<ApiAccount[]>(
    enabled ? "/api/accounts" : null
  );

  const pammAccounts = accounts ?? [];

  return (
    <div className="portal-page portal-page-stack">
      <PageHeader
        crumbs={["Trading", "PAMM / MAM"]}
        title="MAM/PAMM"
        subtitle="Managed allocation account information, investor disclosures, and broker-enabled access status."
        actions={<Badge tone={enabled ? "good" : "warn"}>{state}</Badge>}
      />

      <Card>
        <CardHeader title="About PAMM / MAM" subtitle="Managed allocation accounts" />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>
            PAMM (Percentage Allocation Management Module) and MAM (Multi-Account Manager) let a
            money manager trade a master account whose results are proportionally allocated across
            investor sub-accounts.
          </p>
          <p>
            {enabled
              ? "PAMM / MAM is enabled on your tenant. Your accounts and allocation details will appear below."
              : "PAMM / MAM is not currently enabled on your tenant. Once activated by your broker, this page will surface your investor allocation, the manager's published track record (where permitted), fee statements, and allocation history."}
          </p>
        </CardBody>
      </Card>

      {enabled && pammAccounts.length > 0 && (
        <Card>
          <CardHeader
            title="Your Accounts"
            subtitle={`${pammAccounts.length} account${pammAccounts.length === 1 ? "" : "s"}`}
          />
          <CardBody className="text-xs">
            <div className="space-y-2">
              {pammAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex items-center justify-between rounded border border-line/50 bg-ink-900/50 p-3"
                >
                  <div>
                    <div className="font-medium text-fg">
                      {account.id}
                    </div>
                    <div className="text-2xs text-fgdim">
                      {account.type} · {account.server} · {account.currency}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium text-fg">
                      ${account.equity.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                    <div className="text-2xs text-fgdim">
                      Balance: ${account.balance.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader title="For investors" />
          <CardBody className="text-xs text-fgdim">
            <ul className="list-disc pl-4 space-y-1">
              <li>Your allocation share and current equity in the master account</li>
              <li>Net P/L attributable to you after fees</li>
              <li>Management and performance fee statements</li>
              <li>Subscription / redemption windows set by your broker</li>
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="For managers"
            subtitle="Where the broker has granted manager access"
          />
          <CardBody className="text-xs text-fgdim">
            <ul className="list-disc pl-4 space-y-1">
              <li>Master account trading view with allocation-aware sizing</li>
              <li>Investor roster with current allocations</li>
              <li>Fee schedule and high-water mark tracking</li>
            </ul>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Disclosures" />
        <CardBody className="text-2xs text-fgdim space-y-1">
          <p>PAMM / MAM investments involve capital risk. Past returns do not predict future results.</p>
          <p>
            AVORA CAPITAL does not recommend managers. Your broker is responsible for manager due-diligence
            and disclosures.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
