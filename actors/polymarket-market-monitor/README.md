# Polymarket Prediction Market Tracker by Category

Track Polymarket prediction markets by category, keyword, volume, liquidity and price move. One row per market (or per event) with the question, every outcome and its price, best bid and ask, spread, 24h / 1-week / 1-month volume, liquidity, 1-week and 1-month price change and end date. Run it on a schedule and it returns **only markets it has not returned before**, so it works as a new-markets feed.

> **New, Dec 16 2026: a real price-move monitor.** Schedule it and each run after the first returns only markets that are **new** or whose Yes price **moved 3+ points** (you choose) since they were last reported, with `previousPrice` and `priceChangeSinceLastReport`. You pay only for rows returned, so quiet polls cost nothing. Before this, scheduled runs only ever surfaced brand-new markets.
>
> **Price cut, Dec 10 2026:** market rows now cost $0.005, down from $0.012 (58% less). Scheduled runs that find nothing new stay free.

> **New, Dec 4 2026: smart money per market.** Turn on `includeTopHolders` and each market lists its biggest holders on every side, flags which of them are among Polymarket's **500 most profitable traders this month**, and names the side those traders back with real money (`smartMoneySide`). No extra charge.

Uses Polymarket's public Gamma and Data APIs: no key, no login, no browser.

## Who uses it

- **Traders and alert bots**: new markets in politics, crypto or sports as soon as they list, or markets whose price moved 10+ points this week
- **Researchers and journalists**: event probabilities by category, with volume and liquidity to tell real markets from thin ones
- **Copy-trading and signal builders**: which side the month's most profitable wallets are on, market by market

## Input

| Field | What it does |
| --- | --- |
| `categories` | politics, crypto, sports, technology, entertainment, elections, basketball, football… |
| `tagIds` | raw Polymarket tag IDs for anything outside the shortcuts |
| `searchQueries` | keep only markets whose question or description contains one of these words |
| `itemType` | `markets` (one row per question) or `events` (one row per event, with its top markets) |
| `status` | active (default), closed or all |
| `minVolume24h`, `minTotalVolume`, `minLiquidity` | drop thin markets |
| `minPriceChangePct` | only markets whose 1-week or 1-month price moved at least this many points |
| `minutesUntilEnd` | drop markets ending sooner than this |
| `sortBy` | volume24hr, liquidity, … |
| `maxItemsPerSource` | how many markets to watch per category or tag (top by `sortBy`) |
| `maxItemsTotal` | hard cap on rows per run (controls cost) |
| `changesOnly` | **on by default**: first run returns every match as a baseline; later runs return only new markets and markets that moved |
| `minMoveSinceLastReport` | points of Yes-price movement that count as a move (default 3, so 0.42 to 0.45). Slow drifts add up and still trigger |
| `dedupe` | legacy, only with `changesOnly` off: skip markets returned on any earlier run |
| `includeTopHolders` | biggest holders per outcome plus smart-money flags (markets only) |

## Output (one market)

```json
{
  "kind": "market",
  "question": "Will Benjamin Netanyahu be the next Prime Minister of Israel?",
  "outcomes": [ { "name": "Yes", "price": 0.099 }, { "name": "No", "price": 0.901 } ],
  "bestBid": 0.098, "bestAsk": 0.1, "spread": 0.002,
  "volume24hr": 259095.06, "volume1wk": 1971512.99, "volumeTotal": 38517637.63, "liquidity": 186622.09,
  "oneWeekPriceChange": -0.0195, "oneMonthPriceChange": -0.207,
  "changeType": "moved", "previousPrice": 0.131, "priceChangeSinceLastReport": -3.2,
  "lastReportedAt": "2026-12-03T14:00:02Z",
  "endDate": "2026-10-28T03:59:00Z",
  "url": "https://polymarket.com/market/will-benjamin-netanyahu-be-the-next-prime-minister-of-israel",
  "topTradersHolding": { "Yes": 0, "No": 13 },
  "topTraderValueUsd": { "Yes": 0, "No": 1359918.57 },
  "smartMoneySide": "No"
}
```

Figures from a real run on 2026-12-04 (`topHolders` list trimmed; the change fields are illustrative). `changeType` is `baseline` on the first run, then `new`, `moved`, or `unchanged` (the last only when `changesOnly` is off).

## Smart money: how it is computed

With `includeTopHolders` on, the run reads Polymarket's monthly profit leaderboard once (top 500 wallets), then the 50 largest holders of every outcome of each market. `topHolders` lists the largest `topHoldersPerOutcome` holders per side with wallet, name, shares, dollar value, leaderboard rank and month profit. `topTradersHolding` counts how many top-500 traders are among those holders, and `topTraderValueUsd` sums their dollars. `smartMoneySide` is set only when top traders hold at least $1,000 on a side and at least twice the dollars on every other side; otherwise it is `null`. It weighs dollars, not heads.

## Pricing

**$0.005 per market row returned** since Dec 10 2026 (was $0.012). A scheduled run with no new markets and no moves returns no rows and costs nothing. Top holders add no charge. Apify platform usage is billed separately at cost.

## FAQ

**My scheduled run returned 0 rows.** Nothing new appeared and no watched market moved `minMoveSinceLastReport` points since it was last reported, so nothing was charged. Lower the threshold to hear about smaller moves, or set `"changesOnly": false` to get the full list every run.

**Are the price changes since my last run?** No. `oneWeekPriceChange` and `oneMonthPriceChange` are Polymarket's own 1-week and 1-month moves, so they work from the first run.

**Who counts as a top trader?** The 500 wallets with the highest profit this month on Polymarket's leaderboard. Each holder carries its rank and month profit, so you can apply a stricter cut yourself.

## Related actors

- [Polymarket Trade Intelligence: Order Book and Prices](https://apify.com/scrapemint/polymarket-scraper): order book, recent trades and price history per market
- [Polymarket Top Traders: Leaderboard, Positions and Consensus](https://apify.com/scrapemint/polymarket-top-traders): start from the traders instead of the markets
- [Polymarket Whale Tracker: Big Bets and Smart Money](https://apify.com/scrapemint/polymarket-whale-tracker): large bets and the wallets behind them
- [Prediction Market Arbitrage: Kalshi vs Polymarket vs PredictIt](https://apify.com/scrapemint/prediction-market-odds-comparison): the same questions across venues
