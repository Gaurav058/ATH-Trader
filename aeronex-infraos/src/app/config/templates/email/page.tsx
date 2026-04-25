"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { apiPost, apiPatch } from "@/lib/api-client";

type EmailTemplate = {
  id: string;
  code: string;
  name: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  variables?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type PreviewResult = {
  code: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  usedVariables: string[];
  availableVariables: string[];
};

export default function EmailTemplatesPage() {
  const [templates, setTemplates] = React.useState<EmailTemplate[]>([]);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [editData, setEditData] = React.useState<Partial<EmailTemplate>>({});
  const [previewData, setPreviewData] = React.useState<Record<string, string>>({});
  const [preview, setPreview] = React.useState<PreviewResult | null>(null);
  const [saveStatus, setSaveStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const { data: fetchedTemplates, loading: templatesLoading } = useApi<{
    templates: EmailTemplate[];
    seeded: boolean;
  }>("/api/config/email-templates");

  React.useEffect(() => {
    if (fetchedTemplates?.templates) {
      setTemplates(fetchedTemplates.templates);
    }
  }, [fetchedTemplates]);

  const startEdit = (template: EmailTemplate) => {
    setEditing(template.code);
    setEditData(template);
    setPreviewData({});
    setPreview(null);
    setError(null);
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditData({});
    setPreviewData({});
    setPreview(null);
  };

  const saveTemplate = async () => {
    setError(null);
    setSaveStatus(null);

    if (!editData.code || !editData.name || !editData.subject || !editData.bodyHtml) {
      setError("Code, name, subject, and body are required");
      return;
    }

    try {
      const payload = {
        code: editData.code,
        name: editData.name,
        subject: editData.subject,
        bodyHtml: editData.bodyHtml,
        bodyText: editData.bodyText,
        variables: editData.variables,
        isActive: editData.isActive !== undefined ? editData.isActive : true,
      };

      await apiPost("/api/config/email-templates", payload);
      setSaveStatus("Template saved successfully");

      // Refresh templates
      const result = await fetch("/api/config/email-templates");
      const data = await result.json();
      setTemplates(data.templates);

      setTimeout(() => {
        setEditing(null);
        setEditData({});
        setSaveStatus(null);
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save template");
    }
  };

  const toggleActive = async (template: EmailTemplate) => {
    try {
      await apiPost("/api/config/email-templates", {
        ...template,
        isActive: !template.isActive,
      });

      setTemplates(
        templates.map((t) =>
          t.code === template.code ? { ...t, isActive: !t.isActive } : t
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle template");
    }
  };

  const previewTemplate = async () => {
    if (!editData.code) {
      setError("Template code is required");
      return;
    }

    try {
      const result = await apiPatch<PreviewResult>("/api/config/email-templates", {
        code: editData.code,
        variables: previewData,
      });
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to preview template");
    }
  };

  const parseVariables = (varString?: string): string[] => {
    if (!varString) return [];
    try {
      return JSON.parse(varString);
    } catch {
      return [];
    }
  };

  if (templatesLoading) {
    return (
      <div className="space-y-3 p-4">
        <PageHeader
          crumbs={["Platform Configuration", "Email Templates"]}
          title="Email Templates"
        />
        <div className="text-sm text-fgdim">Loading templates...</div>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Platform Configuration", "Email Templates"]}
        title="Email Templates"
        actions={
          <Badge tone={templates.length > 0 ? "good" : "neutral"}>
            {templates.length} templates
          </Badge>
        }
      />
      <div className="text-xs text-fgdim mb-2">
        Manage email templates with variable substitution for notifications
      </div>

      {editing ? (
        // EDIT MODE
        <Card>
          <CardHeader
            title={`Edit Template: ${editData.code}`}
            subtitle="Modify template content and variables"
          />
          <CardBody className="space-y-3">
            {error && (
              <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
                {error}
              </div>
            )}

            {saveStatus && (
              <div className="rounded border border-good/40 bg-good/10 px-3 py-2 text-xs text-good">
                {saveStatus}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-2xs uppercase text-fgdim mb-1">
                  Code
                </label>
                <input
                  type="text"
                  value={editData.code || ""}
                  disabled
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fgdim opacity-60"
                />
              </div>
              <div>
                <label className="block text-2xs uppercase text-fgdim mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={editData.name || ""}
                  onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg focus:border-brand-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">
                Email Subject
              </label>
              <input
                type="text"
                value={editData.subject || ""}
                onChange={(e) =>
                  setEditData({ ...editData, subject: e.target.value })
                }
                placeholder="e.g., Welcome to {{brokerName}}, {{clientName}}!"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg focus:border-brand-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">
                HTML Body
              </label>
              <textarea
                value={editData.bodyHtml || ""}
                onChange={(e) =>
                  setEditData({ ...editData, bodyHtml: e.target.value })
                }
                rows={8}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg font-mono focus:border-brand-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">
                Plain Text Body (Optional)
              </label>
              <textarea
                value={editData.bodyText || ""}
                onChange={(e) =>
                  setEditData({ ...editData, bodyText: e.target.value })
                }
                rows={4}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg font-mono focus:border-brand-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-2xs uppercase text-fgdim mb-1">
                Available Variables (JSON array)
              </label>
              <textarea
                value={editData.variables || ""}
                onChange={(e) =>
                  setEditData({ ...editData, variables: e.target.value })
                }
                rows={2}
                placeholder='["clientName","amount","currency"]'
                className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg font-mono focus:border-brand-400 focus:outline-none"
              />
            </div>

            {/* PREVIEW SECTION */}
            {parseVariables(editData.variables).length > 0 && (
              <Card className="bg-ink-800">
                <CardHeader
                  title="Preview with Sample Variables"
                  subtitle="Enter sample values to preview how the template will render"
                />
                <CardBody className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {parseVariables(editData.variables).map((varName) => (
                      <div key={varName}>
                        <label className="block text-2xs uppercase text-fgdim mb-1">
                          {varName}
                        </label>
                        <input
                          type="text"
                          value={previewData[varName] || ""}
                          onChange={(e) =>
                            setPreviewData({
                              ...previewData,
                              [varName]: e.target.value,
                            })
                          }
                          placeholder={`e.g., sample ${varName}`}
                          className="w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg focus:border-brand-400 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <Button onClick={previewTemplate} className="w-full">
                    Generate Preview
                  </Button>

                  {preview && (
                    <div className="space-y-2 border border-line rounded p-2 bg-ink-900">
                      <div>
                        <div className="text-2xs uppercase text-fgdim mb-1">
                          Rendered Subject
                        </div>
                        <div className="text-xs text-fg font-mono bg-ink-800 p-2 rounded border border-line break-words">
                          {preview.subject}
                        </div>
                      </div>
                      <div>
                        <div className="text-2xs uppercase text-fgdim mb-1">
                          Rendered HTML Preview
                        </div>
                        <div className="text-xs text-fg bg-ink-800 p-2 rounded border border-line">
                          <div dangerouslySetInnerHTML={{ __html: preview.bodyHtml }} />
                        </div>
                      </div>
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            <div className="flex justify-end gap-2 pt-3">
              <Button variant="outline" onClick={cancelEdit}>
                Cancel
              </Button>
              <Button onClick={saveTemplate}>Save Template</Button>
            </div>
          </CardBody>
        </Card>
      ) : (
        // LIST MODE
        <div className="space-y-2">
          {templates.map((template) => (
            <Card key={template.code}>
              <CardBody className="flex items-center justify-between p-3">
                <div className="flex-1">
                  <div className="text-sm font-semibold text-fg">
                    {template.name}
                  </div>
                  <div className="text-xs text-fgdim mt-1">
                    Code: <code>{template.code}</code>
                  </div>
                  <div className="text-xs text-fgdim mt-0.5">
                    Subject: {template.subject.substring(0, 60)}
                    {template.subject.length > 60 ? "..." : ""}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge tone={template.isActive ? "good" : "neutral"}>
                    {template.isActive ? "Active" : "Inactive"}
                  </Badge>
                  <Button
                    variant="outline"
                    onClick={() => startEdit(template)}
                    className="text-xs"
                  >
                    Edit
                  </Button>
                  <button
                    onClick={() => toggleActive(template)}
                    className="text-xs px-2 py-1 rounded border border-line text-fgdim hover:text-fg transition"
                  >
                    {template.isActive ? "Disable" : "Enable"}
                  </button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
