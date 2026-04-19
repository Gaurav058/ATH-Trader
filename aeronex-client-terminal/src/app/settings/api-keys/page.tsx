"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/lib/features";

export default function ApiKeysPage() {
  const [toast, setToast] = React.useState<string | null>(null);
  const apiKeysFeature = useFeature("API_KEYS");
  const isEnabled = apiKeysFeature === "ENABLED" || apiKeysFeature === "RESTRICTED";

  React.useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 2500);
      return () => clearTimeout(t);
    }
  }, [toast]);

  return (
    <div className="space-y-3 p-4">
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">
          {toast}
        </div>
      )}
      <PageHeader
        crumbs={["Settings", "API Keys"]}
        title="API Keys"
        actions={
          isEnabled ? (
            <Button
              size="sm"
              variant="brand"
              onClick={() => setToast("API key generation is not yet available. Contact your broker.")}
            >
              Generate Key
            </Button>
          ) : null
        }
      />

      {!isEnabled ? (
        <Card>
          <CardHeader title="API Keys" subtitle="Programmatic access to your trading account" />
          <CardBody className="text-xs text-fgdim">
            <div className="space-y-3">
              <p>
                API keys allow third-party applications and trading bots to interact with your account.
              </p>
              <div className="rounded border border-line bg-ink-800 p-4 text-center">
                <div className="text-sm font-medium text-fg">API Keys - Coming Soon</div>
                <div className="mt-1 text-fgdim">
                  This feature is not currently enabled on your tenant. Contact your broker to enable API access.
                </div>
                <div className="mt-2">
                  <Badge tone="info">Coming Soon</Badge>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Your API Keys" subtitle="Programmatic access to your trading account" />
          <CardBody className="text-xs text-fgdim">
            <div className="space-y-3">
              <p>
                API keys allow third-party applications and trading bots to interact with your account.
                Keys are scoped to read-only or full-trade access and can be revoked at any time.
              </p>
              <div className="rounded border border-line bg-ink-800 p-4 text-center">
                <div className="text-sm font-medium text-fg">No API Keys</div>
                <div className="mt-1 text-fgdim">
                  You have not generated any API keys yet.
                </div>
              </div>
              <div className="rounded border border-warn/30 bg-warn/5 p-2 text-warn">
                API keys grant direct access to your account. Never share your secret key. Enable IP
                whitelisting for production bots.
              </div>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
