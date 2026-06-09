/**
 * Login screen — two-step flow.
 *
 * Step 1: User enters email -> we call /api/auth/lookup-realm to:
 *   - confirm the email exists in the CLIENT realm
 *   - fetch the tenant's branding (logo, primary color)
 *   - tell us whether 2FA is required
 *
 * Step 2: User enters password (+ TOTP if required). On success, the
 * session token is persisted to Keychain and the user is redirected
 * into the main tabs.
 *
 * Design intent (matches MT5 + KuCoin):
 *   - Big brand mark + tagline at the top
 *   - Single-input flow per step; never throw the user a wall of fields
 *   - Numeric TOTP keyboard (single-character cells if we get time)
 *   - "Use biometrics" button visible if device supports it
 */
import * as React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
} from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/theme/ThemeProvider";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import * as Haptics from "expo-haptics";

type Step = "email" | "password" | "totp";

export default function LoginScreen() {
  const theme = useTheme();
  const session = useSession();
  const [step, setStep] = React.useState<Step>("email");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [totp, setTotp] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [realmInfo, setRealmInfo] = React.useState<{ tenantName: string; brand?: string; requires2FA: boolean } | null>(null);

  const onSubmitEmail = async () => {
    setError(null);
    setBusy(true);
    try {
      const info = await session.loginEmailLookup(email.trim().toLowerCase());
      if (info.realm !== "CLIENT") {
        setError("This account isn't a client account. Use the web portal.");
        return;
      }
      setRealmInfo({
        tenantName: info.tenantName,
        brand: info.brandingHints?.brandPrimary,
        requires2FA: info.requires2FA,
      });
      setStep("password");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError("No account with that email.");
      } else if (e instanceof ApiError && e.status === 429) {
        setError("Too many attempts. Try again in a moment.");
      } else {
        setError(e instanceof Error ? e.message : "Lookup failed");
      }
    } finally {
      setBusy(false);
    }
  };

  const onSubmitPassword = async () => {
    setError(null);
    if (realmInfo?.requires2FA && !totp) {
      setStep("totp");
      return;
    }
    setBusy(true);
    try {
      await session.loginWithPassword(email.trim().toLowerCase(), password, totp || undefined);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(app)/(tabs)/trade");
    } catch (e) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (e instanceof ApiError) {
        if (e.status === 401) setError("Wrong password.");
        else if (e.status === 428) setError("2FA code required.");
        else setError(e.message);
      } else {
        setError(e instanceof Error ? e.message : "Sign-in failed");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: theme.spacing.xl }}>
        <View style={{ alignItems: "center", marginBottom: theme.spacing["3xl"] }}>
          <Image
            source={require("../../assets/icon.png")}
            style={{ width: 72, height: 72, borderRadius: theme.radius.lg }}
            resizeMode="contain"
          />
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
              letterSpacing: 1,
              marginTop: theme.spacing.md,
              textTransform: "uppercase",
            }}
          >
            Sign in to
          </Text>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size["2xl"],
              fontWeight: theme.typography.weight.bold,
              marginTop: theme.spacing.xs,
            }}
          >
            AeroNex Trader
          </Text>
          {realmInfo?.tenantName && (
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                marginTop: theme.spacing.xs,
              }}
            >
              {realmInfo.tenantName}
            </Text>
          )}
        </View>

        {step === "email" && (
          <TextInput
            placeholder="your@email.com"
            placeholderTextColor={theme.palette.fg.dim}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="next"
            onSubmitEditing={onSubmitEmail}
            style={{
              color: theme.palette.fg.primary,
              backgroundColor: theme.palette.ink[600],
              borderRadius: theme.radius.lg,
              padding: theme.spacing.lg,
              fontSize: theme.typography.size.md,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
            }}
          />
        )}

        {step === "password" && (
          <TextInput
            placeholder="password"
            placeholderTextColor={theme.palette.fg.dim}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            returnKeyType="go"
            onSubmitEditing={onSubmitPassword}
            autoFocus
            style={{
              color: theme.palette.fg.primary,
              backgroundColor: theme.palette.ink[600],
              borderRadius: theme.radius.lg,
              padding: theme.spacing.lg,
              fontSize: theme.typography.size.md,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
            }}
          />
        )}

        {step === "totp" && (
          <TextInput
            placeholder="6-digit TOTP code"
            placeholderTextColor={theme.palette.fg.dim}
            value={totp}
            onChangeText={(t) => setTotp(t.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            returnKeyType="go"
            autoFocus
            onSubmitEditing={onSubmitPassword}
            style={{
              color: theme.palette.fg.primary,
              backgroundColor: theme.palette.ink[600],
              borderRadius: theme.radius.lg,
              padding: theme.spacing.lg,
              fontSize: theme.typography.size["2xl"],
              fontFamily: theme.typography.family.mono,
              textAlign: "center",
              letterSpacing: 8,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
            }}
          />
        )}

        {error && (
          <Text
            style={{
              color: theme.palette.status.bad,
              fontSize: theme.typography.size.sm,
              marginTop: theme.spacing.md,
              textAlign: "center",
            }}
          >
            {error}
          </Text>
        )}

        <TouchableOpacity
          disabled={busy || (step === "email" && !email) || (step === "password" && !password) || (step === "totp" && totp.length !== 6)}
          onPress={step === "email" ? onSubmitEmail : onSubmitPassword}
          style={{
            backgroundColor: theme.palette.brand[500],
            paddingVertical: theme.spacing.lg,
            borderRadius: theme.radius.lg,
            alignItems: "center",
            marginTop: theme.spacing.xl,
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator color={theme.palette.fg.inverse} />
          ) : (
            <Text
              style={{
                color: theme.palette.fg.inverse,
                fontWeight: theme.typography.weight.semibold,
                fontSize: theme.typography.size.md,
              }}
            >
              {step === "email" ? "Continue" : step === "password" ? (realmInfo?.requires2FA ? "Next" : "Sign in") : "Verify"}
            </Text>
          )}
        </TouchableOpacity>

        {step !== "email" && (
          <TouchableOpacity onPress={() => { setStep("email"); setPassword(""); setTotp(""); setError(null); }} style={{ marginTop: theme.spacing.lg }}>
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                textAlign: "center",
              }}
            >
              Use a different email
            </Text>
          </TouchableOpacity>
        )}

        {step === "email" && (
          <TouchableOpacity onPress={() => router.push("/(auth)/forgot-password")} style={{ marginTop: theme.spacing.xl }}>
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                textAlign: "center",
              }}
            >
              Forgot password?
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
