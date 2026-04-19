"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";

type Invoice = {
  id: string; tenantId: string; period: string;
  amount: number; currency: string; status: string;
  issuedAt: string; dueDate: string; paidAt: string | null;
};

export default function InvoicesPage() {
  const { data } = useApi<Invoice[]>("/api/invoices");
  const invoices = data ?? [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Invoices"]} title="Invoices" />
      <Card>
        <CardHeader title={`${invoices.length} invoices`} />
        <CardBody className="p-0">
          {invoices.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No invoices found.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Invoice</th>
                  <th className="p-2 text-left">Period</th>
                  <th className="p-2 text-right">Amount</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">Issued</th>
                  <th className="p-2 text-left">Due</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 mono-tab">
                      <Link href={`/governance/invoices/${inv.id}`} className="text-brand-400 hover:underline">{inv.id.slice(0, 12)}</Link>
                    </td>
                    <td className="p-2">{inv.period}</td>
                    <td className="p-2 mono-tab text-right">{inv.currency} {inv.amount.toLocaleString()}</td>
                    <td className="p-2"><Badge tone={inv.status === "PAID" ? "good" : inv.status === "OVERDUE" ? "bad" : "warn"}>{inv.status}</Badge></td>
                    <td className="p-2 text-fgdim">{inv.issuedAt?.replace("T", " ").slice(0, 10)}</td>
                    <td className="p-2 text-fgdim">{inv.dueDate?.replace("T", " ").slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
