/**
 * ErrorView — uniform error UI for failed useQuery / mutation calls.
 *
 *   <ErrorView error={error} onRetry={refetch} />
 *
 * Maps common API errors to friendly messages.
 */
import * as React from "react";
import { View, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/ThemeProvider";
import { Button } from "./Button";
import { ApiError } from "@/lib/api-client";

type Props = {
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
};

export function ErrorView({ error, onRetry, compact = false }: Props) {
  const theme = useTheme();
  const { title, body } = explain(error);

  if (compact) {
    return (
      <View
        style={{
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          backgroundColor: `${theme.palette.status.bad}1f`,
          borderRadius: theme.radius.lg,
          margin: theme.spacing.md,
        }}
      >
        <Ionicons name="warning-outline" size={18} color={theme.palette.status.bad} />
        <Text
          style={{
            color: theme.palette.status.bad,
            fontSize: theme.typography.size.sm,
            flex: 1,
          }}
        >
          {title}
        </Text>
        {onRetry && (
          <Button label="Retry" variant="ghost" size="sm" fullWidth={false} onPress={onRetry} />
        )}
      </View>
    );
  }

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
          backgroundColor: `${theme.palette.status.bad}1f`,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: theme.spacing.lg,
        }}
      >
        <Ionicons name="cloud-offline-outline" size={28} color={theme.palette.status.bad} />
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
      <Text
        style={{
          color: theme.palette.fg.secondary,
          fontSize: theme.typography.size.sm,
          textAlign: "center",
          maxWidth: 320,
          lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
          marginBottom: onRetry ? theme.spacing.xl : 0,
        }}
      >
        {body}
      </Text>
      {onRetry && (
        <Button label="Try again" onPress={onRetry} variant="primary" fullWidth={false} size="md" />
      )}
    </View>
  );
}

function explain(error: unknown): { title: string; body: string } {
  if (error instanceof ApiError) {
    if (error.status === 401) return { title: "Session expired", body: "Sign in again to continue." };
    if (error.status === 403) return { title: "Access denied", body: "You don't have permission to view this." };
    if (error.status === 404) return { title: "Not found", body: "We couldn't find what you're looking for." };
    if (error.status === 429) return { title: "Too many requests", body: "Slow down and try again in a moment." };
    if (error.status >= 500) return { title: "Server error", body: "Something broke on our end. Try again in a minute." };
    return { title: `API ${error.status}`, body: error.message };
  }
  if (error instanceof TypeError) {
    return {
      title: "Can't reach the server",
      body: "Check your internet connection and try again.",
    };
  }
  if (error instanceof Error) {
    return { title: "Something went wrong", body: error.message };
  }
  return { title: "Something went wrong", body: "An unexpected error occurred." };
}
