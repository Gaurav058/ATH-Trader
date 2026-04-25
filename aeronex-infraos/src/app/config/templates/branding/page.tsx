"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiPost } from "@/lib/api-client";
import { Upload, X } from "lucide-react";

/**
 * Auto-branding generator — derives a full tenant theme (primary/accent/ink palette,
 * semantic tokens, wordmark preview, sample email header) from a brand name + primary
 * hex seed. Enhanced with broker logo, favicon, and wordmark upload capabilities.
 * Output is CSS variable block ready to drop into the tenant's theme record.
 */

function hexToHsl(hex: string): [number, number, number] {
  const m = hex.replace("#", "");
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function hsl(h: number, s: number, l: number) { return `hsl(${(h + 360) % 360} ${Math.max(0, Math.min(100, s))}% ${Math.max(0, Math.min(100, l))}%)`; }

function derive(primary: string) {
  const [h, s, l] = hexToHsl(primary || "#3b82f6");
  const scale = (shift: number) => hsl(h, s, Math.max(5, Math.min(95, l + shift)));
  const accent = hsl((h + 160) % 360, Math.max(45, s - 10), Math.min(70, l + 8));
  return {
    primary: hsl(h, s, l),
    primaryBright: scale(14),
    primaryDim: scale(-18),
    accent,
    ink900: hsl(h, Math.max(10, s - 45), 8),
    ink800: hsl(h, Math.max(10, s - 40), 12),
    ink700: hsl(h, Math.max(10, s - 35), 17),
    ink500: hsl(h, Math.max(10, s - 30), 28),
    fg:     hsl(h, Math.max(5, s - 55), 92),
    fgDim:  hsl(h, Math.max(5, s - 50), 65),
    good:   hsl(150, 60, 45),
    warn:   hsl(38, 95, 55),
    bad:    hsl(358, 70, 58),
  };
}

export default function Page() {
  const [name, setName] = React.useState("Halcyon FX");
  const [primary, setPrimary] = React.useState("#6b8afd");
  const [domain, setDomain] = React.useState("halcyonfx.com");
  const [preset, setPreset] = React.useState<"DARK" | "LIGHT">("DARK");
  const [wordmark, setWordmark] = React.useState("Halcyon");
  const [logoFile, setLogoFile] = React.useState<File | null>(null);
  const [logoPreview, setLogoPreview] = React.useState<string | null>(null);
  const [faviconFile, setFaviconFile] = React.useState<File | null>(null);
  const [faviconPreview, setFaviconPreview] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<{ type: "success" | "error"; text: string } | null>(null);

  const theme = derive(primary);
  const css = [
    ":root {",
    `  --brand-500: ${theme.primary};`,
    `  --brand-400: ${theme.primaryBright};`,
    `  --brand-600: ${theme.primaryDim};`,
    `  --accent:    ${theme.accent};`,
    `  --ink-900:   ${theme.ink900};`,
    `  --ink-800:   ${theme.ink800};`,
    `  --ink-700:   ${theme.ink700};`,
    `  --ink-500:   ${theme.ink500};`,
    `  --fg:        ${theme.fg};`,
    `  --fg-dim:    ${theme.fgDim};`,
    `  --good:      ${theme.good};`,
    `  --warn:      ${theme.warn};`,
    `  --bad:       ${theme.bad};`,
    "}",
  ].join("\n");

  function copy() { navigator.clipboard?.writeText(css); }

  const monogram = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onload = (evt) => setLogoPreview(evt.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleFaviconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFaviconFile(file);
      const reader = new FileReader();
      reader.onload = (evt) => setFaviconPreview(evt.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSaveBrand = async () => {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      // Convert logo/favicon files to base64 data URIs for API storage
      let logoUrl: string | undefined;
      let faviconUrl: string | undefined;

      if (logoFile) {
        logoUrl = await fileToDataUri(logoFile);
      } else if (logoPreview) {
        logoUrl = logoPreview;
      }
      if (faviconFile) {
        faviconUrl = await fileToDataUri(faviconFile);
      } else if (faviconPreview) {
        faviconUrl = faviconPreview;
      }

      await apiPost("/api/config/branding", {
        name,
        primary,
        domain,
        wordmark,
        logoUrl,
        faviconUrl,
        cssVariables: css,
        preset,
      });
      setSaveMessage({ type: "success", text: "Brand package saved to tenant record!" });
    } catch (error) {
      setSaveMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to save brand package"
      });
    } finally {
      setIsSaving(false);
    }
  };

  function fileToDataUri(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Configuration", "Templates", "Branding"]} title="Brand Configuration & Assets" />

      <Card>
        <CardHeader title="Inputs" subtitle="Seed a tenant theme from a brand name + primary hex." />
        <CardBody className="grid grid-cols-4 gap-2 text-xs">
          <label className="col-span-2 flex flex-col gap-1"><span className="text-fgdim">Brand name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="rounded border border-line bg-ink-900 p-1.5" />
          </label>
          <label className="col-span-1 flex flex-col gap-1"><span className="text-fgdim">Primary</span>
            <div className="flex gap-1">
              <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-7 w-10 rounded border border-line bg-ink-900" />
              <input value={primary} onChange={(e) => setPrimary(e.target.value)} className="flex-1 rounded border border-line bg-ink-900 p-1 mono-tab" />
            </div>
          </label>
          <label className="col-span-1 flex flex-col gap-1"><span className="text-fgdim">Root domain</span>
            <input value={domain} onChange={(e) => setDomain(e.target.value)} className="rounded border border-line bg-ink-900 p-1.5" />
          </label>
          <div className="col-span-4 flex gap-1 text-2xs">
            {(["DARK", "LIGHT"] as const).map((p) => (
              <button key={p} onClick={() => setPreset(p)} className={`rounded border px-2 py-1 ${preset === p ? "border-brand-500/40 bg-brand-500/10 text-brand-300" : "border-line bg-ink-800 text-fgdim"}`}>{p}</button>
            ))}
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Broker Logo" subtitle="Upload a logo image for your broker brand" />
          <CardBody className="space-y-3 text-xs">
            <div className="flex flex-col items-center gap-2 rounded border-2 border-dashed border-line bg-ink-800/30 p-4">
              {logoPreview ? (
                <div className="relative w-full">
                  <img src={logoPreview} alt="Logo preview" className="max-h-24 w-auto mx-auto rounded border border-line" />
                  <button
                    onClick={() => {
                      setLogoFile(null);
                      setLogoPreview(null);
                    }}
                    className="absolute top-0 right-0 p-1 rounded bg-bad/20 hover:bg-bad/40"
                  >
                    <X className="h-3 w-3 text-bad" />
                  </button>
                </div>
              ) : (
                <div className="text-center">
                  <Upload className="h-5 w-5 text-fgdim mx-auto mb-1" />
                  <span className="text-fgdim">PNG, SVG, or JPG (max 2MB)</span>
                </div>
              )}
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <span className="text-brand-400 hover:text-brand-300 underline">
                  {logoFile ? "Change" : "Upload"} logo
                </span>
              </label>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Favicon & Wordmark" subtitle="Set your favicon and wordmark text" />
          <CardBody className="space-y-3 text-xs">
            <div className="flex flex-col gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-fgdim">Favicon (ICO or PNG)</span>
                <div className="flex items-center gap-2">
                  {faviconPreview ? (
                    <div className="relative flex-shrink-0">
                      <img src={faviconPreview} alt="Favicon" className="h-6 w-6 rounded border border-line" />
                      <button
                        onClick={() => {
                          setFaviconFile(null);
                          setFaviconPreview(null);
                        }}
                        className="absolute -top-2 -right-2 p-0.5 rounded bg-bad/20 hover:bg-bad/40"
                      >
                        <X className="h-2.5 w-2.5 text-bad" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-6 w-6 rounded border border-dashed border-line bg-ink-800/30 flex items-center justify-center text-fgdim text-2xs">
                      -
                    </div>
                  )}
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      accept="image/x-icon,image/png"
                      onChange={handleFaviconUpload}
                      className="hidden"
                    />
                    <span className="text-brand-400 hover:text-brand-300 underline">
                      {faviconFile ? "Change" : "Upload"}
                    </span>
                  </label>
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-fgdim">Wordmark Text</span>
                <input
                  value={wordmark}
                  onChange={(e) => setWordmark(e.target.value)}
                  className="rounded border border-line bg-ink-900 p-1.5 font-semibold"
                  placeholder="e.g., Halcyon"
                />
              </label>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Palette preview" />
          <CardBody className="space-y-2 text-xs">
            <div className="grid grid-cols-4 gap-1">
              <Swatch label="Primary"  color={theme.primary} />
              <Swatch label="Bright"   color={theme.primaryBright} />
              <Swatch label="Dim"      color={theme.primaryDim} />
              <Swatch label="Accent"   color={theme.accent} />
              <Swatch label="Ink 900"  color={theme.ink900} />
              <Swatch label="Ink 800"  color={theme.ink800} />
              <Swatch label="Ink 700"  color={theme.ink700} />
              <Swatch label="Ink 500"  color={theme.ink500} />
              <Swatch label="Fg"       color={theme.fg} />
              <Swatch label="Fg dim"   color={theme.fgDim} />
              <Swatch label="Good"     color={theme.good} />
              <Swatch label="Warn"     color={theme.warn} />
              <Swatch label="Bad"      color={theme.bad} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Applied preview" subtitle={`Trading terminal · ${preset.toLowerCase()}`} />
          <CardBody className="text-xs" style={{ background: preset === "DARK" ? theme.ink900 : "#ffffff" }}>
            <div className="rounded p-3" style={{ background: preset === "DARK" ? theme.ink800 : "#f5f5f7", color: preset === "DARK" ? theme.fg : "#111" }}>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded font-bold text-white" style={{ background: theme.primary }}>{monogram}</div>
                <div>
                  <div className="font-semibold">{name}</div>
                  <div style={{ color: theme.fgDim }}>terminal.{domain}</div>
                </div>
              </div>
              <div className="mt-3 space-y-1">
                <div style={{ color: theme.fgDim }}>BUY EURUSD @ <span style={{ color: theme.good }}>1.0875</span> · vol 0.50</div>
                <div style={{ color: theme.fgDim }}>SELL XAUUSD @ <span style={{ color: theme.bad }}>2344.2</span> · vol 0.25</div>
                <button className="rounded px-3 py-1.5 font-medium text-white" style={{ background: theme.primary }}>Place order</button>
                <button className="ml-1 rounded px-3 py-1.5 font-medium" style={{ border: `1px solid ${theme.accent}`, color: theme.accent }}>Modify</button>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Brand Assets" subtitle="Summary of your brand configuration and generated assets" />
        <CardBody className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-fgdim font-semibold">Logo Preview</span>
              {logoPreview ? (
                <img src={logoPreview} alt="Logo" className="max-h-16 w-auto rounded border border-line p-2 bg-ink-800" />
              ) : (
                <div className="h-16 rounded border border-dashed border-line bg-ink-800 flex items-center justify-center text-fgdim">
                  No logo uploaded
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-fgdim font-semibold">Monogram</span>
              <div
                className="h-16 w-16 rounded flex items-center justify-center font-bold text-white text-lg"
                style={{ background: theme.primary }}
              >
                {monogram}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-fgdim font-semibold">Color Swatches</span>
            <div className="flex gap-2 flex-wrap">
              <Badge tone="brand" className="flex items-center gap-1">
                <div className="h-2 w-2 rounded-full" style={{ background: theme.primary }} />
                Primary
              </Badge>
              <Badge tone="good" className="flex items-center gap-1">
                <div className="h-2 w-2 rounded-full" style={{ background: theme.good }} />
                Good
              </Badge>
              <Badge tone="warn" className="flex items-center gap-1">
                <div className="h-2 w-2 rounded-full" style={{ background: theme.warn }} />
                Warn
              </Badge>
              <Badge tone="bad" className="flex items-center gap-1">
                <div className="h-2 w-2 rounded-full" style={{ background: theme.bad }} />
                Bad
              </Badge>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Generated CSS variables" subtitle="Copy into the tenant theme record or paste into globals.css." right={<Button variant="outline" onClick={copy}>Copy CSS</Button>} />
        <CardBody>
          <pre className="mono-tab overflow-x-auto rounded border border-line bg-ink-900 p-3 text-2xs">{css}</pre>
        </CardBody>
      </Card>

      {saveMessage && (
        <Card>
          <CardBody className={`text-xs py-2 px-3 rounded flex items-center justify-between ${
            saveMessage.type === "success" ? "bg-good/10 text-good border border-good/30" : "bg-bad/10 text-bad border border-bad/30"
          }`}>
            <span>{saveMessage.text}</span>
            <button onClick={() => setSaveMessage(null)} className="text-current hover:opacity-70">
              <X className="h-3 w-3" />
            </button>
          </CardBody>
        </Card>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline">Reset</Button>
        <Button
          onClick={handleSaveBrand}
          disabled={isSaving}
          className="bg-brand-500 hover:bg-brand-600 text-white"
        >
          {isSaving ? "Saving..." : "Save Brand Package"}
        </Button>
      </div>
    </div>
  );
}

function Swatch({ label, color }: { label: string; color: string }) {
  return (
    <div className="flex flex-col items-start">
      <div className="h-10 w-full rounded border border-line" style={{ background: color }} />
      <div className="mt-1 text-2xs text-fgdim">{label}</div>
      <div className="mono-tab text-2xs">{color}</div>
    </div>
  );
}
