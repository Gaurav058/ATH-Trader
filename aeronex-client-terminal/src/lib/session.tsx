"use client";

/**
 * AeroNex session plumbing — shared across all three portals.
 * Fetches /api/me from the backend and enforces the portal's expected realm.
 */

import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { apiGet, apiLogin, apiLogout, ApiError } from "./api-client";

export type Realm = "INFRAOS" | "BROKER" | "CLIENT";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  realm: Realm;
  role: string;
  tenantId: string | null;
  mustChangePassword?: boolean;
  tenant?: { id: string; name: string } | null;
};

type Status = "loading" | "authed" | "anon" | "wrong-realm";

type Ctx = {
  status: Status;
  user: SessionUser | null;
  expectedRealm: Realm;
  signIn: (email: string, password: string, totpCode?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

/** Change per portal: INFRAOS · BROKER · CLIENT */
export const EXPECTED_REALM: Realm = "CLIENT";

// DEMO_MODE is a documented dev/offline bypass. It is force-disabled in
// production builds so a stray env flag cannot short-circuit real auth.
const DEMO_MODE =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_DEMO_MODE === "1";
const DEMO_USER: SessionUser = {
  id: "demo-client",
  email: "trader@example.com",
  name: "Demo Trader",
  realm: "CLIENT",
  role: "TRADER",
  tenantId: "tenant-halcyon",
  tenant: { id: "tenant-halcyon", name: "Halcyon FX (Demo)" },
};

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(DEMO_MODE ? DEMO_USER : null);
  const [status, setStatus] = useState<Status>(DEMO_MODE ? "authed" : "loading");

  const refresh = useCallback(async () => {
    if (DEMO_MODE) { setUser(DEMO_USER); setStatus("authed"); return; }
    try {
      const me = await apiGet<SessionUser>("/api/me");
      if (me.realm !== EXPECTED_REALM) {
        setUser(me);
        setStatus("wrong-realm");
      } else {
        setUser(me);
        setStatus("authed");
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setUser(null);
        setStatus("anon");
      } else {
        setUser(null);
        setStatus("anon");
      }
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const signIn = useCallback(async (email: string, password: string, totpCode?: string) => {
    await apiLogin(email, password, EXPECTED_REALM, totpCode);
    try {
      const me = await apiGet<SessionUser>("/api/me");
      if (me.realm !== EXPECTED_REALM) {
        setUser(me);
        setStatus("wrong-realm");
        throw new Error(`Login succeeded for ${me.realm}, but this portal requires ${EXPECTED_REALM}`);
      }
      setUser(me);
      setStatus("authed");
    } catch {
      setUser(null);
      setStatus("anon");
      throw new Error("Login failed: invalid credentials");
    }
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout();
    setUser(null);
    setStatus("anon");
  }, []);

  // ─── Idle auto-signout ───────────────────────────────────────────────
  // When status is "authed", track user activity and sign out after 15 min
  // of inactivity. Resets on mousedown / keydown / touchstart / scroll.
  // (mousemove deliberately excluded — too noisy to ever timeout.)
  useEffect(() => {
    if (DEMO_MODE) return;
    if (status !== "authed") return;

    const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void signOut(); }, IDLE_TIMEOUT_MS);
    };
    const events: Array<keyof WindowEventMap> = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, resetTimer));
    };
  }, [status, signOut]);

  const value = useMemo(
    () => ({ status, user, expectedRealm: EXPECTED_REALM, signIn, signOut, refresh }),
    [status, user, signIn, signOut, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
