"use client";
import * as React from "react";
import { FeedStatusPill } from "./feed-status-pill";

export function StatusBar() {
  const [time, setTime] = React.useState(() => new Date());
  const [ping, setPing] = React.useState<number | null>(null);
  const [apiOk, setApiOk] = React.useState(true);

  // Update clock every second
  React.useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Keep status ownership local to avoid coupling with removed shell rows.
  React.useEffect(() => {
    let alive = true;
    const check = async () => {
      const start = performance.now();
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (!alive) return;
        setApiOk(res.ok);
        setPing(res.ok ? Math.round(performance.now() - start) : null);
      } catch {
        if (!alive) return;
        setApiOk(false);
        setPing(null);
      }
    };

    check();
    const t = setInterval(check, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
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
      {/* Patch 09 — quote-feed freshness pill (M5-client).
          Sits between ping and the right-aligned ath-live/F1 hints. */}
      <FeedStatusPill />
      <span style={{ flex: 1 }} />
      <span>ath-live · {dateStr}</span>
      <span>F1 for help</span>
    </div>
  );
}
