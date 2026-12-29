/**
 * push-client.ts — Patch 25 (M22)
 *
 * Browser-side helpers to enable/disable Web Push for the client
 * terminal. Talks to /api/notifications/push/* on the API.
 *
 * All functions are no-ops in non-secure contexts or when push isn't
 * supported by the browser — the caller is responsible for surfacing
 * the relevant state to the user.
 */

import { apiPost, apiGet, api } from "@/lib/api-client";

export type PushSupportState =
  | { supported: false; reason: string }
  | { supported: true; permission: NotificationPermission };

export function pushSupportState(): PushSupportState {
  if (typeof window === "undefined") {
    return { supported: false, reason: "ssr" };
  }
  if (!("serviceWorker" in navigator)) {
    return { supported: false, reason: "no-service-worker" };
  }
  if (!("PushManager" in window)) {
    return { supported: false, reason: "no-push-manager" };
  }
  if (!window.isSecureContext) {
    return { supported: false, reason: "insecure-context" };
  }
  return { supported: true, permission: Notification.permission };
}

function urlBase64ToUint8Array(b64: string): Uint8Array {
  const padding = "=".repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Registers /sw.js and returns the active registration. Idempotent.
 */
export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  const state = pushSupportState();
  if (!state.supported) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

/**
 * Subscribes the current browser to push, posts the subscription to the
 * API, returns the subscription on success.
 */
export async function enablePush(): Promise<
  { ok: true; endpoint: string } | { ok: false; reason: string }
> {
  const state = pushSupportState();
  if (!state.supported) return { ok: false, reason: state.reason };

  const reg = await ensureServiceWorker();
  if (!reg) return { ok: false, reason: "sw-failed" };

  const perm =
    state.permission === "default"
      ? await Notification.requestPermission()
      : state.permission;
  if (perm !== "granted") return { ok: false, reason: `permission-${perm}` };

  // Fetch the server's VAPID public key.
  let vapid: { configured: boolean; key: string | null };
  try {
    vapid = await apiGet<typeof vapid>("/api/notifications/push/vapid-key");
  } catch {
    return { ok: false, reason: "vapid-fetch-failed" };
  }
  if (!vapid.configured || !vapid.key) {
    return { ok: false, reason: "server-not-configured" };
  }

  let sub: PushSubscription;
  try {
    const existing = await reg.pushManager.getSubscription();
    sub =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.key)
          .buffer as ArrayBuffer,
      }));
  } catch (e) {
    const name = e instanceof Error ? e.name : "unknown";
    return { ok: false, reason: `subscribe-failed:${name}` };
  }

  const json = sub.toJSON() as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };
  try {
    await apiPost("/api/notifications/push/subscribe", {
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      userAgent: navigator.userAgent.slice(0, 256),
    });
  } catch {
    return { ok: false, reason: "server-persist-failed" };
  }

  return { ok: true, endpoint: json.endpoint };
}

export async function disablePush(): Promise<{ ok: boolean }> {
  if (!("serviceWorker" in navigator)) return { ok: true };
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return { ok: true };
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    try {
      await api("/api/notifications/push/subscribe", {
        method: "DELETE",
        body: { endpoint: sub.endpoint },
      });
    } catch {}
    await sub.unsubscribe().catch(() => {});
  }
  return { ok: true };
}

export async function sendTestPush(): Promise<
  | { ok: true; delivered: number; attempted: number }
  | { ok: false; reason: string }
> {
  try {
    const r = await apiPost<{ delivered: number; attempted: number }>(
      "/api/notifications/push/test",
      { title: "AVORA CAPITAL", body: "Test notification from settings page" },
    );
    return { ok: true, delivered: r.delivered, attempted: r.attempted };
  } catch (e) {
    return {
      ok: false,
      reason: e instanceof Error ? e.message : "request-failed",
    };
  }
}
