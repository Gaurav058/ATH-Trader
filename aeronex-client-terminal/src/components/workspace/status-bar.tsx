"use client";
import * as React from "react";

/**
 * StatusBar consumes the health-ping broadcast from WorkspaceToolbar
 * instead of running its own duplicate /api/health poller.
 * Event: "health-ping" — detail: { ping: number | null; ok: boolean }
 */
export function StatusBar() {
  const [time, setTime] = React.useState(() => new Date());
  const [ping, setPing] = React.useState<number | null>(null);
  const [apiOk, setApiOk] = React.useState(true);

  // Update clock every second
  React.useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Listen for health-ping events from WorkspaceToolbar
  React.useEffect(() => {
    const handler = (e: Event) => {
      const { ping: p, ok } = (e as CustomEvent<{ ping: number | null; ok: boolean }>).detail;
      setPing(p);
      setApiOk(ok);
    };
    window.addEventListener("health-ping", handler);
    return () => window.removeEventListener("health-ping", handler);
  }, []);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeStr = time.toLocaleTimeString("en-US", { hour12: false });
  const dateStr = time.toISOString().slice(0, 10).replace(/-/g, ".");

  return (
    <div className="statusbar">
      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span
          className="status-dot-live"
          style={{
            width: 6, height: 6, borderRadius: "50%",
            background: apiOk ? "var(--buy)" : "var(--sell)",
            display: "inline-block",
          }}
        />
        <span style={{ color: apiOk ? "var(--buy)" : "var(--sell)" }}>
          {apiOk ? "MARKET OPEN" : "DISCONNECTED"}
        </span>
      </span>
      <span>{tz.split("/").pop()?.replace("_", " ")} · {timeStr}</span>
      <span>
        Ping{" "}
        <b style={{ color: "var(--fg-0)", fontWeight: 600 }}>
          {ping != null ? `${ping} ms` : "—"}
        </b>
      </span>
      <span style={{ flex: 1 }} />
      <span>ath-live · {dateStr}</span>
      <span>F1 for help</span>
    </div>
  );
}
