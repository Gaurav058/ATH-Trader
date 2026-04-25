"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiPatch } from "@/lib/api-client";

const KEY = "aeronex-broker-terminal-prefs";

type Prefs = {
  density: "compact" | "cozy";
  theme: "dark" | "light";
  confirmBulkOps: boolean;
  requireReasonOnCredit: boolean;
  audibleAlerts: boolean;
  hotkeys: boolean;
};

const DEFAULTS: Prefs = {
  density: "compact", theme: "dark", confirmBulkOps: true,
  requireReasonOnCredit: true, audibleAlerts: false, hotkeys: true,
};

export default function Page() {
  const [prefs, setPrefs] = React.useState<Prefs>(DEFAULTS);
  const [saved, setSaved] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
      if (raw) setPrefs({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {}
  }, []);

  const save = async () => {
    setSaveErr(false);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(prefs));
      // Also persist to server — surface errors
      try {
        await apiPatch("/api/me", { preferences: prefs });
      } catch {
        setSaveErr(true);
        setTimeout(() => setSaveErr(false), 4000);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {}
  };

  const reset = () => setPrefs(DEFAULTS);

  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Terminal Settings"]} title="Terminal Settings" actions={saveErr ? <Badge tone="bad">Server sync failed — saved locally only</Badge> : saved ? <Badge tone="good">Saved</Badge> : <Badge tone="neutral">Local to this browser</Badge>} />

      <Card>
        <CardHeader title="Display" subtitle="UI density + theme preferences (client-side only)" />
        <CardBody className="p-3 grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Density</div>
            <div className="flex gap-2">
              {(["compact", "cozy"] as const).map((d) => (
                <button key={d} onClick={() => set("density", d)} className={`text-xs px-3 py-1 rounded border ${prefs.density === d ? "border-brand-400 text-brand-400" : "border-line text-fgdim"}`}>{d}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Theme</div>
            <div className="flex gap-2">
              {(["dark", "light"] as const).map((t) => (
                <button key={t} onClick={() => set("theme", t)} className={`text-xs px-3 py-1 rounded border ${prefs.theme === t ? "border-brand-400 text-brand-400" : "border-line text-fgdim"}`}>{t}</button>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Safety & Guardrails" subtitle="Within tenant-level limits — cannot loosen, only tighten" />
        <CardBody className="p-3 space-y-2 text-xs">
          <Toggle label="Always confirm bulk operations"      v={prefs.confirmBulkOps}         onChange={(v) => set("confirmBulkOps", v)} />
          <Toggle label="Require reason on Credit / Bonus"     v={prefs.requireReasonOnCredit}  onChange={(v) => set("requireReasonOnCredit", v)} />
          <Toggle label="Audible alerts on CRIT events"        v={prefs.audibleAlerts}          onChange={(v) => set("audibleAlerts", v)} />
          <Toggle label="Enable keyboard shortcuts"            v={prefs.hotkeys}                onChange={(v) => set("hotkeys", v)} />
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={reset}>Reset defaults</Button>
        <Button onClick={save}>Save</Button>
      </div>
    </div>
  );
}

function Toggle({ label, v, onChange }: { label: string; v: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-2 last:border-none">
      <span>{label}</span>
      <button onClick={() => onChange(!v)} className={`text-xs px-3 py-1 rounded border ${v ? "border-good text-good" : "border-line text-fgdim"}`}>{v ? "ON" : "OFF"}</button>
    </div>
  );
}
