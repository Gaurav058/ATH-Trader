/**
 * Row — list row with leading icon/avatar, title, subtitle, right slot.
 *
 * Used for settings menus, account selectors, transaction lists.
 */
import * as React from "react";
import { View, Text, Pressable, ViewStyle, StyleProp } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/ThemeProvider";

type Props = {
  title: string;
  subtitle?: string;
  leadingIcon?: React.ComponentProps<typeof Ionicons>["name"];
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Row({
  title,
  subtitle,
  leadingIcon,
  leading,
  trailing,
  onPress,
  showChevron = false,
  destructive = false,
  disabled = false,
  style,
}: Props) {
  const theme = useTheme();
  const Wrapper: React.ComponentType<{ children: React.ReactNode }> = onPress
    ? (p) => (
        <Pressable
          onPress={onPress}
          disabled={disabled}
          android_ripple={{ color: theme.palette.ink[500] }}
          style={({ pressed }) => [
            {
              opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
            },
          ]}
        >
          {p.children}
        </Pressable>
      )
    : (p) => <View>{p.children}</View>;

  const titleColor = destructive ? theme.palette.status.bad : theme.palette.fg.primary;

  return (
    <Wrapper>
      <View
        style={[
          {
            flexDirection: "row",
            alignItems: "center",
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
            gap: theme.spacing.md,
            minHeight: theme.touch.comfortable,
          },
          style,
        ]}
      >
        {leading ? (
          leading
        ) : leadingIcon ? (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: theme.radius.lg,
              backgroundColor: theme.palette.ink[600],
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name={leadingIcon}
              size={18}
              color={destructive ? theme.palette.status.bad : theme.palette.fg.secondary}
            />
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: titleColor,
              fontSize: theme.typography.size.md,
              fontWeight: theme.typography.weight.medium,
            }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                marginTop: 2,
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {trailing}
        {showChevron && (
          <Ionicons name="chevron-forward" size={18} color={theme.palette.fg.dim} />
        )}
      </View>
    </Wrapper>
  );
}
