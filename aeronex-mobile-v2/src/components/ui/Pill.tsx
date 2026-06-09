/**
 * Pill — compact status indicator.
 *
 * Used for feed freshness ("LIVE"/"STALE"/"DOWN"), KYC tier badges,
 * account status, side indicators (BUY/SELL), etc.
 */
import * as React from "react";
import { View, Text } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Tone = "good" | "warn" | "bad" | "info" | "muted" | "buy" | "sell" | "brand";

type Props = {
  label: string;
  tone?: Tone;
  size?: "sm" | "md";
  dot?: boolean;
};

export function Pill({ label, tone = "muted", size = "sm", dot = false }: Props) {
  const theme = useTheme();
  const { bg, fg } = colorsForTone(tone, theme);

  const fontSize = size === "sm" ? theme.typography.size["2xs"] : theme.typography.size.xs;
  const padV = size === "sm" ? 3 : 5;
  const padH = size === "sm" ? 8 : 10;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: bg,
        paddingVertical: padV,
        paddingHorizontal: padH,
        borderRadius: theme.radius.full,
        alignSelf: "flex-start",
        gap: 6,
      }}
    >
      {dot && (
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: fg,
          }}
        />
      )}
      <Text
        style={{
          color: fg,
          fontSize,
          fontWeight: theme.typography.weight.semibold,
          letterSpacing: 0.6,
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function colorsForTone(t: Tone, theme: ReturnType<typeof useTheme>) {
  switch (t) {
    case "good":
      return { bg: hexAlpha(theme.palette.status.good, 0.16), fg: theme.palette.status.good };
    case "warn":
      return { bg: hexAlpha(theme.palette.status.warn, 0.16), fg: theme.palette.status.warn };
    case "bad":
      return { bg: hexAlpha(theme.palette.status.bad, 0.16), fg: theme.palette.status.bad };
    case "info":
      return { bg: hexAlpha(theme.palette.status.info, 0.16), fg: theme.palette.status.info };
    case "buy":
      return { bg: hexAlpha(theme.palette.buy[500], 0.16), fg: theme.palette.buy[400] };
    case "sell":
      return { bg: hexAlpha(theme.palette.sell[500], 0.16), fg: theme.palette.sell[400] };
    case "brand":
      return { bg: hexAlpha(theme.palette.brand[500], 0.16), fg: theme.palette.brand[400] };
    case "muted":
    default:
      return { bg: theme.palette.ink[600], fg: theme.palette.fg.secondary };
  }
}

function hexAlpha(hex: string, alpha: number) {
  // Convert "#rrggbb" to rgba string.
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
