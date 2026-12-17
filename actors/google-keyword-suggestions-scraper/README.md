# Google People Also Ask & Autocomplete Scraper

**New, Dec 17 2026: People Also Ask.** Turn on **People also ask questions** and each seed also gets the questions from Google's "People also ask" box and the "People also search for" related searches, one row each. Set the depth to 2 or 3 to follow each question to the next layer of questions.

Turn one seed keyword into hundreds of real search queries people type. This Actor fans a seed out through Google (or YouTube) autocomplete with a to z suffixes, question prefixes and preposition suffixes, dedupes everything, and returns one clean row per unique suggestion. No login, no API key, no browser.

## What you get

One row per unique suggestion, with:

- `suggestion` (the query people actually type)
- `seedKeyword`, `modifier` (which expansion found it: `base`, `letter:a`, `question:how`, `preposition:vs`, ...)
- `position` (rank within its autocomplete response)
- `wordCount`, `source` (`google` or `youtube`), `language`, `country`, `scrapedAt`

People Also Ask and related search rows use the same columns, with `modifier` set to `people_also_ask` or `related_search`, `source` set to `google_people_also_ask` or `google_related_searches`, plus:

- `isQuestion` (true for People Also Ask)
- `depth` (1 = on the seed's own results page, 2-3 = found by following a question)
- `parentQuery` (the search whose page showed it)

A single seed with default settings typically yields 200 to 400 unique suggestions.

## Input

- `keywords` (seed keywords, each expanded separately)
- `source` (Google Search or YouTube Search suggestions)
- `language`, `country` (e.g. `en` / `us`, `de` / `de`)
- `expandLetters`, `expandDigits`, `expandQuestions`, `expandPrepositions`
- `maxRowsPerKeyword`, `maxRows`
- `includePeopleAlsoAsk`, `paaDepth` (1-3), `maxPaaQuestionsPerKeyword`, `includeRelatedSearches`
- `includeAutocomplete` (turn off for People Also Ask only)

## Example input

```json
{
  "keywords": ["project management software", "crm"],
  "language": "en",
  "country": "us"
}
```

People Also Ask questions two layers deep, plus related searches, without autocomplete:

```json
{
  "keywords": ["project management software"],
  "includePeopleAlsoAsk": true,
  "paaDepth": 2,
  "includeAutocomplete": false
}
```

Sample rows from that run:

```json
[
  { "suggestion": "What are the big 3 in project management?", "modifier": "people_also_ask", "isQuestion": true, "depth": 1, "parentQuery": "project management software" },
  { "suggestion": "Best project management software for small teams", "modifier": "related_search", "isQuestion": false, "depth": 2, "parentQuery": "What is the most used project management software?" },
  { "suggestion": "Is MS Project free with Office 365?", "modifier": "people_also_ask", "isQuestion": true, "depth": 2, "parentQuery": "Does Microsoft 365 have project management?" }
]
```

YouTube content research:

```json
{
  "keywords": ["sourdough bread"],
  "source": "youtube",
  "expandQuestions": true
}
```

## Uses

- Keyword research: long tail queries that keyword tools miss or charge for
- Content planning: the `question:` and People Also Ask rows are ready made article and FAQ topics
- SEO: see which questions Google pairs with your keyword, and target them with FAQ sections and headings
- YouTube video research with `source: youtube`

## Pricing

Pay per row. The first row of every run is free so you can validate output before you scale up. A full default expansion of one seed costs about 20 to 40 cents. People Also Ask and related search rows are priced the same as suggestions: depth 1 gives about 10 rows per seed, depth 2 about 40.

## Notes

- Suggestions come from Google's public autocomplete endpoint, the same one the search box uses, so rows reflect what real users type right now in your chosen language and country.
- Requests are paced and the Actor stops early with results if the endpoint starts rate limiting, so a blocked run never spins compute.
- Autocomplete is a suggestion source, not a volume source; it does not include search volumes. Feed rows into Trends or your SEO tool for volumes.
- People Also Ask comes from Google's results page, which shows the questions but loads each answer only when clicked, so rows are the questions, not their answers.
- People Also Ask is Google only, not YouTube.
- This Actor reads only public data and never logs in.
