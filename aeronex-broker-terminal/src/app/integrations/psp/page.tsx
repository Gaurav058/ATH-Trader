"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Settings } from "lucide-react";

type PSP = {
  id: string;
  name: string;
  provider: string;
  category: "BANK" | "CRYPTO" | "GATEWAY";
  status: "ACTIVE" | "INACTIVE";
  connectionType: string;
  lastSynced: string;
};

type PSPSettings = {
  apiKey: string;
  webhookUrl: string;
  enabled: boolean;
};

const SEED: PSP[] = [
  { id: "wise", name: "Wise", provider: "Wise Transfer", category: "BANK", status: "ACTIVE", connectionType: "API", lastSynced: "2 minutes ago" },
  { id: "localbank", name: "Local Bank Wire", provider: "Local Bank", category: "BANK", status: "ACTIVE", connectionType: "SEPA", lastSynced: "5 minutes ago" },
  { id: "stripe", name: "Stripe", provider: "Stripe Inc.", category: "GATEWAY", status: "ACTIVE", connectionType: "API", lastSynced: "1 minute ago" },
  { id: "paypal", name: "PayPal", provider: "PayPal Inc.", category: "GATEWAY", status: "INACTIVE", connectionType: "API", lastSynced: "3 days ago" },
  { id: "coingate", name: "CoinGate", provider: "CoinGate Ltd.", category: "CRYPTO", status: "ACTIVE", connectionType: "WebSocket", lastSynced: "30 seconds ago" },
  { id: "bitpay", name: "BitPay", provider: "BitPay Inc.", category: "CRYPTO", status: "INACTIVE", connectionType: "API", lastSynced: "7 days ago" },
];

const CATEGORIES: Array<PSP["category"]> = ["BANK", "GATEWAY", "CRYPTO"];
const CATEGORY_LABELS: Record<PSP["category"], string> = {
  BANK: "Bank Transfer",
  GATEWAY: "Payment Gateways",
  CRYPTO: "Crypto Wallets",
};

const KEY = "aeronex-psp-settings";

export default function Page() {
  const [psps, setPsps] = React.useState<PSP[]>(SEED);
  const [selectedPsp, setSelectedPsp] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string | null>(null);
  const [settings, setSettings] = React.useState<Record<string, PSPSettings>>({});
  const [editSettings, setEditSettings] = React.useState<PSPSettings | null>(null);

  React.useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
      if (raw) setSettings(JSON.parse(raw));
    } catch {}
  }, []);

  const saveSettings = () => {
    if (!selectedPsp || !editSettings) return;
    const updated = { ...settings, [selectedPsp]: editSettings };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(updated));
      setSettings(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setSelectedPsp(null);
      setEditSettings(null);
    } catch {}
  };

  const openSettings = (pspId: string) => {
    setSelectedPsp(pspId);
    setEditSettings(settings[pspId] || { apiKey: "", webhookUrl: "", enabled: true });
    setTestResult(null);
  };

  const testConnection = () => {
    setTestResult("Testing...");
    setTimeout(() => {
      setTestResult("✓ Connection successful");
      setTimeout(() => setTestResult(null), 2000);
    }, 800);
  };

  const closeModal = () => {
    setSelectedPsp(null);
    setEditSettings(null);
    setTestResult(null);
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Integrations", "PSP Integration"]} title="PSP Integration" actions={saved ? <Badge tone="good">Saved</Badge> : undefined} />
      <div className="text-xs text-fgdim mb-2">Bank, Crypto & Payment Gateway connections</div>

      {CATEGORIES.map((category) => {
        const items = psps.filter((p) => p.category === category);
        return (
          <div key={category}>
            <div className="px-1 py-2 text-sm font-semibold text-fg">{CATEGORY_LABELS[category]}</div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {items.map((psp) => (
                <Card key={psp.id}>
                  <CardBody className="p-3 space-y-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-semibold text-fg">{psp.name}</div>
                        <div className="text-2xs text-fgdim">{psp.provider}</div>
                      </div>
                      <Badge tone={psp.status === "ACTIVE" ? "good" : "neutral"}>{psp.status}</Badge>
                    </div>
                    <div className="space-y-1 text-xs text-fgdim">
                      <div className="flex justify-between"><span>Type:</span><span className="text-fg mono-tab">{psp.connectionType}</span></div>
                      <div className="flex justify-between"><span>Last Sync:</span><span className="text-fg">{psp.lastSynced}</span></div>
                    </div>
                    <button onClick={() => openSettings(psp.id)} className="flex w-full items-center justify-center gap-2 rounded border border-line px-2 py-1 text-2xs text-fgdim hover:bg-ink-800 hover:text-fg transition-colors">
                      <Settings className="h-3 w-3" />
                      Configure
                    </button>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        );
      })}

      {selectedPsp && editSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <Card className="w-full max-w-md">
            <CardHeader title={psps.find((p) => p.id === selectedPsp)?.name || "PSP Settings"} />
            <CardBody className="p-3 space-y-3">
              <div>
                <label className="block text-2xs uppercase text-fgdim mb-1">API Key</label>
                <input
                  type="password"
                  value={editSettings.apiKey}
                  onChange={(e) => setEditSettings({ ...editSettings, apiKey: e.target.value })}
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
                  placeholder="••••••••••••••••"
                />
              </div>
              <div>
                <label className="block text-2xs uppercase text-fgdim mb-1">Webhook URL</label>
                <input
                  type="text"
                  value={editSettings.webhookUrl}
                  onChange={(e) => setEditSettings({ ...editSettings, webhookUrl: e.target.value })}
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
                  placeholder="https://..."
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-xs text-fg">Enabled</label>
                <button
                  onClick={() => setEditSettings({ ...editSettings, enabled: !editSettings.enabled })}
                  className={`px-3 py-1 rounded border text-2xs ${editSettings.enabled ? "border-good text-good" : "border-line text-fgdim"}`}
                >
                  {editSettings.enabled ? "ON" : "OFF"}
                </button>
              </div>
              {testResult && (
                <div className={`rounded px-2 py-1 text-xs text-center ${testResult.includes("✓") ? "bg-good/20 text-good" : "bg-warn/20 text-warn"}`}>
                  {testResult}
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={testConnection} disabled={testResult?.includes("Testing")}>
                  Test Connection
                </Button>
                <Button size="sm" variant="outline" onClick={closeModal}>
                  Cancel
                </Button>
                <Button size="sm" onClick={saveSettings}>
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
