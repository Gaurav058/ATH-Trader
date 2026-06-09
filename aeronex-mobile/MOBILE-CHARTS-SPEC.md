# Mobile Charts Integration Spec

**Why this matters:** Charts are the single most-used screen in a trading app. Users spend 60-80% of session time looking at them. Sub-par charts kill retention. MT5 sets the bar; TradingView sets the gold standard.

## Decision: TradingView Charting Library Pro (in WebView)

For v1.0 ship: use the **MVP fallback** (`lightweight-charts` free library, already implemented in this scaffold). For the Pro upgrade in Phase 5 of the roadmap:

### Step 1 — Procurement (start week 1, takes 4-8 weeks)

1. Apply at https://www.tradingview.com/charting-library/
2. Fill out the application form. They review fit + revenue plans.
3. Sign a Custom License Agreement. Pricing tier depends on:
   - Number of users (free ≤ 5k MAU; commercial above)
   - Use case (retail broker = standard; institutional = bespoke)
   - Whether you bundle vs distribute
4. Expected cost: ~$1,500–6,000/year for a small broker.
5. Receive `charting_library_*.zip` containing JS + assets + license key.
6. Read their UDF (Universal Data Feed) spec.

### Step 2 — Bundle the library

```
aeronex-mobile/
├── assets/
│   └── charting/
│       ├── charting_library/      # unzipped library
│       │   ├── charting_library.standalone.js
│       │   ├── datafeed-api.d.ts
│       │   └── ...
│       └── chart.html             # our wrapper HTML
```

The wrapper HTML loads `charting_library.standalone.js` from `file://` (works with WebView), then initializes a `Datafeeds.UDFCompatibleDatafeed` pointing at our backend UDF endpoints.

### Step 3 — Add UDF endpoints to aeronex-api

TradingView's UDF spec requires these endpoints (we partly have them):

| TradingView UDF endpoint | We currently have | Status |
|---|---|---|
| `GET /config` | static config | NEW — return `{supports_search: true, supports_marks: false, supported_resolutions: ["1","5","15","60","240","D"]}` |
| `GET /search?query=` | `/api/symbols/lookup?q=` | rename or add alias |
| `GET /symbols?symbol=` | `/api/symbols/[symbol]` | NEW |
| `GET /history?symbol=&from=&to=&resolution=` | `/api/ohlc?symbol=&tf=&from=&to=` | adapt — they want `t`, `o`, `h`, `l`, `c`, `v` arrays not objects |
| WebSocket / SSE for real-time | `/api/quotes/stream` | reuse |

All UDF endpoints live under `/api/charts/udf/*` to keep them separate from internal APIs. Total backend work: ~6 hours.

### Step 4 — WebView bridge

The chart needs to react to native events (symbol change, timeframe change, theme toggle) and emit events back (user-clicked-on-chart, position-marker-touched).

```typescript
// Native -> WebView
webviewRef.current?.injectJavaScript(`
  window.tvChart && window.tvChart.activeChart().setSymbol("${symbol}", () => {});
  true;
`);

// WebView -> Native (in chart.html script):
window.ReactNativeWebView.postMessage(JSON.stringify({
  type: "symbol-changed",
  symbol: newSymbol,
}));
```

### Step 5 — Features unlocked by Pro library

- 100+ technical indicators (RSI, MACD, Bollinger Bands, Ichimoku, Stochastic, etc.)
- 50+ drawing tools (Fibonacci retracement, Pitchfork, Gann fan)
- Multiple chart layouts (1, 2, 4 panes)
- Chart templates save/load
- Compare symbols overlay
- Markers for own positions on the chart
- Crosshair sync across panes
- Volume profile
- Custom indicator API (Pine-like)

All of these are zero work for us — they ship with the library.

### Step 6 — Compliance considerations

TradingView's license requires:
- Their attribution must appear ("Charts by TradingView")
- Cannot remove TradingView watermark on free tier; Pro removes it
- Cannot redistribute the library outside the licensed app
- Per-app license; if you ship two separate apps, you need two licenses

## Why not native chart library?

Considered and rejected:

| Library | Why not |
|---|---|
| react-native-charts-wrapper | No real-time tick updates; geared for analytics dashboards. |
| victory-native | Beautiful but slow on 1000+ candles; designed for declarative React, not high-frequency updates. |
| react-native-skia + custom | Could match TradingView quality but would take 2-3 engineer-years to build to parity. Not the right use of resources for a broker. |
| Apex Charts RN | Decent free option; lacks drawing tools and indicators. Could be acceptable for a basic-tier broker but doesn't match the MT5 user expectation. |

The honest answer: every successful retail-trader mobile app of significance (Capital.com, KuCoin, Vantage, IG Markets, Plus500, BlackBull Markets, even Robinhood's pro charts) embeds TradingView. We follow the path that works.

## MVP (today's scaffold) — lightweight-charts

Currently in `app/(app)/chart/[symbol].tsx`. Capabilities:
- Candlestick rendering with bid/ask color theme matching app brand
- Pinch-zoom and pan
- Auto-fit to data
- Live updates via SSE quote stream pushing into chart
- Loads from CDN (replace with bundled file for prod — see TODOs in the file)

Limitations vs. Pro:
- No indicators (no RSI, MACD, etc.)
- No drawing tools
- No multi-symbol compare
- TradingView watermark NOT present (lightweight-charts is properly free)

Good enough for v1.0 ship. Upgrade in Phase 5.
