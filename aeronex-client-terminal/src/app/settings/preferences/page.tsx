"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useShell } from "@/components/shell/shell-context";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
import { useTheme } from "@/components/theme-provider";

type Prefs = {
  density: "compact" | "comfortable";
  theme: "dark" | "light";
  notifTrade: boolean;
  notifMoney: boolean;
  notifNotices: boolean;
};

const DEFAULTS: Prefs = {
  density: "compact",
  theme: "dark",
  notifTrade: true,
  notifMoney: true,
  notifNotices: true,
};

const STORAGE_KEY = "aeronex.client.prefs";

type UserProfile = {
  id: string;
  email: string;
  preferences?: Partial<Prefs>;
  [key: string]: unknown;
};

export default function Page() {
  const { positionMode, oneClickTrading, setOneClickTrading } = useShell();
  const { theme, setTheme } = useTheme();
  const [prefs, setPrefs] = React.useState<Prefs>(DEFAULTS);
  const [saved, setSaved] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    // Try to load from API first, fallback to localStorage
    apiGet<UserProfile>("/api/me")
      .then((profile) => {
        if (profile.preferences) {
          const next = { ...DEFAULTS, ...profile.preferences };
          setPrefs(next);
          setTheme(next.theme);
        } else {
          setPrefs((p) => ({ ...p, theme }));
        }
        setLoading(false);
      })
      .catch(() => {
        // API failed, try localStorage
        try {
          const raw =
            typeof window !== "undefined"
              ? window.localStorage.getItem(STORAGE_KEY)
              : null;
          if (raw) {
            const next = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) };
            setPrefs(next);
            setTheme(next.theme);
          } else {
            setPrefs((p) => ({ ...p, theme }));
          }
        } catch {
          /* ignore */
        }
        setLoading(false);
      });
  }, [setTheme, theme]);

  const save = async () => {
    // Save to localStorage as cache
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }

    // Save to API
    try {
      await apiPatch("/api/me", { preferences: prefs });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      // Remove localStorage cache on API failure so user doesn't see stale data
      try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      setErr(e instanceof ApiError ? e.message : "Failed to save preferences");
      setTimeout(() => setErr(null), 4000);
    }
  };

  const toggle = <K extends keyof Prefs>(k: K, v: Prefs[K]) => {
    setPrefs((p) => ({ ...p, [k]: v }));
    if (k === "theme") setTheme(v as Prefs["theme"]);
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Settings", "Preferences"]}
        title="Preferences"
        actions={
          <div className="flex items-center gap-2">
            {saved && <Badge tone="good">SAVED</Badge>}
            {err && <Badge tone="bad">ERROR</Badge>}
            <Button size="sm" variant="brand" onClick={save} disabled={loading}>
              {loading ? "Loading..." : "Save"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Display" subtitle="Terminal look and feel" />
          <CardBody className="space-y-2 text-xs">
            <Row k="Density">
              <Seg value={prefs.density} options={["compact", "comfortable"]} onChange={(v) => toggle("density", v as Prefs["density"])} />
            </Row>
            <Row k="Theme">
              <Seg value={prefs.theme} options={["dark", "light"]} onChange={(v) => toggle("theme", v as Prefs["theme"])} />
            </Row>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Notifications" subtitle="Which events surface in the inbox" />
          <CardBody className="space-y-2 text-xs">
            <Row k="Trade fills & closes">
              <Toggle value={prefs.notifTrade} onChange={(v) => toggle("notifTrade", v)} />
            </Row>
            <Row k="Deposits & withdrawals">
              <Toggle value={prefs.notifMoney} onChange={(v) => toggle("notifMoney", v)} />
            </Row>
            <Row k="Notices & restrictions">
              <Toggle value={prefs.notifNotices} onChange={(v) => toggle("notifNotices", v)} />
            </Row>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Watchlist" />
        <CardBody className="text-xs text-fgdim">
          Manage favourite symbols in{" "}
          <Link href="/market" className="text-brand-400 hover:underline">Market Watch</Link>. Toggles sync across
          devices.
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Position Management" subtitle="Configured by your broker" />
        <CardBody className="space-y-2 text-xs">
          <Row k="Position Mode">
            <Badge tone={positionMode === "HEDGING" ? "brand" : "warn"}>{positionMode}</Badge>
          </Row>
          <div className="text-2xs text-fgdim mt-2">
            {positionMode === "HEDGING"
              ? "Hedging mode: each position is shown individually, even if multiple positions exist on the same symbol."
              : "Netting mode: positions on the same symbol are automatically aggregated into a net position."}
            {" "}This setting is managed by your broker and cannot be changed here.
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Trading" subtitle="Quick trading options" />
        <CardBody className="space-y-2 text-xs">
          <Row k="One-Click Trading">
            <Toggle value={oneClickTrading} onChange={(v) => setOneClickTrading(v)} />
          </Row>
          <div className="text-2xs text-fgdim mt-2">
            {oneClickTrading
              ? "One-click mode: BUY/SELL buttons execute market orders immediately without a dialog."
              : "Dialog mode: BUY/SELL buttons open the order form for review before execution."}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span>{children}</span>
    </div>
  );
}
function Seg({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <button key={o} onClick={() => onChange(o)}
          className={"rounded border px-2 py-0.5 text-2xs " + (value === o ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
          {o}
        </button>
      ))}
    </div>
  );
}
function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!value)}
      className={"rounded border px-2 py-0.5 text-2xs " + (value ? "border-good/40 bg-good/10 text-good" : "border-line bg-ink-800 text-fgdim hover:bg-ink-700")}>
      {value ? "ON" : "OFF"}
    </button>
  );
}
