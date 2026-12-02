# Hyperliquid Top Traders: Leaderboard, Positions & Fills

See who is making money on **Hyperliquid** and what they hold right now. Rank all ~47,000 accounts by **PnL, ROI or volume** for today, this week, this month or all time. Each trader comes with **account value**, PnL and ROI for every period, their **open perp positions** (coin, long/short, size, notional, entry price, unrealized PnL, leverage, **liquidation price**, funding paid) and **latest fills**. **Consensus rows** show which coins the top traders are long or short, and with how much. No account, no API key.

## Why the minimum account value matters

Many of the biggest PnL numbers belong to wallets that have since **withdrawn everything**. On 2026-12-02, this month's No. 1 and No. 2 by profit had made $101 million and $84 million, and held about $5,000 and $4,000. The `minAccountValueUsd` filter (default $10,000) keeps the list to traders who still have money on the exchange, so their positions are worth following.

## What you get

**Trader rows** (`dataType: "trader"`)

| Field | Meaning |
| --- | --- |
| `rank`, `address`, `name`, `accountValueUsd` | who, and how much they hold now |
| `pnlDay`, `pnlWeek`, `pnlMonth`, `pnlAllTime` | profit by period |
| `roiDay` ... `roiAllTime` | return by period (0.5 = +50%) |
| `volumeMonth`, `volumeAllTime` | traded volume |
| `openPositions`, `totalNotionalUsd` | position count and total size |
| `positions[]` | largest open positions: coin, side, size, notional, entry, unrealized PnL, ROE, leverage, liquidation price, margin, funding since open |
| `fills[]` (optional) | time, coin, direction, buy/sell, price, size, USD, closed PnL, fee |

**Consensus rows** (`dataType: "consensus"`): coin, `longTraders`, `shortTraders`, `longNotionalUsd`, `shortNotionalUsd`, `netNotionalUsd`, `lean`.

## Example consensus (this month's top 25 by profit, 2026-12-02)

```json
{ "dataType": "consensus", "coin": "BTC", "longTraders": 0, "shortTraders": 13, "longNotionalUsd": 0, "shortNotionalUsd": 264740602.32, "lean": "short" }
```

Thirteen of the 25 most profitable active traders this month were short Bitcoin, and none were long.

## Example inputs

```json
{ "timeWindow": "month", "rankBy": "pnl", "topN": 25 }
```

```json
{ "timeWindow": "week", "rankBy": "roi", "topN": 50, "minAccountValueUsd": 100000, "includeFills": true }
```

```json
{ "wallets": ["0x45d26f28..."], "includeFills": true }
```

Run it hourly on a schedule to see what the best traders open and close.

## Pricing

- **$0.002 per trader.** The first trader of every run is free.
- **$0.001 per position, fill or consensus row** returned (up to `positionsPerTrader`, default 10).

The top 25 with 10 positions each and 20 consensus rows costs about 32 cents.

## FAQ

**Where does the data come from?** Hyperliquid's own public leaderboard and info API, read live on every run.

**Is this financial advice?** No. Past PnL does not predict future PnL, and big traders hedge positions you cannot see elsewhere.

## Related actors

- [Hyperliquid Data: Futures Prices, Funding Rates and Positions](https://apify.com/scrapemint/hyperliquid-data)
- [Liquidation Heatmap: CoinGlass Alternative (Hyperliquid)](https://apify.com/scrapemint/crypto-liquidation-map): where those positions get liquidated
- [Crypto Long/Short Ratio: Trader Positioning by Exchange](https://apify.com/scrapemint/crypto-long-short-ratio)
- [Polymarket Top Traders](https://apify.com/scrapemint/polymarket-top-traders): the same idea for prediction markets
