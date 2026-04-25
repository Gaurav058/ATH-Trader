"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { apiPost, api } from "@/lib/api-client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface EffectiveConfig {
  key: string;
  effectiveValue: string;
  effectiveTier: string;
  allTiers: ConfigTierEntry[];
}

type ConfigTierEntry = {
  id: string;
  tier: string;
  value: string;
  tenantId: string | null;
  region: string | null;
  environment: string | null;
  key?: string;
};

const TIERS = [
  { level: 1, key: "GLOBAL",      name: "Global Defaults",     owner: "PROVIDER_ADMIN", desc: "Baseline values shipped with the platform" },
  { level: 2, key: "REGION",      name: "Region / Policy",     owner: "PROVIDER_ADMIN", desc: "Regulatory overrides keyed by region code" },
  { level: 3, key: "TENANT_TPL",  name: "Tenant Template",     owner: "PROVIDER_ADMIN", desc: "Reusable tenant archetypes (retail / pro / IB)" },
  { level: 4, key: "TENANT",      name: "Tenant Override",     owner: "PROVIDER_ADMIN", desc: "Per-tenant explicit overrides" },
  { level: 5, key: "ENVIRONMENT", name: "Environment Override",owner: "PROVIDER_OPS",   desc: "DEV / UAT / CANARY / PROD-scoped overrides" },
  { level: 6, key: "EMERGENCY",   name: "Emergency Override",  owner: "PROVIDER_ADMIN · 2-sign", desc: "Hot-patch values · auto-expires 24h" },
];

export default function Page() {
  const { data: configs, loading, refresh } = useApi<EffectiveConfig[]>("/api/config/system");
  useApi("/api/services");
  useApi("/api/tenants");

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editValue, setEditValue] = React.useState("");
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [addForm, setAddForm] = React.useState({
    tier: "GLOBAL",
    key: "",
    value: "",
    tenantId: "",
  });
  const [isSaving, setIsSaving] = React.useState(false);

  const handleEditStart = (_entry: EffectiveConfig, tier: ConfigTierEntry) => {
    setEditingId(tier.id);
    setEditValue(tier.value);
  };

  const handleSaveEdit = async (entryId: string) => {
    setIsSaving(true);
    try {
      // Find the entry being edited to get context
      let foundEntry: ConfigTierEntry | null = null;
      for (const cfg of configs || []) {
        const entry = cfg.allTiers.find((e) => e.id === entryId);
        if (entry) {
          foundEntry = { ...entry };
          break;
        }
      }

      if (!foundEntry) return;

      await apiPost("/api/config/system", {
        tier: foundEntry.tier,
        key: foundEntry.key ?? "unknown",
        value: editValue,
        tenantId: foundEntry.tenantId || undefined,
        region: foundEntry.region || undefined,
        environment: foundEntry.environment || undefined,
      });
      setEditingId(null);
      refresh();
    } catch (e) {
      console.error("Save failed:", e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!confirm("Delete this config entry?")) return;
    setIsSaving(true);
    try {
      await api("/api/config/system", { method: "DELETE", body: { id } });
      refresh();
    } catch (e) {
      console.error("Delete failed:", e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.key || !addForm.value) return;
    setIsSaving(true);
    try {
      await apiPost("/api/config/system", {
        tier: addForm.tier,
        key: addForm.key,
        value: addForm.value,
        tenantId: addForm.tenantId || undefined,
      });
      setAddForm({ tier: "GLOBAL", key: "", value: "", tenantId: "" });
      setShowAddForm(false);
      refresh();
    } catch (e) {
      console.error("Add failed:", e);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Platform Configuration", "Configuration System"]}
        title="Configuration System"
        actions={<Badge tone="neutral">{TIERS.length} tiers</Badge>}
      />

      {/* Tier Hierarchy Reference */}
      <Card>
        <CardHeader title="Six-Tier Hierarchy" subtitle="Higher tier wins · full chain visible per key · every write audited" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Level</th>
                <th className="p-2 text-left">Tier</th>
                <th className="p-2 text-left">Name</th>
                <th className="p-2 text-left">Owner</th>
                <th className="p-2 text-left">Purpose</th>
              </tr>
            </thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab text-fgdim">L{t.level}</td>
                  <td className="p-2">
                    <Badge
                      tone={
                        t.key === "EMERGENCY"
                          ? "bad"
                          : t.key === "ENVIRONMENT"
                            ? "warn"
                            : "info"
                      }
                    >
                      {t.key}
                    </Badge>
                  </td>
                  <td className="p-2">{t.name}</td>
                  <td className="p-2 text-fgdim">{t.owner}</td>
                  <td className="p-2">{t.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      {/* Live Config Data Table */}
      <Card>
        <CardHeader
          title="Live Configuration Values"
          subtitle="Real data from database · edit or delete entries · higher tier always wins"
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-4 text-fgdim text-xs">Loading configurations...</div>
          ) : !configs || configs.length === 0 ? (
            <div className="p-4 text-fgdim text-xs">No configurations found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-line text-2xs uppercase text-fgdim bg-bgalt">
                  <tr>
                    <th className="p-2 text-left">Key</th>
                    <th className="p-2 text-left">Effective Value</th>
                    <th className="p-2 text-left">Effective Tier</th>
                    <th className="p-2 text-left">All Tiers</th>
                    <th className="p-2 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {configs.map((cfg) => (
                    <tr key={cfg.key} className="border-b border-line last:border-none hover:bg-bgalt transition">
                      <td className="p-2 mono-tab font-mono text-sm">{cfg.key}</td>
                      <td className="p-2">
                        <Badge tone="good">{cfg.effectiveValue}</Badge>
                      </td>
                      <td className="p-2">
                        <Badge
                          tone={
                            cfg.effectiveTier === "EMERGENCY"
                              ? "bad"
                              : cfg.effectiveTier === "ENVIRONMENT"
                                ? "warn"
                                : "info"
                          }
                        >
                          {cfg.effectiveTier}
                        </Badge>
                      </td>
                      <td className="p-2">
                        <div className="space-y-1">
                          {cfg.allTiers.map((tier) => (
                            <div key={tier.id} className="flex items-center gap-2 text-xs">
                              <span className="text-fgdim w-20">{tier.tier}:</span>
                              {editingId === tier.id ? (
                                <Input
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  className="flex-1 text-xs"
                                  autoFocus
                                />
                              ) : (
                                <span className="mono-tab flex-1">{tier.value}</span>
                              )}
                              {editingId === tier.id ? (
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    onClick={() => handleSaveEdit(tier.id)}
                                    disabled={isSaving}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="default"
                                    onClick={() => setEditingId(null)}
                                    disabled={isSaving}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleEditStart(cfg, tier)}
                                    disabled={isSaving}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => handleDeleteEntry(tier.id)}
                                    disabled={isSaving}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="p-2 text-center">
                        <span className="text-2xs text-fgdim">
                          {cfg.allTiers.length} tier{cfg.allTiers.length !== 1 ? "s" : ""}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Add Override Form */}
      <Card>
        <CardHeader
          title="Add Override"
          subtitle="Create a new configuration entry at any tier"
        />
        <CardBody>
          {showAddForm ? (
            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-2xs uppercase text-fgdim mb-1">Tier</label>
                  <select
                    value={addForm.tier}
                    onChange={(e) =>
                      setAddForm({ ...addForm, tier: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-line rounded bg-bgalt"
                  >
                    <option value="GLOBAL">GLOBAL</option>
                    <option value="REGION">REGION</option>
                    <option value="TENANT">TENANT</option>
                    <option value="ENVIRONMENT">ENVIRONMENT</option>
                    <option value="EMERGENCY">EMERGENCY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-2xs uppercase text-fgdim mb-1">Key</label>
                  <Input
                    value={addForm.key}
                    onChange={(e) =>
                      setAddForm({ ...addForm, key: e.target.value })
                    }
                    placeholder="e.g. risk.marginCallPct"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-2xs uppercase text-fgdim mb-1">Value</label>
                  <Input
                    value={addForm.value}
                    onChange={(e) =>
                      setAddForm({ ...addForm, value: e.target.value })
                    }
                    placeholder="e.g. 85"
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="block text-2xs uppercase text-fgdim mb-1">
                    Tenant ID (optional)
                  </label>
                  <Input
                    value={addForm.tenantId}
                    onChange={(e) =>
                      setAddForm({ ...addForm, tenantId: e.target.value })
                    }
                    placeholder="e.g. BRK-1001"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleAddSubmit} disabled={isSaving || !addForm.key || !addForm.value}>
                  {isSaving ? "Adding..." : "Add Override"}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => setShowAddForm(false)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <Button onClick={() => setShowAddForm(true)}>
              + Add New Override
            </Button>
          )}
        </CardBody>
      </Card>

      {/* Documentation */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Rollback Semantics" />
          <CardBody className="text-xs text-fgdim space-y-2">
            <p>
              Every override write is audited with before/after JSON and tagged with the resolving tier.
              Rollback re-applies the prior value and emits a CRIT audit if the original change was CRIT.
            </p>
            <p>
              Emergency-tier overrides are time-bounded: unless extended by 2-sign approval, they expire
              automatically at T+24h and the effective value falls back to the next-lower tier.
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Change Windows" />
          <CardBody className="text-xs space-y-1">
            <Row k="GLOBAL / REGION / TEMPLATE" v="Only during scheduled release windows" />
            <Row k="TENANT" v="Any time · requires PROVIDER_ADMIN" />
            <Row k="ENVIRONMENT" v="Any time · PROVIDER_OPS sufficient" />
            <Row k="EMERGENCY" v="Any time · 2-sign · auto-expires" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span>{v}</span>
    </div>
  );
}
