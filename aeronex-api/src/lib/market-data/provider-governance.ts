import type { Environment } from "@prisma/client";

type FeedProviderRecord = {
  id: string;
  name: string;
  providerKey: string | null;
  credentialRef: string | null;
  /**
   * Optional encrypted credential ciphertext (v1:<iv>:<tag>:<ct>). We never
   * surface the ciphertext to the client — only a boolean `credentialSet`
   * derived from whether this field (or `credentialRef`) is non-null.
   */
  credentialSecret?: string | null;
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
  // A credential is considered "set" if EITHER a pointer (credentialRef) OR an
  // inline-encrypted secret (credentialSecret) is present. We expose only the
  // boolean — the ciphertext itself never leaves the server.
  const hasCredential = Boolean(record.credentialRef) || Boolean(record.credentialSecret);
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
    // Flat top-level fields — the InfraOS adapter (toFeedProvider) reads these.
    credentialRef: record.credentialRef,
    credentialUpdatedAt: record.credentialUpdatedAt?.toISOString() ?? null,
    /**
     * True when an inline-encrypted secret OR a pointer reference is set. The
     * UI uses this for the "SET / NOT SET" badge; the inline-encrypted path is
     * the only signal that a raw API key was pasted into the form.
     */
    credentialSet: hasCredential,
    // Legacy nested shape retained for any consumer that already reads it.
    credential: {
      configured: hasCredential,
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