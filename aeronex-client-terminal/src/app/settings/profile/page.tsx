"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Me = {
  id: string; email: string; name: string;
  realm: string; role: string; tenantId: string | null;
  tenant: { id: string; name: string; environment: string; lifecycle: string } | null;
};

export default function Page() {
  const [me, setMe] = React.useState<Me | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    apiGet<Me>("/api/me").then(setMe).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  if (err && !me) return <div className="p-4 text-bad">{err}</div>;
  if (!me) return <div className="p-4 text-fgdim">Loading…</div>;
  return (
    <div className="portal-page portal-page-stack">
      <PageHeader crumbs={["Settings", "Profile"]} title="My Profile" subtitle="Identity, broker relationship, and profile metadata for this client portal." />
      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader title="Personal Details" subtitle="Contact your broker to update your name or email" />
          <CardBody className="text-xs">
            <Row k="Name" v={me.name} />
            <Row k="Email" v={me.email} />
            <Row k="User ID" v={me.id} />
            <Row k="Role" v={<Badge tone="neutral">{me.role}</Badge>} />
            <Row k="Realm" v={<Badge tone="brand">{me.realm}</Badge>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Broker" />
          <CardBody className="text-xs">
            <Row k="Broker" v={me.tenant?.name ?? "—"} />
            <Row k="Tenant ID" v={me.tenantId ?? "—"} />
            <Row k="Environment" v={me.tenant ? <Badge tone={me.tenant.environment === "LIVE" ? "bad" : "info"}>{me.tenant.environment}</Badge> : "—"} />
            <Row k="Lifecycle" v={me.tenant ? <Badge tone="neutral">{me.tenant.lifecycle}</Badge> : "—"} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="portal-kv-row text-xs">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
