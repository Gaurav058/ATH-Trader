import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { auditSafeProviderPayload, sanitizeFeedProvider } from "@/lib/market-data/provider-governance";
import { ensureMarketDataRegistry, resolveMarketDataProviderKey } from "@/lib/market-data/service";
import { encryptCredential } from "@/lib/crypto/credential-cipher";
import { isProdStrict, isProviderAllowedInProd, TWELVE_ONLY_PROVIDER_KEY } from "@/lib/runtime-mode";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  ensureMarketDataRegistry();
  const providers = await prisma.feedProvider.findMany({
    orderBy: { name: "asc" },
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
      // Pulled so the sanitizer can derive `credentialSet` for inline-encrypted
      // credentials. The ciphertext itself is stripped before the response is
      // serialized — see sanitizeFeedProvider().
      credentialSecret: true,
      credentialUpdatedAt: true,
      runtimeConfig: true,
      capabilityFlags: true,
      lastConnectionTestAt: true,
      lastConnectionTestStatus: true,
      lastConnectionTestDetail: true,
    },
  });
  return json(providers.map((provider) => sanitizeFeedProvider({
    ...provider,
    providerKey: provider.providerKey ?? resolveMarketDataProviderKey(),
  })));
}

/**
 * NewFeedProvider — mirrors the LP create shape. Captures identity + the
 * governance/credential fields atomically so the Create-Provider modal in
 * InfraOS can save an FP in one round-trip.
 *
 * Credentials:
 *   - `credentialSecret`: raw API key pasted into the form. AES-256-GCM
 *     encrypted on the server (credential-cipher.ts) before persistence. The
 *     plaintext never leaves this handler.
 *   - `credentialRef`: pointer (env:/secret://env/, file://, bare). Legacy
 *     pattern for Docker secrets / K8s projected volumes.
 *
 * In strict production the providerKey is validated against the prod-eligible
 * allowlist (Twelve Data, MT5 with switch, FastForex with switch).
 */
const NewFeedProvider = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  providerKey:      z.string().min(1).nullable().optional(),
  mode: z.enum(["PRIMARY", "STANDBY", "BACKUP", "AGGREGATED"]).default("PRIMARY"),
  enabled: z.boolean().default(true),
  credentialRef:    z.string().min(1).nullable().optional(),
  credentialSecret: z.string().min(1).nullable().optional(),
  runtimeConfig:    z.record(z.any()).nullable().optional(),
  capabilityFlags:  z.record(z.any()).nullable().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewFeedProvider.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.feedProvider.findUnique({ where: { id: parsed.data.id } });
  if (existing) return json400(`Feed provider ${parsed.data.id} already exists`);

  // Strict-prod allowlist: refuse to create an enabled FP with a non-allowed
  // providerKey. Disabled rows are accepted (operator can stage a config and
  // flip the gate later), but the audit trail captures the attempt.
  if (isProdStrict() && parsed.data.enabled && parsed.data.providerKey) {
    if (!(await isProviderAllowedInProd(parsed.data.providerKey))) {
      return json400(
        `Production lock: providerKey '${parsed.data.providerKey}' is not permitted in strict-prod (only '${TWELVE_ONLY_PROVIDER_KEY}' or eligibility-gated 'mt5-connector' / 'fastforex'). Disable the provider or flip the corresponding SystemConfig flag first.`,
      );
    }
  }

  const { providerKey, credentialRef, credentialSecret, runtimeConfig, capabilityFlags, mode, enabled, id, name } = parsed.data;

  const data: Record<string, unknown> = {
    id,
    name,
    mode,
    enabled,
    state: enabled ? "UNKNOWN" : "DOWN",
  };
  if (providerKey !== undefined && providerKey !== null) data.providerKey = providerKey;
  if (runtimeConfig !== undefined && runtimeConfig !== null) data.runtimeConfig = runtimeConfig;
  if (capabilityFlags !== undefined && capabilityFlags !== null) data.capabilityFlags = capabilityFlags;
  // Encrypt before persistence. null clears, undefined leaves it alone.
  if (credentialSecret !== undefined) {
    data.credentialSecret = credentialSecret === null ? null : encryptCredential(credentialSecret);
    data.credentialUpdatedAt = credentialSecret === null ? null : new Date();
  }
  if (credentialRef !== undefined && credentialRef !== null) {
    data.credentialRef = credentialRef;
    if (data.credentialUpdatedAt === undefined) {
      data.credentialUpdatedAt = new Date();
    }
  }

  const provider = await prisma.feedProvider.create({ data: data as never });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed provider created: ${provider.name} (${provider.id})`,
    targetType: "FEED", targetId: provider.id,
    severity: "INFO",
    payload: {
      created: auditSafeProviderPayload({
        providerKey: provider.providerKey,
        credentialRef: provider.credentialRef,
        runtimeConfig: provider.runtimeConfig,
        enabled: provider.enabled,
        capabilityFlags: provider.capabilityFlags,
      }),
      // Never log the raw secret — only whether it was set.
      credentialSet: credentialRef != null || credentialSecret != null,
      credentialMode: credentialSecret != null ? "inline-encrypted" : credentialRef != null ? "pointer" : null,
    },
  });

  return json(sanitizeFeedProvider({
    ...provider,
    providerKey: provider.providerKey ?? resolveMarketDataProviderKey(),
  }), { status: 201 });
}
