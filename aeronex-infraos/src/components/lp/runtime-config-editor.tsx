/**
 * LpRuntimeConfigEditor — bridge-aware form for editing an LP's `runtimeConfig`
 * JSON blob without resorting to curl PATCHes.
 *
 * The schema rendered here MUST stay in sync with the keys read by the adapter
 * implementations in `aeronex-api/src/lib/lp/providers/*.ts`:
 *
 *   FIX_4_4 / FIX_5_0  ← FixGenericLpAdapter
 *     host, port, senderCompId, targetCompId,
 *     heartBtIntSec, logonTimeoutMs, useTls, username
 *
 *   REST               ← RestGenericLpAdapter
 *     pingUrl, method, authScheme, authHeaderName,
 *     expectStatus, timeoutMs, bodyKind
 *
 *   PROPRIETARY        ← ProprietaryStubLpAdapter (no fields)
 *
 * IMPORTANT: unknown keys present on `value` are PRESERVED on save (we merge the
 * typed draft over the raw record), so future adapter additions don't trash
 * pre-existing data when an operator hits Save.
 *
 * Security note: this form never accepts secrets — credentials live behind the
 * separate CredentialPanel via `credentialRef`. runtimeConfig should only hold
 * non-sensitive connection metadata (hostnames, ports, comp IDs, status codes).
 */
"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sliders, AlertCircle } from "lucide-react";

type LpBridgeKind = "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST";

export type LpRuntimeConfigEditorProps = {
  bridge: LpBridgeKind;
  /** Current `runtimeConfig` value from the API (opaque JSON, may be null). */
  value: Record<string, unknown> | null | undefined;
  /** Whether the current user may edit. False → fields are disabled. */
  canEdit: boolean;
  /** Persist the next runtimeConfig blob. Throw on failure to surface error. */
  onSave: (next: Record<string, unknown>) => Promise<void>;
};

// ─── FIX form shape ────────────────────────────────────────────────────────────
type FixDraft = {
  host: string;
  port: string; // kept as string in the form, parsed on save
  senderCompId: string;
  targetCompId: string;
  heartBtIntSec: string;
  logonTimeoutMs: string;
  useTls: boolean;
  username: string;
};

const EMPTY_FIX: FixDraft = {
  host: "",
  port: "",
  senderCompId: "",
  targetCompId: "",
  heartBtIntSec: "30",
  logonTimeoutMs: "5000",
  useTls: false,
  username: "",
};

function parseFixDraft(raw: Record<string, unknown> | null | undefined): FixDraft {
  const r = raw ?? {};
  const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : r[k] != null ? String(r[k]) : "");
  return {
    host: str("host"),
    port: str("port"),
    senderCompId: str("senderCompId"),
    targetCompId: str("targetCompId"),
    heartBtIntSec: r["heartBtIntSec"] != null ? String(r["heartBtIntSec"]) : "30",
    logonTimeoutMs: r["logonTimeoutMs"] != null ? String(r["logonTimeoutMs"]) : "5000",
    useTls: r["useTls"] === true,
    username: str("username"),
  };
}

function serializeFixDraft(
  draft: FixDraft,
  raw: Record<string, unknown> | null | undefined,
): { next: Record<string, unknown>; error: string | null } {
  // Validate numeric fields up-front so we don't ship NaN to the DB.
  const portNum = Number(draft.port);
  if (!Number.isFinite(portNum) || portNum <= 0 || portNum > 65_535) {
    return { next: {}, error: "Port must be a number between 1 and 65535" };
  }
  const heartBtNum = Number(draft.heartBtIntSec);
  if (!Number.isFinite(heartBtNum) || heartBtNum <= 0) {
    return { next: {}, error: "HeartBtInt must be a positive number (seconds)" };
  }
  const timeoutNum = Number(draft.logonTimeoutMs);
  if (!Number.isFinite(timeoutNum) || timeoutNum <= 0) {
    return { next: {}, error: "Logon timeout must be a positive number (ms)" };
  }
  if (!draft.host.trim() || !draft.senderCompId.trim() || !draft.targetCompId.trim()) {
    return { next: {}, error: "host / senderCompId / targetCompId are all required" };
  }

  // Merge over raw so unknown keys (foreign / future) round-trip intact.
  const next: Record<string, unknown> = { ...(raw ?? {}) };
  next.host = draft.host.trim();
  next.port = portNum;
  next.senderCompId = draft.senderCompId.trim();
  next.targetCompId = draft.targetCompId.trim();
  next.heartBtIntSec = heartBtNum;
  next.logonTimeoutMs = timeoutNum;
  next.useTls = draft.useTls;
  if (draft.username.trim() === "") {
    delete next.username;
  } else {
    next.username = draft.username.trim();
  }
  return { next, error: null };
}

// ─── REST form shape ───────────────────────────────────────────────────────────
type RestMethod = "GET" | "HEAD" | "POST";
type RestAuthScheme = "bearer" | "basic" | "header" | "none";
type RestBodyKind = "none" | "json-empty";

type RestDraft = {
  pingUrl: string;
  method: RestMethod;
  authScheme: RestAuthScheme;
  authHeaderName: string;
  expectStatus: string; // comma-separated input, parsed on save
  timeoutMs: string;
  bodyKind: RestBodyKind;
};

const EMPTY_REST: RestDraft = {
  pingUrl: "",
  method: "GET",
  authScheme: "bearer",
  authHeaderName: "X-Api-Key",
  expectStatus: "200, 204",
  timeoutMs: "5000",
  bodyKind: "none",
};

function parseRestDraft(raw: Record<string, unknown> | null | undefined): RestDraft {
  const r = raw ?? {};
  const method = (r["method"] === "HEAD" || r["method"] === "POST" ? r["method"] : "GET") as RestMethod;
  const auth =
    r["authScheme"] === "basic" || r["authScheme"] === "header" || r["authScheme"] === "none"
      ? (r["authScheme"] as RestAuthScheme)
      : "bearer";
  const body = r["bodyKind"] === "json-empty" ? "json-empty" : "none";
  const expectArray = Array.isArray(r["expectStatus"])
    ? (r["expectStatus"] as unknown[]).map((n) => String(n)).join(", ")
    : typeof r["expectStatus"] === "string"
      ? (r["expectStatus"] as string)
      : "200, 204";
  return {
    pingUrl: typeof r["pingUrl"] === "string" ? (r["pingUrl"] as string) : "",
    method,
    authScheme: auth,
    authHeaderName: typeof r["authHeaderName"] === "string" ? (r["authHeaderName"] as string) : "X-Api-Key",
    expectStatus: expectArray,
    timeoutMs: r["timeoutMs"] != null ? String(r["timeoutMs"]) : "5000",
    bodyKind: body as RestBodyKind,
  };
}

function serializeRestDraft(
  draft: RestDraft,
  raw: Record<string, unknown> | null | undefined,
): { next: Record<string, unknown>; error: string | null } {
  if (!draft.pingUrl.trim()) {
    return { next: {}, error: "Ping URL is required" };
  }
  try {
    // Throws on malformed URL — surface to the user with a clean message.
    new URL(draft.pingUrl.trim());
  } catch {
    return { next: {}, error: "Ping URL must be a valid absolute URL (https://…)" };
  }
  const timeoutNum = Number(draft.timeoutMs);
  if (!Number.isFinite(timeoutNum) || timeoutNum <= 0) {
    return { next: {}, error: "Timeout must be a positive number (ms)" };
  }
  const statusList = draft.expectStatus
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s));
  if (statusList.length === 0 || statusList.some((n) => !Number.isFinite(n) || n < 100 || n > 599)) {
    return { next: {}, error: "expectStatus must be comma-separated HTTP status codes (e.g. 200, 204)" };
  }
  if (draft.authScheme === "header" && !draft.authHeaderName.trim()) {
    return { next: {}, error: "Auth header name is required when auth scheme is 'header'" };
  }

  const next: Record<string, unknown> = { ...(raw ?? {}) };
  next.pingUrl = draft.pingUrl.trim();
  next.method = draft.method;
  next.authScheme = draft.authScheme;
  next.expectStatus = statusList;
  next.timeoutMs = timeoutNum;
  if (draft.authScheme === "header") {
    next.authHeaderName = draft.authHeaderName.trim();
  } else {
    delete next.authHeaderName;
  }
  if (draft.method === "POST") {
    next.bodyKind = draft.bodyKind;
  } else {
    delete next.bodyKind;
  }
  return { next, error: null };
}

// ─── Component ─────────────────────────────────────────────────────────────────
export function LpRuntimeConfigEditor(props: LpRuntimeConfigEditorProps) {
  const { bridge, value, canEdit, onSave } = props;

  const isFix = bridge === "FIX_4_4" || bridge === "FIX_5_0";
  const isRest = bridge === "REST";
  const isProprietary = bridge === "PROPRIETARY";

  const [fix, setFix] = React.useState<FixDraft>(() => (isFix ? parseFixDraft(value) : EMPTY_FIX));
  const [rest, setRest] = React.useState<RestDraft>(() => (isRest ? parseRestDraft(value) : EMPTY_REST));
  const [savingState, setSavingState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = React.useState<string | null>(null);

  // Re-hydrate the draft when the parent reloads `value` (e.g. after refresh).
  React.useEffect(() => {
    if (isFix) setFix(parseFixDraft(value));
  }, [isFix, value]);
  React.useEffect(() => {
    if (isRest) setRest(parseRestDraft(value));
  }, [isRest, value]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingState("saving");
    setError(null);
    const result = isFix
      ? serializeFixDraft(fix, value)
      : isRest
        ? serializeRestDraft(rest, value)
        : { next: { ...(value ?? {}) }, error: null };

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

  if (isProprietary) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-brand-400" />
          <span className="text-sm font-medium text-fg">Runtime Configuration</span>
        </div>
        <div className="rounded border border-line bg-ink-900 p-3 text-xs text-fgdim">
          <div className="flex items-center gap-1.5 font-medium text-fg">
            <AlertCircle className="h-3.5 w-3.5 text-warn" />
            Proprietary bridge — no probe runtime configuration
          </div>
          <p className="mt-1">
            Proprietary LPs are intentionally stubbed. The connection probe returns{" "}
            <span className="mono-tab">unknown</span> and runtime configuration for these bridges
            is handled out-of-band. Add a generic FIX or REST adapter to use this form.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="flex items-center gap-2">
        <Sliders className="h-4 w-4 text-brand-400" />
        <span className="text-sm font-medium text-fg">Runtime Configuration</span>
        <span className="ml-auto text-2xs text-fgdim">
          Bridge: <span className="mono-tab text-fg">{bridge.replace(/_/g, " ")}</span>
        </span>
      </div>

      {isFix && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Host" hint="FIX gateway hostname (no scheme)">
            <Input
              value={fix.host}
              placeholder="fix.example.com"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, host: e.target.value }))}
            />
          </Field>
          <Field label="Port" hint="TCP port (1–65535)">
            <Input
              type="number"
              value={fix.port}
              placeholder="9876"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, port: e.target.value }))}
            />
          </Field>
          <Field label="SenderCompID (FIX tag 49)" hint="Our compID — what we send as 49=">
            <Input
              value={fix.senderCompId}
              placeholder="AERONEX"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, senderCompId: e.target.value }))}
            />
          </Field>
          <Field label="TargetCompID (FIX tag 56)" hint="Counterparty compID — what we send as 56=">
            <Input
              value={fix.targetCompId}
              placeholder="ONEZERO"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, targetCompId: e.target.value }))}
            />
          </Field>
          <Field label="HeartBtInt (sec)" hint="FIX heartbeat interval (tag 108)">
            <Input
              type="number"
              value={fix.heartBtIntSec}
              placeholder="30"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, heartBtIntSec: e.target.value }))}
            />
          </Field>
          <Field label="Logon timeout (ms)" hint="How long we wait for the Logon ack">
            <Input
              type="number"
              value={fix.logonTimeoutMs}
              placeholder="5000"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, logonTimeoutMs: e.target.value }))}
            />
          </Field>
          <Field label="Username (optional)" hint="Send as FIX tag 553 if present">
            <Input
              value={fix.username}
              placeholder="(leave blank if unused)"
              disabled={!canEdit}
              onChange={(e) => setFix((d) => ({ ...d, username: e.target.value }))}
            />
          </Field>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">TLS</div>
            <div className="flex items-center gap-2 rounded-md border border-line bg-ink-900/80 px-3 py-1.5">
              <input
                type="checkbox"
                checked={fix.useTls}
                disabled={!canEdit}
                onChange={(e) => setFix((d) => ({ ...d, useTls: e.target.checked }))}
                className="h-3.5 w-3.5"
              />
              <span className="text-xs text-fg">Wrap the socket in TLS</span>
            </div>
            <div className="mt-1 text-2xs text-fgdim">Required for most production LPs.</div>
          </label>
        </div>
      )}

      {isRest && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Ping URL" hint="Absolute URL hit on each probe">
            <Input
              value={rest.pingUrl}
              placeholder="https://lp.example.com/health"
              disabled={!canEdit}
              onChange={(e) => setRest((d) => ({ ...d, pingUrl: e.target.value }))}
            />
          </Field>
          <Field label="HTTP Method" hint="GET is safest for health pings">
            <Select
              value={rest.method}
              disabled={!canEdit}
              onChange={(e) => setRest((d) => ({ ...d, method: e.target.value as RestMethod }))}
            >
              {(["GET", "HEAD", "POST"] as const).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Auth Scheme" hint="How the credentialRef is attached">
            <Select
              value={rest.authScheme}
              disabled={!canEdit}
              onChange={(e) => setRest((d) => ({ ...d, authScheme: e.target.value as RestAuthScheme }))}
            >
              <option value="bearer">Bearer (Authorization: Bearer …)</option>
              <option value="basic">Basic (Authorization: Basic …)</option>
              <option value="header">Custom header</option>
              <option value="none">None (public endpoint)</option>
            </Select>
          </Field>
          {rest.authScheme === "header" && (
            <Field label="Auth Header Name" hint="e.g. X-Api-Key, X-LP-Token">
              <Input
                value={rest.authHeaderName}
                placeholder="X-Api-Key"
                disabled={!canEdit}
                onChange={(e) => setRest((d) => ({ ...d, authHeaderName: e.target.value }))}
              />
            </Field>
          )}
          <Field label="Expected Statuses" hint="Comma-separated HTTP codes accepted as healthy">
            <Input
              value={rest.expectStatus}
              placeholder="200, 204"
              disabled={!canEdit}
              onChange={(e) => setRest((d) => ({ ...d, expectStatus: e.target.value }))}
            />
          </Field>
          <Field label="Timeout (ms)" hint="Abort the request after N milliseconds">
            <Input
              type="number"
              value={rest.timeoutMs}
              placeholder="5000"
              disabled={!canEdit}
              onChange={(e) => setRest((d) => ({ ...d, timeoutMs: e.target.value }))}
            />
          </Field>
          {rest.method === "POST" && (
            <Field label="Body Kind" hint="Body sent on POST probes (none = empty body)">
              <Select
                value={rest.bodyKind}
                disabled={!canEdit}
                onChange={(e) => setRest((d) => ({ ...d, bodyKind: e.target.value as RestBodyKind }))}
              >
                <option value="none">none</option>
                <option value="json-empty">json-empty ({"{}"})</option>
              </Select>
            </Field>
          )}
        </div>
      )}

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
          These keys are read by the adapter at probe-time. Unknown keys are preserved.
        </span>
      </div>
    </form>
  );
}

// ─── Local primitives ──────────────────────────────────────────────────────────
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1">{label}</div>
      {children}
      {hint && <div className="mt-1 text-2xs text-fgdim">{hint}</div>}
    </label>
  );
}

function Select(
  props: React.SelectHTMLAttributes<HTMLSelectElement> & { children: React.ReactNode },
) {
  const { className = "", children, ...rest } = props;
  return (
    <select
      className={
        "w-full rounded-md border border-line bg-ink-900/80 px-3 py-1.5 text-xs text-fg focus:outline-none disabled:opacity-60 " +
        className
      }
      {...rest}
    >
      {children}
    </select>
  );
}
