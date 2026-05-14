/**
 * FastForex LP adapter — REST-based FX rates provider.
 *
 * FastForex (https://www.fastforex.io) exposes a simple REST API for FX
 * rates. Free tier authenticates via the `api_key` query parameter.
 *
 * Health check: GET https://api.fastforex.io/fetch-one?from=USD&to=EUR&api_key=…
 *   Success → HTTP 200 with JSON body containing `result.EUR` (a number).
 *   Auth fail → HTTP 401/403.
 *   Quota/banned → HTTP 429/5xx.
 *
 * The credential reference resolves (via the standard env/file resolver) to
 * the raw API key. We attach it as a query param so any HTTPS-proxying ingress
 * in front of the adapter doesn't strip auth headers — and we never log it.
 *
 * Runtime config (all optional):
 *   - baseUrl: defaults to "https://api.fastforex.io"
 *   - fromCurrency / toCurrency: defaults USD → EUR
 *   - timeoutMs: defaults to DEFAULT_LP_PROBE_TIMEOUT_MS
 */
import type {
  LpAdapter,
  LpHealthCheckRequest,
  LpProviderRuntimeContext,
} from "@/lib/lp/adapter";
import {
  DEFAULT_LP_PROBE_TIMEOUT_MS,
  type LpCapabilityDescription,
  type LpHealthStatus,
} from "@/lib/lp/types";

export const FASTFOREX_PROVIDER_KEY = "fastforex";

type FastForexRuntimeConfig = {
  baseUrl: string;
  fromCurrency: string;
  toCurrency: string;
  timeoutMs: number;
};

function readRuntimeConfig(runtime: LpProviderRuntimeContext): FastForexRuntimeConfig {
  const cfg = runtime.runtimeConfig ?? {};
  const baseUrl = typeof cfg.baseUrl === "string" && cfg.baseUrl.trim()
    ? cfg.baseUrl.trim().replace(/\/+$/, "")
    : "https://api.fastforex.io";
  const fromCurrency = typeof cfg.fromCurrency === "string" && cfg.fromCurrency.trim()
    ? cfg.fromCurrency.trim().toUpperCase()
    : "USD";
  const toCurrency = typeof cfg.toCurrency === "string" && cfg.toCurrency.trim()
    ? cfg.toCurrency.trim().toUpperCase()
    : "EUR";
  const timeoutMs = typeof cfg.timeoutMs === "number" && Number.isFinite(cfg.timeoutMs) && cfg.timeoutMs > 0
    ? cfg.timeoutMs
    : DEFAULT_LP_PROBE_TIMEOUT_MS;
  return { baseUrl, fromCurrency, toCurrency, timeoutMs };
}

/**
 * Safely peek at the JSON body for a health-check detail message without
 * exposing the credential. We intentionally avoid logging the URL with the
 * `api_key` query string — only echo back the shape.
 */
async function safeReadJsonBody(response: Response): Promise<{ ok: boolean; rate: number | null; raw: string }> {
  try {
    const text = await response.text();
    if (!text) return { ok: false, rate: null, raw: "" };
    const trimmed = text.length > 240 ? text.slice(0, 240) + "…" : text;
    try {
      const parsed = JSON.parse(text) as { result?: Record<string, unknown> };
      const resultBag = parsed && typeof parsed === "object" ? parsed.result ?? {} : {};
      const firstValue = Object.values(resultBag ?? {}).find((v) => typeof v === "number");
      return {
        ok: typeof firstValue === "number" && Number.isFinite(firstValue),
        rate: typeof firstValue === "number" ? firstValue : null,
        raw: trimmed,
      };
    } catch {
      return { ok: false, rate: null, raw: trimmed };
    }
  } catch {
    return { ok: false, rate: null, raw: "" };
  }
}

export class FastForexLpAdapter implements LpAdapter {
  public readonly key = FASTFOREX_PROVIDER_KEY;
  private readonly label = "FastForex (REST)";

  getCapabilities(): LpCapabilityDescription {
    return {
      providerKey: this.key,
      label: this.label,
      bridge: "REST",
      supportsHealthCheck: true,
      supportsLiveProbe: true,
    };
  }

  async healthCheck({ runtime }: LpHealthCheckRequest): Promise<LpHealthStatus> {
    const startedAt = Date.now();
    const cfg = readRuntimeConfig(runtime);
    const apiKey = runtime.credentialValue ?? "";
    if (!apiKey) {
      return {
        providerKey: this.key,
        status: "down",
        checkedAt: new Date().toISOString(),
        latencyMs: null,
        detail: "Missing FastForex API key (credentialRef did not resolve).",
        protocolDetail: { missing: ["credentialValue"], baseUrl: cfg.baseUrl },
      };
    }

    // Build URL safely — apiKey is appended via URLSearchParams, never string-concatenated.
    const params = new URLSearchParams({
      from: cfg.fromCurrency,
      to: cfg.toCurrency,
      api_key: apiKey,
    });
    const url = `${cfg.baseUrl}/fetch-one?${params.toString()}`;
    // SAFE_URL never includes the credential — used for logging/detail only.
    const safeUrl = `${cfg.baseUrl}/fetch-one?from=${cfg.fromCurrency}&to=${cfg.toCurrency}&api_key=***`;

    const abortController = new AbortController();
    const abortTimer = setTimeout(() => abortController.abort(), cfg.timeoutMs);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: abortController.signal,
      });
      const latencyMs = Date.now() - startedAt;
      const body = await safeReadJsonBody(response);

      if (response.status === 200 && body.ok) {
        return {
          providerKey: this.key,
          status: "healthy",
          checkedAt: new Date().toISOString(),
          latencyMs,
          detail: `FastForex 200 ${cfg.fromCurrency}→${cfg.toCurrency} = ${body.rate}`,
          protocolDetail: {
            status: 200,
            url: safeUrl,
            rate: body.rate,
            from: cfg.fromCurrency,
            to: cfg.toCurrency,
          },
        };
      }
      if (response.status === 401 || response.status === 403) {
        return {
          providerKey: this.key,
          status: "down",
          checkedAt: new Date().toISOString(),
          latencyMs,
          detail: `FastForex auth failed (HTTP ${response.status}). Check the API key.`,
          protocolDetail: { status: response.status, url: safeUrl },
        };
      }
      if (response.status === 429) {
        return {
          providerKey: this.key,
          status: "degraded",
          checkedAt: new Date().toISOString(),
          latencyMs,
          detail: "FastForex rate-limited (HTTP 429). Tier quota likely exceeded.",
          protocolDetail: { status: 429, url: safeUrl },
        };
      }
      return {
        providerKey: this.key,
        status: response.status >= 500 ? "down" : "degraded",
        checkedAt: new Date().toISOString(),
        latencyMs,
        detail: `FastForex returned HTTP ${response.status}: ${body.raw || "(empty body)"}`,
        protocolDetail: { status: response.status, url: safeUrl, body: body.raw },
      };
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      return {
        providerKey: this.key,
        status: "down",
        checkedAt: new Date().toISOString(),
        latencyMs: aborted ? cfg.timeoutMs : Date.now() - startedAt,
        detail: aborted
          ? `FastForex probe aborted after ${cfg.timeoutMs}ms`
          : err instanceof Error ? `FastForex probe failed: ${err.message}` : "FastForex probe failed",
        protocolDetail: { aborted, url: safeUrl },
      };
    } finally {
      clearTimeout(abortTimer);
    }
  }
}
