"use client";
import * as React from "react";
import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import { Check, X } from "lucide-react";

export type MoneyRow = {
  id: string;
  status: string;
  amount: number | string;
  currency: string;
  createdAt: string;
  method?: string | null;
  destination?: string | null;
  reference?: string | null;
  proofUrl?: string | null;
  rejectReason?: string | null;
  submittedBy?: string | null;
  account?: { id?: string; client?: { name?: string } | null } | null;
  // transfer only
  fromAccountId?: string | null;
  toAccountId?: string | null;
  fromAccount?: { id?: string; client?: { name?: string } | null } | null;
  toAccount?: { id?: string; client?: { name?: string } | null } | null;
};

type Props = {
  kind: "deposits" | "withdrawals" | "transfers";
  title: string;
  crumbs: string[];
};

const KIND_LABEL: Record<Props["kind"], string> = {
  deposits:    "deposit",
  withdrawals: "withdrawal",
  transfers:   "transfer",
};

export function ApprovalQueue({ kind, title, crumbs }: Props) {
  const [rows, setRows] = React.useState<MoneyRow[] | null>(null);
  const [filter, setFilter] = React.useState<string>("PENDING");
  const [err, setErr] = React.useState<string | null>(null);
  const [rejectOn, setRejectOn] = React.useState<MoneyRow | null>(null);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);

  // G4 (Phase 2D) — 4-eyes / dual control. The current viewer cannot approve
  // anything they themselves submitted. The server enforces this on PATCH;
  // the UI mirrors the rule by disabling Approve and surfacing the reason.
  const { user } = useSession();
  const meId = user?.id ?? null;

  const load = React.useCallback(async () => {
    try {
      const status = filter === "ALL" ? "" : `?status=${filter}`;
      const data = await apiGet<MoneyRow[]>(`/api/money/${kind}${status}`);
      setRows(data ?? []);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? `API ${e.status}` : "offline");
      setRows([]);
    }
  }, [kind, filter]);

  React.useEffect(() => { load(); }, [load]);

  async function act(row: MoneyRow, action: "approve" | "reject" | "settle" | "fail" | "cancel", reasonText?: string) {
    setBusy(row.id);
    try {
      await apiPatch(`/api/money/${kind}/${row.id}`, { action, reason: reasonText });
      await load();
      setRejectOn(null);
      setReason("");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const isTransfer = kind === "transfers";

  return (
    <div className="space-y-3 p-4">
      <PageBreadcrumbs crumbs={crumbs} title={title} />
      <Card>
        <CardHeader
          title={`${title} queue${rows ? ` · ${rows.length}` : ""}`}
          right={
            <div className="flex items-center gap-2">
              {err && <Badge tone="warn">API offline</Badge>}
              <div className="flex gap-1 text-2xs">
                {["PENDING", "APPROVED", "REJECTED", "SETTLED", "FAILED", "ALL"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={
                      "rounded border px-2 py-0.5 " +
                      (filter === f ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")
                    }
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          }
        />
        <CardBody>
          <div className="overflow-x-auto">
            <table className="mono-tab w-full text-xs">
              <thead className="text-fgdim">
                <tr>
                  <Th>ID</Th>
                  <Th>Status</Th>
                  <Th>Client</Th>
                  <Th>{isTransfer ? "From → To" : "Account"}</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>{isTransfer ? "" : "Method"}</Th>
                  <Th>{kind === "withdrawals" ? "Destination" : kind === "deposits" ? "Reference" : ""}</Th>
                  <Th>{kind === "deposits" ? "Proof" : ""}</Th>
                  <Th>Submitted</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).map((r) => {
                  const client =
                    r.account?.client?.name ??
                    r.fromAccount?.client?.name ??
                    "—";
                  const acct = isTransfer
                    ? `${r.fromAccountId ?? r.fromAccount?.id ?? ""} → ${r.toAccountId ?? r.toAccount?.id ?? ""}`
                    : r.account?.id ?? "—";
                  // G4 (Phase 2D) — true when the viewer is the same actor that
                  // submitted this item. Server rejects with 403 anyway, but we
                  // disable the button so the UI never invites the dead-end click.
                  const sameActor = !!(meId && r.submittedBy && r.submittedBy === meId);
                  return (
                    <tr key={r.id} className="border-t border-line/60">
                      <Td><Link href={`/money/${kind}/${r.id}`} className="text-brand-400 hover:underline">{r.id.slice(0, 8)}</Link></Td>
                      <Td>
                        <div className="flex items-center gap-1">
                          <StatusBadge s={r.status} />
                          {r.status === "PENDING" && sameActor && (
                            <Badge tone="warn">Awaiting Countersign</Badge>
                          )}
                        </div>
                      </Td>
                      <Td>{client}</Td>
                      <Td className="text-fgdim">{acct}</Td>
                      <Td className="text-right">{Number(r.amount).toLocaleString()} {r.currency}</Td>
                      <Td>{isTransfer ? "—" : r.method ?? "—"}</Td>
                      <Td className="text-fgdim">{kind === "withdrawals" ? r.destination : kind === "deposits" ? r.reference ?? "—" : "—"}</Td>
                      <Td className="text-fgdim">{kind === "deposits" ? (r.proofUrl ? <a href={r.proofUrl} target="_blank" rel="noopener noreferrer" className="text-brand-400 hover:underline">View Proof</a> : "—") : ""}</Td>
                      <Td className="text-fgdim">{new Date(r.createdAt).toLocaleString()}</Td>
                      <Td>
                        <div className="flex justify-end gap-1">
                          {r.status === "PENDING" && (
                            <>
                              <Button
                                size="sm"
                                variant="brand"
                                onClick={() => act(r, "approve")}
                                disabled={busy === r.id || sameActor}
                                title={sameActor ? "A different approver is required (4-eyes control)." : undefined}
                              >
                                <Check className="h-3 w-3" /> Approve
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => { setRejectOn(r); setReason(""); }} disabled={busy === r.id}>
                                <X className="h-3 w-3" /> Reject
                              </Button>
                            </>
                          )}
                          {r.status === "APPROVED" && !isTransfer && (
                            <>
                              <Button size="sm" variant="brand" onClick={() => act(r, "settle")} disabled={busy === r.id}>Settle</Button>
                              <Button size="sm" variant="ghost" onClick={() => act(r, "fail")} disabled={busy === r.id}>Fail</Button>
                            </>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
                {rows && !rows.length && (
                  <tr><td className="p-6 text-center text-fgdim" colSpan={10}>No {KIND_LABEL[kind]}s match this filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {rejectOn && (
        <Modal open onClose={() => setRejectOn(null)} title={`Reject ${KIND_LABEL[kind]} ${rejectOn.id.slice(0, 8)}`}>
          <div className="space-y-3">
            <div className="text-xs text-fgdim">
              Amount: <span className="text-fg">{Number(rejectOn.amount).toLocaleString()} {rejectOn.currency}</span>
            </div>
            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Reason</span>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1" placeholder="e.g. source of funds unverified" />
            </label>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setRejectOn(null)}>Cancel</Button>
              <Button size="sm" variant="brand" onClick={() => act(rejectOn, "reject", reason || undefined)}>Confirm Reject</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <th className={"px-2 py-1 text-left font-normal " + className}>{children}</th>;
}
function Td({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <td className={"px-2 py-1 align-middle " + className}>{children}</td>;
}
function StatusBadge({ s }: { s: string }) {
  const tone =
    s === "APPROVED" || s === "SETTLED" ? "brand" :
    s === "REJECTED" || s === "FAILED" ? "warn" :
    s === "CANCELED" ? "neutral" :
    "warn";
  return <Badge tone={tone as "brand" | "warn" | "neutral"}>{s}</Badge>;
}

/** lightweight local breadcrumbs to avoid extra import coupling */
function PageBreadcrumbs({ crumbs, title }: { crumbs: string[]; title: string }) {
  return (
    <div className="flex items-end justify-between border-b border-line pb-2">
      <div>
        <div className="text-2xs uppercase tracking-wider text-fgdim">{crumbs.join(" · ")}</div>
        <h1 className="text-sm font-semibold">{title}</h1>
      </div>
    </div>
  );
}

