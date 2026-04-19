"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";

type NotifPref = { key: string; label: string; description: string; enabled: boolean };

const DEFAULTS: NotifPref[] = [
  { key: "trade_open", label: "Trade Opened", description: "When a new position is opened or an order is triggered", enabled: true },
  { key: "trade_close", label: "Trade Closed", description: "When a position is closed manually, by SL/TP, or by stop-out", enabled: true },
  { key: "deposit", label: "Deposit Received", description: "When a deposit is credited to your account", enabled: true },
  { key: "withdrawal", label: "Withdrawal Processed", description: "When a withdrawal request is approved or rejected", enabled: true },
  { key: "margin_call", label: "Margin Call", description: "When your margin level drops below the warning threshold", enabled: true },
  { key: "notice", label: "Broker Notices", description: "Announcements, maintenance windows, and regulatory updates", enabled: true },
  { key: "security", label: "Security Alerts", description: "New sign-ins, 2FA changes, and suspicious activity", enabled: true },
  { key: "support", label: "Support Updates", description: "Replies to your support tickets", enabled: false },
];

const STORAGE_KEY = "aeronex.client.notif-prefs";

type UserProfile = {
  id: string;
  email: string;
  notificationPreferences?: Record<string, boolean>;
  [key: string]: unknown;
};

export default function NotificationPrefsPage() {
  const [prefs, setPrefs] = React.useState<NotifPref[]>(DEFAULTS);
  const [saved, setSaved] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    // Try to load from API first, fallback to localStorage
    apiGet<UserProfile>("/api/me")
      .then((profile) => {
        if (profile.notificationPreferences) {
          setPrefs((p) =>
            p.map((pref) => ({
              ...pref,
              enabled: profile.notificationPreferences![pref.key] ?? pref.enabled,
            }))
          );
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
            const map = JSON.parse(raw) as Record<string, boolean>;
            setPrefs((p) =>
              p.map((pref) => ({
                ...pref,
                enabled: map[pref.key] ?? pref.enabled,
              }))
            );
          }
        } catch {
          /* ignore */
        }
        setLoading(false);
      });
  }, []);

  const toggle = (key: string) =>
    setPrefs((p) =>
      p.map((pref) =>
        pref.key === key ? { ...pref, enabled: !pref.enabled } : pref
      )
    );

  const save = async () => {
    const map: Record<string, boolean> = {};
    prefs.forEach((p) => {
      map[p.key] = p.enabled;
    });

    // Save to localStorage as cache
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }

    // Save to API
    try {
      await apiPatch("/api/me", { notificationPreferences: map });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      // Remove localStorage cache on API failure
      try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      setErr(e instanceof ApiError ? e.message : "Failed to save notification preferences");
      setTimeout(() => setErr(null), 4000);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Settings", "Notifications"]}
        title="Notification Preferences"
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
      <Card>
        <CardHeader title="Email & Push Notifications" subtitle="Choose which events trigger a notification" />
        <CardBody className="p-0">
          <ul className="divide-y divide-line text-xs">
            {prefs.map((p) => (
              <li key={p.key} className="flex items-center justify-between px-3 py-2">
                <div>
                  <div className="font-medium">{p.label}</div>
                  <div className="text-fgdim">{p.description}</div>
                </div>
                <button
                  onClick={() => toggle(p.key)}
                  disabled={loading}
                  className={"rounded-full px-3 py-0.5 text-2xs font-medium border " + (p.enabled ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-line bg-ink-800 text-fgdim")}
                >
                  {p.enabled ? "ON" : "OFF"}
                </button>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
