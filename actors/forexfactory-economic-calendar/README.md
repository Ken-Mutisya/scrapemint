# ForexFactory Economic Calendar Scraper (No Login Required)

> **Price cut, Dec 4 2026:** high-impact events now cost $0.005 (was $0.035), medium $0.002 (was $0.015), low and holiday rows $0.001 (was $0.005). About 85% less. Same data.

Pull the public ForexFactory economic calendar by any date range. No cookies. No login. No ForexFactory account. Each row ships the event date and UTC timestamp, currency, impact rating (high, medium, low, holiday), event title, actual release (only when the calendar page is reachable, see the FAQ), market forecast (consensus), previous reading, revised previous, unit, source agency, and the link to the event detail page. Pay per event.

**Built for** FX traders pricing in NFP and CPI prints, equity desks tracking earnings season alongside macro releases, fixed income analysts modelling rate decisions, fintech newsletter writers shipping a daily macro brief, sentiment quants joining release surprises to candle moves, and crypto desks watching FOMC and SPR data for risk regime shifts.

**Keywords this actor ranks for:** forex factory scraper, economic calendar api, forex calendar api, nfp scraper, cpi release scraper, fomc calendar, macro events api, central bank calendar, economic data api, forecasting calendar.

---

## Why this actor

| Other econ calendar APIs | **This actor** |
|---|---|
| Charge $49 to $499 a month for the same public data | Charge per event row, no contract |
| Lock historical revisions behind a higher tier | Revised previous value on every row by default |
| Return one HTML blob per day | Date, time UTC, currency, impact, actual, forecast, previous, revised parsed |
| Drop the source agency tag | Source agency (BLS, ECB, BOE, BOJ, etc.) embedded on every row |
| Get rate limited at five rows | Reads ForexFactory's own JSON feed and its public archive, so runs are fast and cheap |

---

## How it works

```mermaid
flowchart LR
    A[Date range or preset] --> B{Weekly range?}
    B -- "current week" --> C[Fetch ForexFactory<br/>official JSON feed]
    B -- "past weeks, months, custom" --> C2[Archived copies of<br/>the same feed]
    B -- "detail or actuals" --> D[Open public HTML calendar<br/>no auth needed]
    C --> E[Parse impact, currency, time<br/>forecast, previous]
    D --> E
    E --> F[Push one row per event]
    F --> G[(JSON CSV Excel API)]
```

The actor reads ForexFactory's own public weekly JSON feed over plain HTTP. Past weeks (last week, this month, custom spans) come from our archive of that same feed, one copy per week going back to May 2026, so a typical run needs no browser and no proxy and returns in seconds. Only per event detail pages and released actuals need the public HTML calendar page, opened with a browser. Both paths emit the exact same row schema, so it does not matter which one served your run. Every row carries an ISO 8601 timestamp with the source timezone offset.

---

## What you get per row

```mermaid
flowchart LR
    R[Event row] --> R1[Identity<br/>eventId url title]
    R --> R2[Schedule<br/>date time timestamp currency impact]
    R --> R3[Numbers<br/>actual forecast previous revised unit]
    R --> R4[Context<br/>source frequency description]
```

Pipe straight into a release surprise dashboard, a candle move attribution sheet, or a daily macro brief.

---

## Quick start

**Pull this week's high and medium impact USD events**

```json
{
  "range": "this_week",
  "currencies": ["USD"],
  "impactLevels": ["high", "medium"]
}
```

**Sweep next month for all G7 currencies**

```json
{
  "range": "next_month",
  "currencies": ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF"],
  "impactLevels": ["high", "medium"]
}
```

**Custom range with full event detail**

```json
{
  "range": "custom",
  "startDate": "2026-05-01",
  "endDate": "2026-05-31",
  "impactLevels": ["high"],
  "includeDetail": true
}
```

---

## Sample output

```json
{
  "eventId": "20260509-USD-non-farm-employment-change",
  "url": "https://www.forexfactory.com/calendar?day=may9.2026#detail=143829",
  "date": "2026-05-09",
  "time": "08:30",
  "timestamp": "2026-05-09T08:30:00",
  "displayTimezone": "America/New_York",
  "currency": "USD",
  "impact": "high",
  "title": "Non-Farm Employment Change",
  "actual": "175K",
  "actualNumeric": 175000,
  "forecast": "200K",
  "forecastNumeric": 200000,
  "previous": "236K",
  "previousNumeric": 236000,
  "revised": "228K",
  "revisedNumeric": 228000,
  "unit": "K",
  "source": "Bureau of Labor Statistics",
  "frequency": "Released monthly",
  "description": "Change in the number of employed people during the previous month, excluding the farming industry...",
  "isAllDay": false,
  "scrapedAt": "2026-05-10T09:30:00.000Z"
}
```

---

## Who uses this

| Role | Use case |
|---|---|
| FX trader | Price in NFP, CPI, FOMC ahead of the release window |
| Equity desk | Track macro alongside earnings season for cross-asset signals |
| Fixed income analyst | Model rate decisions, GDP, inflation prints across central banks |
| Macro newsletter | Ship a daily brief of high impact events with forecasts |
| Sentiment quant | Join release surprise versus consensus to subsequent candle moves |
| Crypto desk | Watch FOMC and SPR releases for risk regime shifts |
| Algo dev | Avoid running a strategy through high impact event windows |

---

## Input reference

| Field | Type | What it does |
|---|---|---|
| `range` | string | today, tomorrow, yesterday, this_week, next_week, last_week, this_month, next_month, custom. |
| `startDate` | string | YYYY-MM-DD. Required when range is custom. |
| `endDate` | string | YYYY-MM-DD. Required when range is custom. Max span 30 days. |
| `currencies` | string[] | ISO codes to include. Empty pulls every currency. |
| `impactLevels` | string[] | high, medium, low, holiday. Default high+medium. |
| `includeDetail` | boolean | Fetch each event's detail page for description, source, frequency. Detail is fetched for the first 50 matched events per run; the rest return without detail. Default false. |
| `maxEvents` | integer | Stop after this many event rows. Default 1000. |
| `concurrency` | integer | Pages processed in parallel. Three is the safe default. |
| `proxyConfiguration` | object | Optional Apify datacenter proxy or your own proxy URLs. Residential and SERP groups are ignored. |

---

## API call

```bash
curl -X POST \
  "https://api.apify.com/v2/acts/YOUR_USER~forexfactory-economic-calendar/runs?token=YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "range": "this_week",
    "currencies": ["USD", "EUR"],
    "impactLevels": ["high"]
  }'
```

---

## Pricing

The first 2 event rows per run are free so you can validate output before paying. After that, each event row is charged by impact: **$0.005** per high-impact event, **$0.002** per medium-impact event, **$0.001** per low-impact or holiday row. No add-on charges.

---

## FAQ

### What timezone are the times in?

The `time` and `timestamp` fields use ForexFactory's display timezone, which defaults to America/New_York (Eastern Time) for unauthenticated visitors. The exact zone in effect is returned on every row as `displayTimezone`. Convert downstream with the IANA zone string and a date library if your pipeline needs UTC.

### Does a month or custom range work?

Yes. Since December 2026 past weeks are served from our archive of ForexFactory's weekly feed (back to May 2026), so last week, this month and custom ranges return the scheduled events with forecast and previous values. Weeks that have not started yet are not in the feed; the run says so in a free note row and charges only for the rows it returns.

### How accurate is the actual value?

The weekly feed carries forecast and previous, not the released actual, so `actual` is null on feed and archive rows. With `includeActuals` or `includeDetail` the actor tries the calendar page, which ForexFactory often blocks from cloud IPs; if it is blocked the run falls back to the feed rows and says so, and nothing extra is charged. For released actuals with history, use [Economic Calendar: Actual vs Forecast](https://apify.com/scrapemint/economic-calendar-scraper).

### What does revised mean?

When a release agency revises the prior period's number after the fact, ForexFactory shows both the original previous value and the revised value. The actor returns both as `previous` and `revised`.

### Can I pull a year of history?

Yes, but split it into monthly windows. The actor caps a single custom range at 30 days to keep request latency predictable. Schedule sequential runs per month and concatenate the dataset.

### What about all-day events like bank holidays?

The actor sets `isAllDay: true` and leaves `time` and `timestamp` null for events that ForexFactory marks as all day or tentative.

### How fresh is the data?

Each run reads the latest weekly feed, so forecast changes show up as soon as ForexFactory publishes them. For released actuals in near real time, pair it with [Economic Calendar: Actual vs Forecast](https://apify.com/scrapemint/economic-calendar-scraper).

### Is pulling ForexFactory allowed?

This actor reads HTML any anonymous web visitor can see. Respect ForexFactory's terms and rate limit sensibly. Do not redistribute personal data you have no lawful basis to process.

## Run it on a schedule

Most people run this every Monday for the week ahead, plus every 15 minutes on release days. In Apify Console open the actor, go to **Schedules**, and pick the interval with your saved input. Each run adds a fresh snapshot, so over time you build an actual-vs-forecast history. Send every run to Google Sheets, Slack, Telegram or your own webhook under **Integrations**, or start runs from code:

```bash
curl -X POST "https://api.apify.com/v2/acts/scrapemint~forexfactory-economic-calendar/runs?token=YOUR_TOKEN" -H "Content-Type: application/json" -d '{}'
```

## Related actors

- [Economic Calendar: Actual vs Forecast, 20+ Countries](https://apify.com/scrapemint/economic-calendar-scraper): a second calendar source with parsed numbers, surprise and years of history
- [CFTC Commitments of Traders (COT) Tracker](https://apify.com/scrapemint/cftc-cot-tracker): weekly futures positioning by trader type
- [Central Bank Interest Rates: Policy Rates and Rate Changes](https://apify.com/scrapemint/central-bank-policy-rates): every central bank rate and change
- [Currency Exchange Rates: Live & History for 160+ Currencies](https://apify.com/scrapemint/currency-exchange-rates-scraper): FX rates to line up with each release
- [TradingView Ideas Intelligence Feed (No Login)](https://apify.com/scrapemint/tradingview-ideas-scraper): what traders are posting about each pair
