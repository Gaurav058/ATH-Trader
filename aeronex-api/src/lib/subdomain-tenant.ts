/**
 * Subdomain → tenant id resolver.
 *
 * Path D launch model: each licensed broker gets a subdomain
 *   broker1.aeronex.com → BRK-1001
 *   broker2.aeronex.com → BRK-1002
 *   ...
 *
 * This helper is intentionally:
 *   • Edge-runtime safe (no fs, no Node APIs).
 *   • Pure / side-effect free / synchronously testable.
 *   • Read-only (it never writes — RBAC still gates everything via JWT).
 *
 * It is consumed by:
 *   • src/middleware.ts as an informational `x-aeronex-resolved-tenant`
 *     request header (does NOT gate access — RBAC is unchanged).
 *   • Login / unauthenticated endpoints that need to know which broker a
 *     visitor is logging into BEFORE there is a JWT.
 *
 * Mapping precedence (highest → lowest):
 *   1. SUBDOMAIN_TENANT_MAP env var (JSON: { "broker1": "BRK-1001", ... }).
 *   2. Static STATIC_MAP defined below (the 5 launch brokers).
 *   3. Path-level X-Tenant-Id header (already handled by RBAC).
 */

export type ResolvedTenant = {
  /** Original host header value, untrimmed. May be null. */
  rawHost: string | null;
  /** Lowercase host without port. */
  host: string | null;
  /** First DNS label, lowercase. null if host is bare apex / IP / localhost. */
  subdomain: string | null;
  /** Resolved tenant id, or null if no mapping. */
  tenantId: string | null;
  /** "env" | "static" | "none" — provenance for debugging / audit. */
  source: "env" | "static" | "none";
};

// ─── Static fallback map ─────────────────────────────────────────
// Keep in sync with prisma seed (Round 4).
// "demo" exists so localhost / preview environments still resolve to a tenant.
const STATIC_MAP: Readonly<Record<string, string>> = Object.freeze({
  demo:    "BRK-1001",
  broker1: "BRK-1001",
  broker2: "BRK-1002",
  broker3: "BRK-1003",
  broker4: "BRK-1004",
  broker5: "BRK-1005",
});

// Hosts that should NEVER resolve to a tenant (apex / API / admin).
const RESERVED_SUBDOMAINS: ReadonlySet<string> = new Set([
  "api",
  "admin",
  "infraos",
  "status",
  "www",
  "docs",
  "marketing",
]);

let _envMapCache: Record<string, string> | null | undefined;
function getEnvMap(): Record<string, string> | null {
  if (_envMapCache !== undefined) return _envMapCache;
  const raw = process.env.SUBDOMAIN_TENANT_MAP;
  if (!raw) {
    _envMapCache = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string" && v.length > 0) cleaned[k.toLowerCase()] = v;
      }
      _envMapCache = cleaned;
      return cleaned;
    }
  } catch {
    // malformed JSON — silently ignore, fall back to static
  }
  _envMapCache = null;
  return null;
}

/** Reset the env map cache. Test-only — production callers should never need this. */
export function _resetSubdomainTenantCache(): void {
  _envMapCache = undefined;
}

function normaliseHost(rawHost: string | null): { host: string | null; subdomain: string | null } {
  if (!rawHost) return { host: null, subdomain: null };
  // Strip port + lowercase. Host header is already without protocol.
  const hostNoPort = rawHost.split(":")[0]?.toLowerCase() ?? null;
  if (!hostNoPort) return { host: null, subdomain: null };

  // IPv4? Bail.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostNoPort)) return { host: hostNoPort, subdomain: null };
  // IPv6 literal? Bail.
  if (hostNoPort.startsWith("[")) return { host: hostNoPort, subdomain: null };
  // Bare localhost / single-label hostnames? No subdomain extractable.
  if (!hostNoPort.includes(".")) return { host: hostNoPort, subdomain: null };

  // First label is the subdomain candidate. Reject reserved.
  const first = hostNoPort.split(".")[0];
  if (!first || RESERVED_SUBDOMAINS.has(first)) return { host: hostNoPort, subdomain: null };
  return { host: hostNoPort, subdomain: first };
}

/**
 * Resolve a tenant id from a Host header.
 *
 * @example
 *   resolveTenantFromHost("broker1.aeronex.com")
 *     // → { host:"broker1.aeronex.com", subdomain:"broker1",
 *     //     tenantId:"BRK-1001", source:"static" }
 *
 *   resolveTenantFromHost("api.aeronex.com")
 *     // → { subdomain:null, tenantId:null, source:"none" }
 *
 *   resolveTenantFromHost("localhost:4103")
 *     // → { subdomain:null, tenantId:null, source:"none" }
 */
export function resolveTenantFromHost(rawHost: string | null): ResolvedTenant {
  const { host, subdomain } = normaliseHost(rawHost);
  if (!subdomain) {
    return { rawHost, host, subdomain: null, tenantId: null, source: "none" };
  }
  const envMap = getEnvMap();
  if (envMap && envMap[subdomain]) {
    return { rawHost, host, subdomain, tenantId: envMap[subdomain], source: "env" };
  }
  if (STATIC_MAP[subdomain]) {
    return { rawHost, host, subdomain, tenantId: STATIC_MAP[subdomain], source: "static" };
  }
  return { rawHost, host, subdomain, tenantId: null, source: "none" };
}

/** Convenience wrapper that pulls Host from a Request. */
export function resolveTenantFromRequest(req: Request): ResolvedTenant {
  const host = req.headers.get("host");
  return resolveTenantFromHost(host);
}

/** Internal request header name attached by middleware. */
export const RESOLVED_TENANT_HEADER = "x-aeronex-resolved-tenant";
