/**
 * News feed — broker announcements + system notices.
 * Reads from existing /api/notices endpoint.
 */
import * as React from "react";
import { View, Text, FlatList } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorView } from "@/components/ui/ErrorView";
import { Skeleton } from "@/components/ui/Skeleton";
import { useTheme } from "@/theme/ThemeProvider";
import { apiGet } from "@/lib/api-client";
import { fmtTimestamp } from "@/lib/format";
import type { Notice } from "@/lib/api-types";

export default function NewsScreen() {
  const theme = useTheme();
  const q = useQuery({
    queryKey: ["notices"],
    queryFn: () => apiGet<Notice[]>("/api/notices"),
    staleTime: 60_000,
  });

  return (
    <SafeScreen>
      <ScreenHeader title="News & announcements" showBack />
      <FlatList
        data={q.data ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
        ListEmptyComponent={
          q.isLoading ? (
            <View style={{ gap: theme.spacing.md }}>
              <Skeleton height={80} />
              <Skeleton height={80} />
              <Skeleton height={80} />
            </View>
          ) : q.isError ? (
            <ErrorView error={q.error} onRetry={() => q.refetch()} />
          ) : (
            <EmptyState icon="newspaper-outline" title="No news yet" description="Broker announcements and system notices will appear here." />
          )
        }
        renderItem={({ item }) => (
          <Card padded>
            <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
              <Pill
                label={item.severity}
                tone={item.severity === "CRIT" ? "bad" : item.severity === "WARN" ? "warn" : "info"}
              />
              <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, marginLeft: "auto" }}>
                {fmtTimestamp(item.createdAt)}
              </Text>
            </View>
            <Text
              style={{
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.md,
                fontWeight: theme.typography.weight.semibold,
                marginTop: theme.spacing.sm,
              }}
            >
              {item.title}
            </Text>
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                marginTop: theme.spacing.xs,
                lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
              }}
            >
              {item.body}
            </Text>
          </Card>
        )}
      />
    </SafeScreen>
  );
}
