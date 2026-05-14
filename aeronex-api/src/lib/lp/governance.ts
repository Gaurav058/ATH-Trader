/**
 * LP governance helpers — sanitization and audit redaction for liquidity
 * providers. Mirrors `aeronex-api/src/lib/market-data/provider-governance.ts`
 * so audit payloads, API responses, and log lines never carry raw secrets.
 */

const SECRET_KEY_PATTERN = /(secret|token|password|api[-_]?key|credential)/i;

function sanitizeRuntimeConfig(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeRuntimeConfig(entry));
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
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

export function auditSafeLpPayload(input: {
  providerKey?: string | null;
  credentialRef?: string | null;
  runtimeConfig?: unknown;
  enabled?: boolean | null;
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
