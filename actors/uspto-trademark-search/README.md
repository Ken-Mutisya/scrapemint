# USPTO Trademark Search & New Filings with Contacts

Search the **US trademark register** by word, owner, class or filing date, or pull **every new trademark application** as it lands. Each row has the mark, status, dates, Nice classes, goods and services, the owner and their address, the attorney, and the **correspondent email** from the USPTO status record. Official USPTO data, no API key, no login.

About **2,500 new trademark applications** are filed every day, about 50,000 a month. Each one is a business launching a brand: a clothing line, a coffee shop, an app, a supplement. This actor turns that stream into a list you can filter and schedule.

## Who uses it

- **Lead generation**: new brand owners need logos, packaging, websites, Shopify stores, manufacturing, insurance, accountants and lawyers. Filter by class (25 for clothing, 30 for coffee and food, 9 for apps) and run it daily.
- **Trademark watch**: get told when someone files a mark that contains your brand's words.
- **Competitor tracking**: list every mark a company has filed, including new product names before launch.
- **Clearance research**: check whether a name is taken, live or dead, and in which classes.

## Input examples

New clothing brands filed in the last 3 days, businesses only:

```json
{ "internationalClasses": ["25"], "filedWithinDays": 3, "excludeIndividuals": true, "maxItems": 500 }
```

Watch for marks containing your words, daily, only new ones:

```json
{ "searchTerms": ["your brand"], "status": "live", "onlyNew": true }
```

Everything one company has filed:

```json
{ "ownerNames": ["Tesla"], "includeContacts": false, "maxItems": 1000 }
```

With no criteria at all, the actor returns the filings of the last 3 days.

## Output example

```json
{
  "serialNumber": "97858839",
  "registrationNumber": "7812108",
  "mark": "SUNDAY CLUB",
  "markType": "TRADEMARK, SERVICE MARK",
  "status": "REGISTERED",
  "live": true,
  "filedDate": "2023-03-27",
  "registrationDate": "2025-05-27",
  "internationalClasses": ["016", "035"],
  "goodsAndServices": [
    "IC 016: Printed publications, namely, books, workbooks, pamphlets, handouts in the field of games and puzzles.",
    "IC 035: Online and pop-up retail store services featuring games, books, clothing, drinkware, and bags."
  ],
  "ownerName": "Black King Games LLC",
  "ownerEntity": "LIMITED LIABILITY COMPANY",
  "ownerCity": "Brooklyn",
  "ownerStateCountry": "New York, UNITED STATES",
  "ownerAddress": "7014 13th Avenue, Suite 202, Brooklyn, New York 11228, UNITED STATES",
  "attorney": "Heather Smith-Carra",
  "correspondentName": "Heather Smith-Carra",
  "correspondentEmails": ["hsmith@bannerwitcoff.com"],
  "tsdrUrl": "https://tsdr.uspto.gov/#caseNumber=97858839&caseType=SERIAL_NO&searchType=statusSearch"
}
```

Other fields: `drawingType`, `statusCode`, `registered`, `registrationDate`, `publishedForOppositionDate`, `abandonedDate`, `cancelledDate`, `firstUseDate`, `firstUseInCommerceDate`, `filingBasis`, `disclaimer`, `designCodes`, `ownerType`, `ownerCitizenship`, `attorneyOfRecord`, `dba`, `stateOrCountryOrganized`, `lastUpdated`.

A run summary (matches in the USPTO index, rows returned, rows skipped) is saved as `SUMMARY` in the run's key-value store.

## Contacts and privacy

With `includeContacts` on (default), the actor reads each mark's public USPTO status record (TSDR) for the correspondent name and email, the attorney of record and the DBA. Marks owned by **individuals** are returned without a street address and without the contact lookup; city, state and country stay. Use `excludeIndividuals` to leave them out entirely.

The contact lookup runs about 12 marks a minute to stay within USPTO's rate limits. Turn it off for large research pulls.

## FAQ

**Where does the data come from?** The USPTO's own Trademark Search index (the one behind tmsearch.uspto.gov) and the TSDR status pages. Nothing is guessed or bought.

**How fresh are new filings?** The USPTO loads each day's applications the next morning (US Eastern), so a daily run picks up yesterday's filings.

**How many results can one run return?** Up to 50,000. Date ranges are walked one filing day at a time, so a month of filings (about 50,000) is reachable.

**Does it cover EU or other countries?** No, US federal trademarks only.

## Related actors

- [Newly Registered Domain Leads](https://apify.com/scrapemint/newly-registered-domain-leads): new websites the day they are registered
- [New Shopify Store Leads](https://apify.com/scrapemint/new-shopify-store-leads): new Shopify and WooCommerce stores
- [New Business Registration Leads](https://apify.com/scrapemint/new-business-registration-leads): new companies from state registries
