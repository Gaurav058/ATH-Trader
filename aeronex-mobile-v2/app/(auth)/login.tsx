/**
 * Login screen — polished two-step flow (Apple/Stripe pattern).
 *
 * Step 1 (email): tenant-aware lookup via /api/auth/lookup-realm
 * Step 2 (password): /api/auth/login-mobile, falls into 2FA step if required
 * Step 3 (totp):    only when account has 2FA enabled
 *
 * Until Phase 1 backend ships, the email step returns a "Lookup failed"
 * toast — that's expected (see MOBILE-AUTH-PHASE-1-SPEC.md).
 */
import * as React from "react";
import {
  View,
  Text,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/Logo";
import { useTheme } from "@/theme/ThemeProvider";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";

type Step = "email" | "password" | "totp";

export default function LoginScreen() {
  const theme = useTheme();
  const session = useSession();

  const [step, setStep] = React.useState<Step>("email");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [totp, setTotp] = React.useState("");
  const [showPw, setShowPw] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [realmInfo, setRealmInfo] = React.useState<{
    tenantName: string;
    requires2FA: boolean;
  } | null>(null);

  const onSubmitEmail = async () => {
    setError(null);
    if (!email.trim()) return;
    setBusy(true);
    try {
      const info = await session.loginEmailLookup(email.trim().toLowerCase());
      if (info.realm !== "CLIENT") {
        setError("This account isn't a client account.");
        return;
      }
      setRealmInfo({
        tenantName: info.tenantName,
        requires2FA: info.requires2FA,
      });
      setStep("password");
      void Haptics.selectionAsync();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setError("No account found with that email.");
      else if (e instanceof ApiError && e.status === 429) setError("Too many attempts. Try again in a minute.");
      else setError(e instanceof Error ? e.message : "Lookup failed. Check connection.");
    } finally {
      setBusy(false);
    }
  };

  const onSubmitCredentials = async () => {
    setError(null);
    if (realmInfo?.requires2FA && step === "password" && !totp) {
      setStep("totp");
      void Haptics.selectionAsync();
      return;
    }
    setBusy(true);
    try {
      await session.loginWithPassword(email.trim().toLowerCase(), password, totp || undefined);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(app)/(tabs)/trade");
    } catch (e) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (e instanceof ApiError) {
        if (e.status === 401) setError("Wrong password.");
        else if (e.status === 428) setError("2FA code required.");
        else setError(e.message);
      } else {
        setError(e instanceof Error ? e.message : "Sign-in failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const goBackStep = () => {
    setError(null);
    if (step === "totp") {
      setTotp("");
      setStep("password");
    } else if (step === "password") {
      setPassword("");
      setRealmInfo(null);
      setStep("email");
    }
  };

  return (
    <SafeScreen>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            paddingHorizontal: theme.spacing.xl,
          }}
        >
          <View style={{ alignItems: "center", marginBottom: theme.spacing["3xl"] }}>
            <View style={{ marginBottom: theme.spacing.md }}>
              <Logo variant="tile" size={84} />
            </View>
            <Text style={subtleLabel(theme)}>SIGN IN TO</Text>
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
            <Input
              icon="mail-outline"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={onSubmitEmail}
              accessibilityLabel="Email"
            />
          )}

          {step === "password" && (
            <Input
              icon="lock-closed-outline"
              autoFocus
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPw}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              returnKeyType="go"
              onSubmitEditing={onSubmitCredentials}
              accessibilityLabel="Password"
              trailing={
                <Pressable hitSlop={10} onPress={() => setShowPw((s) => !s)}>
                  <Ionicons
                    name={showPw ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={theme.palette.fg.dim}
                  />
                </Pressable>
              }
            />
          )}

          {step === "totp" && (
            <Input
              icon="shield-checkmark-outline"
              autoFocus
              placeholder="6-digit code"
              value={totp}
              onChangeText={(t) => setTotp(t.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              returnKeyType="go"
              onSubmitEditing={onSubmitCredentials}
              maxLength={6}
              accessibilityLabel="Two-factor code"
              centered
            />
          )}

          {error && (
            <View
              style={{
                marginTop: theme.spacing.md,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                backgroundColor: `${theme.palette.status.bad}22`,
                borderRadius: theme.radius.lg,
              }}
            >
              <Text
                style={{
                  color: theme.palette.status.bad,
                  fontSize: theme.typography.size.sm,
                  textAlign: "center",
                }}
              >
                {error}
              </Text>
            </View>
          )}

          <View style={{ marginTop: theme.spacing.xl }}>
            <Button
              label={
                step === "email"
                  ? "Continue"
                  : step === "password"
                    ? realmInfo?.requires2FA
                      ? "Next"
                      : "Sign in"
                    : "Verify"
              }
              variant="primary"
              size="lg"
              onPress={step === "email" ? onSubmitEmail : onSubmitCredentials}
              loading={busy}
              disabled={
                (step === "email" && !email.trim()) ||
                (step === "password" && !password) ||
                (step === "totp" && totp.length !== 6)
              }
            />
          </View>

          {step !== "email" && (
            <Pressable onPress={goBackStep} style={{ marginTop: theme.spacing.lg }} hitSlop={10}>
              <Text
                style={{
                  color: theme.palette.fg.secondary,
                  fontSize: theme.typography.size.sm,
                  textAlign: "center",
                }}
              >
                ← Use a different email
              </Text>
            </Pressable>
          )}

          {step === "email" && (
            <Pressable
              onPress={() => router.push("/(auth)/forgot-password" as never)}
              style={{ marginTop: theme.spacing.xl }}
              hitSlop={10}
              accessibilityLabel="Forgot password"
            >
              <Text
                style={{
                  color: theme.palette.fg.secondary,
                  fontSize: theme.typography.size.sm,
                  textAlign: "center",
                }}
              >
                Forgot password?
              </Text>
            </Pressable>
          )}

          <View style={{ height: theme.spacing.xl }} />
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size["2xs"],
              textAlign: "center",
              marginTop: theme.spacing.xl,
            }}
          >
            By continuing you agree to our Terms of Service and Privacy Policy.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeScreen>
  );
}

function Input({
  icon,
  trailing,
  centered,
  ...rest
}: {
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  trailing?: React.ReactNode;
  centered?: boolean;
} & React.ComponentProps<typeof TextInput>) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: theme.palette.ink[700],
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: theme.palette.line.soft,
        paddingHorizontal: theme.spacing.md,
        height: 56,
        gap: theme.spacing.sm,
      }}
    >
      {icon ? <Ionicons name={icon} size={18} color={theme.palette.fg.dim} /> : null}
      <TextInput
        {...rest}
        placeholderTextColor={theme.palette.fg.dim}
        style={{
          flex: 1,
          color: theme.palette.fg.primary,
          fontSize: theme.typography.size.md,
          letterSpacing: centered ? 8 : 0,
          textAlign: centered ? "center" : "left",
          fontFamily: centered ? theme.typography.family.mono : theme.typography.family.sans,
        }}
      />
      {trailing}
    </View>
  );
}

function subtleLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 1.2,
    textTransform: "uppercase" as const,
  };
}
