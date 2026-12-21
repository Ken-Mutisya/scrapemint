# Kalshi Prediction Market Scraper: Live Event Odds

Live market data from Kalshi, the CFTC-regulated US event contract exchange. Every market is a real-money yes/no question - who wins the game, where the Fed sets rates, how hot the summer gets - and the price is the crowd's probability. This actor reads those markets through Kalshi's public API and gives you clean rows.

> **New, Dec 16 2026:** every row now shows the 24-hour price move (`previousPrice24h`, `priceChange24h`, `priceChange24hPct`), and price history can be minute candles (`priceHistoryInterval: "minute"`, up to 3 days back). No extra charge.
>
> **Dec 10 2026:** turn on `includeOrderbook` for full order book depth and `includePriceHistory` for daily or hourly price candles on every traded market. No extra charge.
>
> **Price change, Jan 5 2027:** traded markets go from $0.003 to $0.006 and untraded markets from $0.001 to $0.002, still well under the pre-November price ($0.01 / $0.004).

## What you get

One row per market:

| Field | Description |
| --- | --- |
| `eventTitle`, `outcome` | The question and the specific outcome this market prices |
| `yesBid`, `yesAsk`, `noBid`, `noAsk` | Live order book, in dollars (0 to 1) |
| `lastPrice` | Last trade price |
| `previousPrice24h`, `priceChange24h`, `priceChange24hPct` | Last trade price 24 hours ago and the move since, for spotting markets on the move |
| `impliedProbabilityPct` | Book midpoint (or last trade) as a percentage |
| `volume`, `volume24h`, `openInterest` | Activity and positioning |
| `openTime`, `closeTime`, `status`, `result` | Lifecycle |
| `rules` | Exact resolution criteria |
| `ticker`, `eventTicker`, `seriesTicker`, `category` | Identifiers for joins |
| `orderbook` | With `includeOrderbook`: `yesBids` and `noBids` (price, size, best first), `bestYesBid`, `bestYesAsk`, and total depth per side |
| `priceHistory`, `priceChangeOverHistory` | With `includePriceHistory`: OHLC candles with bid/ask close, volume and open interest, daily, hourly or minute candles, plus the price change over the window |

## Three ways to query

1. **Discovery** - pick `categories` (Politics, Economics, Sports, Financials, Climate and Weather, Culture, Crypto...) and optional `keywords`; the actor browses open events and returns matching markets.
2. **Event tickers** - exact events like `KXNEWPOPE-70`.
3. **Series tickers** - everything in a recurring series, like Fed decisions or monthly CPI.

## Typical uses

- **Traders and arb hunters**: compare Kalshi prices against Polymarket and sportsbook lines. Pairs with our Polymarket Prediction Market Scraper for a two-exchange view.
- **Researchers and journalists**: probability time series on elections, rates, and geopolitics - schedule the actor and build your own history.
- **Dashboards and newsletters**: structured event odds without touching an exchange account.
- **Sports analytics**: event contract prices on games as a sharp, regulated reference line.

## Pricing

Until Jan 4 2027: **$0.003 per traded market** (`liquid_market_row`, any volume or open interest) and **$0.001 per untraded market** (`market_row`). From Jan 5 2027: **$0.006 per traded market** and **$0.002 per untraded market**. Paid Apify plans get the store discount (up to 20% off). The first 2 rows of every run are free. Unknown tickers and searches with no matches cost nothing.

## Input example

```json
{
    "categories": ["Economics"],
    "keywords": ["Fed", "CPI", "inflation"],
    "onlyPriced": true,
    "minVolume": 100,
    "maxRows": 100
}
```

Order book and a week of daily candles for the Fed series:

```json
{
    "seriesTickers": ["KXFED"],
    "includeOrderbook": true,
    "orderbookDepth": 10,
    "includePriceHistory": true,
    "priceHistoryInterval": "day",
    "priceHistoryDays": 7
}
```

Depth and history are fetched only for markets with volume or open interest. Hourly candles go back up to 14 days, daily up to 365. On a YES/NO book, the YES ask is 1 minus the best NO bid, which is how Kalshi shows it.

## Notes

- Data comes from Kalshi's public market-data API. No account, no API key, no browser. This actor reads prices; it does not trade.
- Prices are dollars per contract that pays $1, so 0.63 means a 63% implied probability.
- `onlyPriced` (default on) skips empty order books and long-dated combo markets that have never traded.
- Kalshi rate limits are handled: the actor paces requests, retries once, and stops cleanly with partial data if limits persist.

## Run it on a schedule

Most people run this every 5 to 60 minutes. In Apify Console open the actor, go to **Schedules**, and pick the interval with your saved input. Each run adds a fresh snapshot, so over time you build your own probability history for every market you track. Send every run to Google Sheets, Slack, Telegram or your own webhook under **Integrations**, or start runs from code:

```bash
curl -X POST "https://api.apify.com/v2/acts/scrapemint~kalshi-prediction-market-scraper/runs?token=YOUR_TOKEN" -H "Content-Type: application/json" -d '{}'
```

## Related actors

- [Kalshi Trades: Live Tape, Whale Trades and Price History](https://apify.com/scrapemint/kalshi-trades-tracker): every fill and whale trade behind the prices, plus candles
- [Prediction Market Arbitrage: Kalshi vs Polymarket vs PredictIt](https://apify.com/scrapemint/prediction-market-odds-comparison): the same question priced on three venues, with locked-in arbitrage
- [Kalshi Weather Markets: Prices vs Forecast Odds](https://apify.com/scrapemint/kalshi-weather-markets): temperature and rain markets next to an ensemble forecast
- [Polymarket Trade Intelligence: Order Book and Prices](https://apify.com/scrapemint/polymarket-scraper): the other big prediction market
- [Polymarket Whale Tracker: Big Bets and Smart Money](https://apify.com/scrapemint/polymarket-whale-tracker): large Polymarket bets as they happen
