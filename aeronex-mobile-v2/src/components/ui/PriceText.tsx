/**
 * PriceText — tabular monospace price rendering.
 *
 * - Uses JetBrainsMono for digit alignment (column lines up).
 * - Optional bid/ask side color (BUY = green, SELL = red).
 * - Optional "flash" animation when value changes (up = green, down = red).
 */
import * as React from "react";
import { Text, View, StyleProp, TextStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Variant = "neutral" | "buy" | "sell" | "auto";

type Props = {
  value: number | null | undefined;
  digits?: number;
  variant?: Variant;
  size?: "xs" | "sm" | "base" | "md" | "lg" | "xl" | "2xl";
  prev?: number | null;  // for flash-up/down direction
  bold?: boolean;
  style?: StyleProp<TextStyle>;
};

export function PriceText({
  value,
  digits = 5,
  variant = "neutral",
  size = "base",
  prev,
  bold = false,
  style,
}: Props) {
  const theme = useTheme();
  const [flashColor, setFlashColor] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof value !== "number" || typeof prev !== "number" || value === prev) return;
    setFlashColor(value > prev ? theme.palette.buy[500] : theme.palette.sell[500]);
    const t = setTimeout(() => setFlashColor(null), 220);
    return () => clearTimeout(t);
  }, [value, prev, theme]);

  if (value == null || Number.isNaN(value)) {
    return (
      <Text
        style={[
          {
            fontFamily: theme.typography.family.mono,
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size[size],
          },
          style,
        ]}
      >
        —
      </Text>
    );
  }

  const baseColor =
    variant === "buy"
      ? theme.palette.buy[500]
      : variant === "sell"
        ? theme.palette.sell[500]
        : theme.palette.fg.primary;
  const color = flashColor ?? baseColor;

  return (
    <View>
      <Text
        style={[
          {
            fontFamily: bold ? theme.typography.family.monoBold : theme.typography.family.mono,
            color,
            fontSize: theme.typography.size[size],
            fontVariant: ["tabular-nums"],
          },
          style,
        ]}
      >
        {value.toFixed(digits)}
      </Text>
    </View>
  );
}
