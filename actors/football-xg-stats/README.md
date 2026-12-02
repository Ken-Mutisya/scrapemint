# Football xG Stats: xG Table & Match xG by League

Expected goals (xG) for the **Premier League, LaLiga, Serie A, Bundesliga, Ligue 1** and more, in two modes:

- **Teams**: the xG league table. Games, goals and goals conceded next to **xG, xG conceded and xG difference** (total and per game), **goals minus xG** (finishing over or under the chances) and conceded minus xGA (goalkeeping and luck), shots and shots on target, ranked by xG difference.
- **Matches**: every finished match of the **last 7 days** with home and away **xG, xGOT**, shots, shots on target, possession and big chances, and which side won on xG.

No API key, no login.

> **Changed on 2026-12-02.** FotMob started requiring sign-in and Understat is offline for maintenance, so the actor moved to ESPN (season xG per team) and Flashscore (match xG). **Player xG, expected points and shot maps are not available** until a free source returns; players mode returns a free note instead of empty rows.

## Who uses it

- **Football bettors**: back teams whose results trail their xG and fade the ones running ahead of it.
- **Model builders**: team xG for and against per game as power-rating inputs.
- **Analysts and writers**: the xG table for any of the big leagues in one call.

## Example inputs

xG table for the top 5 leagues:

```json
{ "mode": "teams", "leagues": ["Premier League", "LaLiga", "Serie A", "Bundesliga", "Ligue 1"] }
```

This week's Premier League matches with xG:

```json
{ "mode": "matches", "leagues": ["Premier League"] }
```

## Example output (teams)

```json
{
  "league": "Premier League",
  "season": "2026/2027",
  "team": "Arsenal",
  "games": 12,
  "goals": 19,
  "goalsConceded": 9,
  "xg": 19.36,
  "xgConceded": 10.12,
  "xgDifference": 9.24,
  "xgPerGame": 1.61,
  "xgConcededPerGame": 0.84,
  "goalsMinusXg": -0.36,
  "concededMinusXga": -1.12,
  "shots": 164,
  "shotsOnTarget": 57,
  "xgDifferenceRank": 1
}
```

## Leagues

Premier League, Championship, LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie, Liga Portugal, Scottish Premiership, Belgian Pro League, Super Lig, MLS, Liga MX, Saudi Pro League, Champions League, Europa League. Teams mode reads ESPN's xG; if ESPN publishes none for a league, you get a free note.

## Pricing

**$0.002 per row** (team or match). The first row of every run is free. Notes are free. A top-5-league xG table (96 teams) costs about 19 cents.

## FAQ

**Can I get past seasons?** Teams mode takes `"season": "2025/2026"`. Matches mode covers the last 7 days only.

**Why no player xG?** The free sources that had it (FotMob, Understat) are closed to automated access right now. It will come back when one reopens.

## Related actors

- [Flashscore Scraper: Live Scores, Odds, xG & Match Stats](https://apify.com/scrapemint/flashscore-scraper): any sport, with odds
- [Historical Football Odds & Results: Closing Lines](https://apify.com/scrapemint/historical-football-odds)
- [Transfermarkt Player Values](https://apify.com/scrapemint/transfermarkt-player-values)
- [ESPN Sports Data](https://apify.com/scrapemint/espn-sports-data)
