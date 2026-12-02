# UFC, MMA & Boxing Odds: Every Fight, Every Sportsbook

Moneyline odds for **every upcoming UFC, ONE, PFL, Cage Warriors, Oktagon and other MMA fight, and every boxing fight**, side by side at **DraftKings, FanDuel, BetMGM, Caesars, BetRivers, Unibet and BetWay**, with **Kalshi and Polymarket** next to them. Each fight comes with the **best price** for each fighter, the **average line**, **no-vig win probability**, **line movement** (up or down) and an **arbitrage check**. No account, no API key.

## What you get (one row per fight)

| Field | Example |
| --- | --- |
| `sport` | mma or boxing |
| `event`, `eventDate`, `startTimeUtc` | UFC Saudi Arabia, 2026-12-05 (boxing rows also carry the start time) |
| `fighter1`, `fighter2` | Israel Adesanya, Shara Magomedov |
| `favorite` | Israel Adesanya |
| `fighter1Odds` | `{ "FanDuel": { "odds": -178, "movement": "up" }, "BetRivers": { "odds": -165, "movement": "down" }, "Kalshi": { "odds": -155 }, ... }` |
| `fighter1Best`, `fighter2Best` | `{ "book": "BetRivers", "odds": -165 }`, `{ "book": "Caesars", "odds": 145 }` |
| `fighter1AvgOdds`, `fighter2AvgOdds` | average across sportsbooks |
| `fighter1WinProb`, `fighter2WinProb` | 0.5993, 0.4007 (no-vig, from the average line) |
| `sportsbooksQuoting` | 5 |
| `arbitrage` | `{ "impliedSum": 1.0308, "isArbitrage": false, "booksCompared": 5, "lowConfidence": false }`; `lowConfidence` is true when fewer than 3 sportsbooks quote both fighters or the fight has no date yet |
| `outlierBooks` | books left out of best price and arbitrage because their line is more than 12 points from the other books (stale or swapped) |
| `eventUrl`, `fighter1Url`, `fighter2Url` | links to the event and fighter pages |

Kalshi and Polymarket prices are shown but never used for the best price, average or arbitrage, because their prices carry no bookmaker margin.

## Example inputs

Every upcoming MMA and boxing fight:

```json
{}
```

Boxing only:

```json
{ "sports": ["boxing"] }
```

UFC only, sportsbooks only:

```json
{ "sports": ["mma"], "promotions": ["UFC"], "includePredictionMarkets": false }
```

Follow a fighter, including early lines on fights without a date yet:

```json
{ "fighters": ["Adesanya", "Joshua", "Fury"], "includeFutureEvents": true }
```

Run it every hour before fight night to track the line moves.

## Who uses it

- **MMA and boxing bettors**: line shopping across seven books in one table, and a quick look at where the line moved.
- **Model builders**: market win probabilities for every fight on every card.
- **Content creators and Discord groups**: the betting card for the weekend in one pull.

## Pricing

**$0.002 per fight.** The first fight of every run is free. A run with no matching fights returns a free note. A full UFC card (about 14 fights) costs under 3 cents; every MMA and boxing fight on the board (about 160) costs about 32 cents.

## FAQ

**Where do the odds come from?** BestFightOdds (MMA) and ProBoxingOdds (boxing), which collect lines from US sportsbooks and prediction markets. Every run reads them live.

**An arbitrage shows up. Is it real?** Sometimes, for a few minutes. Lines on small cards and undercard boxing are often stale at one book, so check the price at the book before betting.

## Related actors

- [US Sportsbook Odds Comparison: 8 Books + Kalshi & Polymarket](https://apify.com/scrapemint/us-sportsbook-odds-comparison): the same idea for NFL, NBA, MLB, NHL and college
- [Sports Odds Scraper: DraftKings, Pinnacle & Bovada](https://apify.com/scrapemint/sports-odds-scraper)
- [ESPN API & MCP: Scores, Odds, Injuries & Rosters](https://apify.com/scrapemint/espn-sports-data): UFC schedules and results
- [Public Betting Splits: % of Bets vs % of Money](https://apify.com/scrapemint/public-betting-splits)
