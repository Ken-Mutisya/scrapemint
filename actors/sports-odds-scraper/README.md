# Sports Odds Scraper: DraftKings, Pinnacle & Bovada

Sports betting odds from **DraftKings, Pinnacle and Bovada** on a single line per game, with the best available price per outcome and arbitrage where the books disagree. Pregame odds for the major leagues in one clean, normalized schema. Pick your sports and get one row per upcoming game with **moneyline, point spread and total (over/under)**, in American, decimal, fractional or implied probability format, with team names and start time — from a keyless public feed, no login and no API key.

> **New, Dec 17 2026: golf.** Add `golf` (or `golf_pga`, `golf_majors`, `golf_dpwt`, `golf_liv`, `golf_lpga`) and get tournament winner odds for every golfer (all four majors, the PGA Tour, DP World Tour, LIV, Ryder Cup) plus 2-ball and 3-ball round matchups during tournament weeks. Same $0.005 per row, and a whole tournament field is one row.
>
> **New, Dec 10 2026: player props on every game.** Turn on `includePlayerProps` and each NFL, NBA, MLB, NHL and college game carries every open player prop: points, rebounds, passing yards, touchdowns, strikeouts, shots, with the main line, over and under prices, alternate lines, milestone ladders (10+ points) and anytime scorer odds. Still one row and $0.005 per game.
>
> **New, Dec 4 2026:** **UFC, every MMA promotion and boxing** now come with moneylines from **seven sportsbooks** (DraftKings, FanDuel, BetMGM, Caesars, BetRivers, Unibet, BetWay), and every NFL, NBA, MLB, NHL, college and soccer game can carry **public betting splits** (% of bets vs % of money). Same $0.005 per row.
>
> **Price cut, Nov 28 2026:** game rows now cost $0.005, down from $0.012 (about 58% less).

Covers **NFL, college football, NBA, WNBA, college basketball, MLB, NHL, UFC, MMA, boxing, golf and the top soccer leagues** (Premier League, La Liga, Bundesliga, Serie A, Ligue 1, MLS, Champions League, Europa League) — plus any other league ESPN covers via a `sport/league` path like `soccer/bra.1`.

Built for **odds trackers and alert bots, sports content sites, model builders and bettors** who want structured pregame numbers on a schedule instead of screenshotting a sportsbook.

## What you get for each game

- **home**, **away**, **commenceTime**, **sport**
- **markets[]**: moneyline (`h2h`), `spreads` and `totals`, each outcome carrying the price in your chosen format plus the decimal price and the line/point
- Soccer moneylines include the **Draw** outcome
- **books** with per-outcome price attribution: up to three books per game (DraftKings, Pinnacle, Bovada); up to seven for fights
- **bettingSplits** (optional, `includeBettingSplits: true`, no extra charge): % of bets and % of money on each side of the moneyline, spread and total, plus the number of bets, from Action Network's public consensus
- **playerProps** (optional, `includePlayerProps: true`, no extra charge): one entry per player per prop market from Bovada with `player`, `team`, `stat`, `line`, `over`, `under`, `altLines`, `type` (`over_under`, `threshold_ladder`, `player_to_do`) and every `selection` with its implied probability. Cap per game with `maxPropsPerGame` (default 150)
- **Fights** (`ufc`, `mma`, `boxing`): one row per fight with fighter 1 as `home` and fighter 2 as `away`, plus `event`, `eventDate` and fighter links. Boxing rows also carry the start time
- **Golf** (`golf`, `golf_pga`, `golf_majors`, `golf_dpwt`, `golf_liv`, `golf_lpga`): one row per tournament winner market (`golfMarket: "outright"`, `home` = tournament, every golfer under the `outright` market, sorted favorite first, plus `favorite` and `fieldSize`) and one row per 2-ball or 3-ball group (`golfMarket: "matchup"`, `players`, market `h2h`). Golf odds come from Bovada only, so there is no cross-book best price
- **dedupe** (off by default): when on, scheduled runs only emit games they have not seen before, so a cron run works as a new-games feed

## Example output

```json
{
  "sport": "mlb",
  "home": "Philadelphia Phillies",
  "away": "New York Mets",
  "commenceTime": "2026-07-16T23:00Z",
  "books": ["draftkings"],
  "markets": [
    { "key": "h2h", "label": "Moneyline", "outcomes": [
      { "name": "Philadelphia Phillies", "point": null, "prices": { "draftkings": { "price": -136, "decimal": 1.7353 } } },
      { "name": "New York Mets", "point": null, "prices": { "draftkings": { "price": 116, "decimal": 2.16 } } }
    ]},
    { "key": "totals", "label": "Total", "outcomes": [
      { "name": "Over", "point": 9.5, "prices": { "draftkings": { "price": -110, "decimal": 1.9091 } } },
      { "name": "Under", "point": 9.5, "prices": { "draftkings": { "price": -110, "decimal": 1.9091 } } }
    ]}
  ]
}
```

## Pricing

**$0.005 per game row**, down from $0.012 on Nov 28 2026. One row is one game with every market (moneyline, spread, total) and every book's price, so you pay per game, not per line. Games without published odds are skipped and never charged. A full 15-game MLB slate costs about 7.5 cents.

## Example: betting splits on a game

```json
"bettingSplits": {
  "moneyline": { "home": { "betsPct": 4, "moneyPct": 1, "moneyMinusBets": -3 }, "away": { "betsPct": 96, "moneyPct": 99, "moneyMinusBets": 3 } },
  "spread": { "home": { "betsPct": 13, "moneyPct": 11 }, "away": { "betsPct": 87, "moneyPct": 89 } },
  "total": { "over": { "betsPct": 62, "moneyPct": 68 }, "under": { "betsPct": 38, "moneyPct": 32 } },
  "totalBets": 13050
}
```

When the money share on a side is well above its bet share, fewer but bigger bets are on it: the usual "sharp money" read.

## Example: player props on a game

```json
"playerProps": [
  { "player": "Aaron Wiggins", "team": "ATL", "stat": "Total Points", "group": "Player Points",
    "type": "over_under", "line": 14.5, "over": -115, "under": -115, "altLines": 7,
    "selections": [ { "label": "Over", "line": 11.5, "price": -275, "impliedProbabilityPercent": 73.33 }, "..." ] },
  { "player": "Kirk Cousins", "team": "MIN", "stat": "Total Passing Touchdowns",
    "type": "over_under", "line": 1.5, "over": 120, "under": -160 }
],
"playerPropsCount": 579
```

`line`, `over` and `under` are the main line (the pair priced closest to even). Props usually appear 1-2 days before a game; until then `playerProps` is empty with a `playerPropsNote`.

## How to run it via API

```bash
curl -X POST "https://api.apify.com/v2/acts/scrapemint~sports-odds-scraper/run-sync-get-dataset-items?token=YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sports": ["mlb", "nba", "soccer_epl"], "oddsFormat": "decimal", "dedupe": false}'
```

## Frequently asked questions

**Where do the odds come from?** Three keyless public feeds. ESPN's scoreboard carries DraftKings' pregame lines, Pinnacle publishes its own prices through its guest API, and Bovada publishes its own coupon feed. All three are normalized into one schema.

**Which sports get several books?** NBA, NHL, NFL, MLB, WNBA and college football and basketball can carry all three. Premier League and MLS add Pinnacle to ESPN's line. Other soccer leagues come from ESPN alone. UFC, MMA and boxing come from BestFightOdds and ProBoxingOdds with up to seven US sportsbooks per fight (`mma` includes UFC, and picking both returns each fight once). Golf comes from Bovada alone; matchups appear only in tournament weeks, and a tournament already under way needs `includeStartedEvents: true`. A game any one book lists is returned, even with a single price.

**How are the books matched?** Same sport, start times within 45 minutes (Bovada stamps the real puck drop or first pitch), and **both** team names must match. Books spell teams differently ("Duke Blue Devils" vs "Duke (#13)", "AFC Bournemouth" vs "Bournemouth"), so ranking marks are dropped and one name may be the start or end of the other; a join happens only when exactly one game qualifies. Otherwise the game stays single book, because a wrong pairing would invent a price gap that is not real. On fights, a book whose line sits far from the other books (usually a stale price) is listed in `outlierBooks` and left out of best price and arbitrage.

**Why not read DraftKings directly?** DraftKings blocks automated access to its own endpoints, so its lines come through ESPN's public scoreboard instead. ESPN only posts lines for games close to kick-off, so games further out may show Pinnacle and Bovada only.

**Do you have live/in-play odds or player props?** No — pregame moneyline, spread and total. `includeStartedEvents` keeps rows for games already underway, but prices are the pregame closes.

**My scheduled run returns fewer rows than expected.** Check whether `dedupe` is on: then each game is emitted once. Leave it off (the default) to get the full slate every run, for example to track lines day by day.

**Tennis, golf, F1, esports?** Not available from the current source; those inputs return a free explanatory row rather than silently vanishing.

**Do betting splits cost extra?** No. They are attached to the game row you already pay for. Games without published splits get `null`.

## Related actors

- [Public Betting Splits: % of Bets vs % of Money](https://apify.com/scrapemint/public-betting-splits): the splits with sharp-money flags, by league and week
- [UFC, MMA & Boxing Odds](https://apify.com/scrapemint/ufc-mma-fight-odds): fights with Kalshi and Polymarket prices too
- [Sports Odds Movement and Arbitrage Tracker](https://apify.com/scrapemint/sports-odds-movement-tracker): sharp line moves across books
- [Player Prop Bets: Odds by Player, Stat and Line](https://apify.com/scrapemint/sportsbook-player-props): player props by stat and line
- [Underdog & Sleeper Player Props Scraper](https://apify.com/scrapemint/underdog-sleeper-player-props): DFS pick'em lines to compare with sportsbook props
- [Kalshi Trades: Live Tape, Whale Trades and Price History](https://apify.com/scrapemint/kalshi-trades-tracker): Kalshi game markets and the big trades on them
- [Prediction Market Arbitrage: Kalshi vs Polymarket vs PredictIt](https://apify.com/scrapemint/prediction-market-odds-comparison): prediction market prices on the same events
