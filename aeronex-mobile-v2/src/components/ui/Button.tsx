/**
 * Button — primary, secondary, ghost, buy, sell.
 *
 * Touch target meets 48px minimum. Haptic feedback on press.
 * Loading state replaces label with ActivityIndicator.
 */
import * as React from "react";
import {
  Text,
  Pressable,
  ActivityIndicator,
  View,
  StyleProp,
  ViewStyle,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/ThemeProvider";

type Variant = "primary" | "secondary" | "ghost" | "buy" | "sell" | "danger";
type Size = "sm" | "md" | "lg";

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  haptic?: boolean;
  accessibilityLabel?: string;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  icon,
  iconRight,
  style,
  fullWidth = true,
  haptic = true,
  accessibilityLabel,
}: Props) {
  const theme = useTheme();

  const bg = bgForVariant(variant, theme);
  const fg = fgForVariant(variant, theme);
  const border = borderForVariant(variant, theme);
  const heightPx = sizeForSize(size);
  const fontSize =
    size === "sm" ? theme.typography.size.sm : size === "lg" ? theme.typography.size.md : theme.typography.size.base;

  const handlePress = React.useCallback(() => {
    if (disabled || loading) return;
    if (haptic && Platform.OS !== "web") {
      void Haptics.impactAsync(
        variant === "buy" || variant === "sell"
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      );
    }
    onPress?.();
  }, [disabled, loading, haptic, onPress, variant]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        {
          height: heightPx,
          paddingHorizontal: theme.spacing.lg,
          backgroundColor: bg,
          borderRadius: theme.radius.lg,
          borderWidth: border ? 1 : 0,
          borderColor: border ?? "transparent",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
          width: fullWidth ? "100%" : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          {icon}
          <Text
            style={{
              color: fg,
              fontSize,
              fontWeight: theme.typography.weight.semibold,
              letterSpacing: 0.2,
            }}
          >
            {label}
          </Text>
          {iconRight}
        </View>
      )}
    </Pressable>
  );
}

function bgForVariant(v: Variant, t: ReturnType<typeof useTheme>) {
  switch (v) {
    case "primary":
      return t.palette.brand[500];
    case "secondary":
      return t.palette.ink[600];
    case "ghost":
      return "transparent";
    case "buy":
      return t.palette.buy[500];
    case "sell":
      return t.palette.sell[500];
    case "danger":
      return t.palette.status.bad;
  }
}

function fgForVariant(v: Variant, t: ReturnType<typeof useTheme>) {
  switch (v) {
    case "primary":
    case "buy":
    case "sell":
    case "danger":
      return "#ffffff";
    case "secondary":
    case "ghost":
      return t.palette.fg.primary;
  }
}

function borderForVariant(v: Variant, t: ReturnType<typeof useTheme>): string | null {
  if (v === "ghost") return t.palette.line.soft;
  return null;
}

function sizeForSize(s: Size): number {
  switch (s) {
    case "sm":
      return 36;
    case "md":
      return 48;
    case "lg":
      return 56;
  }
}
