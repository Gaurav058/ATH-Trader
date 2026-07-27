# AeroNex Mobile vs. Web Client Portal vs. MT5 — 3-Way Feature Audit

> Reviewers: AJ + GS + AJJU
> Compared: aeronex-mobile-v2 vs. aeronex-client-terminal vs. MetaTrader 5
> Date: 2026-06-10
> Stored as: ATH-Trader/MOBILE-VS-WEB-VS-MT5-AUDIT-2026-06-10.md

See companion implementation in PHASE-5A-VERIFICATION-2026-06-10.md (already shipped).

## Executive Summary

Mobile is ~60% of MT5; Web is ~80%. Both feel "early beta" because they lack:
1. **Light mode** (mobile) — toggle exists, does nothing. **P0 BLOCKER**.
2. **Operational transparency** (mobile) — no ping, no server status, no time.
3. **Chart depth** (both) — no drawing tools, limited indicators, no crosshair readout.
4. **Position management parity** — mobile has SL/TP edit (Phase 5A.3); web doesn't.

## Phase 5A Verification (already shipped)
- Transactions ledger at /(app)/transactions.tsx
- Position SL/TP edit modal on PositionCard
- Feed status badge on Positions + chart screens

## 3-Way Feature Matrix (priority key: P0 blocks pro feel / P1 next / P2 polish / P3 defer)

### Quotes / Market Watch
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Live bid/ask tickers (REST+SSE) | full | full | full | P0 |
| Symbol search | partial (mock list) | full | full | P1 |
| Advanced view (high/low/vol/spread) | missing | full | full | P2 |
| Drag-reorder watchlist | missing | missing | full | P2 |
| Multi-watchlist tabs | missing | missing | full | P3 |

### Charts
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Candlestick | WebView LWC | LWC | full | P0 |
| Timeframes | 6 (1m-1d) | 7 (adds W1) | 20+ | P0 |
| Line/Bar/Candle modes | candle-only | toggle | all 3 + HA | P1 |
| Crosshair OHLC readout | missing | missing | full | P1 |
| Drawing tools (trendline, fib, rect) | missing | 6 tools | 20+ | P1 |
| Indicators (MA/RSI/MACD/BB) | missing | SMA+EMA stub | 100+ | P1 |
| Zoom/Pan gestures | basic | full | smooth | P1 |
| Multi-TF overlay | missing | missing | full | P3 |

### Trading / Orders
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Market order (BUY/SELL) | full | full | one-tap | P0 |
| Pending limit/stop | missing | missing | full | P2 |
| SL/TP entry (at open) | full | full | full | P0 |
| **SL/TP modify (post-open)** | **full (Phase 5A.3)** | **missing** | full | **P0 for web** |
| One-tap quick trade | partial | partial | full | P1 |
| Deviation/slippage tolerance | missing | missing | full | P2 |
| Market depth (L2 ladders) | missing | missing | full | P3 (cost-blocked) |
| Floating P&L (real-time) | full | full | full | P0 |

### Account / Positions
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Open positions list | full | full | full | P0 |
| Close button | full | full | full | P0 |
| Closed trades / history | full | full | full | P0 |
| History date-range filter | chips only | none | full | P1 |
| Multi-account switcher | missing | missing | full | P2 |
| Demo/Real toggle | missing | missing | full | P2 |
| Equity/margin/balance | full | full | full | P0 |
| Server / connection status | missing | full | partial | P1 |
| Server time + timezone | missing | full | full | P1 |

### Auth & Session
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Email+password login | full | full | broker+PIN | P0 |
| 2FA / TOTP | full | full | mandatory | P0 |
| Biometric unlock | stub | n/a | full | P1 |
| Session timeout / logout | full | full | full | P0 |
| PIN unlock | missing | missing | full | P2 |

### News, Notices, Mailbox
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Broker news feed | full | partial (/accounts/notices) | full | P1 |
| Push notifications | none | none | full (APNs/FCM) | P2 |
| Support tickets/chat | missing | basic ticket | full live chat | P2 |

### Settings & Preferences
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| **Theme toggle (dark/light)** | **broken (no-op)** | missing in code | dark-default | **P0** |
| Language/locale | missing | missing | 30+ langs | P2 |
| Chart defaults | missing | missing | full | P2 |
| Notification prefs | UI mock | UI mock | granular | P1 |

### Observability / Debug
| Feature | Mobile | Web | MT5 | Priority |
|---|---|---|---|---|
| Feed freshness badge | full (Phase 5A.1) | full | implicit | P0 done |
| Debug/diagnostics screen | none | smoke-test endpoint | hidden menu | P2 |
| Ping/latency display | missing | full | always-visible | P1 |
| Connection state indicator | missing | full | full | P1 |
| API call logging | missing | DevTools only | server logs | P3 |

## Three-Voice Critique

### AJ — frontend/UX

Mobile chart is "good enough for testing" not "good enough for traders." MT5 muscle memory: trader opens chart, draws trendline in 2 taps, toggles indicators in a menu, pinches to zoom. Our mobile chart is a WebView with no drawing toolbar. We have a DrawingTool state on web (chart-panel.tsx line 25-39) but it's not connected to anything on mobile.

On light mode: I agree it's a blocker, but I prioritize it differently than AJJU. Light mode is table-stakes for App Store review. But what we *cannot* ship without is the chart toolbar. That's the difference between "trading app" and "quote reader." I'd ship light-mode-stub over a missing drawing toolbar.

Asymmetry I see: Mobile has SL/TP edit modal (Phase 5A.3), which is gorgeous. Web still doesn't. That's a P0 feature that shipped mobile first, which feels backward. Fund a parallel web implementation.

### GS — backend/data-flow

Mobile's backend integration is solid — all five market-data paths flow through unified resolveConfiguredMarketDataRuntime(). Good architecture. What worries me: every gap requires NEW endpoints? Let me itemize:

1. Pending orders: new /api/trades/pending route. Trivial.
2. Deviation tolerance: optional query param on /api/trades. 5 min.
3. Biometric unlock: no API needed; client-side SecureStore.
4. Multi-account switcher: /api/accounts exists; just filter + UI.
5. **Market depth: Twelve Data Grow tier $500/mo. Cost conversation, not a sprint.**
6. Indicators, drawing tools: all client-side. No backend.

Where I disagree with AJ: AJ says chart drawing is P1. I say P0 if we're using Lightweight Charts (free + native support). For TradingView Pro swap to Phase 5B roadmap discussion (TradingView Charting Library is $$$).

### AJJU — ops/QA/on-call

What keeps me up: traders will see "Market Open" + chart, assume real data, not realize we're on minute-aligned Twelve Data basic + 90s stale cache. Support emergency when they scalp 5-min bars and bleed on stale ticks.

Feed freshness badge (Phase 5A.1) is the single most important feature in this audit. State machine matches FP-TWELVE.runtimeConfig.staleAfterMs = 90s. Good. But mobile traders have NO STATUS BAR. No ping latency, no server time, no MARKET OPEN / DISCONNECTED. Web client gets all three in a 20px StatusBar at the bottom. Mobile gets a feed badge on the chart screen only — on Wallet or Profile they're flying blind.

My P0: add a minimalist status bar to mobile (StatusBar component, sticky 28-32px). Where I diverge from AJ: he prioritizes chart drawing. I prioritize operational transparency because I'll field the tickets.

## Consensus Punch-List (sorted by priority)

| Gap | Mobile | Web | Effort | Backend prereq | Consensus |
|---|---|---|---|---|---|
| Light mode (mobile) | broken | n/a in code | S | No | **P0** ship now |
| Mobile status bar (ping+API health+time) | missing | full | M | No (/api/health) | **P0** AJJU+GS agree |
| SL/TP edit on web | n/a | missing | M | Yes (endpoint exists) | **P0** AJ priority |
| Chart drawing tools (web finish) | n/a | partial | M | No (LWC native) | **P0** GS priority |
| Chart drawing tools (mobile) | missing | n/a | M | No | **P1** |
| Indicators library (MA/RSI/MACD/BB) | missing | stub | L | No (tulind/LWC plugin) | **P1** all agree |
| Crosshair OHLC readout | missing | missing | M | No (LWC feature) | **P1** all agree |
| Ping latency display (mobile) | missing | full | S | No | **P1** AJJU+GS |
| Multi-account switcher | missing | missing | S | No (endpoint ready) | **P1** GS+AJJU |
| Pending limit/stop orders | missing | missing | M | Yes (new schema) | **P2** |
| Deviation tolerance | missing | missing | S | Yes (param) | **P2** |
| Biometric unlock completion | stub | n/a | S | No (SecureStore) | **P1** AJ+AJJU |
| Broker news web page | n/a | missing | S | No | **P1** AJ |
| Multi-TF overlay | missing | missing | L | No (LWC series) | **P3** all agree |
| Market depth view | missing | missing | L | Yes ($500/mo) | **P3** cost-blocked |
| Language/locale | missing | missing | L | No (i18n lib) | **P3** |
