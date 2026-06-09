/**
 * Card — elevated surface for grouping related content.
 *
 * Variants:
 *   - default: ink[800] with soft 1px border
 *   - elevated: ink[700] with shadow (modals, sheets)
 *   - flat: transparent + 1px border (used for inline groupings)
 */
import * as React from "react";
import { View, ViewStyle, StyleProp } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Variant = "default" | "elevated" | "flat";

type Props = {
  children: React.ReactNode;
  variant?: Variant;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, variant = "default", padded = true, style }: Props) {
  const theme = useTheme();

  const baseStyle: ViewStyle = {
    borderRadius: theme.radius.xl,
    padding: padded ? theme.spacing.lg : 0,
  };

  const variantStyle: ViewStyle =
    variant === "default"
      ? {
          backgroundColor: theme.palette.ink[800],
          borderWidth: 1,
          borderColor: theme.palette.line.soft,
        }
      : variant === "elevated"
        ? {
            backgroundColor: theme.palette.ink[700],
            ...theme.shadows.md,
          }
        : {
            backgroundColor: "transparent",
            borderWidth: 1,
            borderColor: theme.palette.line.soft,
          };

  return <View style={[baseStyle, variantStyle, style]}>{children}</View>;
}
