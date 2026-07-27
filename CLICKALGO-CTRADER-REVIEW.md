# ClickAlgo/ctrader — Engineering Review

> Source: https://github.com/ClickAlgo/ctrader
> Reviewer: developer + research-engineer hat
> Generated: 2026-06-10 for AeroNex Trader / ATH-Trader project

## 1. Executive Summary

ClickAlgo/ctrader is a collection of **reference implementations and educational examples** for the cTrader automated trading platform, encompassing trading robots (cBots), technical indicators, and platform plugins written in **C#**. The repository is explicitly educational — not production middleware — and serves as a learning resource and starter-kit library for traders and developers building algorithmic trading strategies. Licensed under MIT.

- **Stack:** 100% C# targeting the cTrader plugin runtime
- **Audience:** Retail traders / quants learning cTrader's API
- **Maintenance:** Lightly maintained reference (~29 commits, no CI)
- **Deliverable shape:** Sample cBots, indicators, plugin scaffolds — not a deployable service
- **License:** MIT — safe to fork and adapt for your own broker stack

## 2. Repository Anatomy

Straightforward, domain-driven structure:

- **`/robots`** — cBot implementations (automated trading strategies)
- **`/indicators`** — Custom technical indicator implementations
- **`/plugins`** — cTrader platform plugins (extensions/middleware)
- **`LICENSE`** — MIT
- **`README.md`** — Project description and resource links

Language composition: **100% C#** (per GitHub linguist analysis).

Across 29 commits, the repo appears stable and lightly maintained — a reference baseline rather than an actively developed product. No CI/CD pipelines (no `.github/workflows`), no test directories, no root-level package manifests — each subdirectory carries its own project structure.

## 3. UI Layer

**No dedicated UI layer in this repository.** This is not a web or desktop application. All UI interaction happens through the cTrader platform's native desktop, web, and mobile interfaces. The code is backend-only (algorithmic trading logic). Visual customization (chart overlays, indicator panels, order-entry forms) would be handled by the cTrader host runtime, not by code in this repo.

## 4. Backend / Runtime

**Execution model: Embedded plugins running inside cTrader.**

- **cBots** — C# classes inheriting from `Robot` (cTrader's base class), compiled to `.dll`, loaded and executed by the cTrader terminal during trading sessions
- **Indicators** — C# classes inheriting from `Indicator`, similarly compiled and embedded into charts/panels
- **Plugins** — Platform-level extensions that hook into cTrader's event lifecycle

There is no separate backend service or API gateway. Code runs in-process within the cTrader terminal (or cTrader Cloud if deployed server-side via cTrader's broker integration). All state (open orders, positions, balance) is mediated by the cTrader API available to each cBot/indicator instance.

**Deployment surface:** Compile `.cs` files using Visual Studio or the cTrader IDE, then upload the `.dll` to a cTrader profile or broker account. cTrader downloads, verifies, and executes the plugin. No server provisioning.

## 5. Middleware & Integrations

**The cTrader API is the middleware layer.**

Each cBot/indicator receives a cTrader context object that exposes:
- **Quote/market data feeds** — real-time bid/ask, OHLC bars, depth
- **Order execution** — place, modify, cancel market/pending orders; track fills
- **Position management** — query open positions, entry price, P&L
- **Account info** — balance, equity, margin available
- **Event callbacks** — on-bar, on-tick, on-trade-closed handlers

**No explicit authentication in the code.** Credentials are managed by cTrader's session/login layer; a running cBot is authenticated to the user's broker account by virtue of executing inside the authenticated terminal.

**Broker connector:** cTrader's API abstracts away specific broker implementations (Spotware, external brokers via FIX bridges). The code does not directly connect to a broker or exchange — it calls the standard cTrader API, which the host routes to the configured broker.

**Third-party integrations:** No webhook receivers, Slack bots, or external API calls in the repo. cTrader's plugin model supports HTTP clients, so integration points are a developer's responsibility.

## 6. Plugin Architecture

**cTrader's plugin contract is based on C# inheritance and attribute decoration.**

A cBot skeleton looks like:

```csharp
[Robot(TimeZone = TimeZoneInfo.Utc, AccessRights = AccessRights.FullAccess)]
public class MyCBot : Robot
{
    [Parameter("Lot Size", DefaultValue = 0.1)]
    public double LotSize { get; set; }

    protected override void OnStart() { /* initialization */ }
    protected override void OnBar()   { /* called on each new bar */ }
    protected override void OnTick()  { /* called on each tick */ }
    protected override void OnStop()  { /* cleanup */ }
}
```

**Lifecycle hooks:**
- `OnStart()` — runs once on deployment; parse config, allocate resources
- `OnBar()` — fires on each new candle (1m, 5m, 1h, etc.)
- `OnTick()` — fires on each bid/ask update (optional; CPU-intensive if not throttled)
- `OnStop()` — runs when cBot is stopped; close positions, cleanup
- Additional handlers: `OnPositionClosed`, `OnError`, custom timers

**Parameter binding:** `[Parameter]` attribute on C# properties auto-generates a configuration UI in cTrader, where users set values before running the cBot. No manual form binding needed.

**Access control:** `[Robot(AccessRights = AccessRights.FullAccess)]` declares whether the cBot needs to place orders (FullAccess) or just read data (ReadOnly). cTrader enforces these at runtime.

**Indicators follow a similar pattern:**
```csharp
[Indicator(IsOverlay = true)]
public class MyIndicator : Indicator
{
    [Output("Main", Color = Colors.Blue)]
    public IndicatorDataSeries Result { get; set; }

    protected override void Calculate(int index) { /* compute bar i */ }
}
```

**Attribute-driven plugin discovery:** cTrader's loader scans compiled DLLs for classes decorated with `[Robot]` or `[Indicator]` and instantiates them. No manual registration file or manifest needed. This design mirrors MQL4/MQL5 (MetaTrader) but with stricter typing and better IDE support.

## 7. Trading Logic

**Examples provided include:**
- **Entry/exit signals** — Moving average crossovers, RSI thresholds, pattern recognition
- **Position sizing** — Fixed lot sizing, risk-based sizing (e.g., 2% of account per trade)
- **Order types** — Market orders, pending limit/stop orders, trailing stops
- **Risk management** — Stop-loss and take-profit levels, max concurrent position caps, drawdown circuit breakers
- **State persistence** — Open position tracking, trade history querying

**No built-in backtesting engine in the repository code.** Backtesting happens in the cTrader platform's backtest feature (GUI or API):
1. Write strategy code (in this repo)
2. Compile to DLL
3. Upload to cTrader
4. Run backtest in cTrader's UI against historical data
5. Observe equity curve, Sharpe ratio, max drawdown, etc.

The cBot code is unchanged between backtesting and live trading — cTrader handles the context switching.

**Data structures:** Strategies query `Bars` (OHLC array), `Positions` (open trades), and `Account` (balance/margin) from the cTrader API. No explicit database queries; state is ephemeral to the cBot's runtime.

## 8. Build, Tests, CI

**Build system:** Each project uses Visual Studio project files (`.csproj`). Developer workflow:
1. Install Visual Studio 2019+ with C# (Community Edition works)
2. Open a `.csproj` in `/robots` or `/indicators`
3. Build → outputs `.dll` to `bin/Release`
4. Upload the DLL to cTrader (file browser or API)

**No test infrastructure.** No unit tests, integration tests, or test harnesses. Testing is manual: backtest in cTrader, paper-trade, then live on a micro-lot account.

**No CI/CD pipeline.** No GitHub Actions, no pre-commit hooks, no automated builds. Aligns with the educational/reference nature of the project.

**Target framework:** Likely .NET Framework 4.7.2+ or .NET Standard 2.0 (cTrader ships managed-DLL plugins).

## 9. Reverse-Engineering Notes (research-engineer hat)

**Design intent:**
- **Educational scaffold.** ClickAlgo is a fintech education company; this repo is a marketing asset ("see what's possible") more than production code.
- **Low barrier to entry.** By mirroring cTrader's API exactly, a beginner can copy a simple MA-crossover bot, tweak parameters, backtest, and go live with ~50 lines of code.
- **Ecosystem positioning.** cTrader is proprietary (Spotware-owned). Developers learning this API are somewhat locked to the cTrader ecosystem, but the structured attribute-driven design makes porting to MQL5 or other platforms easier than MT4's loose procedural model.

**Constraints inferred from cTrader's architecture:**
1. **Single-threaded event model.** Each cBot runs in a synchronous context. Async/await is not typical; long-running HTTP calls would block quote processing.
2. **Minute-level resolution.** Backtesting is typically limited to 1m bars; sub-second HFT logic is impractical (latency measured in seconds from terminal to broker).
3. **Quote freshness.** Quote timestamps come from the broker's feed; secondary brokers may serve stale quotes. No local clock sync.
4. **Broker data quality.** Strategy performance depends entirely on broker feed accuracy. A "5m" bar in one broker might start at a different timestamp than another's, leading to subtle backtest/live discrepancies.

**Compared to MQL5 (MetaTrader):**
- **Advantages:** Stronger type system; richer .NET standard library; easier external DLL integration (ML libraries).
- **Disadvantages:** MetaTrader has a larger retail user base and more third-party indicator libraries; cTrader is less widely used outside institutional/prop shops.

**Compared to custom backend (REST API trading via Alpaca, Interactive Brokers, your own AeroNex API):**
- **Advantages:** No infrastructure to deploy; instant deployment; no server costs; regulatory sandboxing built into cTrader's plugin loader.
- **Disadvantages:** Locked to cTrader's API surface; no custom data pipelines; harder to integrate ML/backtest frameworks (Zipline, Backtrader); unpredictable latency.

## 10. Risks, Gotchas, Code Smells

1. **No error handling in examples.** Sample bots often omit try-catch around order placement → silent failures in live trading. Real code needs robust exception handling.
2. **Quote timestamp ambiguity.** Different brokers return different `Time` values for the same bar. A strategy backtested on Broker A may fail on Broker B due to off-by-one-candle logic.
3. **Insufficient spread modeling in backtest.** cTrader backtest assumes fixed/historical spreads; live spreads widen under volatility or illiquidity. Strategies profitable in backtest can bleed on slippage live.
4. **No position correlation checks.** Careless strategies might open 10 correlated longs, risking catastrophic drawdown on reversal.
5. **Hardcoded magic numbers.** Stop-loss pips, lot size, MA periods are often hardcoded rather than parameterized.
6. **Tick-level backtesting absent.** Bar-level backtests miss intra-bar wicks and true high/low. Intrabar-spike strategies won't trigger correctly.
7. **Memory leaks in indicator chains.** Indicators maintaining large history arrays can accumulate across multiple instances. No documented cleanup.
8. **Single-account assumption.** Multi-account strategies or hedge-mode brokers may misbehave.
9. **No versioning or changelog.** 29 commits, no release tags or version numbers. Hard to track which sample corresponds to which cTrader build.
10. **Educational code, not production-ready.** README explicitly states "for educational purposes only." Production use requires hardening (logging, monitoring, failsafes) that these examples lack.

## 11. Recommendations for a Reader

If you want to adapt ClickAlgo's patterns for your own broker/platform:

1. **Understand the cTrader API first.** Read Spotware's official docs for `Robot`, `Indicator`, `Position`, `Order`. This repo is examples, not API reference.
2. **Abstract the broker interface.** Create a lightweight adapter (Strategy → `IMarketDataProvider`, `IOrderExecutor`) so you can swap brokers. cTrader's API is convenient but specific.
3. **Implement comprehensive backtesting.** Don't rely on cTrader's GUI backtest for serious work. Use Zipline (Python) or Backtrader to control every variable across 1000-parameter sweeps.
4. **Handle quote staleness explicitly.** Track last-quote age; if it exceeds a threshold (e.g., 5s), pause trading or warn. Don't assume real-time.
5. **Test on multiple brokers.** Same strategy backtested on multiple data sources (cTrader, IB, Alpaca) — inconsistencies reveal logic bugs.
6. **Parameterize aggressively.** Every magic number (stop pips, lot size, MA period) → runtime parameter. Use cTrader's `[Parameter]` attribute or a JSON config.
7. **Add circuit breakers.** Daily loss caps, max concurrent positions, equity drawdown limits. Runaway losses happen fast live.
8. **Instrument with logging.** Every trade (entry, exit, P&L) and every signal → local file or remote log aggregator. Post-trade analysis impossible without logs.
9. **Monitor slippage.** Log the difference between requested and executed price. Consistent slippage = high broker latency or order size too big.
10. **Paper-trade for 1-2 weeks before live.** Verify order fills and signal timing match backtest expectations.

## 12. Open Questions

1. **Exact cTrader version compatibility:** No minimum version specified. Breaking changes in cTrader's API not documented in README.
2. **Broker-specific quirks:** Are there known issues with certain brokers (Alpari, Orbex, Exness)? Repo doesn't warn.
3. **State persistence across restarts:** Does cTrader serialize cBot state on terminal crash? Code should assume no persistence.
4. **Regulatory approval:** cTrader plugins are not formally reviewed for market manipulation or financial crime.
5. **Performance profiling:** CPU/memory footprint of 10 indicators + 5 cBots simultaneously? No benchmarks.
6. **Cloud vs. desktop differences:** Do examples work identically on cTrader Cloud and desktop? Latency would differ.
7. **Plugin signing and authenticity:** How does cTrader prevent malicious DLLs? Code signing? Sandboxing?
8. **Archival policy:** How long will ClickAlgo maintain this repo? Deprecation timeline as cTrader evolves?

---

## How This Maps to AeroNex / ATH-Trader

Brief notes on what's relevant for your own project:

- **Plugin architecture is opposite of yours.** ClickAlgo plugs INTO cTrader; AeroNex IS the platform. The lesson is the attribute-driven discovery pattern (`[Robot]`, `[Parameter]`) — if you later want to support third-party algo plugins on AeroNex, this is a clean model to copy.
- **The `OnTick` / `OnBar` lifecycle** maps roughly to your SSE quote stream + OHLC poll. You're already doing the equivalent: clients subscribe via REST/SSE and process ticks on arrival.
- **The "no built-in backtest" pattern** is a gap you could fill. Your live-pricing canonical-adapter + synthesize fallback already gives you historical replay primitives — wiring a backtest mode that swaps the canonical adapter for a historical-data adapter is a natural extension.
- **Risk management primitives** (lot bounds, leverage caps, drawdown) — you already have these in `/api/trades` POST. ClickAlgo's examples are a useful list of what edge cases to test.
- **Single-threaded constraint** doesn't apply to you (you're a multi-tenant SaaS), but the takeaway about quote freshness and broker data quality is directly relevant: your `provenance: "live" | "simulated"` flag is the right primitive — keep it visible end-to-end.

---

**Summary for fellow engineers:** This is a teaching library, not production middleware. Patterns are clean (attribute-driven lifecycle, parameter binding) and follow C# idioms well, but the code lacks real-world hardening (error handling, logging, monitoring). Useful for learning cTrader's API; unsuitable for copy-paste deployment. The biggest lesson is cTrader's plugin architecture itself — the repository is a vehicle for demonstrating it.
