/**
 * Chart screen — TradingView Charting Library in WebView.
 *
 * Why WebView:
 *   - TradingView Charting Library is JavaScript. Embedding via WebView
 *     gets us pinch-zoom, drag-pan, drawing tools, multiple timeframes, and
 *     50+ indicators with zero porting work.
 *   - Native chart libraries can't match the trader-grade UX retail users
 *     expect (see Capital.com, KuCoin, MT5 mobile — all use the same pattern).
 *
 * Integration approach:
 *   1. Bundle the TradingView library .js + license in /assets/charting/
 *      (license-restricted; see MOBILE-CHARTS-SPEC.md for procurement steps)
 *   2. Host a local index.html that initializes the chart with our UDF
 *      datafeed adapter (talks to /api/ohlc + /api/quotes/stream)
 *   3. Use postMessage to bridge events:
 *        - JS -> Native: "symbol-changed", "timeframe-changed", "user-tapped-buy"
 *        - Native -> JS: "subscribe-quote", "set-symbol", "apply-theme"
 *
 * MVP fallback (for v0.1 before license is procured):
 *   Use TradingView's free `lightweight-charts` library (not the Pro one).
 *   Built-in candle rendering, no indicators, but ships free with no license.
 *
 * This file is the MVP fallback. Replace with TradingViewChartPro.tsx when
 * the Pro license is in place.
 */
import * as React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { WebView } from "react-native-webview";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import { quoteStream } from "@/lib/quotes";
import { apiGet } from "@/lib/api-client";

const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

export default function ChartScreen() {
  const theme = useTheme();
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const [tf, setTf] = React.useState<Timeframe>("1h");
  const webviewRef = React.useRef<WebView | null>(null);
  const [ready, setReady] = React.useState(false);

  // Subscribe to live quotes for this symbol.
  React.useEffect(() => {
    if (!symbol) return;
    return quoteStream.subscribe(symbol);
  }, [symbol]);

  // Forward live quote ticks to the WebView.
  React.useEffect(() => {
    if (!ready) return;
    const unsub = quoteStream.addListener((q) => {
      if (q.symbol !== symbol) return;
      webviewRef.current?.injectJavaScript(`
        window.aeronex && window.aeronex.pushQuote(${JSON.stringify(q)});
        true;
      `);
    });
    return unsub;
  }, [ready, symbol]);

  // Fetch initial candles when symbol or timeframe changes.
  React.useEffect(() => {
    if (!ready || !symbol) return;
    (async () => {
      try {
        const candles = await apiGet<unknown[]>(`/api/ohlc?symbol=${symbol}&tf=${tf}&limit=500`);
        webviewRef.current?.injectJavaScript(`
          window.aeronex && window.aeronex.loadCandles(${JSON.stringify(candles)});
          true;
        `);
      } catch (e) {
        console.warn("[chart] candle fetch failed", e);
      }
    })();
  }, [ready, symbol, tf]);

  const html = chartHtml(theme.palette.brand[500], theme.palette.ink[900], theme.palette.buy[500], theme.palette.sell[500]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      {/* Top bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: 50,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: theme.palette.line.soft,
        }}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={theme.palette.fg.primary} />
        </TouchableOpacity>
        <Text style={{ flex: 1, color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold, marginLeft: theme.spacing.md }}>
          {symbol}
        </Text>
        <TouchableOpacity onPress={() => router.push(`/ticket/${symbol}`)}>
          <Text style={{ color: theme.palette.brand[400], fontSize: theme.typography.size.sm, fontWeight: theme.typography.weight.semibold }}>
            Trade
          </Text>
        </TouchableOpacity>
      </View>

      {/* Timeframe selector */}
      <View style={{ flexDirection: "row", padding: theme.spacing.sm }}>
        {TIMEFRAMES.map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setTf(t)}
            style={{
              flex: 1,
              padding: theme.spacing.sm,
              alignItems: "center",
              borderRadius: theme.radius.md,
              backgroundColor: t === tf ? theme.palette.brand[500] : "transparent",
            }}
          >
            <Text
              style={{
                color: t === tf ? theme.palette.fg.inverse : theme.palette.fg.secondary,
                fontFamily: theme.typography.family.mono,
                fontSize: theme.typography.size.xs,
              }}
            >
              {t}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flex: 1, position: "relative" }}>
        <WebView
          ref={webviewRef}
          source={{ html }}
          onMessage={(ev) => {
            try {
              const m = JSON.parse(ev.nativeEvent.data) as { type: string };
              if (m.type === "ready") setReady(true);
            } catch { /* ignore */ }
          }}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}
          renderLoading={() => (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
              <ActivityIndicator color={theme.palette.brand[500]} />
            </View>
          )}
          startInLoadingState
        />
      </View>
    </View>
  );
}

/**
 * Inline HTML that hosts lightweight-charts (free TradingView library).
 * Loaded from CDN for MVP; replace with bundled assets for production
 * (no offline dependency on CDN reachability).
 */
function chartHtml(brand: string, bg: string, buy: string, sell: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<style>
  html, body, #chart { margin:0; padding:0; height:100%; width:100%; background:${bg}; }
</style>
<script src="https://unpkg.com/lightweight-charts@4.1.0/dist/lightweight-charts.standalone.production.js"></script>
</head>
<body>
<div id="chart"></div>
<script>
  const chart = LightweightCharts.createChart(document.getElementById('chart'), {
    layout: { background: { color: "${bg}" }, textColor: "#9aa3b2" },
    grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
    crosshair: { mode: 1 },
    timeScale: { borderColor: "rgba(255,255,255,0.06)", timeVisible: true },
    rightPriceScale: { borderColor: "rgba(255,255,255,0.06)" },
  });
  const series = chart.addCandlestickSeries({
    upColor: "${buy}", downColor: "${sell}",
    borderUpColor: "${buy}", borderDownColor: "${sell}",
    wickUpColor: "${buy}", wickDownColor: "${sell}",
  });

  window.aeronex = {
    loadCandles(rows) {
      const data = (rows || []).map(r => ({
        time: Math.floor(r.ts / 1000),
        open: r.open, high: r.high, low: r.low, close: r.close,
      }));
      series.setData(data);
    },
    pushQuote(q) {
      const last = q.last || ((q.bid + q.ask) / 2);
      // Update the last bar's close in real-time
      const now = Math.floor(Date.now() / 1000);
      series.update({ time: now, open: last, high: last, low: last, close: last });
    }
  };
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: "ready" }));
</script>
</body></html>`;
}
