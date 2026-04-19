"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type User = {
  id: string; email: string; name: string;
  realm: "INFRAOS" | "BROKER" | "CLIENT";
  role: string; tenantId: string | null;
  twoFactorEnabled: boolean; lastLoginAt: string | null;
  clientAccountId: string | null;
  createdAt: string; updatedAt: string;
};

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [u, setU] = React.useState<User | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<User>(`/api/users/${id}`).then(setU).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!u) return <div className="p-4 text-fgdim">Loading…</div>;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Governance", "Users", u.email]}
        title={u.name}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Realm" value={<Badge tone="brand">{u.realm}</Badge>} />
        <Stat label="Role" value={<Badge tone="neutral">{u.role}</Badge>} />
        <Stat label="2FA" value={<Badge tone={u.twoFactorEnabled ? "good" : "warn"}>{u.twoFactorEnabled ? "Enabled" : "Disabled"}</Badge>} />
        <Stat label="Last Login" value={u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never"} />
      </div>
      <Card>
        <CardHeader title="User" />
        <CardBody className="text-xs">
          <Row k="ID" v={u.id} />
          <Row k="Email" v={u.email} />
          <Row k="Tenant" v={u.tenantId ?? "—"} />
          <Row k="Client Account Link" v={u.clientAccountId ?? "—"} />
          <Row k="Created" v={new Date(u.createdAt).toLocaleString()} />
          <Row k="Updated" v={new Date(u.updatedAt).toLocaleString()} />
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mono-tab mt-1 text-lg font-semibold text-fg">{value}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
