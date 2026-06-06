import { authorize, json, json403, json404, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

/**
 * GET /api/uploads/[id]
 *
 * Auth-protected proxy for files stored in Vercel Blob. The raw Blob URL
 * is never sent to the client; we look it up server-side via the audit
 * record written at upload time (targetType=UPLOAD, targetId={id}),
 * enforce tenant scope, then stream the file body back.
 *
 * Why a proxy: @vercel/blob only supports access:"public" (URLs are
 * random but publicly fetchable by anyone with the URL). KYC documents
 * and deposit proofs are PII under our compliance posture, so they must
 * be gated by active session auth + tenant scope at view time. The proxy
 * enforces both.
 *
 * Tenant scope:
 *   - INFRAOS realm (platform admins, KYC reviewers) can view across
 *     tenants — required for compliance review workflows.
 *   - BROKER and CLIENT realms can only view uploads belonging to their
 *     own tenant. Cross-tenant access attempts are denied AND audited
 *     so we can detect malicious enumeration.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  // Look up the upload via the audit trail. The audit row stores the raw
  // blob URL in its JSON payload; we never expose it to clients.
  const auditRow = await prisma.auditEntry.findFirst({
    where: { targetType: "UPLOAD", targetId: id },
    orderBy: { at: "desc" },
  });

  if (!auditRow) return json404("Upload not found");

  // Tenant scope check. INFRAOS bypasses, everyone else must match.
  if (ctx.realm !== "INFRAOS" && auditRow.tenantId !== ctx.tenantId) {
    void audit({
      actorUserId: ctx.userId,
      actorLabel: ctx.realm,
      role: ctx.role,
      action: `Cross-tenant upload access denied: ${id}`,
      targetType: "UPLOAD",
      targetId: id,
      tenantId: ctx.tenantId ?? null,
      severity: "WARN",
    });
    return json403("Forbidden");
  }

  // Audit payload is JSON-stringified at write time (see lib/audit.ts).
  let payload: { blobUrl?: string; contentType?: string; filename?: string } = {};
  if (auditRow.payload) {
    try {
      payload =
        typeof auditRow.payload === "string"
          ? JSON.parse(auditRow.payload)
          : (auditRow.payload as typeof payload);
    } catch {
      payload = {};
    }
  }

  if (!payload.blobUrl) {
    return json(
      { error: "Blob URL missing in audit record (legacy upload?)" },
      { status: 500 },
    );
  }

  // Stream the blob body back to the client.
  let blobResp: Response;
  try {
    blobResp = await fetch(payload.blobUrl);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: "Blob fetch failed", detail: message }, { status: 502 });
  }

  if (!blobResp.ok) {
    return json({ error: `Blob fetch returned ${blobResp.status}` }, { status: 502 });
  }

  return new Response(blobResp.body, {
    status: 200,
    headers: {
      "Content-Type": payload.contentType ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}
