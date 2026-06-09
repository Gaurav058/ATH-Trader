/**
 * Logo — the AeroNex brand mark.
 *
 *   - "glyph": just the A+N pixel-grid icon, transparent background
 *   - "wordmark": full lockup with AERONEX TECHNOLOGIES text
 *   - "tile": glyph on a red rounded square (for login screen brand badge)
 */
import * as React from "react";
import { View, Image } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Variant = "glyph" | "wordmark" | "tile";

type Props = {
  variant?: Variant;
  size?: number;
};

export function Logo({ variant = "glyph", size = 56 }: Props) {
  const theme = useTheme();

  if (variant === "wordmark") {
    // Full lockup. Aspect ratio of the source SVG is roughly 900:560 = 1.6:1.
    return (
      <Image
        source={require("../../assets/aeronex-logo.png")}
        style={{ width: size, height: size / 1.6 }}
        resizeMode="contain"
        accessibilityLabel="AeroNex Technologies"
      />
    );
  }

  if (variant === "tile") {
    // Glyph centered on the red brand square (login screen pattern).
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: theme.radius["2xl"],
          backgroundColor: theme.palette.brand[500],
          alignItems: "center",
          justifyContent: "center",
          ...theme.shadows.md,
        }}
      >
        <Image
          source={require("../../assets/aeronex-icon-glyph.png")}
          style={{ width: size * 0.78, height: size * 0.6 }}
          resizeMode="contain"
          accessibilityLabel="AeroNex"
        />
      </View>
    );
  }

  // Default: just the glyph on transparent.
  return (
    <Image
      source={require("../../assets/aeronex-icon-glyph.png")}
      style={{ width: size, height: size * 0.78 }}
      resizeMode="contain"
      accessibilityLabel="AeroNex"
    />
  );
}
