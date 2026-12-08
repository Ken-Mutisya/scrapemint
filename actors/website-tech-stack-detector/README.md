# Website Technology Stack Detector (BuiltWith Alternative)

Find out what any list of websites runs, without a $295/month BuiltWith plan. Give it domains, it fetches each homepage once and returns one clean row per site: the CMS, ecommerce platform, analytics and marketing tools, chat widgets, JavaScript framework, CDN, hosting, web server and payment providers, each with the evidence that matched.

> **New, Dec 2026: contacts in the same row.** Turn on `includeContacts` and every site also gets its emails, best email, phone numbers and social profile links (LinkedIn, X, Facebook, Instagram, YouTube, TikTok, GitHub), read from the homepage plus up to 2 contact or about pages. Tech stack and contacts in one lead row, no extra charge.

## What you get

One row per website, with:

- `cms`, `ecommerce` (the headline platform, e.g. `WordPress`, `Shopify`)
- `byCategory` (all detections grouped: `cms`, `ecommerce`, `analytics`, `marketing`, `framework`, `hosting`, `server`, `payments`, `security`, `media`, `testing`, `search`)
- `technologies` (every detection with its `evidence`, e.g. `html: cdn.shopify.com` or `header: x-vercel-id`)
- `techCount`, `domain`, `finalUrl`, `httpStatus`, `reachable`, `scrapedAt`
- with `includeContacts`: `emails`, `bestEmail` (prefers a role inbox on the site's own domain), `phones` (from `tel:` links), `socials` (`linkedin`, `twitter`, `facebook`, ...), `contactPagesScanned`

Detection uses a precision-first signature set (about 100 technologies): vendor-hosted asset URLs, unique JavaScript globals, vendor response headers, and session cookie names. A technology in prose text does not trigger a match.

## Input

- `websites` (domains or URLs, one row each, up to 5000 per run)
- `includeContacts` (default off): add emails, phones and social links to each row at no extra cost

## Example input

```json
{
  "websites": ["allbirds.com", "basecamp.com", "techcrunch.com"],
  "includeContacts": true
}
```

## Uses

- Segment lead lists by technology: find the Shopify stores, the HubSpot users, the WooCommerce shops
- Qualify prospects before outreach: pitch your Shopify app only to Shopify stores
- Competitor and market research: what do the top sites in a niche run
- Build outreach lists in one pass: turn on `includeContacts` to get the Shopify or HubSpot sites together with their emails and social profiles
- Pairs with the [Website Contact Scraper](https://apify.com/scrapemint/website-contact-scraper): same domain list in, contacts from one, tech stack from the other, join on domain

## Pricing

Pay per detection row, $0.01 each, contacts included. A site only costs money when it yields at least one detected technology; unreachable or zero-detection sites are free. The first detection row of every run is free so you can validate output before you scale up.

## Notes

- Each site gets one polite homepage request, no crawling (plus up to 2 contact or about pages when `includeContacts` is on). Tools loaded only on inner pages will not show.
- Signatures favor precision over recall: a match means the vendor asset, header, or cookie is actually present. Client-rendered pages can hide some HTML signatures, but headers and cookies still work.
- Sites behind aggressive bot protection may be unreachable; those rows are free and marked `reachable: false`.
- This Actor reads only public data and never logs in.

## Related actors

- [Website Contact Scraper: Emails, Phones & Social Profiles](https://apify.com/scrapemint/website-contact-scraper): emails and phones for the same domains
- [Company Email Finder: People, Titles & Email Pattern](https://apify.com/scrapemint/company-email-finder): named people, titles and the email pattern at each company
- [SaaS Customer Finder: Companies Using Any Tool](https://apify.com/scrapemint/saas-customer-finder): find companies using a tool, then check their full stack here
- [DNS Records Checker: Full DNS Report for Any Domain](https://apify.com/scrapemint/dns-records-checker): mail provider, SPF and DMARC for each domain
