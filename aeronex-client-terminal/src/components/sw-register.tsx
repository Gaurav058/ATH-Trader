"use client";
/**
 * SwRegister — Patch 25 (M22)
 *
 * Mount-once client component that registers /sw.js. We register
 * unconditionally on supported browsers so that a user who has already
 * granted push permission keeps receiving notifications without
 * re-visiting the settings page.
 *
 * Registration is no-op on:
 *   - SSR
 *   - browsers without service-worker support
 *   - insecure contexts (http://) — except localhost
 */
import * as React from "react";

export function SwRegister() {
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (!window.isSecureContext) return;

    // We tolerate races — getRegistration covers "already registered".
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        // Silent: this is best-effort. The settings page reports any
        // user-visible failure.
      });
  }, []);
  return null;
}
