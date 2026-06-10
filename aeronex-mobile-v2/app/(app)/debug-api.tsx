/**
 * Debug API connectivity screen.
 *
 * Hits every backend endpoint we expect in Phase 1, shows status + sample.
 * Reachable from Profile → About → tap version 5 times (deferred), OR
 * tap "Debug API" row on the About screen.
 */
import * as React from "react";
import { View, Text, ScrollView, Pressable } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { apiGet, ApiError } from "@/lib/api-client";

type Probe = {
  label: string;
  path: string;
  status: "idle" | "running" | "ok" | "fail";
  http?: number;
  millis?: number;
  sample?: string;
  error?: string;
};

const PROBES_INIT: Probe[] = [
  { label: "Auth — /api/me", path: "/api/me", status: "idle" },
  { label: "Account — /api/accounts/me", path: "/api/accounts/me", status: "idle" },
  { label: "Live quotes — /api/quotes?symbols=EURUSD", path: "/api/quotes?symbols=EURUSD", status: "idle" },
  { label: "Feed diagnostics — /api/debug/feed-status", path: "/api/debug/feed-status", status: "idle" },
  { label: "OHLC — /api/ohlc?symbol=EURUSD&tf=1h", path: "/api/ohlc?symbol=EURUSD&tf=1h", status: "idle" },
  { label: "Positions — /api/positions", path: "/api/positions", status: "idle" },
  { label: "Symbols lookup — /api/symbols/lookup?q=EUR", path: "/api/symbols/lookup?q=EUR", status: "idle" },
  { label: "Notices — /api/notices", path: "/api/notices", status: "idle" },
];

export default function DebugApiScreen() {
  const theme = useTheme();
  const [probes, setProbes] = React.useState<Probe[]>(PROBES_INIT);
  const [running, setRunning] = React.useState(false);

  const runAll = async () => {
    setRunning(true);
    for (let i = 0; i < probes.length; i++) {
      const p = probes[i];
      setProbes((arr) => {
        const next = [...arr];
        next[i] = { ...p, status: "running" };
        return next;
      });
      const started = Date.now();
      try {
        const data = await apiGet<unknown>(p.path);
        const millis = Date.now() - started;
        const sample =
          Array.isArray(data)
            ? `array(${data.length})${data.length > 0 ? " — first: " + JSON.stringify(data[0]).slice(0, 120) : ""}`
            : JSON.stringify(data).slice(0, 200);
        setProbes((arr) => {
          const next = [...arr];
          next[i] = { ...p, status: "ok", http: 200, millis, sample };
          return next;
        });
      } catch (e) {
        const millis = Date.now() - started;
        const http = e instanceof ApiError ? e.status : undefined;
        const error =
          e instanceof ApiError
            ? e.message || `API ${e.status}`
            : e instanceof Error
              ? e.message
              : "unknown";
        setProbes((arr) => {
          const next = [...arr];
          next[i] = { ...p, status: "fail", http, millis, error };
          return next;
        });
      }
    }
    setRunning(false);
  };

  React.useEffect(() => {
    void runAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SafeScreen>
      <ScreenHeader title="API connectivity" showBack subtitle="Phase 1 endpoint health" />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Button
          label={running ? "Running tests…" : "Re-run all"}
          variant="primary"
          onPress={runAll}
          loading={running}
        />

        {probes.map((p) => (
          <Card key={p.path} padded>
            <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
              {p.status === "running" ? (
                <Pill label="…" tone="warn" />
              ) : p.status === "ok" ? (
                <Pill label="OK" tone="good" dot />
              ) : p.status === "fail" ? (
                <Pill label={p.http ? `HTTP ${p.http}` : "FAIL"} tone="bad" dot />
              ) : (
                <Pill label="—" tone="muted" />
              )}
              {p.millis != null && (
                <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs }}>
                  {p.millis}ms
                </Text>
              )}
            </View>
            <Text
              style={{
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.sm,
                fontWeight: theme.typography.weight.semibold,
                marginTop: theme.spacing.sm,
              }}
            >
              {p.label}
            </Text>
            <Text
              style={{
                color: theme.palette.fg.dim,
                fontSize: theme.typography.size.xs,
                fontFamily: theme.typography.family.mono,
                marginTop: 2,
              }}
            >
              {p.path}
            </Text>
            {p.sample && (
              <Pressable onPress={() => {}}>
                <Text
                  style={{
                    color: theme.palette.fg.secondary,
                    fontSize: theme.typography.size.xs,
                    fontFamily: theme.typography.family.mono,
                    marginTop: theme.spacing.sm,
                  }}
                  numberOfLines={6}
                >
                  {p.sample}
                </Text>
              </Pressable>
            )}
            {p.error && (
              <Text
                style={{
                  color: theme.palette.status.bad,
                  fontSize: theme.typography.size.xs,
                  fontFamily: theme.typography.family.mono,
                  marginTop: theme.spacing.sm,
                }}
                numberOfLines={4}
              >
                {p.error}
              </Text>
            )}
          </Card>
        ))}

        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textAlign: "center", marginTop: theme.spacing.lg }}>
          Tests fire with your current session token. 401 here means re-login.
        </Text>
      </ScrollView>
    </SafeScreen>
  );
}
