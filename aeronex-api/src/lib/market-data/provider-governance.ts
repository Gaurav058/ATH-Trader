import type { Environment } from "@prisma/client";

type FeedProviderRecord = {
  id: string;
  name: string;
  providerKey: string | null;
  credentialRef: string | null;
  credentialUpdatedAt: Date | null;
  runtimeConfig: unknown;
  enabled: boolean;
  capabilityFlags: unknown;
  mode: string;
  latencyMs: number;
  uptimePct: unknown;
  tickDelayMs: number;
  symbols: number;
  state: string;
  qualityScore: number;
  lastConnectionTestAt: Date | null;
  lastConnectionTestStatus: string | null;
  lastConnectionTestDetail: string | null;
};

type TenantBindingRecord = {
  id: string;
  tenantId: string;
  providerId: string;
  override: string | null;
  overridePolicy: string | null;
  environment: Environment;
  isDefault: boolean;
  createdAt: Date;
};

const SECRET_KEY_PATTERN = /(secret|token|password|api[-_]?key|credential)/i;

function sanitizeRuntimeConfig(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeRuntimeConfig(entry));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      SECRET_KEY_PATTERN.test(key) ? "[MASKED]" : sanitizeRuntimeConfig(entry),
    ]),
  );
}

export function maskCredentialRef(credentialRef: string | null | undefined) {
  if (!credentialRef) return null;
  if (credentialRef.length <= 6) return `${credentialRef[0] ?? "*"}***`;
  return `${credentialRef.slice(0, 3)}***${credentialRef.slice(-3)}`;
}

export function sanitizeFeedProvider(record: FeedProviderRecord) {
  return {
    id: record.id,
    name: record.name,
    providerKey: record.providerKey,
    runtimeConfig: sanitizeRuntimeConfig(record.runtimeConfig),
    enabled: record.enabled,
    capabilityFlags: record.capabilityFlags,
    mode: record.mode,
    latencyMs: record.latencyMs,
    uptimePct: record.uptimePct,
    tickDelayMs: record.tickDelayMs,
    symbols: record.symbols,
    state: record.state,
    qualityScore: record.qualityScore,
    credential: {
      configured: Boolean(record.credentialRef),
      referencePreview: maskCredentialRef(record.credentialRef),
      updatedAt: record.credentialUpdatedAt?.toISOString() ?? null,
    },
    connectionTest: {
      testedAt: record.lastConnectionTestAt?.toISOString() ?? null,
      status: record.lastConnectionTestStatus,
      detail: record.lastConnectionTestDetail,
    },
  };
}

export function sanitizeTenantFeedBinding(record: TenantBindingRecord) {
  return {
    id: record.id,
    tenantId: record.tenantId,
    providerId: record.providerId,
    override: record.override,
    overridePolicy: record.overridePolicy,
    environment: record.environment,
    isDefault: record.isDefault,
    createdAt: record.createdAt.toISOString(),
  };
}

export function auditSafeProviderPayload(input: {
  providerKey?: string | null;
  credentialRef?: string | null;
  runtimeConfig?: unknown;
  enabled?: boolean;
  capabilityFlags?: unknown;
}) {
  return {
    providerKey: input.providerKey ?? null,
    credential: input.credentialRef
      ? { configured: true, referencePreview: maskCredentialRef(input.credentialRef) }
      : { configured: false, referencePreview: null },
    runtimeConfig: sanitizeRuntimeConfig(input.runtimeConfig ?? null),
    enabled: input.enabled ?? null,
    capabilityFlags: input.capabilityFlags ?? null,
  };
}