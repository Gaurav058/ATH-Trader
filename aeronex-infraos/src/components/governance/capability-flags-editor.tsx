/**
 * CapabilityFlagsEditor — generic editor for the opaque `capabilityFlags`
 * JSON column shared by LP + FP rows.
 *
 * `capabilityFlags` has no fixed schema — it's a free-form key/value bag used
 * for feature toggles, supported-MsgTypes lists, custom limits, etc. To keep
 * the UI usable without locking us into a schema, this editor exposes two
 * synchronised views:
 *
 *   1. Quick toggles — auto-detected booleans rendered as on/off rows.
 *      The most common case for capability flags. Single click to flip.
 *
 *   2. Advanced JSON  — raw textarea for nested objects, arrays, strings,
 *      and numbers. Validated as a JSON object on save (object root only).
 *
 * Editing in either view updates the underlying state, so flipping a toggle
 * also rewrites the JSON, and a JSON edit re-renders any newly-discovered
 * boolean keys as toggle rows.
 *
 * Save is a single PATCH of the entire merged record — unknown keys (including
 * nested objects users haven't touched) round-trip intact.
 */
"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Flag, AlertCircle, Plus, Trash2 } from "lucide-react";

export type CapabilityFlagsEditorProps = {
  /** Optional human label shown in the header — e.g. "LP capability flags". */
  label?: string;
  value: Record<string, unknown> | null | undefined;
  canEdit: boolean;
  onSave: (next: Record<string, unknown>) => Promise<void>;
  /** Optional hint shown above the toggles — e.g. recommended flag conventions. */
  hint?: React.ReactNode;
};

function safePrettyJson(value: Record<string, unknown> | null | undefined): string {
  if (!value || Object.keys(value).length === 0) return "{}";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "{}";
  }
}

function isBoolean(v: unknown): v is boolean {
  return typeof v === "boolean";
}

export function CapabilityFlagsEditor(props: CapabilityFlagsEditorProps) {
  const { label = "Capability Flags", value, canEdit, onSave, hint } = props;
  // Source-of-truth record kept in component state. Toggle edits mutate this
  // directly; JSON edits are parsed back into it on every keystroke (best-effort).
  const [record, setRecord] = React.useState<Record<string, unknown>>(() => ({ ...(value ?? {}) }));
  const [jsonText, setJsonText] = React.useState<string>(() => safePrettyJson(value));
  const [jsonError, setJsonError] = React.useState<string | null>(null);
  const [savingState, setSavingState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [newKey, setNewKey] = React.useState("");

  // Re-hydrate when parent reloads (after Save → parent refetches).
  React.useEffect(() => {
    setRecord({ ...(value ?? {}) });
    setJsonText(safePrettyJson(value));
    setJsonError(null);
  }, [value]);

  // Boolean-only entries are surfaced as quick toggles. Stable order = insertion.
  const booleanEntries = React.useMemo(() => {
    return Object.entries(record).filter(([, v]) => isBoolean(v)) as Array<[string, boolean]>;
  }, [record]);

  const setBooleanFlag = (key: string, next: boolean) => {
    const updated = { ...record, [key]: next };
    setRecord(updated);
    setJsonText(safePrettyJson(updated));
    setJsonError(null);
  };

  const deleteKey = (key: string) => {
    const updated = { ...record };
    delete updated[key];
    setRecord(updated);
    setJsonText(safePrettyJson(updated));
    setJsonError(null);
  };

  const addBooleanFlag = () => {
    const trimmed = newKey.trim();
    if (!trimmed) return;
    if (Object.prototype.hasOwnProperty.call(record, trimmed)) {
      // Don't overwrite an existing non-boolean entry.
      if (!isBoolean(record[trimmed])) {
        setSaveError(`Key "${trimmed}" already exists with a non-boolean value — edit it via the JSON view`);
        return;
      }
    }
    const updated = { ...record, [trimmed]: true };
    setRecord(updated);
    setJsonText(safePrettyJson(updated));
    setNewKey("");
    setSaveError(null);
  };

  const onJsonChange = (text: string) => {
    setJsonText(text);
    setSaveError(null);
    // Try to parse on every change so the toggles stay in sync, but don't
    // blow up if the user is mid-edit with broken JSON.
    try {
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setJsonError("Top-level value must be a JSON object");
        return;
      }
      setJsonError(null);
      setRecord(parsed as Record<string, unknown>);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavingState("saving");

    // Always parse the JSON view at save-time to honour textarea state.
    let toSave: Record<string, unknown>;
    try {
      const parsed = JSON.parse(jsonText) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setSavingState("error");
        setSaveError("Top-level value must be a JSON object");
        return;
      }
      toSave = parsed as Record<string, unknown>;
    } catch (err) {
      setSavingState("error");
      setSaveError(err instanceof Error ? err.message : "Invalid JSON");
      return;
    }

    try {
      await onSave(toSave);
      setSavingState("saved");
      setTimeout(() => setSavingState("idle"), 2000);
    } catch (err) {
      setSavingState("error");
      setSaveError(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="flex items-center gap-2">
        <Flag className="h-4 w-4 text-brand-400" />
        <span className="text-sm font-medium text-fg">{label}</span>
        <span className="ml-auto text-2xs text-fgdim">
          {Object.keys(record).length} flag{Object.keys(record).length === 1 ? "" : "s"} set
        </span>
      </div>

      {hint && <div className="rounded border border-line bg-ink-900 p-2 text-2xs text-fgdim">{hint}</div>}

      <div>
        <div className="mb-1 text-2xs uppercase tracking-wider text-fgdim">Quick toggles (boolean flags)</div>
        {booleanEntries.length === 0 ? (
          <div className="rounded border border-line bg-ink-900 p-3 text-2xs text-fgdim">
            No boolean flags set. Add one below, or edit the JSON view to set non-boolean values.
          </div>
        ) : (
          <ul className="divide-y divide-line rounded border border-line bg-ink-900">
            {booleanEntries.map(([key, val]) => (
              <li key={key} className="flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="mono-tab text-xs text-fg">{key}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBooleanFlag(key, !val)}
                    disabled={!canEdit}
                    className={
                      "rounded px-2 py-0.5 text-2xs font-semibold uppercase tracking-wider " +
                      (val
                        ? "bg-good/20 text-good border border-good/40"
                        : "bg-ink-800 text-fgdim border border-line")
                    }
                  >
                    {val ? "ON" : "OFF"}
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => deleteKey(key)}
                      className="rounded p-1 text-fgdim hover:bg-bad/10 hover:text-bad"
                      title={`Remove "${key}"`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {canEdit && (
          <div className="mt-2 flex items-center gap-2">
            <Input
              value={newKey}
              placeholder="new-flag-name"
              onChange={(e) => setNewKey(e.target.value)}
              className="flex-1 font-mono"
            />
            <Button type="button" size="sm" variant="outline" onClick={addBooleanFlag} disabled={!newKey.trim()}>
              <Plus className="mr-1 h-3 w-3" /> Add boolean
            </Button>
          </div>
        )}
      </div>

      <details className="rounded border border-line bg-ink-900">
        <summary className="cursor-pointer select-none px-3 py-2 text-xs text-fg">
          Advanced (raw JSON)
          {jsonError && (
            <span className="ml-2 text-2xs text-bad">· {jsonError}</span>
          )}
        </summary>
        <div className="border-t border-line p-2">
          <textarea
            value={jsonText}
            onChange={(e) => onJsonChange(e.target.value)}
            disabled={!canEdit}
            rows={10}
            spellCheck={false}
            className="w-full rounded-md border border-line bg-ink-900/80 px-3 py-2 font-mono text-xs text-fg focus:outline-none disabled:opacity-60"
          />
          <div className="mt-1 text-2xs text-fgdim">
            Object root only. Strings, numbers, booleans, arrays, and nested objects are all preserved.
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <Button
            type="submit"
            size="sm"
            variant="brand"
            disabled={savingState === "saving" || jsonError !== null}
          >
            {savingState === "saving" ? "Saving…" : savingState === "saved" ? "Saved ✓" : "Save Capability Flags"}
          </Button>
        )}
        {saveError && (
          <span className="flex items-center gap-1 text-2xs text-bad">
            <AlertCircle className="h-3 w-3" /> {saveError}
          </span>
        )}
      </div>
    </form>
  );
}
