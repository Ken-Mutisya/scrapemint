# US Sportsbook Odds: DraftKings, FanDuel, BetMGM + Kalshi

Compare **moneyline, spread and total** odds across **DraftKings, FanDuel, BetMGM, Caesars, bet365, BetRivers, Fanatics and Unibet**, with **Kalshi and Polymarket** priced alongside, for the **state you bet in**. Every game comes with the **best price per side**, the **no-vig consensus probability**, the **opening line** and an **arbitrage check**. NFL, NBA, MLB, NHL, WNBA, college football and basketball, and soccer. No account, no API key.

## Why by state

US sportsbooks price the same game differently in each state, and not every book is licensed everywhere. Pick `"state": "NY"` and you get New York's DraftKings, FanDuel, BetMGM, BetRivers, Caesars and Fanatics prices, not New Jersey's.

## What you get (one row per game)

For each market (`moneyline`, `spread`, `total`) and side (`home`/`away`/`draw`, `over`/`under`):

| Field | Meaning |
| --- | --- |
| `books` | every book's line and price, e.g. `"DraftKings": { "line": -3.5, "odds": -110 }` |
| `best` | the best sportsbook price for that side (better line first, then better price) |
| `bestPredictionMarket` | the better of Kalshi and Polymarket for that side |
| `consensus`, `open` | consensus line and opening line |
| `noVigProb` | win probability from the consensus with the bookmaker margin removed |
| `sportsbooksQuoting` | how many books post the market |
| `arbitrage` | `impliedSum` of the best prices on all sides, `isArbitrage`, `profitPct` |
| `outlierBooks` | books whose price is more than 12 points of probability away from the consensus (a stale or swapped line); they are left out of `best` and the arbitrage check |

## Example (moneyline, NY)

```json
{
  "league": "nfl",
  "awayTeam": "Carolina Panthers",
  "homeTeam": "Tampa Bay Buccaneers",
  "state": "NY",
  "markets": {
    "moneyline": {
      "sides": {
        "away": { "best": { "book": "Caesars", "odds": 158 }, "bestPredictionMarket": { "market": "Polymarket", "odds": 174 }, "noVigProb": 0.3749 },
        "home": { "best": { "book": "FanDuel", "odds": -176 }, "bestPredictionMarket": { "market": "Polymarket", "odds": -174 }, "noVigProb": 0.6251 }
      },
      "arbitrage": { "impliedSum": 1.0253, "isArbitrage": false, "profitPct": null }
    }
  }
}
```

## Inputs

| Field | Default | Notes |
| --- | --- | --- |
| `leagues` | nfl, nba | nfl, nba, mlb, nhl, wnba, ncaaf, ncaab, soccer |
| `state` | NJ | any US state with legal online betting |
| `includePredictionMarkets` | true | add Kalshi and Polymarket |
| `markets` | all three | moneyline, spread, total |
| `date`, `days` | today, 1 | daily leagues |
| `week`, `season` | current | NFL and college football (weekly boards) |
| `onlyArbitrage` | false | only games where the best prices sum below 100% |
| `outputFormat` | game | `flat` = one row per game, market, side and book for spreadsheets |

## Notes on prediction markets

Kalshi and Polymarket prices are shown in American odds next to the books, but they are **left out of `best` and the arbitrage check**. They come as zero-margin midpoints (for example −174 and +174 on the same game) and their fees work differently, so mixing them in would flag arbitrages that are not there. Compare them yourself with `bestPredictionMarket`.

## Pricing

**$0.004 per game**, every book and every market included. The first game of every run is free. Off-season leagues return a free note. A full NFL Sunday costs about 6 cents; a 10-game NBA night about 4 cents.

## Related actors

- [Public Betting Splits: % of Bets vs % of Money](https://apify.com/scrapemint/public-betting-splits): where the money is on the same games
- [Sports Odds Scraper: DraftKings, Pinnacle & Bovada](https://apify.com/scrapemint/sports-odds-scraper): adds Pinnacle, the sharp book
- [Player Prop Hit Rates: Last 10 Games vs the Line](https://apify.com/scrapemint/player-prop-hit-rates)
- [Kalshi Prediction Market Scraper](https://apify.com/scrapemint/kalshi-prediction-market-scraper) and [Polymarket Trade Intelligence](https://apify.com/scrapemint/polymarket-scraper)
