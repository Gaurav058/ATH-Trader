/**
 * POST /api/config/branding/revert — Patch 19 (INFRA-P1-02)
 *
 * Body: { version: number }
 *
 * Restores a previous TenantBrandingVersion snapshot onto the live
 * TenantBranding row. Implementation-wise this writes the snapshot
 * back through the same upsert path the main POST uses, which
 * automatically appends a *new* version row (since the live snapshot
 * has changed) — so revert is itself part of the audit trail.
 */
import {
  authorize, json, json400, json404,
  INFRAOS_WRITE,
  isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

const Body = z.object({ version: z.number().int().positive() });

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: [...INFRAOS_WRITE],
  });
  if (!isCtx(ctx)) return ctx;

  const tenantId = ctx.tenantId;
  if (!tenantId) {
    return json400("X-Tenant-Id header required for branding revert");
  }

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  }

  const target = await (prisma as any).tenantBrandingVersion.findUnique({
    where: { tenantId_version: { tenantId, version: parsed.data.version } },
  });
  if (!target) return json404("Branding version not found");

  const snapshot = target.snapshot as {
    name: string;
    subtitle: string | null;
    primary: string | null;
    domain: string | null;
    wordmark: string | null;
    logoUrl: string | null;
    faviconUrl: string | null;
    cssVariables: string | null;
    preset: string | null;
  };

  const data = {
    name:         snapshot.name,
    subtitle:     snapshot.subtitle ?? "Trading Terminal",
    primary:      snapshot.primary ?? "#3b82f6",
    domain:       snapshot.domain ?? null,
    wordmark:     snapshot.wordmark ?? null,
    logoUrl:      snapshot.logoUrl ?? null,
    faviconUrl:   snapshot.faviconUrl ?? null,
    cssVariables: snapshot.cssVariables ?? null,
    preset:       snapshot.preset ?? "DARK",
  };

  const branding = await (prisma as any).tenantBranding.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  });

  // Append a NEW version row that records this revert. Operators can
  // see "v5 (revert of v3 by alice@…)" in the history table.
  const lastVersion = await (prisma as any).tenantBrandingVersion.findFirst({
    where: { tenantId },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const nextVersion = (lastVersion?.version ?? 0) + 1;
  await (prisma as any).tenantBrandingVersion.create({
    data: {
      tenantId,
      version: nextVersion,
      snapshot: data,
      createdById: ctx.userId,
      note: `Revert to v${target.version}`,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `Branding reverted for tenant ${tenantId} to v${target.version}`,
    targetType: "TENANT_BRANDING",
    targetId: branding.id,
    tenantId,
    severity: "WARN",
    payload: { revertedTo: target.version, newVersion: nextVersion },
  });

  return json({ ok: true, newVersion: nextVersion, branding });
}
