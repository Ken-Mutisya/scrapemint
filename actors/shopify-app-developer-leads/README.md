# Shopify App Store Scraper: Apps, Reviews & Leads

**New, Dec 17 2026: app reviews.** Paste any app's App Store link (or find apps by keyword), turn on **Include reviews**, and get every merchant review: stars, date, text, store name and country, how long they've used the app, and the developer's reply. Filter to 1-2 star reviews for complaints, newest first for monitoring.

Turn the Shopify App Store into a B2B lead list. Search by keyword and get, for every app, the developer's **public support email**, developer name and partner page, company website, app name, rating, review count, and pricing. One lead per app.

Shopify app developers are a captive market for tooling, agencies, and review/ASO services. The support email is published on the listing, so leads are reachable with no guessing and no API key.

Example: the newest 1 and 2 star reviews of two apps:

```json
{
  "appUrls": ["https://apps.shopify.com/klaviyo-email-marketing", "judgeme"],
  "includeReviews": true,
  "maxReviewsPerApp": 200,
  "reviewSort": "newest",
  "reviewRatings": ["1", "2"]
}
```

One row per review (`rowType: "review"`):

```json
{
  "rowType": "review",
  "appName": "Klaviyo: Email Marketing & SMS",
  "appHandle": "klaviyo-email-marketing",
  "reviewId": "2458448",
  "rating": 1,
  "date": "2026-12-11",
  "edited": false,
  "text": "The account cannot be accessed or recovered, and charges have been incurred without our knowledge...",
  "storeName": "LEMMO",
  "storeCountry": "Germany",
  "timeUsingApp": "About 4 years using the app",
  "developerReply": "Thank you for sharing your feedback. We're sorry to hear about the difficulties...",
  "developerReplyDate": "2026-12-11",
  "reviewUrl": "https://apps.shopify.com/klaviyo-email-marketing/reviews/2458448"
}
```

Uses for reviews: competitor research (what merchants complain about), review monitoring for your own app, finding unhappy merchants of a rival app, and sentiment analysis.

## Who buys this

- **Tool and SDK vendors** selling to Shopify app developers.
- **Agencies** offering development, design, and ASO to app makers.
- **App review, localization, and marketing services.**

## How it works

1. It loads the App Store sitemap (all app handles) and name-matches your keywords, prioritising exact and prefix matches.
2. It opens each app page and extracts the developer support email, developer name, company website, rating, reviews, and pricing.
3. Each app is scored and tiered, then pushed as one lead.

## Output

One row per app (`rowType: "app"`):

```json
{
  "name": "Klaviyo: Email Marketing & SMS",
  "handle": "klaviyo-email-marketing",
  "url": "https://apps.shopify.com/klaviyo-email-marketing",
  "developerName": "Klaviyo",
  "partnerUrl": "https://apps.shopify.com/partners/klaviyo",
  "supportEmail": "support@klaviyo.com",
  "website": "https://klaviyo.com",
  "rating": 4.7,
  "reviewCount": 2915,
  "pricing": "Free to install",
  "tier": "qualified_lead"
}
```

## Tiers and pricing

Pay per app. The first `qualified_lead` per run is free so you can validate output.

| Tier | Meaning | Price |
| --- | --- | --- |
| `listing` | App data, no public email or website | $0.01 |
| `lead` | A public support email or a company website | $0.02 |
| `qualified_lead` | A support email and reviews at or above the bar | $0.05 |
| `review` | One merchant review (Include reviews on) | $0.001 from Jan 2, 2027 |

Reviews: **$0.001 per review** from January 2, 2027 (free until then).

Discovery is the keyless sitemap and app pages are light HTML, so runs are fast and a single run can return thousands of leads.

## Input

| Field | Default | Notes |
| --- | --- | --- |
| `appUrls` | `[]` | Specific apps: App Store links or handles. |
| `keywords` | `[]` | Terms matched against app handles. |
| `maxLeads` | `200` | Cap total leads per run. |
| `maxPerKeyword` | `80` | Apps per keyword (exact/prefix first). |
| `minReviews` | `0` | Drop apps below this review count. |
| `qualifiedMinReviews` | `10` | Review bar for the qualified_lead tier. |
| `requireEmail` | `false` | Only keep apps with a support email. |
| `includeReviews` | `false` | Also collect each app's reviews. |
| `maxReviewsPerApp` | `100` | Reviews per app. |
| `reviewSort` | `newest` | `newest` or `relevance`. |
| `reviewRatings` | `[]` | Only these star ratings, e.g. `["1","2"]`. |

## Notes

- Keywords match the app handle (URL slug), so use core terms (email, upsell, subscription) rather than long phrases.
- `minReviews` and `requireEmail` apply to keyword matches, not to apps you list in `appUrls`.
- Respect the App Store terms and applicable outreach laws when contacting developers.
