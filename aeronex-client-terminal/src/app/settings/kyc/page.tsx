"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost, ApiError, getCsrfToken } from "@/lib/api-client";

type Doc = { kind: string; filename: string; sizeKb?: number; file?: File };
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
  const [docs, setDocs] = React.useState<Doc[]>([{ kind: "GOVERNMENT_ID", filename: "", file: undefined }]);

  const load = React.useCallback(() => {
    apiGet<KycState>("/api/me/kyc").then(setState).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => { load(); }, [load]);

  function updateDoc(i: number, patch: Partial<Doc>) {
    setDocs((ds) => ds.map((d, idx) => idx === i ? { ...d, ...patch } : d));
  }
  function addDoc() { setDocs((ds) => [...ds, { kind: "OTHER", filename: "", file: undefined }]); }
  function removeDoc(i: number) { setDocs((ds) => ds.filter((_, idx) => idx !== i)); }

  async function submit() {
    setBusy(true); setErr(null); setOk(null);
    try {
      const clean = docs.filter((d) => d.file || d.filename.trim());
      if (clean.length === 0) throw new Error("Add at least one document");

      // Step 1: Upload actual files and collect server paths
      const uploaded: { kind: string; filename: string; url?: string }[] = [];
      for (const d of clean) {
        if (d.file) {
          const formData = new FormData();
          formData.append("file", d.file);
          formData.append("category", "kyc");
          formData.append("docKind", d.kind);
          const res = await fetch("/api/uploads", {
            method: "POST",
            credentials: "include",
            headers: { "x-csrf-token": getCsrfToken() || "" },
            body: formData,
          });
          if (!res.ok) throw new Error(`Upload failed for ${d.file.name}: ${res.statusText}`);
          const data = await res.json();
          uploaded.push({ kind: d.kind, filename: d.file.name, url: data.url ?? data.path });
        } else {
          uploaded.push({ kind: d.kind, filename: d.filename });
        }
      }

      // Step 2: Submit KYC metadata with file references
      await apiPost("/api/me/kyc", { tierRequested: tier, documents: uploaded });
      setOk("Submission received. Documents uploaded successfully. A reviewer will follow up shortly.");
      setDocs([{ kind: "GOVERNMENT_ID", filename: "", file: undefined }]);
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
              <select
                title="Select KYC target tier"
                aria-label="Select KYC target tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as "BASIC" | "FULL")}
                className="rounded border border-line bg-ink-900 p-1"
              >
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
                  <select
                    title="Select document type"
                    aria-label="Select document type"
                    value={d.kind}
                    onChange={(e) => updateDoc(i, { kind: e.target.value })}
                    className="rounded border border-line bg-ink-900 p-1"
                  >
                    {DOC_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  <label className="flex-1 cursor-pointer rounded border border-dashed border-line bg-ink-900 p-1.5 text-center text-fgdim hover:border-brand-400 hover:text-fg transition-colors">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) updateDoc(i, { filename: file.name, file, sizeKb: Math.round(file.size / 1024) });
                      }}
                    />
                    {d.file ? (
                      <span className="text-brand-400">{d.file.name} ({d.sizeKb} KB)</span>
                    ) : (
                      <span>Click to upload document</span>
                    )}
                  </label>
                  {docs.length > 1 && <Button variant="outline" onClick={() => removeDoc(i)}>−</Button>}
                </div>
              ))}
              <div className="text-2xs text-fgdim">Accepted: JPG, PNG, WebP, PDF (max 10 MB). Files are uploaded securely and stored for compliance review.</div>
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
