import { prisma } from "@/lib/prisma";
import { resolveTenantFeedBinding } from "@/lib/market-data/binding-policy";
import { getMarketDataProvider, hasMarketDataProvider, registerMarketDataProvider } from "@/lib/market-data/registry";
import { InternalSimulatedMarketDataAdapter } from "@/lib/market-data/providers/internal-simulated";
import { TwelveDataMarketDataAdapter } from "@/lib/market-data/providers/twelve-data";
import { Mt5ConnectorMarketDataAdapter, MT5_CONNECTOR_PROVIDER_KEY } from "@/lib/market-data/providers/mt5-connector";
import { FastForexMarketDataAdapter, FASTFOREX_MD_PROVIDER_KEY } from "@/lib/market-data/providers/fastforex";
import { IqFeedMarketDataAdapter, IQFEED_PROVIDER_KEY } from "@/lib/market-data/providers/iqfeed";
import type { MarketDataProviderAdapter, MarketDataProviderRuntimeContext, RuntimeEnvironment } from "@/lib/market-data/adapter";
import { isProdStrict, TWELVE_ONLY_PROVIDER_KEY, isProviderAllowedInProd } from "@/lib/runtime-mode";
import { decryptCredential } from "@/lib/crypto/credential-cipher";

/**
 * Public runtime error thrown whenever production is asked to serve market
 * data from a non-Twelve provider (including the internal-simulated fallback).
 * Caller APIs translate this to a 503 + operator-visible provenance header.
 */
export class ProviderNotAllowedInProdError extends Error {
  public readonly providerKey: string;
  public readonly reason: "non-twelve-provider" | "simulated-fallback-blocked" | "no-binding" | "credential-missing";
  constructor(providerKey: string, reason: ProviderNotAllowedInProdError["reason"], message?: string) {
    super(message ?? `Provider '${providerKey}' is not permitted in production (reason=${reason}). Only '${TWELVE_ONLY_PROVIDER_KEY}' is allowed.`);
    this.name = "ProviderNotAllowedInProdError";
    this.providerKey = providerKey;
    this.reason = reason;
  }
}

const DEFAULT_MARKET_DATA_PROVIDER_KEY = "internal-simulated";
const ACTIVE_PROVIDER_STATES = ["RUNNING", "DEGRADED", "UNKNOWN"] as const;

type FeedProviderRecord = {
  id: string;
  providerKey: string | null;
  credentialRef: string | null;
  credentialSecret: string | null;
  runtimeConfig: unknown;
  enabled: boolean;
  state: string;
  mode: string;
};

let registryInitialized = false;

function isSchemaDriftError(error: unknown) {
  return Boolean(
    error
    && typeof error === "object"
    && "code" in error
    && error.code === "P2022",
  );
}

function normalizeRuntimeConfig(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function ensureMarketDataRegistry() {
  if (registryInitialized) return;
  if (!hasMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY)) {
    registerMarketDataProvider(new InternalSimulatedMarketDataAdapter());
  }
  if (!hasMarketDataProvider("twelve-data")) {
    registerMarketDataProvider(new TwelveDataMarketDataAdapter());
  }
  if (!hasMarketDataProvider(MT5_CONNECTOR_PROVIDER_KEY)) {
    registerMarketDataProvider(new Mt5ConnectorMarketDataAdapter());
  }
  // FastForex MD adapter — quotes for client terminals via REST FX rates API.
  // Counterpart to @/lib/lp/providers/fastforex (execution); independent
  // registries because execution and quoting use different surfaces.
  if (!hasMarketDataProvider(FASTFOREX_MD_PROVIDER_KEY)) {
    registerMarketDataProvider(new FastForexMarketDataAdapter());
  }
  // IQFeed (DTN) MD adapter — FX-only trial feed via a Windows-host bridge.
  // The bridge wraps IQConnect.exe's localhost TCP sockets and exposes the
  // contract documented in docs/IQFEED_BRIDGE_CONTRACT.md. Scope is restricted
  // to FX symbols at both the bridge (HTTP 422) and the adapter (allow-list).
  if (!hasMarketDataProvider(IQFEED_PROVIDER_KEY)) {
    registerMarketDataProvider(new IqFeedMarketDataAdapter());
  }
  registryInitialized = true;
}

export function resolveMarketDataProviderKey() {
  return DEFAULT_MARKET_DATA_PROVIDER_KEY;
}

/**
 * Resolve a provider credential to a raw value.
 *
 * Read order:
 *   1. credentialSecret — AES-256-GCM ciphertext written by the InfraOS form.
 *      Decrypted via credential-cipher.ts. This is the "paste the API key into
 *      the UI" path — preferred for self-serve SaaS onboarding.
 *   2. credentialRef    — pointer (env:/secret://env/, file://, bare name)
 *      resolved at runtime via {@link resolveCredentialReferenceValue}. This is
 *      the "Docker secret / K8s projected volume" path — preferred for prod
 *      ops where the key never touches the DB.
 *
 * Returns `null` if neither path resolves a value (callers should treat that
 * as "credential not configured" and surface a misconfigured status).
 */
export function resolveCredentialValue(input: {
  credentialSecret?: string | null;
  credentialRef?: string | null;
}): string | null {
  if (input.credentialSecret) {
    const decrypted = decryptCredential(input.credentialSecret);
    if (decrypted) return decrypted;
    // Decryption failed (bad key, tampered ciphertext) — fall through to ref.
    // Adapters will see "credential not configured" if neither path yields.
  }
  return resolveCredentialReferenceValue(input.credentialRef);
}

export function resolveCredentialReferenceValue(credentialRef: string | null | undefined) {
  if (!credentialRef) return null;

  // file:// — read from a secret-file mounted by the platform (Docker secret, K8s
  // projected volume, systemd LoadCredential). This is the preferred production
  // pattern so the value never appears in `ps`, shell history, or .env files.
  if (credentialRef.startsWith("file://")) {
    const path = credentialRef.slice("file://".length);
    try {
      // Lazy import to avoid pulling fs into client bundles if ever referenced.
       
      const fs = require("node:fs") as typeof import("node:fs");
      const raw = fs.readFileSync(path, "utf8").trim();
      return raw || null;
    } catch {
      return null;
    }
  }

  const normalized = credentialRef.startsWith("secret://env/")
    ? credentialRef.slice("secret://env/".length)
    : credentialRef.startsWith("env:")
      ? credentialRef.slice(4)
      : credentialRef;

  // env-var style refs ALSO honour a *_FILE companion (Docker secrets convention).
  const fileCompanion = process.env[`${normalized}_FILE`];
  if (fileCompanion) {
    try {
       
      const fs = require("node:fs") as typeof import("node:fs");
      const raw = fs.readFileSync(fileCompanion, "utf8").trim();
      if (raw) return raw;
    } catch {
      /* fall through to plain env read */
    }
  }

  return process.env[normalized] ?? null;
}

function toInternalRuntimeContext(args: {
  tenantId?: string | null;
  environment?: RuntimeEnvironment;
}): MarketDataProviderRuntimeContext {
  return {
    providerId: null,
    providerKey: DEFAULT_MARKET_DATA_PROVIDER_KEY,
    credentialRef: null,
    credentialValue: null,
    runtimeConfig: null,
    tenantId: args.tenantId ?? null,
    environment: args.environment ?? "PROD",
  };
}

function isProviderUsable(provider: FeedProviderRecord | null | undefined) {
  return Boolean(provider?.enabled && provider.state && ACTIVE_PROVIDER_STATES.includes(provider.state as typeof ACTIVE_PROVIDER_STATES[number]));
}

export function getInternalSimulatedFallback(args: { tenantId?: string | null; environment?: RuntimeEnvironment }) {
  // HARD LOCK: the internal-simulated adapter must never serve production traffic.
  // Callers are expected to surface a 503 with provenance="degraded" instead of
  // silently substituting synthetic quotes.
  if (isProdStrict()) {
    throw new ProviderNotAllowedInProdError(DEFAULT_MARKET_DATA_PROVIDER_KEY, "simulated-fallback-blocked");
  }
  ensureMarketDataRegistry();
  return {
    adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
    runtime: toInternalRuntimeContext(args),
  };
}

function toRuntimeContext(provider: FeedProviderRecord, args: { tenantId?: string | null; environment?: RuntimeEnvironment }): MarketDataProviderRuntimeContext {
  // credentialSecret read via tolerant accessor so this file compiles even when
  // the Prisma client hasn't been regenerated after migration 20260516120000.
  const credentialSecret = ("credentialSecret" in provider
    ? ((provider as unknown as { credentialSecret?: string | null }).credentialSecret ?? null)
    : null);
  return {
    providerId: provider.id,
    providerKey: provider.providerKey ?? DEFAULT_MARKET_DATA_PROVIDER_KEY,
    credentialRef: provider.credentialRef,
    credentialValue: resolveCredentialValue({
      credentialSecret,
      credentialRef: provider.credentialRef,
    }),
    runtimeConfig: normalizeRuntimeConfig(provider.runtimeConfig),
    tenantId: args.tenantId ?? null,
    environment: args.environment ?? "PROD",
  };
}

async function loadConfiguredProvider(args: {
  tenantId?: string | null;
  environment?: RuntimeEnvironment;
  providerId?: string | null;
}): Promise<FeedProviderRecord | null> {
  if (args.providerId) {
    // Fetch full row — the credentialSecret column may not be present in the
    // generated Prisma types yet (migration 20260516120000 may post-date the
    // last `prisma generate`). Tolerant access happens in toRuntimeContext.
    const row = await prisma.feedProvider.findUnique({
      where: { id: args.providerId },
    });
    return row as FeedProviderRecord | null;
  }

  if (args.tenantId) {
    const bound = await resolveTenantFeedBinding({ tenantId: args.tenantId, environment: args.environment ?? "PROD" });
    if (!bound) return null;
    // Cast through `unknown` — `resolveTenantFeedBinding` returns a narrower
    // shape from Prisma that may lack `credentialSecret` in the generated types
    // until `prisma generate` is re-run after migration 20260516120000. The
    // tolerant accessor in `toRuntimeContext` defends against the missing column.
    if ("provider" in bound) {
      return bound.provider as unknown as FeedProviderRecord;
    }
    return bound as unknown as FeedProviderRecord;
  }

  const row = await prisma.feedProvider.findFirst({
    where: {
      enabled: true,
      state: { in: [...ACTIVE_PROVIDER_STATES] },
    },
    orderBy: [{ mode: "asc" }, { name: "asc" }],
  });
  return row as FeedProviderRecord | null;
}

export async function resolveConfiguredMarketDataRuntime(args: {
  providerId?: string | null;
  tenantId?: string | null;
  environment?: RuntimeEnvironment;
  allowFallback?: boolean;
} = {}): Promise<{
  adapter: MarketDataProviderAdapter;
  runtime: MarketDataProviderRuntimeContext;
  fallback: boolean;
  configuredProvider: FeedProviderRecord | null;
}> {
  ensureMarketDataRegistry();
  const prodStrict = isProdStrict();

  let configuredProvider: FeedProviderRecord | null;
  try {
    configuredProvider = await loadConfiguredProvider(args);
  } catch (error) {
    if (args.allowFallback === false || !isSchemaDriftError(error)) {
      throw error;
    }
    if (prodStrict) {
      throw new ProviderNotAllowedInProdError("<unknown>", "simulated-fallback-blocked", "Market-data schema unavailable and simulated fallback is blocked in production.");
    }
    return {
      adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
      runtime: toInternalRuntimeContext(args),
      fallback: true,
      configuredProvider: null,
    };
  }

  if (!configuredProvider) {
    if (prodStrict) {
      throw new ProviderNotAllowedInProdError("<none>", "no-binding", "No feed-provider binding configured; production requires a Twelve Data binding.");
    }
    if (args.allowFallback === false) {
      // v1.1.0: throw the typed error so route handlers' single catch on
      // ProviderNotAllowedInProdError still produces a 503 degraded response.
      throw new ProviderNotAllowedInProdError("<none>", "no-binding", "No feed-provider binding configured. Bind a FeedProvider in InfraOS before requesting live quotes.");
    }
    return {
      adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
      runtime: toInternalRuntimeContext(args),
      fallback: true,
      configuredProvider: null,
    };
  }

  const runtime = toRuntimeContext(configuredProvider, args);
  const providerKey = runtime.providerKey;

  // HARD LOCK: in strict production, the only permitted runtime providers are
  // Twelve Data (always), and the MT5 Connector / FastForex / IQFeed adapters
  // when their respective SystemConfig switches are ON.
  if (prodStrict && !(await isProviderAllowedInProd(providerKey))) {
    throw new ProviderNotAllowedInProdError(providerKey, "non-twelve-provider");
  }

  const externalProviderMissingCredential = providerKey !== DEFAULT_MARKET_DATA_PROVIDER_KEY && !runtime.credentialValue;

  if (!isProviderUsable(configuredProvider) || !hasMarketDataProvider(providerKey) || externalProviderMissingCredential) {
    if (prodStrict) {
      // Do NOT silently swap in the simulated adapter in production.
      if (externalProviderMissingCredential) {
        throw new ProviderNotAllowedInProdError(providerKey, "credential-missing", `Credential reference is not configured for provider ${providerKey}`);
      }
      throw new ProviderNotAllowedInProdError(providerKey, "simulated-fallback-blocked", `Provider ${providerKey} is not usable and simulated fallback is blocked in production.`);
    }
    if (args.allowFallback === false) {
      // v1.1.0: typed errors so routes' degraded-response catch fires uniformly.
      if (externalProviderMissingCredential) {
        throw new ProviderNotAllowedInProdError(providerKey, "credential-missing", `Credential is not configured for provider ${providerKey}. Set the API key in InfraOS → Feed Bridge.`);
      }
      if (!hasMarketDataProvider(providerKey)) {
        throw new ProviderNotAllowedInProdError(providerKey, "no-binding", `Unsupported market-data provider: ${providerKey}`);
      }
      throw new ProviderNotAllowedInProdError(providerKey, "no-binding", `Provider ${providerKey} is bound but not enabled for runtime use.`);
    }
    return {
      adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
      runtime: toInternalRuntimeContext(args),
      fallback: true,
      configuredProvider,
    };
  }

  return {
    adapter: getMarketDataProvider(providerKey),
    runtime,
    fallback: false,
    configuredProvider,
  };
}