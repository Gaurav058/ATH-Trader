"use client";
import * as React from "react";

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
