/**
 * Chart screen — full-screen candlestick chart with timeframe selector.
 *
 * v1: TradingView Lightweight Charts inside a WebView (free, MIT, no
 *     license cost). Replaces with the TradingView Pro Charting Library
 *     in Phase 5 of MOBILE-ROADMAP.md.
 *
 * Layout:
 *   ScreenHeader with symbol + bid/ask
 *   Timeframe chips (1m, 5m, 15m, 1h, 4h, 1d)
 *   <WebView /> with lightweight-charts CDN init
 *   Sticky BUY / SELL footer
 */
import * as React from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { WebView } from "react-native-webview";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { PriceText } from "@/components/ui/PriceText";
import { FeedStatusBadge } from "@/components/FeedStatusBadge";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_WATCHLIST } from "@/lib/mock-data";
import { useOhlc, useQuote } from "@/hooks/use-quotes";

const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
type TF = (typeof TIMEFRAMES)[number];

export default function ChartScreen() {
  const theme = useTheme();
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const sym = String(symbol);
  const [tf, setTf] = React.useState<TF>("1h");
  const [loading, setLoading] = React.useState(true);

  const row = MOCK_WATCHLIST.find((r) => r.symbol.symbol === sym);
  const liveQuoteQ = useQuote(sym);
  const ohlcQ = useOhlc(sym, tf);

  const bid = liveQuoteQ.data?.bid ?? row?.quote.bid ?? 0;
  const ask = liveQuoteQ.data?.ask ?? row?.quote.ask ?? 0;
  const digits = row?.symbol.digits ?? 5;
  const description = row?.symbol.description ?? "";

  const html = React.useMemo(
    () => buildChartHtml({ symbol: sym, theme: theme.palette, tf, candles: ohlcQ.data ?? null }),
    [sym, theme, tf, ohlcQ.data],
  );

  return (
    <SafeScreen>
      <ScreenHeader
        title={sym}
        subtitle={description}
        showBack
        rightAction={{
          icon: "star-outline",
          onPress: () => {},
          accessibilityLabel: "Add to watchlist",
        }}
      />

      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.sm,
          gap: theme.spacing.xl,
        }}
      >
        <View>
          <Text style={statLabel(theme)}>Bid</Text>
          <PriceText value={bid} digits={digits} variant="sell" size="md" bold />
        </View>
        <View>
          <Text style={statLabel(theme)}>Ask</Text>
          <PriceText value={ask} digits={digits} variant="buy" size="md" bold />
        </View>
        <View>
          <Text style={statLabel(theme)}>Spread</Text>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontFamily: theme.typography.family.mono,
              fontSize: theme.typography.size.md,
              fontVariant: ["tabular-nums"],
            }}
          >
            {((ask - bid) * Math.pow(10, digits)).toFixed(1)}
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        {/* AJJU priority: surface the feed source on every chart so a trader
            doesn't analyse synth candles thinking they're real Twelve Data
            ticks. Probe is this symbol — provenance is per-symbol. */}
        <View style={{ alignSelf: "center" }}>
          <FeedStatusBadge symbol={sym} />
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
        }}
      >
        {TIMEFRAMES.map((t) => (
          <Pressable
            key={t}
            onPress={() => setTf(t)}
            style={{
              paddingVertical: 6,
              paddingHorizontal: 10,
              borderRadius: theme.radius.md,
              backgroundColor:
                tf === t ? theme.palette.ink[600] : "transparent",
              borderWidth: 1,
              borderColor: tf === t ? theme.palette.line.strong : theme.palette.line.soft,
            }}
          >
            <Text
              style={{
                color: tf === t ? theme.palette.fg.primary : theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                fontWeight: theme.typography.weight.semibold,
                fontFamily: theme.typography.family.mono,
              }}
            >
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={{ flex: 1, backgroundColor: theme.palette.ink[800] }}>
        <WebView
          originWhitelist={["*"]}
          source={{ html }}
          style={{ flex: 1, backgroundColor: theme.palette.ink[800] }}
          onLoadEnd={() => setLoading(false)}
          javaScriptEnabled
          domStorageEnabled
        />
        {loading && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.palette.ink[800],
            }}
          >
            <ActivityIndicator color={theme.palette.brand[500]} />
            <Text
              style={{
                color: theme.palette.fg.dim,
                fontSize: theme.typography.size.sm,
                marginTop: theme.spacing.sm,
              }}
            >
              Loading chart…
            </Text>
          </View>
        )}
      </View>

      <View
        style={{
          flexDirection: "row",
          padding: theme.spacing.md,
          gap: theme.spacing.md,
          backgroundColor: theme.palette.ink[900],
          borderTopWidth: 1,
          borderTopColor: theme.palette.line.soft,
        }}
      >
        <View style={{ flex: 1 }}>
          <Button
            label={`Sell ${bid.toFixed(digits)}`}
            variant="sell"
            size="lg"
            icon={<Ionicons name="arrow-down" size={16} color="#ffffff" />}
            onPress={() =>
              router.push({
                pathname: "/(app)/ticket/[symbol]",
                params: { symbol: sym, side: "SELL" },
              })
            }
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={`Buy ${ask.toFixed(digits)}`}
            variant="buy"
            size="lg"
            icon={<Ionicons name="arrow-up" size={16} color="#ffffff" />}
            onPress={() =>
              router.push({
                pathname: "/(app)/ticket/[symbol]",
                params: { symbol: sym, side: "BUY" },
              })
            }
          />
        </View>
      </View>
    </SafeScreen>
  );
}

function statLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
    marginBottom: 2,
  };
}

function buildChartHtml({
  symbol,
  theme,
  tf,
  candles,
}: {
  symbol: string;
  theme: ReturnType<typeof useTheme>["palette"];
  tf: TF;
  candles: import("@/lib/api-types").Candle[] | null;
}): string {
  // Use real candles when available; otherwise fall back to a synthetic walk
  // so the chart isn't blank while OHLC loads or if it errors.
  const dataLiteral =
    candles && candles.length > 0
      ? JSON.stringify(
          candles.map((c) => ({
            time: typeof c.ts === "number" && c.ts > 1e10 ? Math.floor(c.ts / 1000) : c.ts,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
          })),
        )
      : "null";
  return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; background: ${theme.ink[800]}; }
  #chart { position: absolute; top: 0; left: 0; right: 0; bottom: 0; }
  .label {
    position: absolute; top: 8px; left: 12px;
    color: ${theme.fg.dim}; font-family: -apple-system, Roboto, sans-serif;
    font-size: 11px; letter-spacing: 0.5px; text-transform: uppercase; z-index: 10;
  }
</style>
</head>
<body>
<div class="label">${symbol} • ${tf}</div>
<div id="chart"></div>
<script src="https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js"></script>
<script>
  const chart = LightweightCharts.createChart(document.getElementById('chart'), {
    layout: { background: { color: '${theme.ink[800]}' }, textColor: '${theme.fg.secondary}' },
    grid: { vertLines: { color: '${theme.line.soft}' }, horzLines: { color: '${theme.line.soft}' } },
    timeScale: { borderColor: '${theme.line.soft}', timeVisible: true, secondsVisible: false },
    rightPriceScale: { borderColor: '${theme.line.soft}' },
    crosshair: { mode: 1 },
    autoSize: true,
  });
  const series = chart.addCandlestickSeries({
    upColor: '${theme.buy[500]}',
    downColor: '${theme.sell[500]}',
    borderUpColor: '${theme.buy[500]}',
    borderDownColor: '${theme.sell[500]}',
    wickUpColor: '${theme.buy[500]}',
    wickDownColor: '${theme.sell[500]}',
  });
  // Server-supplied candles via /api/ohlc, with a per-symbol fallback so
  // the chart never blanks during the brief loading window.
  //
  // PREVIOUS BUG (fixed 2026-06-10):
  // The fallback used base = 1.0875 (EURUSD) regardless of which symbol
  // was on screen, so XAUUSD/BTCUSD/USDJPY etc. visibly rendered with a
  // wrong price axis ("1.09"). The mapping below mirrors the server-side
  // ANCHORS table in aeronex-api/src/lib/market-data/synthesize.ts — keep
  // them in lockstep when adding new symbols.
  const ANCHORS = {
    EURUSD: { mid: 1.0875, digits: 5, vol: 0.0008 },
    GBPUSD: { mid: 1.2745, digits: 5, vol: 0.0010 },
    USDJPY: { mid: 157.28, digits: 3, vol: 0.05 },
    AUDUSD: { mid: 0.6612, digits: 5, vol: 0.0008 },
    USDCAD: { mid: 1.3645, digits: 5, vol: 0.0008 },
    USDCHF: { mid: 0.8895, digits: 5, vol: 0.0008 },
    EURGBP: { mid: 0.8534, digits: 5, vol: 0.0006 },
    XAUUSD: { mid: 2384.0, digits: 2, vol: 5.0 },
    XAGUSD: { mid: 29.5,   digits: 3, vol: 0.2 },
    BTCUSD: { mid: 67240,  digits: 2, vol: 350 },
    ETHUSD: { mid: 3525,   digits: 2, vol: 28 },
    XRPUSD: { mid: 0.52,   digits: 5, vol: 0.012 },
    LTCUSD: { mid: 78.5,   digits: 2, vol: 1.5 },
    US30:   { mid: 39142,  digits: 1, vol: 60 },
    NAS100: { mid: 18124,  digits: 1, vol: 70 },
    SPX500: { mid: 5276,   digits: 1, vol: 16 },
    USOIL:  { mid: 80.45,  digits: 2, vol: 0.7 },
    WTI:    { mid: 80.45,  digits: 2, vol: 0.7 },
    BRENT:  { mid: 84.2,   digits: 2, vol: 0.7 },
    UKOIL:  { mid: 84.2,   digits: 2, vol: 0.7 },
  };
  const SYMBOL = '${symbol}';
  const anchor = ANCHORS[SYMBOL] || { mid: 1.0, digits: 5, vol: 0.001 };

  const real = ${dataLiteral};
  let data = (Array.isArray(real) && real.length > 0) ? real : null;
  if (!data) {
    // Build 100 bars walking around the per-symbol anchor. Used ONLY
    // while the first /api/ohlc response is in flight — replaced as
    // soon as real (or backend-synth) data arrives.
    data = [];
    var t = Math.floor(Date.now()/1000) - 60*100;
    var p = anchor.mid;
    for (var i = 0; i < 100; i++) {
      var o = p;
      var c = p + (Math.random() - 0.5) * anchor.vol;
      var h = Math.max(o, c) + Math.random() * anchor.vol * 0.6;
      var l = Math.min(o, c) - Math.random() * anchor.vol * 0.6;
      data.push({ time: t, open: o, high: h, low: l, close: c });
      p = c; t += 60;
    }
  }
  // Defensive: sort + dedupe by time, lightweight-charts errors on
  // unsorted / duplicate timestamps.
  data.sort(function(a,b){ return a.time - b.time; });
  var seen = new Set();
  data = data.filter(function(c){ if(seen.has(c.time)) return false; seen.add(c.time); return true; });
  if (data.length > 0) {
    series.setData(data);
    chart.timeScale().fitContent();
  }
</script>
</body>
</html>`;
}
