/**
 * AeroNex Mobile — Session Context
 *
 * Responsibilities:
 *   1. Hold the authenticated user object + tenant in memory + Keychain.
 *   2. Silent re-auth on cold start (try stored token; fall back to login).
 *   3. Biometric unlock (Face ID / Touch ID / fingerprint) as a SECONDARY
 *      gate after cold start. If the device can't biometrically authenticate,
 *      app falls through to password login (no soft-bricked state).
 *   4. Logout clears Keychain + server-side session.
 *   5. Exposes useSession() hook for any screen.
 *
 * Security notes:
 *   - Session token is stored via expo-secure-store which wraps Keychain
 *     (iOS) / EncryptedSharedPreferences with Keystore (Android).
 *   - Biometric unlock is CLIENT-SIDE only. The server doesn't know about it.
 *     This means if the device is stolen and the thief enrolls a new fingerprint,
 *     they could unlock the app. We mitigate by:
 *       (a) requiring biometric re-auth after every backgrounding > 5 min
 *       (b) tying the secure-store key to the device's lock screen (set via
 *           SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY)
 *       (c) on iOS, accessControl: BIOMETRIC_CURRENT_SET invalidates the
 *           stored value if biometric enrollment changes
 */
import * as React from "react";
import * as SecureStore from "expo-secure-store";
import * as LocalAuthentication from "expo-local-authentication";
import { AppState } from "react-native";
import {
  apiGet,
  clearSession as clearStoredSession,
  logout as serverLogout,
  loginWithPassword,
  persistSession,
  lookupRealm,
  ApiError,
  type LoginResp,
  type LookupRealmResp,
} from "./api-client";
import { useTenantBranding } from "@/theme/ThemeProvider";

const BIOMETRIC_REQUIRED_KEY = "aeronex.biometric.required";
const BACKGROUND_LOCK_MS = 5 * 60 * 1000;

export type SessionUser = LoginResp["user"];
export type SessionTenant = LoginResp["tenant"];

type SessionState =
  | { kind: "unknown" }
  | { kind: "loading" }
  | { kind: "locked"; reason: "biometric" | "background" }
  | { kind: "authenticated"; user: SessionUser; tenant: SessionTenant }
  | { kind: "anonymous" };

type SessionApi = {
  state: SessionState;
  loginEmailLookup: (email: string) => Promise<LookupRealmResp>;
  loginWithPassword: (email: string, password: string, totpCode?: string) => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  logout: () => Promise<void>;
  setBiometricRequired: (required: boolean) => Promise<void>;
  isBiometricAvailable: () => Promise<boolean>;
};

const SessionContext = React.createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<SessionState>({ kind: "unknown" });
  const setTenantBranding = useTenantBranding();
  const backgroundedAtRef = React.useRef<number | null>(null);

  // --- silent re-auth on cold start ---
  React.useEffect(() => {
    (async () => {
      setState({ kind: "loading" });
      try {
        const token = await SecureStore.getItemAsync("aeronex.session.token");
        if (!token) {
          setState({ kind: "anonymous" });
          return;
        }
        // Verify the token is still valid by fetching /api/me.
        const me = await apiGet<{ user: SessionUser; tenant: SessionTenant }>("/api/me");
        const requireBio = (await SecureStore.getItemAsync(BIOMETRIC_REQUIRED_KEY)) === "1";
        if (requireBio) {
          setState({ kind: "locked", reason: "biometric" });
        } else {
          setState({ kind: "authenticated", user: me.user, tenant: me.tenant });
          setTenantBranding((me.tenant.brandingHints as { brandPrimary?: string }) ?? null);
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await clearStoredSession();
        }
        setState({ kind: "anonymous" });
      }
    })();
  }, [setTenantBranding]);

  // --- backgrounding -> require unlock ---
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", async (next) => {
      if (next === "background" || next === "inactive") {
        backgroundedAtRef.current = Date.now();
      } else if (next === "active" && backgroundedAtRef.current) {
        const elapsed = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        const requireBio = (await SecureStore.getItemAsync(BIOMETRIC_REQUIRED_KEY)) === "1";
        if (
          requireBio &&
          elapsed > BACKGROUND_LOCK_MS &&
          state.kind === "authenticated"
        ) {
          setState({ kind: "locked", reason: "background" });
        }
      }
    });
    return () => sub.remove();
  }, [state.kind]);

  const isBiometricAvailable = React.useCallback(async () => {
    const has = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return has && enrolled;
  }, []);

  const unlockWithBiometrics = React.useCallback(async () => {
    const available = await isBiometricAvailable();
    if (!available) return false;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Unlock AeroNex",
      cancelLabel: "Use password",
      disableDeviceFallback: false,
    });
    if (!result.success) return false;

    // After biometric success, fetch /api/me to verify the token is still good.
    try {
      const me = await apiGet<{ user: SessionUser; tenant: SessionTenant }>("/api/me");
      setState({ kind: "authenticated", user: me.user, tenant: me.tenant });
      setTenantBranding((me.tenant.brandingHints as { brandPrimary?: string }) ?? null);
      return true;
    } catch {
      await clearStoredSession();
      setState({ kind: "anonymous" });
      return false;
    }
  }, [isBiometricAvailable, setTenantBranding]);

  const loginEmailLookup = React.useCallback(async (email: string) => {
    return lookupRealm(email);
  }, []);

  const login = React.useCallback(
    async (email: string, password: string, totpCode?: string) => {
      const resp = await loginWithPassword(email, password, totpCode);
      await persistSession(resp);
      setTenantBranding((resp.tenant.brandingHints as { brandPrimary?: string }) ?? null);
      setState({ kind: "authenticated", user: resp.user, tenant: resp.tenant });
    },
    [setTenantBranding],
  );

  const logout = React.useCallback(async () => {
    await serverLogout();
    await SecureStore.deleteItemAsync(BIOMETRIC_REQUIRED_KEY);
    setTenantBranding(null);
    setState({ kind: "anonymous" });
  }, [setTenantBranding]);

  const setBiometricRequired = React.useCallback(async (required: boolean) => {
    await SecureStore.setItemAsync(BIOMETRIC_REQUIRED_KEY, required ? "1" : "0");
  }, []);

  const api = React.useMemo<SessionApi>(
    () => ({
      state,
      loginEmailLookup,
      loginWithPassword: login,
      unlockWithBiometrics,
      logout,
      setBiometricRequired,
      isBiometricAvailable,
    }),
    [state, loginEmailLookup, login, unlockWithBiometrics, logout, setBiometricRequired, isBiometricAvailable],
  );

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

/** Convenience: returns null until authenticated, then the user object. */
export function useCurrentUser(): SessionUser | null {
  const { state } = useSession();
  return state.kind === "authenticated" ? state.user : null;
}
