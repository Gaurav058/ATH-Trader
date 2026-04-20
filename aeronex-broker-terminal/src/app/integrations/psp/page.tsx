"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Settings } from "lucide-react";
import { apiPost, apiPatch } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";

type PSP = {
  id: string;
  pspCode: string;
  name: string;
  provider: string;
  category: "BANK" | "CRYPTO" | "GATEWAY";
  status: "ACTIVE" | "INACTIVE";
  connectionType: string;
  webhookUrl?: string;
  enabled: boolean;
  updatedAt?: string;
};

type PSPSettings = {
  apiKey: string;
  webhookUrl: string;
  enabled: boolean;
};

const SEED: PSP[] = [
  { id: "wise", pspCode: "wise", name: "Wise", provider: "Wise Transfer", category: "BANK", status: "ACTIVE", connectionType: "API", enabled: true },
  { id: "localbank", pspCode: "localbank", name: "Local Bank Wire", provider: "Local Bank", category: "BANK", status: "ACTIVE", connectionType: "SEPA", enabled: true },
  { id: "stripe", pspCode: "stripe", name: "Stripe", provider: "Stripe Inc.", category: "GATEWAY", status: "ACTIVE", connectionType: "API", enabled: true },
  { id: "paypal", pspCode: "paypal", name: "PayPal", provider: "PayPal Inc.", category: "GATEWAY", status: "INACTIVE", connectionType: "API", enabled: false },
  { id: "coingate", pspCode: "coingate", name: "CoinGate", provider: "CoinGate Ltd.", category: "CRYPTO", status: "ACTIVE", connectionType: "WebSocket", enabled: true },
  { id: "bitpay", pspCode: "bitpay", name: "BitPay", provider: "BitPay Inc.", category: "CRYPTO", status: "INACTIVE", connectionType: "API", enabled: false },
];

const CATEGORIES: Array<PSP["category"]> = ["BANK", "GATEWAY", "CRYPTO"];
const CATEGORY_LABELS: Record<PSP["category"], string> = {
  BANK: "Bank Transfer",
  GATEWAY: "Payment Gateways",
  CRYPTO: "Crypto Wallets",
};

export default function Page() {
  const { data: apiPsps } = useApi<PSP[]>("/api/config/psp");
  const [psps, setPsps] = React.useState<PSP[]>(SEED);
  const [selectedPsp, setSelectedPsp] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string | null>(null);
  const [editSettings, setEditSettings] = React.useState<PSPSettings | null>(null);

  // Merge API data with SEED data on API load
  React.useEffect(() => {
    if (apiPsps && Array.isArray(apiPsps)) {
      const merged = SEED.map((seed) => {
        const apiMatch = apiPsps.find((api) => api.pspCode === seed.pspCode);
        if (apiMatch) {
          return {
            ...seed,
            status: apiMatch.status,
            enabled: apiMatch.enabled,
            webhookUrl: apiMatch.webhookUrl,
          };
        }
        return seed;
      });
      setPsps(merged);
    }
  }, [apiPsps]);

  const saveSettings = async () => {
    if (!selectedPsp || !editSettings) return;
    const pspData = psps.find((p) => p.id === selectedPsp);
    if (!pspData) return;

    try {
      await apiPost("/api/config/psp", {
        pspCode: pspData.pspCode,
        name: pspData.name,
        provider: pspData.provider,
        category: pspData.category,
        connectionType: pspData.connectionType,
        status: pspData.status,
        apiKey: editSettings.apiKey,
        webhookUrl: editSettings.webhookUrl,
        enabled: editSettings.enabled,
      });

      // Update local state
      const updated = psps.map((p) =>
        p.id === selectedPsp
          ? { ...p, webhookUrl: editSettings.webhookUrl, enabled: editSettings.enabled }
          : p
      );
      setPsps(updated);

      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setSelectedPsp(null);
      setEditSettings(null);
    } catch (err) {
      console.error("Failed to save PSP config:", err);
      alert("Failed to save PSP configuration");
    }
  };

  const openSettings = (pspId: string) => {
    const pspData = psps.find((p) => p.id === pspId);
    if (!pspData) return;
    setSelectedPsp(pspId);
    setEditSettings({
      apiKey: "",
      webhookUrl: pspData.webhookUrl || "",
      enabled: pspData.enabled,
    });
    setTestResult(null);
  };

  const testConnection = async () => {
    if (!selectedPsp) return;
    const pspData = psps.find((p) => p.id === selectedPsp);
    if (!pspData) return;

    setTestResult("Testing...");
    try {
      const result = await apiPatch("/api/config/psp", {
        action: "test",
        pspCode: pspData.pspCode,
      });
      setTestResult(
        (result as { success?: boolean }).success
          ? "✓ Connection successful"
          : "✗ Connection failed"
      );
      setTimeout(() => setTestResult(null), 2000);
    } catch (err) {
      console.error("Test failed:", err);
      setTestResult("✗ Connection failed");
      setTimeout(() => setTestResult(null), 2000);
    }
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
                      <div className="flex justify-between"><span>Status:</span><span className="text-fg">{psp.enabled ? "Enabled" : "Disabled"}</span></div>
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
