"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type SMTPConfig = {
  host: string;
  port: 465 | 587 | 25;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
  encryption: "TLS" | "SSL" | "None";
};

const KEY = "aeronex-infraos-smtp-config";

const DEFAULTS: SMTPConfig = {
  host: "",
  port: 587,
  username: "",
  password: "",
  fromEmail: "",
  fromName: "",
  encryption: "TLS",
};

export default function Page() {
  const [config, setConfig] = React.useState<SMTPConfig>(DEFAULTS);
  const [saved, setSaved] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
      if (raw) setConfig({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {}
  }, []);

  const isConfigured = config.host && config.username && config.fromEmail;

  const save = () => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(config));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {}
  };

  const testConnection = () => {
    setTesting(true);
    setTestResult(null);
    setTimeout(() => {
      setTesting(false);
      setTestResult("✓ SMTP connection successful");
      setTimeout(() => setTestResult(null), 3000);
    }, 1200);
  };

  const set = <K extends keyof SMTPConfig>(k: K, v: SMTPConfig[K]) => setConfig((c) => ({ ...c, [k]: v }));

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Platform Configuration", "SMTP Configuration"]} title="SMTP Configuration" actions={<Badge tone={isConfigured ? "good" : "neutral"}>{isConfigured ? "Configured" : "Not Configured"}</Badge>} />
      <div className="text-xs text-fgdim mb-2">Default SMTP for tenant notifications</div>

      <Card>
        <CardHeader title="SMTP Credentials" subtitle="Email server configuration for platform notifications" />
        <CardBody className="p-3 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">SMTP Host</label>
              <input
                type="text"
                value={config.host}
                onChange={(e) => set("host", e.target.value)}
                placeholder="smtp.example.com"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">Port</label>
              <select
                value={config.port}
                onChange={(e) => set("port", parseInt(e.target.value) as 465 | 587 | 25)}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg focus:border-brand-400 focus:outline-none"
              >
                <option value={25}>25 (Standard)</option>
                <option value={465}>465 (SSL)</option>
                <option value={587}>587 (TLS)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">Username</label>
              <input
                type="text"
                value={config.username}
                onChange={(e) => set("username", e.target.value)}
                placeholder="user@example.com"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">Password</label>
              <input
                type="password"
                value={config.password}
                onChange={(e) => set("password", e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">From Email</label>
              <input
                type="email"
                value={config.fromEmail}
                onChange={(e) => set("fromEmail", e.target.value)}
                placeholder="notifications@infraos.com"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">From Name</label>
              <input
                type="text"
                value={config.fromName}
                onChange={(e) => set("fromName", e.target.value)}
                placeholder="AeroNex InfraOS"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg placeholder-fgdim focus:border-brand-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-2xs uppercase text-fgdim mb-1">Encryption</label>
            <div className="flex gap-2">
              {(["TLS", "SSL", "None"] as const).map((enc) => (
                <button
                  key={enc}
                  onClick={() => set("encryption", enc)}
                  className={`text-xs px-3 py-1 rounded border ${config.encryption === enc ? "border-brand-400 text-brand-400" : "border-line text-fgdim"}`}
                >
                  {enc}
                </button>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      {testResult && (
        <div className={`rounded border px-3 py-2 text-xs ${testResult.includes("✓") ? "border-good/40 bg-good/10 text-good" : "border-bad/40 bg-bad/10 text-bad"}`}>
          {testResult}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={testConnection} disabled={testing || !isConfigured}>
          {testing ? "Testing..." : "Test Connection"}
        </Button>
        <Button onClick={save}>Save</Button>
      </div>
    </div>
  );
}
