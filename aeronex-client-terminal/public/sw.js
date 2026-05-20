/* AeroNex service worker — Patch 25 (M22)
 *
 * Minimal install-only service worker that handles Web Push payloads:
 *
 *   push   → display a notification with title/body/url from the payload
 *   click  → focus an existing tab on `url`, or open a new one
 *
 * We deliberately do NOT add fetch-handler caching here. PWA offline
 * caching can land in a follow-up — for now the only contract is push.
 */

const SW_VERSION = "aeronex-sw-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "AeroNex", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "AeroNex";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/aeronex-logo.svg",
    badge: payload.badge || "/aeronex-logo.svg",
    data: { url: payload.url || "/" },
    tag: payload.tag || undefined,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        try {
          const u = new URL(w.url);
          if (u.pathname === target) return w.focus();
        } catch (_) {}
      }
      return self.clients.openWindow(target);
    })
  );
});
