/**
 * Generic FIX 4.4 / 5.0 LP adapter — connection-test only.
 *
 * Scope:
 *   - Open a TCP (or TLS) socket to the configured host/port.
 *   - Send a Logon (35=A) using credentials from the runtime context.
 *   - Wait for the counterparty's Logon response (or Logout/Reject) up to
 *     `logonTimeoutMs`.
 *   - Send a polite Logout (35=5) and close the socket.
 *   - Report healthy / degraded / down based on the response.
 *
 * Out of scope:
 *   - Sustained session management, MsgSeqNum persistence, resend logic.
 *   - Real order routing. This adapter is intended ONLY for connection-test.
 *     A future LP execution path will use a real FIX engine — when that lands,
 *     the registry should publish a separate "fix-execution-*" adapter.
 */
import * as net from "node:net";
import * as tls from "node:tls";
import type {
  LpAdapter,
  LpHealthCheckRequest,
  LpProviderRuntimeContext,
} from "@/lib/lp/adapter";
import {
  DEFAULT_FIX_HEARTBEAT_SEC,
  DEFAULT_LP_PROBE_TIMEOUT_MS,
  type LpBridgeKind,
  type LpCapabilityDescription,
  type LpHealthStatus,
} from "@/lib/lp/types";
import {
  FIX_SOH,
  fixSendingTime,
  parseFixMessages,
  serializeFixMessage,
  type FixHeader,
  type FixMessageMap,
} from "@/lib/lp/fix-codec";

export type FixSocket = {
  on(event: "data", listener: (chunk: Buffer) => void): unknown;
  on(event: "error", listener: (err: Error) => void): unknown;
  on(event: "close", listener: () => void): unknown;
  write(data: string): boolean;
  destroy(): void;
};

export type FixSocketFactory = (opts: { host: string; port: number; useTls: boolean }) => Promise<FixSocket>;

const DEFAULT_PROVIDER_KEY = "fix-generic";

const DEFAULT_LABELS: Record<string, string> = {
  "fix-generic":  "FIX (generic)",
  "fix-onezero":  "FIX — oneZero",
  "fix-citadel":  "FIX — Citadel",
  "fix-truefx":   "FIX — TrueFX",
  "fix-lmax":     "FIX — LMAX",
};

type FixRuntimeConfig = {
  host: string | null;
  port: number | null;
  senderCompId: string | null;
  targetCompId: string | null;
  username: string | null;
  heartBtIntSec: number;
  logonTimeoutMs: number;
  useTls: boolean;
  beginString: FixHeader;
};

function readFixRuntimeConfig(runtime: LpProviderRuntimeContext): FixRuntimeConfig {
  const cfg = runtime.runtimeConfig ?? {};
  const beginString: FixHeader =
    runtime.bridge === "FIX_5_0" ? "FIXT.1.1" :
    runtime.bridge === "FIX_4_4" ? "FIX.4.4" :
    "FIX.4.4";
  return {
    host: typeof cfg.host === "string" && cfg.host.trim() ? cfg.host.trim() : null,
    port: typeof cfg.port === "number" && Number.isFinite(cfg.port) ? cfg.port : null,
    senderCompId: typeof cfg.senderCompId === "string" && cfg.senderCompId.trim() ? cfg.senderCompId.trim() : null,
    targetCompId: typeof cfg.targetCompId === "string" && cfg.targetCompId.trim() ? cfg.targetCompId.trim() : null,
    username: typeof cfg.username === "string" && cfg.username.trim() ? cfg.username.trim() : null,
    heartBtIntSec: typeof cfg.heartBtIntSec === "number" && Number.isFinite(cfg.heartBtIntSec)
      ? cfg.heartBtIntSec : DEFAULT_FIX_HEARTBEAT_SEC,
    logonTimeoutMs: typeof cfg.logonTimeoutMs === "number" && Number.isFinite(cfg.logonTimeoutMs)
      ? cfg.logonTimeoutMs : DEFAULT_LP_PROBE_TIMEOUT_MS,
    useTls: cfg.useTls === true,
    beginString,
  };
}

function buildLogon(cfg: FixRuntimeConfig, password: string): string {
  const body: FixMessageMap = {
    "35": "A",
    "49": cfg.senderCompId ?? "AERONEX",
    "56": cfg.targetCompId ?? "COUNTERPARTY",
    "34": "1",
    "52": fixSendingTime(),
    "98": "0",
    "108": String(cfg.heartBtIntSec),
  };
  if (cfg.username) body["553"] = cfg.username;
  if (password) body["554"] = password;
  return serializeFixMessage({ beginString: cfg.beginString, body });
}

function buildLogout(cfg: FixRuntimeConfig, seq: number, reason: string): string {
  const body: FixMessageMap = {
    "35": "5",
    "49": cfg.senderCompId ?? "AERONEX",
    "56": cfg.targetCompId ?? "COUNTERPARTY",
    "34": String(seq),
    "52": fixSendingTime(),
  };
  if (reason) body["58"] = reason.slice(0, 200);
  return serializeFixMessage({ beginString: cfg.beginString, body });
}

const defaultSocketFactory: FixSocketFactory = ({ host, port, useTls }) =>
  new Promise<FixSocket>((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    if (useTls) {
      const socket = tls.connect({ host, port, servername: host });
      socket.once("error", onError);
      socket.once("secureConnect", () => {
        socket.removeListener("error", onError);
        resolve(socket as unknown as FixSocket);
      });
    } else {
      const socket = net.createConnection({ host, port });
      socket.once("error", onError);
      socket.once("connect", () => {
        socket.removeListener("error", onError);
        resolve(socket as unknown as FixSocket);
      });
    }
  });

export type FixGenericAdapterOptions = {
  providerKey?: string;
  label?: string;
  socketFactory?: FixSocketFactory;
};

export class FixGenericLpAdapter implements LpAdapter {
  public readonly key: string;
  private readonly label: string;
  private readonly socketFactory: FixSocketFactory;

  constructor(opts: FixGenericAdapterOptions = {}) {
    this.key = opts.providerKey ?? DEFAULT_PROVIDER_KEY;
    this.label = opts.label ?? DEFAULT_LABELS[this.key] ?? `FIX — ${this.key}`;
    this.socketFactory = opts.socketFactory ?? defaultSocketFactory;
  }

  getCapabilities(): LpCapabilityDescription {
    return {
      providerKey: this.key,
      label: this.label,
      bridge: "FIX_4_4",
      supportsHealthCheck: true,
      supportsLiveProbe: true,
    };
  }

  async healthCheck({ runtime }: LpHealthCheckRequest): Promise<LpHealthStatus> {
    const startedAt = Date.now();
    const cfg = readFixRuntimeConfig(runtime);

    const missing: string[] = [];
    if (!cfg.host) missing.push("host");
    if (cfg.port === null) missing.push("port");
    if (!cfg.senderCompId) missing.push("senderCompId");
    if (!cfg.targetCompId) missing.push("targetCompId");
    if (!runtime.credentialValue) missing.push("credentialValue");
    if (missing.length > 0) {
      return {
        providerKey: this.key,
        status: "down",
        checkedAt: new Date().toISOString(),
        latencyMs: null,
        detail: `Missing required FIX runtime config: ${missing.join(", ")}`,
        protocolDetail: { missing },
      };
    }

    const host = cfg.host!;
    const port = cfg.port!;

    let socket: FixSocket | null = null;
    let buffer = "";
    let resolved = false;

    return await new Promise<LpHealthStatus>((resolve) => {
      const finalize = (status: LpHealthStatus["status"], detail: string, extra: Record<string, unknown> = {}) => {
        if (resolved) return;
        resolved = true;
        try {
          if (socket) {
            try { socket.write(buildLogout(cfg, 2, detail.slice(0, 100))); } catch { /* noop */ }
            socket.destroy();
          }
        } catch { /* noop */ }
        clearTimeout(timeout);
        resolve({
          providerKey: this.key,
          status,
          checkedAt: new Date().toISOString(),
          latencyMs: Date.now() - startedAt,
          detail,
          protocolDetail: { host, port, beginString: cfg.beginString, ...extra },
        });
      };

      const timeout = setTimeout(
        () => finalize("down", `FIX Logon timed out after ${cfg.logonTimeoutMs}ms`, { timedOut: true }),
        cfg.logonTimeoutMs,
      );

      (async () => {
        try {
          socket = await this.socketFactory({ host, port, useTls: cfg.useTls });
        } catch (err) {
          return finalize("down", err instanceof Error ? `TCP connect failed: ${err.message}` : "TCP connect failed");
        }

        socket.on("error", (err) => finalize("down", `Socket error: ${err.message}`));
        socket.on("close", () => {
          if (!resolved) finalize("down", "Socket closed before Logon response");
        });
        socket.on("data", (chunk) => {
          buffer += chunk.toString("ascii");
          const parsed = parseFixMessages(buffer);
          buffer = parsed.remaining;
          for (const msg of parsed.messages) {
            const msgType = msg["35"];
            if (msgType === "A") {
              return finalize("healthy", `FIX Logon ack received (heartBtInt=${msg["108"] ?? "?"}s)`, {
                msgType,
                heartBtInt: msg["108"] ?? null,
                senderCompId: msg["49"] ?? null,
                targetCompId: msg["56"] ?? null,
              });
            }
            if (msgType === "5") {
              return finalize("degraded", `Counterparty issued Logout: ${msg["58"] ?? "no reason given"}`, {
                msgType,
                text: msg["58"] ?? null,
              });
            }
            if (msgType === "3") {
              return finalize("degraded", `Counterparty Reject: ${msg["58"] ?? "no reason given"}`, {
                msgType,
                text: msg["58"] ?? null,
                refSeqNum: msg["45"] ?? null,
              });
            }
            // Any other MsgType arriving before Logon ack is unexpected but not
            // necessarily fatal — treat as degraded so the operator investigates.
            return finalize("degraded", `Unexpected pre-Logon MsgType: ${msgType ?? "?"}`, { msgType });
          }
        });

        const logon = buildLogon(cfg, runtime.credentialValue ?? "");
        try {
          socket.write(logon);
        } catch (err) {
          finalize("down", err instanceof Error ? `Failed to write Logon: ${err.message}` : "Failed to write Logon");
        }
      })();
    });
  }
}

export const FIX_GENERIC_PROVIDER_KEY = DEFAULT_PROVIDER_KEY;

/**
 * Construct one FixGenericLpAdapter per supported provider key. They share
 * implementation; only the displayed label differs.
 */
export function buildDefaultFixAdapters(opts: { socketFactory?: FixSocketFactory } = {}): FixGenericLpAdapter[] {
  return Object.keys(DEFAULT_LABELS).map((providerKey) =>
    new FixGenericLpAdapter({ providerKey, label: DEFAULT_LABELS[providerKey], socketFactory: opts.socketFactory }),
  );
}

export { DEFAULT_LABELS as FIX_PROVIDER_KEY_LABELS };
export type { LpBridgeKind };
