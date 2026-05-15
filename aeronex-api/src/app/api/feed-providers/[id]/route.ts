import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { auditSafeProviderPayload, sanitizeFeedProvider, sanitizeTenantFeedBinding } from "@/lib/market-data/provider-governance";
import { ensureMarketDataRegistry, resolveMarketDataProviderKey } from "@/lib/market-data/service";
import { encryptCredential } from "@/lib/crypto/credential-cipher";
import { isProdStrict, TWELVE_ONLY_PROVIDER_KEY, isProviderAllowedInProd } from "@/lib/runtime-mode";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  ensureMarketDataRegistry();
  const { id } = await params;
  const provider = await prisma.feedProvider.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      enabled: true,
      mode: true,
      latencyMs: true,
      uptimePct: true,
      tickDelayMs: true,
      symbols: true,
      state: true,
      qualityScore: true,
      providerKey: true,
      credentialRef: true,
      // Needed so sanitizeFeedProvider can compute `credentialSet` for inline-
      // encrypted credentials. The ciphertext is stripped in the sanitizer.
      credentialSecret: true,
      credentialUpdatedAt: true,
      runtimeConfig: true,
      capabilityFlags: true,
      lastConnectionTestAt: true,
      lastConnectionTestStatus: true,
      lastConnectionTestDetail: true,
      bindings: {
        include: { tenant: { select: { id: true, name: true, region: true } } },
        orderBy: { tenantId: "asc" },
      },
    },
  });
  if (!provider) return json404("Feed provider not found");
  return json({
    ...sanitizeFeedProvider({
      ...provider,
      providerKey: provider.providerKey ?? resolveMarketDataProviderKey(),
    }),
    bindings: provider.bindings.map((binding) => ({
      ...sanitizeTenantFeedBinding(binding),
      tenant: binding.tenant,
    })),
  });
}

const PatchFeed = z.object({
  name: z.string().min(1).optional(),
  mode: z.enum(["PRIMARY", "STANDBY", "BACKUP", "AGGREGATED"]).optional(),
  providerKey: z.string().min(1).optional(),
  credentialRef: z.string().min(1).nullable().optional(),
  credentialSecret: z.string().min(1).nullable().optional(),
  runtimeConfig: z.record(z.any()).nullable().optional(),
  enabled: z.boolean().optional(),
  capabilityFlags: z.record(z.any()).nullable().optional(),
  state: z.enum(["RUNNING", "DEGRADED", "DOWN", "FAILOVER_ACTIVE", "UNKNOWN"]).optional(),
  action: z.enum(["failover"]).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const parsed = PatchFeed.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const provider = await prisma.feedProvider.findUnique({ where: { id } });
  if (!provider) return json404("Feed provider not found");

  // HARD LOCK: in strict production, only Twelve Data (and the MT5 connector
  // when `mt5_connector_prod_eligible` is ON) may be enabled/activated.
  if (isProdStrict()) {
    const nextProviderKey = parsed.data.providerKey ?? provider.providerKey ?? null;
    const enabling = parsed.data.enabled === true;
    const activatingState = parsed.data.state === "RUNNING" || parsed.data.state === "FAILOVER_ACTIVE";
    if (parsed.data.providerKey && !(await isProviderAllowedInProd(parsed.data.providerKey))) {
      return json400(`Production lock: providerKey '${parsed.data.providerKey}' is not permitted (only '${TWELVE_ONLY_PROVIDER_KEY}' or eligibility-gated 'mt5-connector').`);
    }
    if ((enabling || activatingState) && !(await isProviderAllowedInProd(nextProviderKey))) {
      return json400(`Production lock: only permitted providers may be enabled or activated. Got '${nextProviderKey ?? "<null>"}'.`);
    }
    if (parsed.data.action === "failover") {
      // Failover target must be a permitted provider; with the lock this is
      // currently always Twelve Data (MT5 is gated and not yet eligible).
      return json400("Production lock: failover between providers is disabled — Twelve Data is the only permitted provider.");
    }
  }

  if (parsed.data.action === "failover") {
    // Find a standby/backup provider to activate
    const backup = await prisma.feedProvider.findFirst({
      where: { id: { not: id }, mode: { in: ["STANDBY", "BACKUP"] } },
    });
    if (backup) {
      await prisma.feedProvider.update({ where: { id: backup.id }, data: { state: "RUNNING" } });
    }
    await prisma.feedProvider.update({ where: { id }, data: { state: "FAILOVER_ACTIVE" } });

    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Feed failover triggered: ${id} → ${backup?.id ?? "none"}`,
      targetType: "FEED", targetId: id,
      severity: "CRIT",
    });

    return json({ ok: true, message: `Failover: ${provider.name} → ${backup?.name ?? "no backup available"}` });
  }

  const patchData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) patchData.name = parsed.data.name;
  if (parsed.data.mode !== undefined) patchData.mode = parsed.data.mode;
  if (parsed.data.providerKey !== undefined) patchData.providerKey = parsed.data.providerKey;
  if (parsed.data.runtimeConfig !== undefined) patchData.runtimeConfig = parsed.data.runtimeConfig;
  if (parsed.data.enabled !== undefined) patchData.enabled = parsed.data.enabled;
  if (parsed.data.capabilityFlags !== undefined) patchData.capabilityFlags = parsed.data.capabilityFlags;
  if (parsed.data.credentialRef !== undefined) {
    patchData.credentialRef = parsed.data.credentialRef;
    patchData.credentialUpdatedAt = parsed.data.credentialRef ? new Date() : null;
  }
  // Raw API key paste. AES-256-GCM encrypted before persistence. null clears it.
  if (parsed.data.credentialSecret !== undefined) {
    patchData.credentialSecret =
      parsed.data.credentialSecret === null ? null : encryptCredential(parsed.data.credentialSecret);
    patchData.credentialUpdatedAt = parsed.data.credentialSecret === null ? null : new Date();
  }
  if (parsed.data.state) {
    patchData.state = parsed.data.state;
  }

  if (Object.keys(patchData).length > 0) {
    await prisma.feedProvider.update({ where: { id }, data: patchData });
    await audit({
      actorUserId: ctx.userId,
      actorLabel: "InfraOS",
      role: ctx.role,
      action: `Feed provider updated: ${id}`,
      targetType: "FEED",
      targetId: id,
      severity: parsed.data.state === "DOWN" ? "WARN" : "INFO",
      payload: {
        before: auditSafeProviderPayload(provider),
        after: auditSafeProviderPayload({
          providerKey: parsed.data.providerKey ?? provider.providerKey,
          credentialRef: parsed.data.credentialRef === undefined ? provider.credentialRef : parsed.data.credentialRef,
          runtimeConfig: parsed.data.runtimeConfig === undefined ? provider.runtimeConfig : parsed.data.runtimeConfig,
          enabled: parsed.data.enabled ?? provider.enabled,
          capabilityFlags: parsed.data.capabilityFlags === undefined ? provider.capabilityFlags : parsed.data.capabilityFlags,
        }),
        // Never log the raw secret — only whether it was changed.
        credentialSecretChanged: parsed.data.credentialSecret !== undefined,
        credentialMode:
          parsed.data.credentialSecret != null
            ? "inline-encrypted"
            : parsed.data.credentialRef != null
              ? "pointer"
              : undefined,
      },
    });
  }

  return json({ ok: true });
}

/**
 * DELETE /api/feed-providers/:id — remove an FP.
 *
 * Refuses when the FP has tenant bindings (the operator must unbind first).
 * This mirrors the LP DELETE pattern and avoids silently dropping tenant-
 * specific feed overrides. Cascade in the Prisma schema would do it, but we
 * prefer the explicit guard so the audit trail records the bind count.
 *
 * In strict production mode we additionally refuse to delete a provider that
 * is currently the only permitted Twelve Data row — this protects against an
 * accidental wipe of the production market-data lifeline.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;

  const provider = await prisma.feedProvider.findUnique({
    where: { id },
    include: { bindings: { select: { id: true } } },
  });
  if (!provider) return json404("Feed provider not found");

  if (provider.bindings.length > 0) {
    return json400(
      `Cannot delete feed provider with ${provider.bindings.length} active tenant binding(s). Remove bindings first.`,
    );
  }

  if (isProdStrict() && provider.providerKey === TWELVE_ONLY_PROVIDER_KEY) {
    return json400(
      "Production lock: refusing to delete the Twelve Data provider while strict-prod is active.",
    );
  }

  await prisma.feedProvider.delete({ where: { id } });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed provider deleted: ${provider.name} (${id})`,
    targetType: "FEED", targetId: id,
    severity: "WARN",
    payload: {
      removed: auditSafeProviderPayload(provider),
    },
  });

  return json({ ok: true, deleted: id });
}
