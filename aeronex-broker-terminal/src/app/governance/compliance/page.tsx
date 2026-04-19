"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Client = { id: string; fullName: string; email: string; status: string; kycStatus: string; riskScore: number | null; createdAt: string };

export default function Page() {
  const [clients, setClients] = React.useState<Client[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Client[]>("/api/clients").then(setClients).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const rows = clients ?? [];
  const flagged = rows.filter((c) => c.status === "FROZEN" || c.kycStatus !== "APPROVED" || (c.riskScore ?? 0) >= 70);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Compliance Flags"]} title="Compliance Flags" actions={<Badge tone="neutral">{flagged.length} flagged</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Total Clients</div><div className="text-lg mono-tab">{rows.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Frozen</div><div className="text-lg mono-tab text-bad">{rows.filter((c) => c.status === "FROZEN").length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">KYC Pending</div><div className="text-lg mono-tab text-warn">{rows.filter((c) => c.kycStatus === "PENDING" || c.kycStatus === "NONE").length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">High Risk (≥70)</div><div className="text-lg mono-tab text-warn">{rows.filter((c) => (c.riskScore ?? 0) >= 70).length}</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Flagged Clients" subtitle="Frozen · KYC incomplete · high risk score · review required" />
        <CardBody className="p-0">
          {clients === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : flagged.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">All clean.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Client</th><th className="p-2 text-left">Email</th><th className="p-2 text-left">Status</th><th className="p-2 text-left">KYC</th><th className="p-2 text-right">Risk</th><th className="p-2 text-left">Flag Reason</th></tr>
              </thead>
              <tbody>
                {flagged.map((c) => {
                  const reasons: string[] = [];
                  if (c.status === "FROZEN") reasons.push("Frozen");
                  if (c.kycStatus !== "APPROVED") reasons.push(`KYC=${c.kycStatus}`);
                  if ((c.riskScore ?? 0) >= 70) reasons.push(`Risk=${c.riskScore}`);
                  return (
                    <tr key={c.id} className="border-b border-line last:border-none">
                      <td className="p-2 mono-tab"><Link href={`/clients/${c.id}`} className="text-brand-400 hover:underline">{c.fullName}</Link></td>
                      <td className="p-2 text-fgdim">{c.email}</td>
                      <td className="p-2"><Badge tone={c.status === "FROZEN" ? "bad" : c.status === "CLOSED" ? "neutral" : "good"}>{c.status}</Badge></td>
                      <td className="p-2"><Badge tone={c.kycStatus === "APPROVED" ? "good" : c.kycStatus === "REJECTED" ? "bad" : "warn"}>{c.kycStatus}</Badge></td>
                      <td className="p-2 mono-tab text-right">{c.riskScore ?? "—"}</td>
                      <td className="p-2 text-fgdim">{reasons.join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
