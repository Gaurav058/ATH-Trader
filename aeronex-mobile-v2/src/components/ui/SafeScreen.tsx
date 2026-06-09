/**
 * SafeScreen — base container for every screen.
 *
 * - Honors top + bottom safe area insets.
 * - Applies the dark ink background.
 * - Configurable scroll, refresh, and padding.
 */
import * as React from "react";
import {
  View,
  ScrollView,
  StatusBar,
  RefreshControl,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";

type Props = {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

export function SafeScreen({
  children,
  scroll = false,
  refreshing,
  onRefresh,
  padded = false,
  style,
  contentStyle,
}: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const containerStyle: ViewStyle = {
    flex: 1,
    backgroundColor: theme.palette.ink[900],
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
  };

  const innerStyle: ViewStyle = {
    flex: 1,
    paddingHorizontal: padded ? theme.spacing.lg : 0,
  };

  if (scroll) {
    return (
      <View style={[containerStyle, style]}>
        <StatusBar barStyle="light-content" />
        <ScrollView
          contentContainerStyle={[
            { padding: padded ? theme.spacing.lg : 0, paddingBottom: theme.spacing["2xl"] },
            contentStyle,
          ]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={onRefresh}
                tintColor={theme.palette.fg.secondary}
                colors={[theme.palette.brand[500]]}
              />
            ) : undefined
          }
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[containerStyle, style]}>
      <StatusBar barStyle="light-content" />
      <View style={[innerStyle, contentStyle]}>{children}</View>
    </View>
  );
}
