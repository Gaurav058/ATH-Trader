"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";
import { ShieldCheck, Clock, KeyRound, Activity, LineChart, Archive, Lock, Power, Plug, Cable, Layers, Trash2 } from "lucide-react";

/**
 * GTM Master Controls — dedicated UI tiles over /api/config/system keys.
 * Does NOT introduce any new backend logic. All reads/writes go through the
 * existing 6-tier SystemConfig API. Each write audits through that endpoint.
 */

type EffectiveConfig = {
  key: string;
  effectiveValue: string;
  effectiveTier: string;
};

// ---- Control definitions ------------------------------------------------

type ControlKind = "bool" | "number" | "enum";

type Control = {
  key: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  kind: ControlKind;
  default: string;
  unit?: string;
  options?: Array<{ label: string; value: string }>;
  min?: number;
  max?: number;
  severity: "INFO" | "CRIT";
};

const CONTROLS: Control[] = [
  {
    key: "security.mfaEnforced",
    label: "MFA Enforcement",
    description: "Require TOTP for every INFRAOS / BROKER admin login.",
    icon: ShieldCheck, kind: "bool", default: "true", severity: "CRIT",
  },
  {
    key: "security.sessionIdleMinutes",
    label: "Session Idle Timeout",
    description: "Idle minutes before a session is invalidated.",
    icon: Clock, kind: "number", default: "30", unit: "min", min: 5, max: 240, severity: "INFO",
  },
  {
    key: "security.passwordPolicy",
    label: "Password Policy",
    description: "Minimum password strength class applied to all realms.",
    icon: KeyRound, kind: "enum", default: "STRONG", severity: "CRIT",
    options: [
      { label: "Standard (8+ chars)", value: "STANDARD" },
      { label: "Strong (12+ mixed)", value: "STRONG" },
      { label: "Paranoid (16+ symbols)", value: "PARANOID" },
    ],
  },
  {
    key: "trading.quoteStreamingEnabled",
    label: "Quote Streaming",
    description: "Enable SSE live-quote streaming for client terminals.",
    icon: Activity, kind: "bool", default: "true", severity: "CRIT",
  },
  {
    key: "trading.chartOhlcEnabled",
    label: "Chart OHLC",
    description: "Enable REST OHLC bar fetch for the trading terminal chart.",
    icon: LineChart, kind: "bool", default: "true", severity: "INFO",
  },
  {
    key: "security.auditRetentionDays",
    label: "Audit Retention",
    description: "Number of days audit log entries are retained online.",
    icon: Archive, kind: "number", default: "365", unit: "days", min: 30, max: 3650, severity: "INFO",
  },
  {
    key: "security.incidentLock",
    label: "Security Incident Lock",
    description: "When ON, blocks all non-INFRAOS mutations platform-wide.",
    icon: Lock, kind: "bool", default: "false", severity: "CRIT",
  },
  {
    key: "trading.globalTradingEnabled",
    label: "Global Trading",
    description: "Kill-switch for all trade execution across all tenants.",
    icon: Power, kind: "bool", default: "true", severity: "CRIT",
  },
  {
    key: "mt5_connector_enabled",
    label: "MT5 Connector (Module)",
    description: "Enable the MT5 connector adapter module. PROD eligibility is gated separately.",
    icon: Plug, kind: "bool", default: "false", severity: "INFO",
  },
  {
    key: "mt5_connector_prod_eligible",
    label: "MT5 Connector — PROD Eligible",
    description: "Allow the MT5 connector to bind/run in strict-PROD. Twelve-only law applies when OFF.",
    icon: Cable, kind: "bool", default: "false", severity: "CRIT",
  },
  {
    key: "bbook_execution_enabled",
    label: "B-book Execution",
    description: "Allow tenants to route execution to the internal B-book (INTERNAL_BBOOK LP).",
    icon: Layers, kind: "bool", default: "false", severity: "CRIT",
  },
  {
    key: "data_reset_enabled",
    label: "Destructive Data Reset",
    description: "Master arming switch for the destructive operational data-reset flow.",
    icon: Trash2, kind: "bool", default: "false", severity: "CRIT",
  },
];

// ------------------------------------------------------------------------

export default function Page() {
  const { data: configs, refresh } = useApi<EffectiveConfig[]>("/api/config/system");
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const valueFor = (key: string, fallback: string): string => {
    const hit = configs?.find((c) => c.key === key);
    return hit?.effectiveValue ?? fallback;
  };

  const tierFor = (key: string): string | null => {
    const hit = configs?.find((c) => c.key === key);
    return hit?.effectiveTier ?? null;
  };

  async function save(c: Control, newValue: string) {
    const confirmMsg =
      c.severity === "CRIT"
        ? `Save GLOBAL ${c.label} = ${newValue}? This affects the entire platform and is audited CRIT.`
        : null;
    if (confirmMsg && !confirm(confirmMsg)) return;
    setBusyKey(c.key);
    try {
      await apiPost("/api/config/system", {
        tier: "GLOBAL",
        key: c.key,
        value: newValue,
      });
      setToast(`${c.label} saved · ${newValue}`);
      refresh?.();
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : "Save failed");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-3 p-4">
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">
          {toast}
        </div>
      )}
      <PageHeader
        crumbs={["Platform Configuration", "Master Controls"]}
        title="Master Controls"
        actions={<Badge tone="warn">GLOBAL tier · platform-wide</Badge>}
      />
      <Card>
        <CardHeader
          title="GTM Master Switches"
          subtitle="High-impact controls wired over /api/config/system. CRIT switches confirm before saving and are audited."
        />
        <CardBody>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {CONTROLS.map((c) => {
              const cur = valueFor(c.key, c.default);
              const tier = tierFor(c.key);
              const Icon = c.icon;
              return (
                <div key={c.key} className="rounded border border-line bg-ink-900 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-brand-400" />
                      <div className="text-sm font-medium text-fg">{c.label}</div>
                    </div>
                    <Badge tone={c.severity === "CRIT" ? "bad" : "info"}>{c.severity}</Badge>
                  </div>
                  <div className="mt-1 text-2xs text-fgdim">{c.description}</div>
                  <div className="mt-2 text-2xs text-fgdim">
                    Current: <span className="text-fg font-mono">{cur}</span>
                    {tier && <span className="ml-2">· effective tier <span className="text-fg">{tier}</span></span>}
                  </div>
                  <div className="mt-3">
                    {c.kind === "bool" && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant={cur === "true" ? "brand" : "ghost"}
                          disabled={busyKey === c.key}
                          onClick={() => save(c, "true")}
                        >
                          ON
                        </Button>
                        <Button
                          size="sm"
                          variant={cur === "false" ? "brand" : "ghost"}
                          disabled={busyKey === c.key}
                          onClick={() => save(c, "false")}
                        >
                          OFF
                        </Button>
                      </div>
                    )}
                    {c.kind === "enum" && (
                      <div className="flex flex-wrap gap-2">
                        {c.options!.map((o) => (
                          <Button
                            key={o.value}
                            size="sm"
                            variant={cur === o.value ? "brand" : "ghost"}
                            disabled={busyKey === c.key}
                            onClick={() => save(c, o.value)}
                          >
                            {o.label}
                          </Button>
                        ))}
                      </div>
                    )}
                    {c.kind === "number" && (
                      <NumberEditor
                        current={cur}
                        unit={c.unit}
                        min={c.min}
                        max={c.max}
                        busy={busyKey === c.key}
                        onSave={(v) => save(c, v)}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardBody className="text-2xs text-fgdim">
          These tiles write to <code>/api/config/system</code> at tier <code>GLOBAL</code>. For per-region,
          per-tenant or emergency overrides, use the full{" "}
          <a className="text-brand-400 hover:underline" href="/config/system">Configuration System</a> editor.
          Every save emits an audit entry and respects the 6-tier hierarchy.
        </CardBody>
      </Card>
    </div>
  );
}

function NumberEditor({
  current, unit, min, max, busy, onSave,
}: {
  current: string; unit?: string; min?: number; max?: number; busy: boolean;
  onSave: (v: string) => void;
}) {
  const [val, setVal] = React.useState(current);
  React.useEffect(() => { setVal(current); }, [current]);
  const dirty = val !== current;
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        min={min}
        max={max}
        className="w-24"
      />
      {unit && <span className="text-2xs text-fgdim">{unit}</span>}
      <Button size="sm" variant="brand" disabled={busy || !dirty} onClick={() => onSave(val)}>
        Save
      </Button>
    </div>
  );
}
