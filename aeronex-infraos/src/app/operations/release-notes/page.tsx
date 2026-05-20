"use client";
/**
 * /operations/release-notes — Patch 16 (M20)
 *
 * InfraOS release-notes admin. Authorized operators can publish a new
 * note (version, title, body, audience) — append-only. Read view shows
 * the most recent notes across all audiences.
 */
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { apiPost } from "@/lib/api-client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Note = {
  id: string;
  version: string;
  title: string;
  body: string;
  audience: "ALL" | "INFRAOS" | "BROKER" | "CLIENT";
  publishedAt: string;
};

export default function Page() {
  const { data, loading, error, refresh } = useApi<{ items: Note[] }>(
    "/api/release-notes",
  );
  const [version, setVersion] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [audience, setAudience] = React.useState<
    "ALL" | "INFRAOS" | "BROKER" | "CLIENT"
  >("ALL");
  const [submitting, setSubmitting] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    setSubmitting(true);
    try {
      await apiPost("/api/release-notes", { version, title, body, audience });
      setVersion("");
      setTitle("");
      setBody("");
      setAudience("ALL");
      refresh?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to publish");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "Release Notes"]}
        title="Release Notes"
        actions={<Badge tone="neutral">{data?.items.length ?? 0} notes</Badge>}
      />
      <p className="text-xs text-fgdim">
        Append-only — published notes cannot be edited or deleted. Visible to
        operators, brokers, and end traders according to audience.
      </p>

      <Card>
        <CardHeader
          title="Publish new release note"
          subtitle="PROVIDER_ADMIN only"
        />
        <CardBody className="space-y-2">
          <div className="grid grid-cols-12 gap-2">
            <Input
              className="col-span-3 mono-tab"
              placeholder="version (e.g. 2026.05.19)"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
            <Input
              className="col-span-7"
              placeholder="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className="col-span-2 rounded border border-line bg-bg px-2 text-xs"
              value={audience}
              onChange={(e) =>
                setAudience(
                  e.target.value as "ALL" | "INFRAOS" | "BROKER" | "CLIENT",
                )
              }
            >
              <option value="ALL">ALL</option>
              <option value="INFRAOS">INFRAOS</option>
              <option value="BROKER">BROKER</option>
              <option value="CLIENT">CLIENT</option>
            </select>
          </div>
          <textarea
            className="min-h-[120px] w-full rounded border border-line bg-bg p-2 text-xs"
            placeholder="body (plain text or simple markdown)"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          {err && <div className="text-xs text-bad">{err}</div>}
          <div className="flex justify-end">
            <Button
              onClick={submit}
              disabled={submitting || !version || !title || !body}
            >
              {submitting ? "Publishing…" : "Publish"}
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Published notes" subtitle="Newest first" />
        <CardBody className="space-y-3">
          {loading && <div className="text-xs text-fgdim">Loading…</div>}
          {error && <div className="text-xs text-bad">Failed to load</div>}
          {data?.items.map((n) => (
            <div key={n.id} className="rounded border border-line p-2">
              <div className="flex items-center justify-between">
                <div className="font-medium">
                  <span className="mono-tab text-2xs text-fgdim">
                    v{n.version}
                  </span>{" "}
                  · {n.title}
                </div>
                <Badge tone="info">{n.audience}</Badge>
              </div>
              <div className="mt-1 whitespace-pre-wrap text-xs text-fg">
                {n.body}
              </div>
              <div className="mt-1 text-2xs text-fgdim mono-tab">
                {new Date(n.publishedAt)
                  .toISOString()
                  .replace("T", " ")
                  .slice(0, 19)}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
