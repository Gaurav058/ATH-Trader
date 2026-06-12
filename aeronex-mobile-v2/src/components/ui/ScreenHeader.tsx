/**
 * ScreenHeader — header bar with title, optional back, optional right action.
 *
 * Used by tab screens and modal screens.
 *
 * Phase 5E (2026-06-11) — when tenant branding is loaded, render a small
 * tenant logo + name caption on the LEFT of the title (back-button area,
 * shifted right when both are present). The login screen never mounts
 * this component, so branding stays AeroNex-default during pre-auth.
 *
 * If a caller wants to hide tenant branding on a specific screen (rare —
 * e.g. an embedded broker-policy WebView), pass `hideBranding`.
 */
import * as React from "react";
import { View, Text, Pressable, Image } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useTheme, useTenantBrandingInfo } from "@/theme/ThemeProvider";

type Props = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: {
    icon: React.ComponentProps<typeof Ionicons>["name"];
    onPress: () => void;
    accessibilityLabel?: string;
  };
  rightSlot?: React.ReactNode;
  hideBranding?: boolean;
};

export function ScreenHeader({ title, subtitle, showBack, onBack, rightAction, rightSlot, hideBranding }: Props) {
  const theme = useTheme();
  const branding = useTenantBrandingInfo();
  const handleBack = onBack ?? (() => router.back());

  const showTenantChip = !hideBranding && (!!branding?.logoUrl || !!branding?.name);

  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
        backgroundColor: theme.palette.ink[900],
      }}
    >
      {/* Tenant chip — only when branding is loaded post-auth. Sits as a
          slim row above the title so the title typography itself stays
          unchanged from pre-Phase-5E callers. */}
      {showTenantChip ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.xs,
            paddingBottom: theme.spacing.xs,
          }}
        >
          {branding?.logoUrl ? (
            <Image
              source={{ uri: branding.logoUrl }}
              style={{ width: 16, height: 16, borderRadius: 3 }}
              accessibilityLabel="Tenant logo"
              resizeMode="contain"
            />
          ) : null}
          {branding?.name ? (
            <Text
              style={{
                color: theme.palette.fg.dim,
                fontSize: theme.typography.size["2xs"],
                fontWeight: theme.typography.weight.semibold,
                letterSpacing: 0.8,
                textTransform: "uppercase",
              }}
              numberOfLines={1}
            >
              {branding.name}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 40,
        }}
      >
        {showBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={12}
            style={{ marginRight: theme.spacing.sm }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={26} color={theme.palette.fg.primary} />
          </Pressable>
        ) : null}

        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.lg,
              fontWeight: theme.typography.weight.bold,
            }}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.xs,
                marginTop: 1,
              }}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? (
          <View style={{ marginLeft: theme.spacing.sm }}>{rightSlot}</View>
        ) : rightAction ? (
          <Pressable
            onPress={rightAction.onPress}
            hitSlop={12}
            style={{ marginLeft: theme.spacing.sm, padding: theme.spacing.xs }}
            accessibilityRole="button"
            accessibilityLabel={rightAction.accessibilityLabel}
          >
            <Ionicons name={rightAction.icon} size={22} color={theme.palette.fg.primary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
