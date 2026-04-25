"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * /agreement/re-accept — Trader-Agreement re-acceptance page.
 *
 * Loaded when middleware detects the signed-in user has not accepted the
 * tenant's current trader-agreement version. POSTs to /api/agreement on
 * acceptance, sets the optimistic `agreement-ok` cookie, then bounces the
 * user back to where they were trying to go (?from=…).
 */
export default function ReAcceptAgreementPage() {
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") || "/";

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<number | null>(null);
  const [acceptedVersion, setAcceptedVersion] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/agreement", { credentials: "include", cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Failed to load agreement status (${r.status})`);
        return r.json();
      })
      .then((j) => {
        if (cancelled) return;
        setCurrentVersion(j.currentVersion ?? null);
        setAcceptedVersion(j.acceptedVersion ?? null);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(String(e?.message ?? e));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function accept() {
    if (currentVersion === null) return;
    setSubmitting(true);
    setError(null);
    try {
      const csrf = readCookie("csrf-token");
      const r = await fetch("/api/agreement", {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({ version: currentVersion }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.error ?? `Acceptance failed (${r.status})`);
      }
      // Optimistic cookie so middleware does not query again this session
      document.cookie = `agreement-ok=1; Path=/; Max-Age=${60 * 30}; SameSite=Lax`;
      router.replace(from);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100">
        <p className="opacity-70">Loading…</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 px-4">
      <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
        <h1 className="text-2xl font-semibold mb-2">Updated Trader Agreement</h1>
        <p className="opacity-80 mb-6">
          Your broker has published an updated trader agreement. To continue trading,
          please review and accept the new version.
        </p>

        <div className="bg-slate-950/40 border border-slate-800 rounded-lg p-4 mb-6 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div className="opacity-70">Current version</div>
            <div className="font-mono">{currentVersion ?? "—"}</div>
            <div className="opacity-70">Your accepted version</div>
            <div className="font-mono">{acceptedVersion ?? "never accepted"}</div>
          </div>
        </div>

        <p className="text-xs opacity-60 mb-6">
          Accepting confirms you have read and agree to the trader agreement at the
          version shown above. This decision is recorded in the audit log.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded border border-red-700 bg-red-950/40 text-red-200 text-sm">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={accept}
            disabled={submitting || currentVersion === null}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium"
          >
            {submitting ? "Accepting…" : `Accept v${currentVersion ?? "?"}`}
          </button>
          <a
            href="/logout"
            className="px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
          >
            Sign out
          </a>
        </div>
      </div>
    </main>
  );
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}
