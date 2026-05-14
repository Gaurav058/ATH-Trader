/**
 * FeedProviderRuntimeConfigEditor — provider-key-aware form for editing a
 * FeedProvider's `runtimeConfig` JSON blob.
 *
 * Keys rendered here MUST stay in sync with the readers in
 *   aeronex-api/src/lib/market-data/providers/twelve-data.ts        (readRuntimeConfig)
 *   aeronex-api/src/lib/market-data/providers/mt5-connector.ts      (readRuntimeConfig)
 *
 * `internal-simulated` reads no runtimeConfig keys, so for that provider the
 * editor renders an informational notice only.
 *
 * Mirrors the LP runtime-config editor's design: bridge-aware → provider-aware,
 * unknown keys round-trip, no secrets accepted.
 */
"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sliders, AlertCircle } from "lucide-react";

export type FeedProviderRuntimeConfigEditorProps = {
  /** Provider key, e.g. "twelve-data" / "mt5-connector" / "internal-simulated". */
  providerKey: string | null;
  value: Record<string, unknown> | null | undefined;
  canEdit: boolean;
  onSave: (next: Record<string, unknown>) => Promise<void>;
};

type Draft = {
  baseUrl: string;
  requestTimeoutMs: string;
  staleAfterMs: string;
  probeSymbol: string;
  defaultSymbols: string; // comma-separated
  symbolAliases: string; // JSON textarea (record<string,string>)
  searchLimit: string;
  derivedSpreadBps: string;
};

const STANDARD_PROVIDER_KEYS = new Set(["twelve-data", "mt5-connector"]);

function defaultDraft(providerKey: string | null | undefined): Draft {
  const isTwelve = providerKey === "twelve-data";
  return {
    baseUrl: "",
    requestTimeoutMs: "8000",
    staleAfterMs: "60000",
    probeSymbol: isTwelve ? "EUR/USD" : "EURUSD",
    defaultSymbols: "",
    symbolAliases: "",
    searchLimit: "25",
    derivedSpreadBps: "2",
  };
}

function parseDraft(
  raw: Record<string, unknown> | null | undefined,
  providerKey: string | null | undefined,
): Draft {
  const r = raw ?? {};
  const fallback = defaultDraft(providerKey);

  // symbols can be string[] or comma-CSV.
  const symbolsArr = Array.isArray(r["symbols"])
    ? (r["symbols"] as unknown[]).map((s) => String(s))
    : Array.isArray(r["defaultSymbols"])
      ? (r["defaultSymbols"] as unknown[]).map((s) => String(s))
      : null;
  const aliases =
    r["symbolAliases"] && typeof r["symbolAliases"] === "object" && !Array.isArray(r["symbolAliases"])
      ? JSON.stringify(r["symbolAliases"], null, 2)
      : "";

  return {
    baseUrl: typeof r["baseUrl"] === "string" ? (r["baseUrl"] as string) : "",
    requestTimeoutMs: r["requestTimeoutMs"] != null ? String(r["requestTimeoutMs"]) : fallback.requestTimeoutMs,
    staleAfterMs: r["staleAfterMs"] != null ? String(r["staleAfterMs"]) : fallback.staleAfterMs,
    probeSymbol: typeof r["probeSymbol"] === "string" ? (r["probeSymbol"] as string) : fallback.probeSymbol,
    defaultSymbols: symbolsArr ? symbolsArr.join(", ") : "",
    symbolAliases: aliases,
    searchLimit: r["searchLimit"] != null ? String(r["searchLimit"]) : fallback.searchLimit,
    derivedSpreadBps: r["derivedSpreadBps"] != null ? String(r["derivedSpreadBps"]) : fallback.derivedSpreadBps,
  };
}

function serializeDraft(
  draft: Draft,
  raw: Record<string, unknown> | null | undefined,
): { next: Record<string, unknown>; error: string | null } {
  // baseUrl is optional but, if provided, must parse.
  if (draft.baseUrl.trim()) {
    try {
      new URL(draft.baseUrl.trim());
    } catch {
      return { next: {}, error: "Base URL must be a valid absolute URL (or left blank for default)" };
    }
  }
  const requestTimeoutNum = Number(draft.requestTimeoutMs);
  if (!Number.isFinite(requestTimeoutNum) || requestTimeoutNum <= 0) {
    return { next: {}, error: "Request timeout must be a positive number (ms)" };
  }
  const staleNum = Number(draft.staleAfterMs);
  if (!Number.isFinite(staleNum) || staleNum <= 0) {
    return { next: {}, error: "Stale-after must be a positive number (ms)" };
  }
  const searchNum = Number(draft.searchLimit);
  if (!Number.isFinite(searchNum) || searchNum < 1 || searchNum > 50) {
    return { next: {}, error: "Search limit must be between 1 and 50" };
  }
  const spreadNum = Number(draft.derivedSpreadBps);
  if (!Number.isFinite(spreadNum) || spreadNum < 0) {
    return { next: {}, error: "Derived spread must be a non-negative number (bps)" };
  }

  let aliases: Record<string, string> | undefined;
  if (draft.symbolAliases.trim()) {
    try {
      const parsed = JSON.parse(draft.symbolAliases) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { next: {}, error: "Symbol aliases must be a JSON object (e.g. {\"EUR/USD\":\"EURUSD\"})" };
      }
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v !== "string") {
          return { next: {}, error: `Alias for "${k}" must be a string` };
        }
        out[k] = v;
      }
      aliases = out;
    } catch {
      return { next: {}, error: "Symbol aliases must be valid JSON" };
    }
  }

  const defaultSymbols = draft.defaultSymbols
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge over raw so unknown keys round-trip.
  const next: Record<string, unknown> = { ...(raw ?? {}) };
  if (draft.baseUrl.trim()) next.baseUrl = draft.baseUrl.trim();
  else delete next.baseUrl;
  next.requestTimeoutMs = requestTimeoutNum;
  next.staleAfterMs = staleNum;
  next.probeSymbol = draft.probeSymbol.trim() || (raw?.["probeSymbol"] as string | undefined) || "EUR/USD";
  if (defaultSymbols.length) {
    next.symbols = defaultSymbols;
    delete next.defaultSymbols;
  } else {
    delete next.symbols;
    delete next.defaultSymbols;
  }
  if (aliases) next.symbolAliases = aliases;
  else delete next.symbolAliases;
  next.searchLimit = searchNum;
  next.derivedSpreadBps = spreadNum;

  return { next, error: null };
}

export function FeedProviderRuntimeConfigEditor(props: FeedProviderRuntimeConfigEditorProps) {
  const { providerKey, value, canEdit, onSave } = props;
  const isInternalSim = providerKey === "internal-simulated";
  const knownStandard = providerKey != null && STANDARD_PROVIDER_KEYS.has(providerKey);

  const [draft, setDraft] = React.useState<Draft>(() => parseDraft(value, providerKey));
  const [savingState, setSavingState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDraft(parseDraft(value, providerKey));
  }, [providerKey, value]);

  if (isInternalSim) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-brand-400" />
          <span className="text-sm font-medium text-fg">Runtime Configuration</span>
        </div>
        <div className="rounded border border-line bg-ink-900 p-3 text-xs text-fgdim">
          <div className="flex items-center gap-1.5 font-medium text-fg">
            <AlertCircle className="h-3.5 w-3.5 text-warn" />
            Internal simulated feed — no runtime configuration required
          </div>
          <p className="mt-1">
            The simulated feed generates synthetic quotes locally and ignores{" "}
            <span className="mono-tab">runtimeConfig</span>. Switch the provider key
            to a real adapter (twelve-data / mt5-connector) to expose the form.
          </p>
        </div>
      </div>
    );
  }

  if (providerKey == null) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-brand-400" />
          <span className="text-sm font-medium text-fg">Runtime Configuration</span>
        </div>
        <div className="rounded border border-line bg-ink-900 p-3 text-xs text-fgdim">
          <div className="flex items-center gap-1.5 font-medium text-fg">
            <AlertCircle className="h-3.5 w-3.5 text-warn" />
            Provider key not set
          </div>
          <p className="mt-1">
            Pick a provider key via the Credential & Connection panel above.
            The runtime-config schema is provider-specific.
          </p>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingState("saving");
    setError(null);
    const result = serializeDraft(draft, value);
    if (result.error) {
      setSavingState("error");
      setError(result.error);
      return;
    }
    try {
      await onSave(result.next);
      setSavingState("saved");
      setTimeout(() => setSavingState("idle"), 2000);
    } catch (err) {
      setSavingState("error");
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="flex items-center gap-2">
        <Sliders className="h-4 w-4 text-brand-400" />
        <span className="text-sm font-medium text-fg">Runtime Configuration</span>
        <span className="ml-auto text-2xs text-fgdim">
          Provider: <span className="mono-tab text-fg">{providerKey}</span>
          {!knownStandard && (
            <span className="ml-1 text-warn">(unrecognised — using generic schema)</span>
          )}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Base URL (optional)" hint="Override the adapter's default endpoint">
          <Input
            value={draft.baseUrl}
            placeholder={providerKey === "twelve-data" ? "https://api.twelvedata.com" : "(adapter default)"}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, baseUrl: e.target.value }))}
          />
        </Field>
        <Field label="Probe Symbol" hint="Symbol used for connection-test pings">
          <Input
            value={draft.probeSymbol}
            placeholder={providerKey === "twelve-data" ? "EUR/USD" : "EURUSD"}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, probeSymbol: e.target.value }))}
          />
        </Field>
        <Field label="Request Timeout (ms)" hint="Abort HTTP requests after N milliseconds">
          <Input
            type="number"
            value={draft.requestTimeoutMs}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, requestTimeoutMs: e.target.value }))}
          />
        </Field>
        <Field label="Stale-After (ms)" hint="Treat quotes older than N ms as stale">
          <Input
            type="number"
            value={draft.staleAfterMs}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, staleAfterMs: e.target.value }))}
          />
        </Field>
        <Field label="Default Symbols (CSV)" hint="Used when no symbol list is passed to the adapter">
          <Input
            value={draft.defaultSymbols}
            placeholder="EUR/USD, GBP/USD, XAU/USD"
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, defaultSymbols: e.target.value }))}
          />
        </Field>
        <Field label="Search Limit" hint="Max rows returned by symbol-search (1–50)">
          <Input
            type="number"
            min={1}
            max={50}
            value={draft.searchLimit}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, searchLimit: e.target.value }))}
          />
        </Field>
        <Field label="Derived Spread (bps)" hint="Synthetic spread used when the feed only returns mid">
          <Input
            type="number"
            min={0}
            value={draft.derivedSpreadBps}
            disabled={!canEdit}
            onChange={(e) => setDraft((d) => ({ ...d, derivedSpreadBps: e.target.value }))}
          />
        </Field>
      </div>

      <label className="block text-xs text-fgdim">
        <div className="mb-1">
          Symbol Aliases (JSON object)
          <span className="ml-2 text-2xs text-fgdim/80">canonical → provider-specific</span>
        </div>
        <textarea
          value={draft.symbolAliases}
          placeholder={'{\n  "EUR/USD": "EURUSD",\n  "XAU/USD": "GOLD"\n}'}
          disabled={!canEdit}
          rows={5}
          spellCheck={false}
          onChange={(e) => setDraft((d) => ({ ...d, symbolAliases: e.target.value }))}
          className="w-full rounded-md border border-line bg-ink-900/80 px-3 py-2 font-mono text-xs text-fg focus:outline-none disabled:opacity-60"
        />
        <div className="mt-1 text-2xs text-fgdim">
          Leave blank to skip aliasing. Object values must be strings.
        </div>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <Button type="submit" size="sm" variant="brand" disabled={savingState === "saving"}>
            {savingState === "saving" ? "Saving…" : savingState === "saved" ? "Saved ✓" : "Save Runtime Config"}
          </Button>
        )}
        {error && (
          <span className="flex items-center gap-1 text-2xs text-bad">
            <AlertCircle className="h-3 w-3" /> {error}
          </span>
        )}
        <span className="ml-auto text-2xs text-fgdim">
          Unknown keys preserved on save.
        </span>
      </div>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1">{label}</div>
      {children}
      {hint && <div className="mt-1 text-2xs text-fgdim">{hint}</div>}
    </label>
  );
}
