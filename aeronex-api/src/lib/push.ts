/**
 * Web Push helper — Patch 25 (M22)
 *
 * Thin abstraction over the `web-push` package so the rest of the
 * codebase doesn't need to know whether VAPID is configured.
 *
 * If VAPID keys are missing (typical in CI / sandbox / pre-rotation),
 * `sendWebPush()` returns `{ ok: false, status: 501, reason: "not-configured" }`
 * instead of throwing. This keeps the test endpoint observable in
 * environments where push genuinely isn't wired up.
 *
 * Env:
 *   VAPID_PUBLIC_KEY    — base64url public key
 *   VAPID_PRIVATE_KEY   — base64url private key
 *   VAPID_SUBJECT       — mailto: or https:// contact (default mailto:ops@aeronex.dev)
 */

export type WebPushTarget = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type WebPushResult =
  | { ok: true;  status: number }
  | { ok: false; status: number; reason: string };

let cachedWebPush: any | null | "missing" = null;

async function loadWebPush(): Promise<any | null> {
  if (cachedWebPush === "missing") return null;
  if (cachedWebPush) return cachedWebPush;

  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    cachedWebPush = "missing";
    return null;
  }
  try {
    const mod = await import("web-push" as any).catch(() => null);
    if (!mod) {
      cachedWebPush = "missing";
      return null;
    }
    const wp = (mod as any).default ?? mod;
    wp.setVapidDetails(
      process.env.VAPID_SUBJECT ?? "mailto:ops@avoracapital.co.in",
      pub,
      priv
    );
    cachedWebPush = wp;
    return wp;
  } catch {
    cachedWebPush = "missing";
    return null;
  }
}

/**
 * Sends one Web Push notification. Never throws.
 */
export async function sendWebPush(
  target: WebPushTarget,
  payload: unknown
): Promise<WebPushResult> {
  const wp = await loadWebPush();
  if (!wp) {
    return { ok: false, status: 501, reason: "not-configured" };
  }
  try {
    const res = await wp.sendNotification(
      {
        endpoint: target.endpoint,
        keys: target.keys,
      },
      JSON.stringify(payload),
      { TTL: 60 }
    );
    const status = typeof res?.statusCode === "number" ? res.statusCode : 200;
    if (status >= 200 && status < 300) return { ok: true, status };
    return { ok: false, status, reason: `http_${status}` };
  } catch (e: any) {
    const status = typeof e?.statusCode === "number" ? e.statusCode : 500;
    const reason = String(e?.body ?? e?.message ?? "unknown").slice(0, 200);
    return { ok: false, status, reason };
  }
}

/**
 * For the InfraOS settings page — surfaces whether the platform is
 * actually able to deliver pushes right now.
 */
export function pushConfigured(): boolean {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}
