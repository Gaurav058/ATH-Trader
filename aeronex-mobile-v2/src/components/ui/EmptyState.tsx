/**
 * EmptyState — used when a list/section has no content.
 *
 * Icon + title + description + optional CTA button.
 */
import * as React from "react";
import { View, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/ThemeProvider";
import { Button } from "./Button";

type Props = {
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  description?: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
};

export function EmptyState({ icon = "document-outline", title, description, ctaLabel, onCtaPress }: Props) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: theme.spacing["3xl"],
        paddingHorizontal: theme.spacing.xl,
      }}
    >
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: theme.palette.ink[700],
          alignItems: "center",
          justifyContent: "center",
          marginBottom: theme.spacing.lg,
        }}
      >
        <Ionicons name={icon} size={28} color={theme.palette.fg.secondary} />
      </View>
      <Text
        style={{
          color: theme.palette.fg.primary,
          fontSize: theme.typography.size.lg,
          fontWeight: theme.typography.weight.semibold,
          textAlign: "center",
          marginBottom: theme.spacing.sm,
        }}
      >
        {title}
      </Text>
      {description && (
        <Text
          style={{
            color: theme.palette.fg.secondary,
            fontSize: theme.typography.size.sm,
            textAlign: "center",
            lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
            marginBottom: ctaLabel ? theme.spacing.xl : 0,
            maxWidth: 280,
          }}
        >
          {description}
        </Text>
      )}
      {ctaLabel && onCtaPress && (
        <Button label={ctaLabel} onPress={onCtaPress} variant="primary" fullWidth={false} size="md" />
      )}
    </View>
  );
}
