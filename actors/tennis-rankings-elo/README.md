# Tennis Rankings & Elo: ATP, WTA, Surface Elo, Players

Get the **official ATP and WTA rankings** with points and weekly movement, each player matched to their **Elo rating** and **hard, clay and grass Elo**. Pull the full **Elo leaderboard**, or **player profiles** with career-high ranking, age, height, playing hand and backhand. Up to 2,500 players deep per tour. No account, no API key.

## Why Elo

Official rankings add up points from the last 52 weeks; they reward playing a lot and going deep at big events. Elo rates every win by **who you beat**, and the surface versions rate players on hard, clay and grass separately. A 100-point Elo gap implies about a 64% win chance in a best-of-three match, so tennis bettors and modelers use Elo to price matches. Official rank tells you seeding.

## Three modes

| Mode | One row per | Fields |
| --- | --- | --- |
| `rankings` | ranked player | tour, rank, movement, player, country, points, ranking date, **Elo, hard Elo, clay Elo, grass Elo**, Elo rank, age, profile link |
| `elo` | player on the Elo leaderboard (~550 per tour) | Elo rank, Elo, hard/clay/grass Elo and their ranks, peak Elo and month, official rank, age |
| `players` | name you give | official and career-high rank (and date), doubles rank, date of birth, age, height, plays, backhand, Elo and surface Elo with ranks, peak Elo |

## Example output (rankings)

```json
{
  "dataType": "ranking",
  "tour": "atp",
  "rank": 2,
  "movement": 0,
  "player": "Jannik Sinner",
  "country": "Italy",
  "points": 7950,
  "rankingDate": "2026-11-30",
  "elo": 2296.2,
  "eloRank": 1,
  "hardElo": 2233.7,
  "clayElo": 2186.5,
  "grassElo": 2100.1,
  "age": 24.8
}
```

Sinner is ranked 2nd on points but 1st on Elo, on every surface. That gap is what the Elo columns are for.

## Example inputs

```json
{ "mode": "rankings", "tours": ["atp", "wta"], "depth": 200 }
```

```json
{ "mode": "elo", "tours": ["wta"], "depth": 100 }
```

```json
{ "mode": "players", "players": ["Jannik Sinner", "Aryna Sabalenka", "Ben Shelton"] }
```

Add `"country": "USA"` in rankings mode to get one nation's players.

## Who uses it

- **Tennis bettors and modelers**: surface Elo to price a match, official rank for seeding and draws.
- **Fantasy and pick'em players**: who is underrated by the ranking.
- **Media, apps and newsletters**: weekly rankings tables with movement.

## Pricing

- **$0.002 per ranking or Elo row.**
- **$0.003 per player profile.**
- The first row of every run is free. Names that are not found return a free note.

The top 100 of both tours with Elo costs about 40 cents.

## FAQ

**How often do the numbers change?** Official rankings update every Monday; the Elo report updates weekly. Every run reads the current version.

**Why do some players have no Elo?** The Elo report covers players with 10+ tour, Challenger or ITF $50K+ matches in the last 52 weeks. Players outside it keep their ranking row with Elo left empty.

**Where does the data come from?** Official rankings from TennisExplorer's ranking tables, Elo and profiles from Tennis Abstract.

## Related actors

- [Tennis Scraper: Live Scores, Results, Odds & Stats](https://apify.com/scrapemint/tennis-scraper): every match with set scores, closing odds and serve stats
- [Flashscore Scraper: Live Scores, Odds, xG & Match Stats](https://apify.com/scrapemint/flashscore-scraper)
- [Sports Odds Scraper: DraftKings, Pinnacle & Bovada](https://apify.com/scrapemint/sports-odds-scraper)
