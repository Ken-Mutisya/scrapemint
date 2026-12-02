# Bloomberg Headlines Feed: Latest News by Keyword

Get the **latest ~500 Bloomberg headlines** with **publish time, section and link**, filtered by **keyword** (whole words: "oil" will not match "turmoil") or section, with an **only-new mode** that turns it into a news alert on a schedule. No account, no API key.

**Headlines and links only.** Bloomberg articles are paywalled, so the actor never returns article text. It is a fast, cheap way to know *what* Bloomberg just published, as soon as it does.

## What you get (one row per headline)

| Field | Example |
| --- | --- |
| `headline` | Kenya Starts First Oil at Ex-Tullow Fields After 15 Years |
| `publishedAt` | 2026-12-02T11:06:00Z |
| `updatedAt` | last modification time |
| `section` | news, opinion, newsletter, feature, live blog |
| `matchedKeywords` | ["oil"] |
| `url` | link to the article on bloomberg.com |

## Example inputs

Everything from the last 24 hours:

```json
{ "hoursBack": 24 }
```

An alert feed for a few topics, run every 15 minutes on a schedule:

```json
{ "keywords": ["Fed", "Nvidia", "oil", "China", "tariff"], "onlyNew": true, "hoursBack": 0 }
```

News only, no opinion:

```json
{ "sections": ["news"], "excludeKeywords": ["podcast"] }
```

## Who uses it

- **Traders**: an alert the moment Bloomberg runs a headline on a ticker, commodity or central bank.
- **News and research teams**: a clean log of what Bloomberg covered and when.
- **AI agents and dashboards**: headlines to summarise or classify, with the link for a human to follow.

Pipe the output to Slack, email or a webhook with Apify integrations.

## Pricing

**$0.001 per headline.** The first headline of every run is free. A run with no matches returns a free note. A 15-minute keyword alert usually returns a handful of headlines per run, so a full day costs a few cents.

## FAQ

**How far back does it go?** The feed holds the latest ~500 stories, about two days of Bloomberg output.

**Why no article text?** Bloomberg articles are behind a paywall and bot protection. Headlines, times and links come from Bloomberg's public news sitemap.

## Related actors

- [Google News Scraper (No Login)](https://apify.com/scrapemint/google-news-scraper): headlines from every outlet
- [SEC 8-K Tracker: Earnings, Exec Changes, M&A, Cyber Events](https://apify.com/scrapemint/sec-8k-event-tracker): the filings behind the news
- [ForexFactory Economic Calendar Feed](https://apify.com/scrapemint/forexfactory-economic-calendar)
- [Truth Social Scraper & Monitor](https://apify.com/scrapemint/truth-social-monitor)
