/**
 * CredentialPanel — shared widget for managing provider credential references.
 *
 * Used by:
 *   - /trading/feed-bridge       (Feed Provider Settings modal)
 *   - /trading/feed-bridge/[id]  (Feed Provider detail page)
 *   - /trading/lp                (LP Settings modal)        — Phase 2
 *   - /trading/lp/[id]           (LP detail page)           — Phase 2
 *
 * Security model:
 *   The component never displays raw secrets. `credentialRef` is a POINTER to
 *   a secret (e.g. `env:TWELVE_DATA_API_KEY`, `secret://env/FOO`, `file:///run/secrets/bar`).
 *   The backend resolves the pointer at runtime via `resolveCredentialReferenceValue`.
 *   The component echoes the pointer (which is non-sensitive metadata) but treats
 *   the input as a password field to avoid shoulder-surfing.
 */
"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plug, ShieldCheck, ShieldAlert, ShieldOff, RefreshCw, Eye, EyeOff, Loader2 } from "lucide-react";

export type CredentialConnectionTest = {
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed" | string;
  detail: string;
  testedAt: string;
};

export type CredentialPanelProps = {
  /** Resource label shown in headings, e.g. "Twelve Data" or "OneZero LP". */
  resourceLabel: string;
  /** Internal provider key, e.g. "twelve-data", "mt5-connector", "fix-onezero". */
  providerKey: string | null;
  /** Optional set of known provider keys to render a dropdown. If empty, free-text. */
  providerKeyOptions?: string[];
  /** Current credentialRef value (pointer to a secret — already sanitized). */
  credentialRef: string | null;
  /** ISO timestamp of the last credential rotation (server-stamped). */
  credentialUpdatedAt: string | null;
  /** Last connection test, if any. */
  lastTest: {
    at: string | null;
    status: string | null;
    detail: string | null;
  };
  /** Is the resource enabled? Controls colour of badges. */
  enabled?: boolean;
  /** Whether the current user may edit. False → read-only display. */
  canEdit: boolean;
  /** Persist the credentialRef / providerKey. Throw on failure. */
  onSave: (input: { providerKey: string | null; credentialRef: string | null }) => Promise<void>;
  /** Run a connection test. Returns the result so the panel can update its state. */
  onTest: () => Promise<CredentialConnectionTest>;
};

const HINTS = [
  "env:VAR_NAME — read process.env.VAR_NAME at runtime",
  "secret://env/VAR_NAME — same as above; alternate URI form",
  "file:///run/secrets/foo — read raw bytes from file (Docker secrets, Railway file mounts)",
  "BARE_NAME — falls back to process.env.BARE_NAME or process.env.BARE_NAME_FILE",
];

export function CredentialPanel(props: CredentialPanelProps) {
  const {
    resourceLabel, providerKey, providerKeyOptions = [],
    credentialRef, credentialUpdatedAt, lastTest, enabled,
    canEdit, onSave, onTest,
  } = props;

  const [pk, setPk] = React.useState(providerKey ?? "");
  const [ref, setRef] = React.useState(credentialRef ?? "");
  const [reveal, setReveal] = React.useState(false);
  const [savingState, setSavingState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [testingState, setTestingState] = React.useState<"idle" | "testing">("idle");
  const [error, setError] = React.useState<string | null>(null);
  const [test, setTest] = React.useState<CredentialConnectionTest | null>(null);

  React.useEffect(() => { setPk(providerKey ?? ""); }, [providerKey]);
  React.useEffect(() => { setRef(credentialRef ?? ""); }, [credentialRef]);

  const credentialSet = Boolean(credentialRef);
  const lastTestStatus = (test?.status ?? lastTest.status ?? "").toLowerCase();
  const lastTestAt = test?.testedAt ?? lastTest.at;
  const lastTestDetail = test?.detail ?? lastTest.detail;
  const lastTestOk = test ? test.ok : lastTest.status === "OK" || lastTest.status === "ok";

  const credentialTone =
    !credentialSet ? "bad" : !enabled ? "warn" : "good";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingState("saving"); setError(null);
    try {
      const trimmedRef = ref.trim();
      const trimmedPk = pk.trim();
      await onSave({
        providerKey: trimmedPk === "" ? null : trimmedPk,
        credentialRef: trimmedRef === "" ? null : trimmedRef,
      });
      setSavingState("saved");
      setTimeout(() => setSavingState("idle"), 2000);
    } catch (err) {
      setSavingState("error");
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  const runTest = async () => {
    setTestingState("testing"); setError(null);
    try {
      const result = await onTest();
      setTest(result);
    } catch (err) {
      setTest({
        ok: false,
        status: "failed",
        detail: err instanceof Error ? err.message : "Connection test threw an error",
        testedAt: new Date().toISOString(),
      });
    } finally {
      setTestingState("idle");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Plug className="h-4 w-4 text-brand-400" />
        <span className="text-sm font-medium text-fg">Credential & Connection</span>
        <Badge tone={credentialTone === "good" ? "good" : credentialTone === "warn" ? "warn" : "bad"}>
          {credentialSet ? (enabled === false ? "CONFIGURED · DISABLED" : "CONFIGURED") : "NOT CONFIGURED"}
        </Badge>
        {credentialUpdatedAt && (
          <span className="ml-auto text-2xs text-fgdim">
            Rotated {new Date(credentialUpdatedAt).toLocaleString()}
          </span>
        )}
      </div>

      <form onSubmit={save} className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Provider Key</div>
            {providerKeyOptions.length > 0 ? (
              <select
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none disabled:opacity-60"
                value={pk}
                onChange={(e) => setPk(e.target.value)}
                disabled={!canEdit}
              >
                <option value="">— inherit / unset —</option>
                {providerKeyOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            ) : (
              <input
                type="text"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg font-mono focus:outline-none disabled:opacity-60"
                value={pk}
                placeholder="e.g. twelve-data"
                onChange={(e) => setPk(e.target.value)}
                disabled={!canEdit}
              />
            )}
            <div className="mt-1 text-2xs text-fgdim">Adapter selector. Must match a registered runtime.</div>
          </label>

          <label className="block text-xs text-fgdim">
            <div className="mb-1 flex items-center justify-between">
              <span>Credential Reference</span>
              <button
                type="button"
                onClick={() => setReveal((v) => !v)}
                className="rounded p-0.5 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors"
                title={reveal ? "Hide reference" : "Reveal reference"}
              >
                {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <input
              type={reveal ? "text" : "password"}
              className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg font-mono focus:outline-none disabled:opacity-60"
              value={ref}
              placeholder="env:TWELVE_DATA_API_KEY"
              onChange={(e) => setRef(e.target.value)}
              disabled={!canEdit}
              autoComplete="off"
              spellCheck={false}
            />
            <div className="mt-1 text-2xs text-fgdim">Pointer to a secret. Raw values never reach the database.</div>
          </label>
        </div>

        {canEdit && (
          <details className="rounded border border-line bg-ink-900 px-3 py-2 text-2xs text-fgdim">
            <summary className="cursor-pointer select-none text-fg">Reference format reference</summary>
            <ul className="mt-2 space-y-1 font-mono">
              {HINTS.map((h) => <li key={h}>· {h}</li>)}
            </ul>
            <p className="mt-2 text-fgdim">
              Tip: combine with a <code>VAR_NAME_FILE</code> companion env-var to read Docker
              secret files. The backend resolves whichever is present, file-companion first.
            </p>
          </details>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button type="submit" size="sm" variant="brand" disabled={savingState === "saving"}>
              {savingState === "saving" ? "Saving…" : savingState === "saved" ? "Saved ✓" : "Save Credential Reference"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={runTest}
            disabled={testingState === "testing"}
          >
            {testingState === "testing" ? (
              <><Loader2 className="mr-1 h-3 w-3 animate-spin" /> Testing…</>
            ) : (
              <><RefreshCw className="mr-1 h-3 w-3" /> Test Connection</>
            )}
          </Button>
          {error && <span className="text-2xs text-bad">{error}</span>}
        </div>
      </form>

      {(test || lastTest.at || lastTest.status) && (
        <div className="rounded border border-line bg-ink-900 p-3">
          <div className="flex items-center gap-2 text-xs">
            {lastTestOk ? (
              <ShieldCheck className="h-4 w-4 text-good" />
            ) : lastTestStatus.includes("misconfig") ? (
              <ShieldAlert className="h-4 w-4 text-warn" />
            ) : (
              <ShieldOff className="h-4 w-4 text-bad" />
            )}
            <span className="font-medium text-fg">
              {lastTestOk ? "Connection OK" : `Connection: ${lastTestStatus || "unknown"}`}
            </span>
            {lastTestAt && (
              <span className="ml-auto text-2xs text-fgdim">
                {new Date(lastTestAt).toLocaleString()}
              </span>
            )}
          </div>
          {lastTestDetail && (
            <div className="mt-1 text-2xs text-fgdim font-mono break-all">
              {lastTestDetail}
            </div>
          )}
          <div className="mt-1 text-2xs text-fgdim">Target: <span className="text-fg">{resourceLabel}</span></div>
        </div>
      )}
    </div>
  );
}
