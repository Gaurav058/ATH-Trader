"use client";
/**
 * AdvisoryBanner — Patch 08 (M11)
 *
 * Yellow non-dismissible label that flags a page as "Advisory" — its
 * outputs / displayed values are previews and **must not** be treated as
 * binding by retail traders, regulators, or external auditors. Used on
 * pages where the underlying engine is not yet evaluation-tested
 * (initially the AI Risk Console).
 *
 * The banner stays visible until the corresponding `featureKey` is flipped
 * to `ENABLED` in `/api/features`. To avoid every render hitting the
 * features endpoint, the result is memoised at module scope for the
 * lifetime of the tab.
 *
 * Usage (server-rendered, no client state):
 *   <AdvisoryBanner featureKey="AI_RISK_CONSOLE"
 *                   label="Advisory — non-binding preview"
 *                   reason="The risk engine evaluation harness ships in v2.1." />
 *
 * If the feature row can't be fetched (network error, 401, etc.) the banner
 * fails OPEN — i.e. it stays visible. That's the conservative choice:
 * a viewer must never *miss* the disclaimer because the API blinked.
 */
import * as React from "react";
import { TriangleAlert } from "lucide-react";

type FeatureRow = { key: string; defaultState: "ENABLED" | "DISABLED" | "RESTRICTED" };

let featureCache: Promise<FeatureRow[]> | null = null;
async function loadFeatures(): Promise<FeatureRow[]> {
  if (featureCache) return featureCache;
  featureCache = (async () => {
    try {
      const r = await fetch("/api/features", { cache: "no-store" });
      if (!r.ok) return [];
      const rows = (await r.json()) as FeatureRow[];
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  })();
  return featureCache;
}

export function AdvisoryBanner({
  featureKey,
  label = "Advisory — non-binding preview",
  reason,
}: {
  featureKey: string;
  label?: string;
  reason?: string;
}) {
  // Default to "visible" (fail-open). Flip to hidden only after we
  // confirm the feature is ENABLED.
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    loadFeatures().then((rows) => {
      if (cancelled) return;
      const row = rows.find((r) => r.key === featureKey);
      if (row && row.defaultState === "ENABLED") setHidden(true);
    });
    return () => {
      cancelled = true;
    };
  }, [featureKey]);

  if (hidden) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        <div className="font-semibold uppercase tracking-wider">{label}</div>
        {reason && <div className="text-amber-200/80">{reason}</div>}
      </div>
    </div>
  );
}
