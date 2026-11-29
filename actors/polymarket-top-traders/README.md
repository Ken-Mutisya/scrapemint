# Polymarket Top Traders: Leaderboard, Positions & Trades

See who is making money on Polymarket and what they hold right now. Pull the **leaderboard** for today, this week, this month or all time, ranked by **profit or volume**, overall or by **category** (politics, sports, crypto, culture, economics, tech, finance, weather, mentions). Each trader comes with their **portfolio value**, **largest open positions** with entry price and PnL, and **latest trades**. **Consensus rows** show the markets most of those top traders hold, and how many sit on the other side. No account, no API key.

## What you get

**Trader rows** (`dataType: "trader"`)

| Field | Meaning |
| --- | --- |
| `rank`, `wallet`, `name`, `xUsername`, `verified` | who |
| `profitUsd`, `volumeUsd` | for the chosen period |
| `portfolioValueUsd` | current value of open positions |
| `positions[]` | market, outcome, shares, avg entry price, current price, cost, current value, unrealized and total PnL, PnL %, end date, link |
| `trades[]` (optional) | time, buy/sell, market, outcome, shares, price, USD |
| `profileUrl` | Polymarket profile |

**Consensus rows** (`dataType: "consensus"`)

| Field | Meaning |
| --- | --- |
| `market`, `outcome`, `currentPrice`, `endDate`, `url` | the market side |
| `topTradersHolding` | how many of the traders read hold this side |
| `topTradersOnOtherSide` | how many hold the opposite side (a split market) |
| `combinedValueUsd`, `otherSideValueUsd` | money on each side |

## Example consensus row

```json
{
  "dataType": "consensus",
  "market": "Will J.D. Vance win the 2028 Republican presidential nomination?",
  "outcome": "No",
  "topTradersHolding": 3,
  "topTradersOnOtherSide": 3,
  "combinedValueUsd": 2706732.85,
  "otherSideValueUsd": 1294871.48,
  "currentPrice": 0.6765
}
```

## Example inputs

```json
{ "timePeriod": "month", "rankBy": "profit", "category": "all", "topN": 25 }
```

```json
{ "timePeriod": "week", "rankBy": "volume", "category": "sports", "topN": 50, "includeTrades": true }
```

```json
{ "wallets": ["0xad5353afe30c2da57709e2704ef3ccdcf67eef24"], "includeTrades": true }
```

Run it every hour on a schedule to follow what the best traders add and drop.

## Who uses it

- **Copy traders**: see the biggest positions of the most profitable wallets.
- **Prediction market researchers**: where smart money agrees, and where top traders disagree.
- **Newsletters and dashboards**: daily "what the top Polymarket traders are betting on".

## Pricing

- **$0.002 per trader.** The first trader of every run is free.
- **$0.001 per position, trade or consensus row** returned.

The top 25 traders with 10 positions each and 20 consensus rows costs about 32 cents.

## FAQ

**Where does the data come from?** Polymarket's public Data API v2 (leaderboard, positions, trades, value). Polymarket retired v1 and the old leaderboard API, so actors built on those return errors.

**Why do some names look like wallet addresses?** Traders without a username show their address or pseudonym.

**Is this financial advice?** No. Past profit does not predict future profit.

## Related actors

- [Polymarket Prediction Market Tracker by Category](https://apify.com/scrapemint/polymarket-market-monitor): every market's prices and volume
- [Polymarket Trade Intelligence: Order Book and Prices](https://apify.com/scrapemint/polymarket-scraper)
- [Polymarket Whale Tracker: Big Bets and Smart Money](https://apify.com/scrapemint/polymarket-whale-tracker): the largest single trades as they happen
- [Kalshi Prediction Market Scraper](https://apify.com/scrapemint/kalshi-prediction-market-scraper)
