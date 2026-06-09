/**
 * Skeleton — shimmering placeholder shown while data is loading.
 *
 *   <Skeleton width="100%" height={20} />
 *   <Skeleton circle size={36} />
 */
import * as React from "react";
import { Animated, View, ViewStyle, DimensionValue } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Props = {
  width?: DimensionValue;
  height?: DimensionValue;
  circle?: boolean;
  size?: number;
  style?: ViewStyle;
};

export function Skeleton({ width = "100%", height = 16, circle = false, size, style }: Props) {
  const theme = useTheme();
  const opacity = React.useRef(new Animated.Value(0.5)).current;

  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 750, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const dim = circle && size ? { width: size, height: size } : { width, height };

  return (
    <Animated.View
      style={[
        {
          backgroundColor: theme.palette.ink[600],
          borderRadius: circle ? 9999 : theme.radius.md,
          opacity,
          ...dim,
        },
        style,
      ]}
    />
  );
}
