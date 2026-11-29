# Player Prop Hit Rates: Last 10 Games vs the Line

Grade any player prop against the line before you bet it. Give a player, a stat and a line, and get the **hit rate over the last N games**, the last-5 hit rate, average, median, range, **home/away splits**, the **current streak**, the season-wide numbers and **every game's value**. Works for the **NBA, WNBA, NFL, MLB, NHL** and college basketball and football. No account, no API key.

## Input: one prop per line

```json
{
  "props": [
    "Nikola Jokic, points, 26.5",
    "LeBron James, pra, 38.5",
    "Josh Allen, passing yards, 245.5",
    "Aaron Judge, total bases, 1.5",
    "Tarik Skubal, strikeouts, 7.5",
    "Connor McDavid, shots, 3.5"
  ],
  "lastN": 10
}
```

Leave the line out (`"Stephen Curry, threes"`) to get averages and the game-by-game values only. Add a league if a name exists in two sports: `"Josh Allen, passing yards, 245.5, nfl"`.

## Example output

```json
{
  "player": "Nikola Jokic",
  "league": "nba",
  "team": "DEN",
  "stat": "points",
  "line": 26.5,
  "gamesAnalyzed": 10,
  "overs": 3,
  "unders": 7,
  "hitRateOverPct": 30,
  "last5HitRateOverPct": 20,
  "average": 24.7,
  "median": 25.5,
  "averageMinusLine": -1.8,
  "homeHitRateOverPct": 20,
  "awayHitRateOverPct": 40,
  "currentStreak": "2 unders in a row",
  "seasonGames": 22,
  "seasonHitRateOverPct": 22.7,
  "recentGames": [
    { "date": "2026-11-28", "opponent": "UTAH", "homeAway": "away", "value": 17, "result": "under" }
  ]
}
```

## Supported stats

| Sport | Stats |
| --- | --- |
| NBA, WNBA, college | points, rebounds, assists, threes, steals, blocks, turnovers, minutes, pra, points+rebounds, points+assists, rebounds+assists, steals+blocks, field goals made, free throws made |
| NFL, college | passing yards, passing touchdowns, completions, pass attempts, interceptions, rushing yards, rush attempts, rushing touchdowns, receptions, receiving yards, receiving touchdowns, targets, rush+rec yards, pass+rush yards, longest reception, longest rush |
| MLB hitters | hits, runs, rbis, home runs, total bases, singles, doubles, walks, strikeouts, stolen bases, hits+runs+rbis |
| MLB pitchers | strikeouts, hits allowed, earned runs, walks allowed, outs recorded, pitches |
| NHL | goals, assists, points, shots, power play points, saves, goals against, shots against |

Common shorthand works too: `pts`, `reb`, `ast`, `3pm`, `p+r+a`, `pass yds`, `rec yds`, `tb`, `h+r+rbi`, `ks`, `sog`.

## Who uses it

- **Prop bettors** checking a line before tipoff: is the player over it 7 of 10 or 3 of 10?
- **DFS and pick'em players** (PrizePicks, Underdog, Sleeper) building cards.
- **Tipsters and content creators** posting hit-rate graphics.
- **Model builders** who need clean recent game logs per player and stat.

## Pricing

**$0.003 per graded prop.** The first prop of every run is free. Unknown players or stats return a free note. A 20-prop card costs about 6 cents.

## FAQ

**Which games count?** The player's most recent games in the current (or chosen) season, regular season and playoffs, newest first. Games the player did not play are not in the log.

**Push?** A value exactly on the line is a push and is left out of the hit rate.

**Where does the data come from?** ESPN's player game logs, read live on every run.

## Related actors

- [Player Prop Bets: Odds by Player, Stat and Line](https://apify.com/scrapemint/sportsbook-player-props): the current prop lines and prices
- [Underdog & Sleeper Player Props Scraper](https://apify.com/scrapemint/underdog-sleeper-player-props): pick'em lines to grade with this actor
- [ESPN Sports Data](https://apify.com/scrapemint/espn-sports-data): injuries and rosters before you bet
- [MLB Stats & Statcast](https://apify.com/scrapemint/mlb-stats-statcast): quality of contact behind the box score
