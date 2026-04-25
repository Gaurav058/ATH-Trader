"use client";
import * as React from "react";

/**
 * DevBypassBanner — high-contrast banner shown when the 2FA-bypass flag is
 * detected in the browser-visible env. Renders only on localhost. The actual
 * bypass enforcement lives server-side in `aeronex-api/src/lib/auth.ts`
 * (triple-gate). This banner exists so anyone using the portal in this mode
 * cannot mistake it for a hardened production session.
 */
export function DevBypassBanner() {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const isLocal = /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i.test(window.location.hostname);
    const flagged = process.env.NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING === "1";
    setShow(isLocal && flagged);
  }, []);
  if (!show) return null;
  return (
    <div
      role="alert"
      aria-live="polite"
      className="w-full bg-amber-500/95 text-black text-[11px] font-semibold tracking-wide px-3 py-1 text-center border-b border-amber-700"
    >
      ⚠ DEV MODE · 2FA bypass enabled · localhost only · NEVER deploy this build to production
    </div>
  );
}
