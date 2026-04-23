import { prisma } from "@/lib/prisma";
import { resolveTenantFeedBinding } from "@/lib/market-data/binding-policy";
import { getMarketDataProvider, hasMarketDataProvider, registerMarketDataProvider } from "@/lib/market-data/registry";
import { InternalSimulatedMarketDataAdapter } from "@/lib/market-data/providers/internal-simulated";
import { TwelveDataMarketDataAdapter } from "@/lib/market-data/providers/twelve-data";
import type { MarketDataProviderAdapter, MarketDataProviderRuntimeContext, RuntimeEnvironment } from "@/lib/market-data/adapter";

const DEFAULT_MARKET_DATA_PROVIDER_KEY = "internal-simulated";
const ACTIVE_PROVIDER_STATES = ["RUNNING", "DEGRADED", "UNKNOWN"] as const;

type FeedProviderRecord = {
  id: string;
  providerKey: string | null;
  credentialRef: string | null;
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
  registryInitialized = true;
}

export function resolveMarketDataProviderKey() {
  return DEFAULT_MARKET_DATA_PROVIDER_KEY;
}

export function resolveCredentialReferenceValue(credentialRef: string | null | undefined) {
  if (!credentialRef) return null;
  const normalized = credentialRef.startsWith("secret://env/")
    ? credentialRef.slice("secret://env/".length)
    : credentialRef.startsWith("env:")
      ? credentialRef.slice(4)
      : credentialRef;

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
  ensureMarketDataRegistry();
  return {
    adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
    runtime: toInternalRuntimeContext(args),
  };
}

function toRuntimeContext(provider: FeedProviderRecord, args: { tenantId?: string | null; environment?: RuntimeEnvironment }): MarketDataProviderRuntimeContext {
  return {
    providerId: provider.id,
    providerKey: provider.providerKey ?? DEFAULT_MARKET_DATA_PROVIDER_KEY,
    credentialRef: provider.credentialRef,
    credentialValue: resolveCredentialReferenceValue(provider.credentialRef),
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
    return prisma.feedProvider.findUnique({
      where: { id: args.providerId },
      select: {
        id: true,
        providerKey: true,
        credentialRef: true,
        runtimeConfig: true,
        enabled: true,
        state: true,
        mode: true,
      },
    });
  }

  if (args.tenantId) {
    const bound = await resolveTenantFeedBinding({ tenantId: args.tenantId, environment: args.environment ?? "PROD" });
    if (!bound) return null;
    if ("provider" in bound) {
      return bound.provider as FeedProviderRecord;
    }
    return bound as FeedProviderRecord;
  }

  return prisma.feedProvider.findFirst({
    where: {
      enabled: true,
      state: { in: [...ACTIVE_PROVIDER_STATES] },
    },
    orderBy: [{ mode: "asc" }, { name: "asc" }],
    select: {
      id: true,
      providerKey: true,
      credentialRef: true,
      runtimeConfig: true,
      enabled: true,
      state: true,
      mode: true,
    },
  });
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

  let configuredProvider: FeedProviderRecord | null;
  try {
    configuredProvider = await loadConfiguredProvider(args);
  } catch (error) {
    if (args.allowFallback === false || !isSchemaDriftError(error)) {
      throw error;
    }

    return {
      adapter: getMarketDataProvider(DEFAULT_MARKET_DATA_PROVIDER_KEY),
      runtime: toInternalRuntimeContext(args),
      fallback: true,
      configuredProvider: null,
    };
  }

  if (!configuredProvider) {
    if (args.allowFallback === false) {
      throw new Error("No configured market data provider found");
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
  const externalProviderMissingCredential = providerKey !== DEFAULT_MARKET_DATA_PROVIDER_KEY && !runtime.credentialValue;

  if (!isProviderUsable(configuredProvider) || !hasMarketDataProvider(providerKey) || externalProviderMissingCredential) {
    if (args.allowFallback === false) {
      if (externalProviderMissingCredential) {
        throw new Error(`Credential reference is not configured for provider ${providerKey}`);
      }
      if (!hasMarketDataProvider(providerKey)) {
        throw new Error(`Unsupported market data provider: ${providerKey}`);
      }
      throw new Error(`Provider ${providerKey} is not enabled for runtime use`);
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