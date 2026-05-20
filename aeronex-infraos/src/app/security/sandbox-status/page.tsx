"use client";
/**
 * /security/sandbox-status — Patch 14 (M16)
 *
 * Read-only view of the runtime sandbox / kill-switch state. Auditors
 * use this page to verify "the production runtime does NOT have any
 * mock/demo/2FA-bypass/insecure-seed flags set" before signing off on
 * a release. The flags themselves can only be changed via re-deploy.
 */
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type State = {
  flags: string[];
  armed: boolean;
  runtimeBypassEnabled: boolean;
  isLocalhost: boolean;
  checkedAt: string;
};

export default function Page() {
  const { data, error, loading } = useApi<State>("/api/security/sandbox-status");

  const armed = data?.armed ?? false;
  const flags = data?.flags ?? [];
  const clean = flags.length === 0;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Security & Governance", "Sandbox Status"]}
        title="Runtime Sandbox / Kill-switch"
        actions={
          clean ? (
            <Badge tone="good">CLEAN</Badge>
          ) : armed ? (
            <Badge tone="bad">SANDBOX ACTIVE — REQUESTS BLOCKED</Badge>
          ) : (
            <Badge tone="warn">SANDBOX ACTIVE — BYPASSED</Badge>
          )
        }
      />
      <p className="text-xs text-fgdim">
        Shows the live state of dev-only flags inside the API runtime. A &quot;clean&quot; state
        means no DEMO/MOCK/2FA-bypass/insecure-seed flag is set. Changes require a re-deploy —
        nothing on this page is editable.
      </p>

      <Card>
        <CardHeader title="State" subtitle={`Last checked: ${data?.checkedAt ?? "—"}`} />
        <CardBody>
          {loading && <div className="text-xs text-fgdim">Loading…</div>}
          {error && <div className="text-xs text-bad">Failed to load status</div>}
          {data && (
            <table className="w-full text-xs">
              <tbody>
                <tr className="border-b border-line">
                  <td className="p-2 text-fgdim">Active flags</td>
                  <td className="p-2 mono-tab">
                    {flags.length === 0 ? (
                      <Badge tone="good">none</Badge>
                    ) : (
                      flags.map((f) => (
                        <Badge key={f} tone="bad" className="mr-1">
                          {f}
                        </Badge>
                      ))
                    )}
                  </td>
                </tr>
                <tr className="border-b border-line">
                  <td className="p-2 text-fgdim">Per-request guard armed</td>
                  <td className="p-2">
                    {armed ? <Badge tone="good">yes</Badge> : <Badge tone="warn">no</Badge>}
                  </td>
                </tr>
                <tr className="border-b border-line">
                  <td className="p-2 text-fgdim">Runtime bypass requested</td>
                  <td className="p-2">
                    {data.runtimeBypassEnabled ? (
                      <Badge tone="warn">AERONEX_ALLOW_SANDBOX_IN_RUNTIME=1</Badge>
                    ) : (
                      <Badge tone="good">no</Badge>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="p-2 text-fgdim">NEXTAUTH_URL is localhost</td>
                  <td className="p-2">
                    {data.isLocalhost ? (
                      <Badge tone="info">yes</Badge>
                    ) : (
                      <Badge tone="good">no (production-shaped)</Badge>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
