/**
 * Notices screen — Phase 5C (audit P1).
 *
 * Mirrors web /accounts/notices. Lists broker / platform notices for the
 * authenticated user's tenant. Severities map to tone:
 *   INFO   → info   (blue)
 *   WARN   → warn   (amber)
 *   CRIT   → bad    (red)
 *
 * Reachable from: Profile tab → Account section → Notices row.
 */
import * as React from "react";
import { View, Text, FlatList, RefreshControl } from "react-native";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { fmtTimestamp } from "@/lib/format";
import { useNotices, type NoticeRow } from "@/hooks/use-notices";

export default function NoticesScreen() {
  const theme = useTheme();
  const noticesQ = useNotices();
  const data = noticesQ.data ?? [];

  return (
    <SafeScreen>
      <ScreenHeader
        title="Notices"
        subtitle={`${data.length} notice${data.length === 1 ? "" : "s"}`}
        showBack
      />
      <FlatList
        data={data}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xl,
          gap: theme.spacing.sm,
        }}
        refreshControl={
          <RefreshControl
            refreshing={noticesQ.isFetching && !noticesQ.isLoading}
            onRefresh={() => void noticesQ.refetch()}
            tintColor={theme.palette.fg.dim}
          />
        }
        ListEmptyComponent={
          noticesQ.isLoading ? null : (
            <EmptyState
              icon="notifications-outline"
              title="No notices"
              description="Broker announcements, margin warnings, and platform updates will appear here."
            />
          )
        }
        renderItem={({ item }) => <NoticeCard notice={item} />}
      />
    </SafeScreen>
  );
}

function NoticeCard({ notice }: { notice: NoticeRow }) {
  const theme = useTheme();
  const tone =
    notice.severity === "CRIT" ? "bad" : notice.severity === "WARN" ? "warn" : "info";
  return (
    <Card padded>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Pill label={notice.severity} tone={tone} />
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
          }}
        >
          {fmtTimestamp(notice.publishedAt)}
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
        {notice.title}
      </Text>
      <Text
        style={{
          color: theme.palette.fg.secondary,
          fontSize: theme.typography.size.sm,
          marginTop: 4,
          lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
        }}
      >
        {notice.body}
      </Text>
    </Card>
  );
}
