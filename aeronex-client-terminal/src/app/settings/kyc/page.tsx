"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";

type Doc = { kind: string; filename: string; sizeKb?: number };
type Submission = {
  id: string; tierRequested: string; status: string;
  documents: Doc[]; reviewerNote?: string | null;
  reviewedAt?: string | null; createdAt: string;
};
type KycState = {
  clientId: string; tier: string; legacyKyc: string;
  note: string | null; reviewedAt: string | null;
  submissions: Submission[];
};

const DOC_KINDS = ["GOVERNMENT_ID", "PROOF_OF_ADDRESS", "PROOF_OF_FUNDS", "SELFIE", "OTHER"];

export default function KycPage() {
  const [state, setState] = React.useState<KycState | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [tier, setTier] = React.useState<"BASIC" | "FULL">("BASIC");
  const [docs, setDocs] = React.useState<Doc[]>([{ kind: "GOVERNMENT_ID", filename: "" }]);

  const load = React.useCallback(() => {
    apiGet<KycState>("/api/me/kyc").then(setState).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => { load(); }, [load]);

  function updateDoc(i: number, patch: Partial<Doc>) {
    setDocs((ds) => ds.map((d, idx) => idx === i ? { ...d, ...patch } : d));
  }
  function addDoc() { setDocs((ds) => [...ds, { kind: "OTHER", filename: "" }]); }
  function removeDoc(i: number) { setDocs((ds) => ds.filter((_, idx) => idx !== i)); }

  async function submit() {
    setBusy(true); setErr(null); setOk(null);
    try {
      const clean = docs.filter((d) => d.filename.trim());
      if (clean.length === 0) throw new Error("Add at least one document");
      await apiPost("/api/me/kyc", { tierRequested: tier, documents: clean });
      setOk("Submission received. A reviewer will follow up shortly.");
      setDocs([{ kind: "GOVERNMENT_ID", filename: "" }]);
      load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Submit failed"); }
    finally { setBusy(false); }
  }

  const pending = state?.submissions.find((s) => s.status === "PENDING");
  const tone = (t: string) => t === "FULL" ? "good" : t === "BASIC" ? "warn" : t === "REJECTED" ? "bad" : "info";

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Settings", "KYC"]} title="KYC Verification" />

      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{err}</div>}
      {ok && <div className="rounded border border-good/40 bg-good/10 p-2 text-xs text-good">{ok}</div>}

      {state && (
        <Card>
          <CardHeader title="Current status" subtitle={state.reviewedAt ? `Reviewed ${new Date(state.reviewedAt).toLocaleString()}` : "Not reviewed yet"} />
          <CardBody className="text-xs">
            <div className="flex items-center gap-2">
              <Badge tone={tone(state.tier)}>{state.tier}</Badge>
              {state.note && <span className="text-fgdim">Note: {state.note}</span>}
            </div>
          </CardBody>
        </Card>
      )}

      {pending ? (
        <Card>
          <CardHeader title="Pending submission" subtitle={`Requested ${pending.tierRequested}`} />
          <CardBody className="text-xs">
            <div className="mb-2"><Badge tone="warn">PENDING</Badge> submitted {new Date(pending.createdAt).toLocaleString()}</div>
            <ul className="list-disc pl-5 text-fgdim">
              {pending.documents.map((d, i) => <li key={i}>{d.kind} — <span className="mono-tab text-fg">{d.filename}</span></li>)}
            </ul>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Submit a new KYC packet" subtitle="Select a tier and attach the required documents." />
          <CardBody className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-fgdim">Target tier</label>
              <select value={tier} onChange={(e) => setTier(e.target.value as "BASIC" | "FULL")} className="rounded border border-line bg-ink-900 p-1">
                <option value="BASIC">BASIC — deposits & light trading</option>
                <option value="FULL">FULL — full product access & higher limits</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-fgdim">Documents</div>
                <Button variant="outline" onClick={addDoc}>+ Add document</Button>
              </div>
              {docs.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select value={d.kind} onChange={(e) => updateDoc(i, { kind: e.target.value })} className="rounded border border-line bg-ink-900 p-1">
                    {DOC_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  <input
                    value={d.filename}
                    onChange={(e) => updateDoc(i, { filename: e.target.value })}
                    placeholder="e.g. passport_scan.pdf"
                    className="flex-1 rounded border border-line bg-ink-900 p-1"
                  />
                  {docs.length > 1 && <Button variant="outline" onClick={() => removeDoc(i)}>−</Button>}
                </div>
              ))}
              <div className="text-2xs text-fgdim">Uploads are captured by reference — your compliance contact will collect the files over your usual secure channel.</div>
            </div>

            <Button variant="brand" onClick={submit} disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</Button>
          </CardBody>
        </Card>
      )}

      {state && state.submissions.length > 0 && (
        <Card>
          <CardHeader title="History" subtitle={`${state.submissions.length} submission(s)`} />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">When</th><th className="p-2 text-left">Tier</th><th className="p-2 text-left">Status</th><th className="p-2 text-left">Docs</th><th className="p-2 text-left">Reviewer note</th></tr>
              </thead>
              <tbody>
                {state.submissions.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-none">
                    <td className="p-2">{new Date(s.createdAt).toLocaleString()}</td>
                    <td className="p-2">{s.tierRequested}</td>
                    <td className="p-2"><Badge tone={s.status === "APPROVED" ? "good" : s.status === "REJECTED" ? "bad" : "warn"}>{s.status}</Badge></td>
                    <td className="p-2">{s.documents.length}</td>
                    <td className="p-2 text-fgdim">{s.reviewerNote ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
