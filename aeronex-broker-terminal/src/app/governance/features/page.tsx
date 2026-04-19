"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Feature = {
  id: string; key: string; label: string;
  description: string | null; defaultEnabled: boolean;
  createdAt: string;
};

export default function FeaturesPage() {
  const [features, setFeatures] = React.useState<Feature[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Feature[]>("/api/me/features")
      .then(setFeatures)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const rows = features ?? [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Feature Flags"]} title="Feature Flags" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}
      <Card>
        <CardHeader title={`${rows.length} features`} subtitle="Read-only view of features enabled for your session" />
        <CardBody className="p-0">
          {features === null ? (
            <div className="p-4 text-xs text-fgdim">Loading\u2026</div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No features configured.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Key</th>
                  <th className="p-2 text-left">Label</th>
                  <th className="p-2 text-left">Default</th>
                  <th className="p-2 text-left">Description</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 mono-tab">{f.key}</td>
                    <td className="p-2">{f.label}</td>
                    <td className="p-2"><Badge tone={f.defaultEnabled ? "good" : "neutral"}>{f.defaultEnabled ? "ON" : "OFF"}</Badge></td>
                    <td className="p-2 text-fgdim">{f.description ?? "\u2014"}</td>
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
