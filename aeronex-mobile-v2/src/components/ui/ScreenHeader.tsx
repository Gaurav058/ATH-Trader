/**
 * ScreenHeader — header bar with title, optional back, optional right action.
 *
 * Used by tab screens and modal screens.
 */
import * as React from "react";
import { View, Text, Pressable } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useTheme } from "@/theme/ThemeProvider";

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
};

export function ScreenHeader({ title, subtitle, showBack, onBack, rightAction, rightSlot }: Props) {
  const theme = useTheme();

  const handleBack = onBack ?? (() => router.back());

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
        backgroundColor: theme.palette.ink[900],
        minHeight: 52,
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
  );
}
