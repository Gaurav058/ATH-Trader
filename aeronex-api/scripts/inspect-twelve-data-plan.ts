/**
 * Read-only diagnostic — exercises the Twelve Data API key the same way the
 * deployed app does:
 *   1. /api_usage  → shows plan tier, daily / minute limits, current usage.
 *   2. /quote?symbol=EUR/USD → shows the raw bid/ask AND the raw `datetime`
 *      field, which is the field that ends up as `updatedAt` in our smoke
 *      test. If that field is "2026-05-26" (date-only) or has a 00:00:00
 *      time component, the plan is returning end-of-day data, not live ticks.
 *   3. /time_series?symbol=EUR/USD&interval=1min → shows when the most recent
 *      1-minute bar was published.
 *
 * Uses the same env loading path as the migration scripts (process.env via
 * dotenv via tsx). If the key is missing locally, this script will fail
 * loudly — that's the diagnostic.
 */

const API_KEY = process.env.TWELVE_DATA_API_KEY;

function summarize(label: string, payload: unknown) {
  console.log(`=== ${label} ===`);
  console.log(JSON.stringify(payload, null, 2));
  console.log("");
}

async function getJson(url: string) {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text();
  try {
    return { httpStatus: res.status, body: JSON.parse(text) };
  } catch {
    return { httpStatus: res.status, body: text };
  }
}

async function main() {
  if (!API_KEY) {
    console.error(
      "FATAL: TWELVE_DATA_API_KEY is not set in this Node process. Make sure .env.local has it, or run with: TWELVE_DATA_API_KEY=xxx npx tsx scripts/inspect-twelve-data-plan.ts",
    );
    process.exit(2);
  }
  console.log(`Using API key of length: ${API_KEY.length}`);
  console.log("");

  const usage = await getJson(`https://api.twelvedata.com/api_usage?apikey=${API_KEY}`);
  summarize("api_usage", usage);

  const quote = await getJson(`https://api.twelvedata.com/quote?symbol=EUR/USD&apikey=${API_KEY}`);
  summarize("quote EUR/USD", quote);

  const timeSeries = await getJson(
    `https://api.twelvedata.com/time_series?symbol=EUR/USD&interval=1min&outputsize=3&apikey=${API_KEY}`,
  );
  summarize("time_series EUR/USD 1min (last 3 bars)", timeSeries);
}

main().catch((err) => {
  console.error("inspect-twelve-data-plan failed:", err);
  process.exit(1);
});
