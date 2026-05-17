"use client";

import * as React from "react";
import { use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiPost, ApiError } from "@/lib/api-client";

/**
 * /confirm-delete/[token]?broker=BRK-#### — the link landed by the platform
 * super-admin from the tenant-delete confirmation email.
 *
 * The page does NOT do verification on mount — the API requires the caller
 * to be authenticated as INFRAOS_WRITE, and we want the actual destructive
 * action to be a deliberate click. So:
 *   1. Show the broker id + warning copy.
 *   2. If the super-admin isn't logged in, the apiPost will return 401 and
 *      we link them to /login.
 *   3. On click → POST /api/tenants/{broker}/delete-confirm with the token.
 *   4. On 200 → show success + link back to registry.
 *   5. On 4xx → show the server's error string verbatim (it includes things
 *      like "expired", "already used", "doesn't match this tenant").
 */
type ConfirmResponse = {
  ok: boolean;
  tenantId: string;
  snapshot?: {
    id: string;
    name: string;
    counts: { users: number; clients: number; accounts: number; trades: number; invoices: number };
  };
};

export default function ConfirmDeletePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const search = useSearchParams();
  const broker = search.get("broker") ?? "";
  const router = useRouter();

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<ConfirmResponse | null>(null);
  const [authError, setAuthError] = React.useState(false);

  async function submit() {
    if (!broker) {
      setError("Missing tenant id in URL — the link in the email is malformed.");
      return;
    }
    setBusy(true); setError(null); setAuthError(false);
    try {
      const res = await apiPost<ConfirmResponse>(
        `/api/tenants/${encodeURIComponent(broker)}/delete-confirm`,
        { token },
      );
      setDone(res);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 || err.status === 403) {
          setAuthError(true);
        } else {
          setError(err.message || `API ${err.status}`);
        }
      } else {
        setError("Network error — could not reach the API");
      }
    } finally {
      setBusy(false);
    }
  }

  // ── Success view ────────────────────────────────────────────────────────
  if (done) {
    return (
      <Page title="Tenant deleted">
        <div className="rounded border border-good/40 bg-good/10 px-3 py-2 text-sm text-good">
          <div className="font-semibold mb-1">{done.snapshot?.name ?? done.tenantId} has been permanently deleted.</div>
          {done.snapshot && (
            <div className="text-xs text-good/80">
              Removed: {done.snapshot.counts.users} users · {done.snapshot.counts.clients} clients ·
              {" "}{done.snapshot.counts.accounts} accounts · {done.snapshot.counts.trades} trades ·
              {" "}{done.snapshot.counts.invoices} invoices.
              Audit log preserved with the tenant reference set to null.
            </div>
          )}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Link
            href="/tenants/registry"
            className="rounded border border-line bg-ink-900 px-3 py-1.5 text-sm text-fg hover:border-brand-500/40"
          >
            Back to registry
          </Link>
        </div>
      </Page>
    );
  }

  // ── Confirm view ────────────────────────────────────────────────────────
  return (
    <Page title="Confirm tenant deletion">
      <div className="space-y-3">
        <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">
          <div className="font-semibold mb-1">You are about to permanently delete a broker tenant.</div>
          <div className="text-xs text-bad/90">
            This will remove the tenant <span className="font-mono font-semibold">{broker || "—"}</span> and
            every user, client, account, trade, invoice, ticket, notice, binding, branding,
            and integration record associated with it. Audit log entries will be preserved
            with the tenant reference set to null. <strong>This action cannot be undone.</strong>
          </div>
        </div>

        {authError && (
          <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
            You need to be signed in as a super-admin to confirm this deletion.{" "}
            <Link href={`/login?next=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/")}`}
              className="underline">
              Sign in to InfraOS
            </Link>, then return to this page (or click the link in the email again).
          </div>
        )}

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{error}</div>}

        <div className="text-xs text-fgdim">
          The full reason and operator details were included in the email you received.
          If you don&apos;t recognize this request, do nothing — the link will expire on its own.
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Link
            href="/tenants/registry"
            className="rounded border border-line bg-ink-900 px-3 py-1.5 text-sm text-fg hover:border-brand-500/40"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={submit}
            disabled={busy || !broker}
            className="rounded bg-bad px-3 py-1.5 text-sm font-semibold text-white hover:bg-bad/90 disabled:opacity-50"
          >
            {busy ? "Deleting…" : "Confirm Deletion"}
          </button>
        </div>
      </div>
    </Page>
  );
}

// Lightweight page chrome — we don't want to depend on the full InfraOS shell
// because the user may not be signed in yet (they're coming from email).
function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ink-950 px-4 py-10 text-fg">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center gap-2 text-2xs uppercase tracking-wider text-fgdim">
          <span className="rounded bg-bad/20 px-2 py-0.5 text-bad">AeroNex · InfraOS</span>
          <span>Destructive action</span>
        </div>
        <h1 className="mb-4 text-xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}
