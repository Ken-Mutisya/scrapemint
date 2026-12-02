# Scrapemint

**Pay per use data actors on [Apify](https://apify.com/scrapemint).** Each one turns a public source into something you can act on: B2B leads, an early financial signal, or a clean dataset. You run it, you pay per result, no subscription.

- Full catalog and runs: https://apify.com/scrapemint
- Community and new drops: https://discord.gg/Ed2VNSHbr
- Build notes and write ups: https://dev.to/scrapemint

```mermaid
flowchart LR
  S[Public source] --> A[Scrapemint actor]
  A --> L[Leads]
  A --> F[Financial signals]
  A --> D[Clean dataset]
  A -. chained .-> P[Pipeline actor] --> O[Enriched output]
```

## Use from Claude, Cursor and other AI agents (MCP)

Four ready-made MCP servers run on Apify's hosted MCP server. Paste the URL into any client that speaks Streamable HTTP and sign in with Apify (OAuth), or send `Authorization: Bearer <APIFY_TOKEN>`. Each tool bills per result on your own Apify account.

| Server | Tools | Listing |
| --- | --- | --- |
| Scrapemint Market Data | economic calendar, Kalshi, Polymarket, sports odds, SEC Form 4 and 8-K, earnings calls, TradingView ideas, DEX tokens | [![Scrapemint Market Data MCP connector](https://glama.ai/mcp/connectors/io.github.Ken-Mutisya/scrapemint-market-data/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.Ken-Mutisya/scrapemint-market-data) |
| Scrapemint Lead Data | tech stack, company enrichment, email finder, LinkedIn jobs, new Shopify stores, Twitch streamers, FMCSA carriers, Florida new businesses, contractor licenses, journalist requests | [![Scrapemint Lead Data MCP connector](https://glama.ai/mcp/connectors/io.github.Ken-Mutisya/scrapemint-lead-data/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.Ken-Mutisya/scrapemint-lead-data) |
| Scrapemint Web Research | Wayback history, keyword ideas, SEO audit, domain authority, company logos, GitHub issues, deed transfers | Official MCP Registry: `io.github.Ken-Mutisya/scrapemint-web-research` |
| Scrapemint Betting & FX Data | Flashscore scores and odds, horse racing, football xG, historical closing odds, forex retail sentiment, Pinnacle lines, player props, CFTC COT, central bank rates | Official MCP Registry: `io.github.Ken-Mutisya/scrapemint-betting-data` |

Full endpoint URLs: [official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=scrapemint).

## Catalog

<!-- CATALOG:START -->

There are **335** actors live right now, and a new one ships every few days.

### Lead generation

- [SaaS Customer Finder: Companies Using Any Tool](https://apify.com/scrapemint/saas-customer-finder)
- [Open Source Maintainer Leads: npm & PyPI](https://apify.com/scrapemint/oss-maintainer-leads)
- [Google Play Developer Lead Scraper](https://apify.com/scrapemint/google-play-developer-leads)
- [Apple App Store Developer Leads](https://apify.com/scrapemint/apple-app-developer-leads)
- [WordPress Plugin & Theme Developer Leads](https://apify.com/scrapemint/wordpress-plugin-developer-leads)
- [Shopify App Store Developer Leads](https://apify.com/scrapemint/shopify-app-developer-leads)
- [Amazon Seller Leads: Business Name, Address & Ratings](https://apify.com/scrapemint/amazon-seller-leads)
- [Chrome Extension Developer Leads: Publisher Contacts](https://apify.com/scrapemint/chrome-extension-developer-leads)
- [VS Code Extension Developer Leads: Publisher Contacts](https://apify.com/scrapemint/vscode-extension-developer-leads)
- [Steam Game Studio Lead Scraper](https://apify.com/scrapemint/steam-game-studio-leads)
- [Twitch Streamer Leads Scraper: Contacts by Game & Followers](https://apify.com/scrapemint/twitch-streamer-leads)
- [Kick Streamer Leads: Emails, Socials & Followers by Category](https://apify.com/scrapemint/kick-streamer-leads)
- [Podcast Host Lead Scraper](https://apify.com/scrapemint/podcast-host-leads)
- [Y Combinator Startup Lead Scraper](https://apify.com/scrapemint/yc-startup-leads)
- [Funded Startup Leads: New SEC Form D Raises + Contacts](https://apify.com/scrapemint/funded-startup-lead-pipeline)
- [Hacker News Who is Hiring Company Leads](https://apify.com/scrapemint/hn-hiring-company-leads)
- [Local Business Leads: Google Maps + Website Emails](https://apify.com/scrapemint/local-lead-pipeline)
- [Lead Enrichment: Domain to Emails, Phones & Socials](https://apify.com/scrapemint/lead-enrichment-pipeline)
- [Fast-Hiring Company Leads: Indeed Jobs + Contact Emails](https://apify.com/scrapemint/hiring-velocity-pipeline)
- [Buyer Intent Leads: People Asking for Tools on Reddit & HN](https://apify.com/scrapemint/buyer-intent-radar-pipeline)
- [Reddit Lead Monitor: Subreddit and Keyword Alert Feed](https://apify.com/scrapemint/reddit-lead-monitor)
- [Hacker News Keyword Alert Monitor and Lead Feed](https://apify.com/scrapemint/hn-lead-monitor)
- [Stack Overflow Question Monitor and Tag Alert Feed](https://apify.com/scrapemint/stackoverflow-lead-monitor)
- [Upwork Jobs Scraper: Filter by Budget, Client & Keyword](https://apify.com/scrapemint/upwork-opportunity-alert)
- [Google Maps Local Business Lead Finder, Places and Contacts](https://apify.com/scrapemint/google-maps-scraper)
- [LinkedIn Hiring Tracker Pro and Recruiter Contact Finder](https://apify.com/scrapemint/linkedin-jobs-scraper-pro)
- [LinkedIn Open Roles by Company: Hiring Count & Change](https://apify.com/scrapemint/linkedin-company-hiring-tracker)
- [Hiring Activity by Company: Greenhouse & Lever Open Roles](https://apify.com/scrapemint/ats-hiring-signal-tracker)
- [Website Contact Scraper: Emails, Phones & Social Profiles](https://apify.com/scrapemint/website-contact-scraper)
- [Company Email Finder: People, Titles & Email Pattern](https://apify.com/scrapemint/company-email-finder)
- [Aircraft Owner Leads: FAA Registration Lookup](https://apify.com/scrapemint/aircraft-owner-leads)
- [Building Permit Leads Scraper: New Permits by City & Trade](https://apify.com/scrapemint/building-permit-leads)
- [Healthcare Provider Leads Scraper: NPI Contacts by Specialty](https://apify.com/scrapemint/healthcare-provider-leads)
- [FDA Medical Device Manufacturer Leads: Registered Firms](https://apify.com/scrapemint/fda-device-manufacturer-leads)
- [Restaurant Inspection Leads: Health Violations by City](https://apify.com/scrapemint/restaurant-inspection-leads)
- [Nonprofit Leads Scraper: IRS 990 Revenue, Assets & Contacts](https://apify.com/scrapemint/nonprofit-leads-scraper)
- [New Business Registration Leads: Fresh LLC & Corp Filings](https://apify.com/scrapemint/new-business-registration-leads)
- [FMCSA Trucking Carrier Leads: New DOT Carriers](https://apify.com/scrapemint/fmcsa-trucking-carrier-leads)
- [Florida Sunbiz New Business Leads: Daily LLC Filings](https://apify.com/scrapemint/florida-sunbiz-new-business-leads)
- [Contractor License Lookup: WA, OR, TX, NY Leads](https://apify.com/scrapemint/contractor-license-lookup)
- [Newly Registered Domain Leads: Daily New Domains by Keyword](https://apify.com/scrapemint/newly-registered-domain-leads)
- [New Shopify Store Leads: Fresh Stores Daily with Emails](https://apify.com/scrapemint/new-shopify-store-leads)
- [Company Enrichment API: Domain to Company Data](https://apify.com/scrapemint/company-enrichment)
- [Government Contract Winner Leads: New Federal Contract Awards](https://apify.com/scrapemint/government-contract-winner-leads)
- [Skool Community Finder: Owner Leads, Members & Prices](https://apify.com/scrapemint/skool-community-finder)
- [Europages Scraper: European B2B Suppliers, Phones & VAT IDs](https://apify.com/scrapemint/europages-supplier-scraper)
- [BBB Business Leads: Phones, Ratings & Accreditation](https://apify.com/scrapemint/bbb-business-leads)
- [UK Companies House Scraper: New Companies & Directors](https://apify.com/scrapemint/uk-companies-house-scraper)
- [SAM.gov Contract Opportunities Scraper: Federal Bids](https://apify.com/scrapemint/sam-gov-contract-opportunities)
- [Impressum Scraper: German Company Contacts & Directors](https://apify.com/scrapemint/german-impressum-scraper)
- [Trade Show Exhibitor List Scraper: Map Your Show](https://apify.com/scrapemint/trade-show-exhibitor-scraper)

### Financial signals & SEC filings

- [Congress Stock Trades Tracker: House STOCK Act Filings](https://apify.com/scrapemint/congress-stock-trades)
- [SEC Form 4 Insider Trading Tracker: Every Insider Buy and Sell](https://apify.com/scrapemint/sec-form4-insider-tracker)
- [SEC 8-K Tracker: Earnings, Exec Changes, M&A, Cyber Events](https://apify.com/scrapemint/sec-8k-event-tracker)
- [SEC 13F Whale Tracker: New Buys, Adds, Trims, Exits](https://apify.com/scrapemint/sec-13f-whale-tracker)
- [SEC Company Filings Feed: Every Filing by Ticker](https://apify.com/scrapemint/sec-company-filings-feed)
- [SEC Filing Full-Text Search Scraper](https://apify.com/scrapemint/sec-filing-fulltext-scraper)
- [Insider Buying + Major 8-K Events: SEC Form 4 Signals](https://apify.com/scrapemint/sec-insider-conviction-pipeline)
- [Activist Investor Alerts: 13D/13G Filings + Insider Buying](https://apify.com/scrapemint/activist-stake-catalyst-pipeline)
- [Stock Buyback Alerts: Share Repurchases + Insider Buying](https://apify.com/scrapemint/buyback-insider-conviction-pipeline)
- [SEC 8-K Event Alerts + Insider Buying by Stock](https://apify.com/scrapemint/corporate-catalyst-pipeline)
- [Insider Buying + Reddit & Hacker News Buzz by Stock](https://apify.com/scrapemint/smart-money-buzz-pipeline)
- [SEC 8-K Events + Reddit & Hacker News Buzz by Stock](https://apify.com/scrapemint/event-buzz-radar-pipeline)
- [FDA Approvals + Insider Buying by Stock](https://apify.com/scrapemint/fda-approval-catalyst-pipeline)
- [Biotech Stock Signals: Clinical Trials + Insider Buying](https://apify.com/scrapemint/clinical-catalyst-pipeline)
- [Federal Contract Winners + Insider Buying by Stock](https://apify.com/scrapemint/federal-contract-momentum-pipeline)
- [Economic Calendar + Trader Positioning & Prediction Odds](https://apify.com/scrapemint/macro-event-edge-pipeline)
- [Trending Software Finder: Rising GitHub Repos + HN Buzz](https://apify.com/scrapemint/emerging-launch-radar-pipeline)
- [Upcoming Insider Stock Sales: SEC Form 144 Notices](https://apify.com/scrapemint/insider-planned-stock-sales)
- [Institutional Ownership Tracker: Who Owns a Stock](https://apify.com/scrapemint/institutional-ownership-tracker)
- [Short Selling Data Tracker (FINRA)](https://apify.com/scrapemint/short-selling-data-tracker)
- [CFTC Commitments of Traders (COT) Tracker](https://apify.com/scrapemint/cftc-cot-tracker)

### Stocks & markets

- [Stock Market Price History Scraper](https://apify.com/scrapemint/stock-price-history-scraper)
- [Stock Market Fundamentals Scraper](https://apify.com/scrapemint/stock-market-fundamentals-scraper)
- [Yahoo Finance Scraper: Quotes, Fundamentals & Movers](https://apify.com/scrapemint/yahoo-finance-scraper)
- [Stocktwits Scraper: Messages, Sentiment & Trending](https://apify.com/scrapemint/stocktwits-scraper)
- [Stock Earnings Calendar Scraper](https://apify.com/scrapemint/stock-earnings-calendar-scraper)
- [Stock Earnings Estimates & Results: EPS Forecast vs Actual](https://apify.com/scrapemint/stock-earnings-estimates)
- [Earnings Call Transcripts: Full Text by Ticker or Date](https://apify.com/scrapemint/earnings-call-transcripts)
- [Stock Analyst Ratings: Price Targets, Upgrades & Downgrades](https://apify.com/scrapemint/stock-analyst-ratings)
- [Stock Dividend Calendar Scraper](https://apify.com/scrapemint/stock-dividend-calendar-scraper)
- [US Stock Market Movers & Screener](https://apify.com/scrapemint/stock-market-movers)
- [Stock Options Scraper: Unusual Activity, IV & Open Interest](https://apify.com/scrapemint/stock-options-scraper)
- [Options Max Pain & Gamma Exposure (GEX) Levels](https://apify.com/scrapemint/options-max-pain-gamma-exposure)
- [Earnings Expected Move: Options-Implied Moves](https://apify.com/scrapemint/earnings-expected-move)
- [Stock Trading Halts: Why a Stock Is Halted and When It Resumes](https://apify.com/scrapemint/stock-trading-halts-tracker)
- [Premarket & After-Hours Stock Prices: Gaps Before the Open](https://apify.com/scrapemint/premarket-after-hours-prices)
- [IPO Calendar Scraper](https://apify.com/scrapemint/ipo-calendar-scraper)
- [ETF & Mutual Fund Holdings: Every Stock a Fund Owns](https://apify.com/scrapemint/fund-etf-holdings)
- [Finviz Stock Screener Scraper: 100+ Fields, Any Filter](https://apify.com/scrapemint/finviz-stock-screener)
- [TradingView Stock Screener Scraper (No Login)](https://apify.com/scrapemint/tradingview-stock-screener-scraper)
- [TradingView Ideas Intelligence Feed (No Login)](https://apify.com/scrapemint/tradingview-ideas-scraper)
- [ASX Company Announcements and Data Tracker (Australia)](https://apify.com/scrapemint/asx-announcements-tracker)
- [Commodity Futures Prices: Gold, Oil, Grains and Rates](https://apify.com/scrapemint/commodity-futures-settlements)
- [Credit Spreads, VIX & Financial Stress: Market Risk Data](https://apify.com/scrapemint/credit-spreads-market-stress)
- [Treasury Auction Results Scraper](https://apify.com/scrapemint/treasury-auction-results)

### Crypto

- [Crypto Market Data Scraper (No Login)](https://apify.com/scrapemint/crypto-market-data-scraper)
- [Crypto Fear & Greed Index, Market Cap & Trending Coins](https://apify.com/scrapemint/crypto-fear-greed-index)
- [Crypto New Coin Listings Tracker: OKX, Gate, Bitget, KuCoin](https://apify.com/scrapemint/crypto-new-listings-tracker)
- [Crypto Funding Rates & Open Interest Tracker](https://apify.com/scrapemint/crypto-funding-rates-tracker)
- [Crypto Futures vs Spot: Premium by Expiry and Annual Yield](https://apify.com/scrapemint/crypto-futures-basis-tracker)
- [Crypto Liquidations Tracker: Forced Long & Short Closeouts](https://apify.com/scrapemint/crypto-liquidations-tracker)
- [Crypto Long/Short Ratio: Trader Positioning by Exchange](https://apify.com/scrapemint/crypto-long-short-ratio)
- [Crypto Order Book Depth: Liquidity and Slippage by Exchange](https://apify.com/scrapemint/crypto-order-book-depth)
- [Crypto Token Security Check: Honeypot, Taxes and Owner Risk](https://apify.com/scrapemint/crypto-token-security-check)
- [Crypto Whale Tracker: DEX Token Launches + Wallet Alerts](https://apify.com/scrapemint/crypto-whale-token-launch-tracker)
- [DexScreener Scraper: Trending, Boosted & New Tokens](https://apify.com/scrapemint/dexscreener-token-scraper)
- [DeFi TVL, Yields & Stablecoin Tracker](https://apify.com/scrapemint/defi-tvl-tracker)
- [Deribit Crypto Options & Derivatives Tracker](https://apify.com/scrapemint/deribit-options-tracker)
- [DEX Pool Prices: History, Liquidity and Trade Flow](https://apify.com/scrapemint/dex-pool-price-tracker)
- [Hyperliquid Data: Futures Prices, Funding Rates and Positions](https://apify.com/scrapemint/hyperliquid-data)
- [Hyperliquid Top Traders: Leaderboard, Positions & Fills](https://apify.com/scrapemint/hyperliquid-top-traders)
- [Liquidation Heatmap: CoinGlass Alternative (Hyperliquid)](https://apify.com/scrapemint/crypto-liquidation-map)
- [Bitcoin Network Data: Fees, Hashrate, Mining Pools and Blocks](https://apify.com/scrapemint/bitcoin-network-data)
- [Ethereum & Layer 2 Gas Fees: Transaction Cost by Chain](https://apify.com/scrapemint/gas-fees-by-chain)

### Economy, rates & energy

- [World Economic Indicators Scraper: GDP, Inflation & More](https://apify.com/scrapemint/world-economic-indicators-scraper)
- [European Economic Indicators: Inflation, Jobs and Growth](https://apify.com/scrapemint/european-economic-indicators)
- [Canada Economic Data: Prices, Housing, Jobs and GDP](https://apify.com/scrapemint/canada-economic-data)
- [Australia House Prices, Inflation and Wage Growth](https://apify.com/scrapemint/australia-economic-data)
- [Labor Statistics Scraper (BLS): Inflation, Jobs & Wages](https://apify.com/scrapemint/bls-labor-statistics-scraper)
- [Central Bank Interest Rates: Policy Rates and Rate Changes](https://apify.com/scrapemint/central-bank-policy-rates)
- [Fed Rate Expectations: Meeting Odds and Rate Path](https://apify.com/scrapemint/fed-rate-expectations)
- [US Treasury Yields & Interest Rates Scraper](https://apify.com/scrapemint/us-treasury-rates-scraper)
- [Government Bond Yields Worldwide: Yield Curves by Country](https://apify.com/scrapemint/government-bond-yields-worldwide)
- [SOFR & Money Market Rates: Benchmarks and Fed Operations](https://apify.com/scrapemint/money-market-rates-tracker)
- [US Loan and Mortgage Rates: Current and History](https://apify.com/scrapemint/us-loan-mortgage-rates)
- [Currency Exchange Rates: Live & History for 160+ Currencies](https://apify.com/scrapemint/currency-exchange-rates-scraper)
- [ForexFactory Economic Calendar Feed (No Login)](https://apify.com/scrapemint/forexfactory-economic-calendar)
- [Economic Calendar: Actual vs Forecast, 20+ Countries](https://apify.com/scrapemint/economic-calendar-scraper)
- [Forex Sentiment: Retail Long/Short Ratio by Broker](https://apify.com/scrapemint/forex-sentiment-tracker)
- [European Electricity Prices: Day-Ahead Rates and Power Mix](https://apify.com/scrapemint/european-electricity-prices)
- [Oil & Gas Inventory Report: Weekly Stocks and Draws](https://apify.com/scrapemint/oil-gas-inventory-report)
- [US Gas & Diesel Prices: Weekly Retail by Region and Grade](https://apify.com/scrapemint/us-gas-diesel-prices)

### Real estate & housing

- [Zillow Home Price Intelligence: Sale History, Rentals](https://apify.com/scrapemint/zillow-home-price-scraper)
- [Home Prices & Listings Scraper: Redfin Homes by Area](https://apify.com/scrapemint/home-listings-scraper)
- [US Rent and Home Price Index by Metro, City and Zip](https://apify.com/scrapemint/us-rent-home-price-index)
- [UK House Prices by Region and Property Type](https://apify.com/scrapemint/uk-house-prices)
- [Europe House Prices: Index and Change by Country](https://apify.com/scrapemint/europe-house-prices)
- [Fotocasa Scraper: Spain Property Listings & Prices](https://apify.com/scrapemint/fotocasa-scraper)
- [Rightmove Scraper: UK Property for Sale & Rent](https://apify.com/scrapemint/rightmove-scraper)
- [Property Finder Scraper: UAE, Saudi & Gulf](https://apify.com/scrapemint/property-finder-scraper)
- [Redfin Scraper: For Sale & Sold Homes, Price Changes](https://apify.com/scrapemint/redfin-scraper)
- [Property Deed Transfers: NYC, Philadelphia, Cook County](https://apify.com/scrapemint/property-deed-transfers)
- [Crexi Scraper: Commercial Real Estate Listings & Brokers](https://apify.com/scrapemint/crexi-property-scraper)

### Prediction markets, sports & betting

- [Pinnacle Odds Scraper: Sharp Lines, Fair Odds, Limits](https://apify.com/scrapemint/pinnacle-odds-scraper)
- [Polymarket Whale Tracker: Big Bets and Smart Money](https://apify.com/scrapemint/polymarket-whale-tracker)
- [Polymarket Prediction Market Tracker by Category](https://apify.com/scrapemint/polymarket-market-monitor)
- [Polymarket Trade Intelligence: Order Book and Prices](https://apify.com/scrapemint/polymarket-scraper)
- [Polymarket Top Traders: Leaderboard, Positions & Trades](https://apify.com/scrapemint/polymarket-top-traders)
- [Kalshi Prediction Market Scraper: Live Event Odds](https://apify.com/scrapemint/kalshi-prediction-market-scraper)
- [Kalshi Weather Markets: Prices vs Forecast Odds](https://apify.com/scrapemint/kalshi-weather-markets)
- [Kalshi Trades: Live Tape, Whale Trades and Price History](https://apify.com/scrapemint/kalshi-trades-tracker)
- [Prediction Market Arbitrage: Kalshi vs Polymarket vs PredictIt](https://apify.com/scrapemint/prediction-market-odds-comparison)
- [Sports Odds Scraper: DraftKings, Pinnacle & Bovada](https://apify.com/scrapemint/sports-odds-scraper)
- [Flashscore Tennis Scraper: Results, Odds & Stats Since 2005](https://apify.com/scrapemint/tennis-scraper)
- [DraftKings Odds: Line Movement, Spreads and Totals](https://apify.com/scrapemint/draftkings-odds-tracker)
- [NFL, NBA, MLB, NHL Injury Report: Status Changes](https://apify.com/scrapemint/sports-injury-tracker)
- [Sports Odds Movement and Arbitrage Tracker](https://apify.com/scrapemint/sports-odds-movement-tracker)
- [Sportsbook Odds Tracker: Moneyline, Spread and Totals](https://apify.com/scrapemint/sportsbook-odds-tracker)
- [Player Prop Bets: Odds by Player, Stat and Line](https://apify.com/scrapemint/sportsbook-player-props)
- [Underdog & Sleeper Player Props Scraper](https://apify.com/scrapemint/underdog-sleeper-player-props)
- [Sports Futures Odds: Who Is Favored to Win the Title & Awards](https://apify.com/scrapemint/sports-futures-odds)
- [Sports Betting Results: Closing Odds vs Final Scores](https://apify.com/scrapemint/sports-betting-results)
- [Sports Scores, Fixtures & Standings Scraper](https://apify.com/scrapemint/sports-scores-scraper)
- [Sports Player Stats & Rosters Scraper](https://apify.com/scrapemint/sports-player-stats-scraper)
- [Flashscore Scraper: Live Scores, Odds, xG & Match Stats](https://apify.com/scrapemint/flashscore-scraper)
- [Horse Racing Racecards & Results: UK, IRE, US Odds](https://apify.com/scrapemint/horse-racing-racecards-results)
- [Football xG Stats: xG Table & Match xG by League](https://apify.com/scrapemint/football-xg-stats)
- [Historical Football Odds & Results: Closing Lines](https://apify.com/scrapemint/historical-football-odds)
- [ESPN API & MCP: Scores, Odds, Injuries & Rosters](https://apify.com/scrapemint/espn-sports-data)
- [Public Betting Splits: % of Bets vs % of Money by Game](https://apify.com/scrapemint/public-betting-splits)
- [Transfermarkt Player Values: Market Value, Transfers, Contracts](https://apify.com/scrapemint/transfermarkt-player-values)
- [MLB Stats & Statcast: Exit Velocity, Barrels, xBA by Player](https://apify.com/scrapemint/mlb-stats-statcast)
- [Player Prop Hit Rates: Last 10 Games vs the Line](https://apify.com/scrapemint/player-prop-hit-rates)
- [Tennis Rankings & Elo: ATP, WTA, Surface Elo, Players](https://apify.com/scrapemint/tennis-rankings-elo)
- [US Sportsbook Odds: DraftKings, FanDuel, BetMGM + Kalshi](https://apify.com/scrapemint/us-sportsbook-odds-comparison)
- [UFC, MMA & Boxing Odds: Every Fight, Every Sportsbook](https://apify.com/scrapemint/ufc-mma-fight-odds)
- [Lottery Results Scraper: Powerball, Mega Millions & More](https://apify.com/scrapemint/lottery-results-scraper)

### Jobs & hiring

- [LinkedIn Jobs Scraper: Salaries, Tech Stack & Seniority](https://apify.com/scrapemint/linkedin-jobs-scraper)
- [LinkedIn Job Counts by Role & Location: Hiring Trends](https://apify.com/scrapemint/linkedin-job-market-trend-scraper)
- [Indeed Jobs Scraper: Salaries, Skills & Company Info](https://apify.com/scrapemint/indeed-jobs-scraper)
- [Google Jobs Scraper: Salaries, Apply Links, Full Descriptions](https://apify.com/scrapemint/google-jobs-scraper)
- [Dice Jobs Scraper: Tech Jobs, Salary & Skills](https://apify.com/scrapemint/dice-jobs-scraper)
- [Welcome to the Jungle Jobs Scraper (WTTJ)](https://apify.com/scrapemint/welcome-to-the-jungle-jobs-scraper)
- [XING Jobs Scraper: Salaries & Full Descriptions](https://apify.com/scrapemint/xing-jobs-scraper)
- [Reed.co.uk Jobs Scraper: UK Jobs with Salaries](https://apify.com/scrapemint/reed-jobs-scraper)
- [Layoff Tracker: WARN Notices from 7 States](https://apify.com/scrapemint/layoff-warn-tracker)
- [Career Site Jobs Search: Workday, Greenhouse, Lever +5](https://apify.com/scrapemint/ats-jobs-search)
- [Seek Jobs Scraper: Australia & NZ, Salary, Remote](https://apify.com/scrapemint/seek-jobs-scraper)
- [JobStreet & JobsDB Jobs Scraper: 6 Asian Markets](https://apify.com/scrapemint/jobstreet-jobsdb-scraper)
- [Workday Jobs Scraper: Any Company, Past the 2,000 Cap](https://apify.com/scrapemint/workday-jobs-scraper)
- [Greenhouse, Lever & Ashby Jobs Scraper: Any Company](https://apify.com/scrapemint/company-job-openings-scraper)
- [Remote Jobs Scraper: RemoteOK, Remotive, WeWorkRemotely](https://apify.com/scrapemint/remote-jobs-scraper)
- [Startup Jobs Search: Roles at Top Tech Companies](https://apify.com/scrapemint/startup-jobs-search)
- [H-1B Salary Data: Employer, Job Title and Base Pay](https://apify.com/scrapemint/h1b-salary-data)

### Reviews & reputation

- [App Store and Play Store Review Intelligence](https://apify.com/scrapemint/app-review-intelligence)
- [Google Play Reviews Scraper](https://apify.com/scrapemint/google-play-reviews-scraper)
- [TripAdvisor Review Intelligence and Hotel Reputation Monitor](https://apify.com/scrapemint/tripadvisor-review-intelligence)
- [Steam Reviews Scraper: Game Reviews & Store Data](https://apify.com/scrapemint/steam-game-review-intelligence)
- [Brand Mention Monitor: News, Reddit, HN & Telegram](https://apify.com/scrapemint/brand-mention-monitor)

### Social, news & content

- [Pinterest Scraper: Pins, Saves, Boards & Profiles](https://apify.com/scrapemint/pinterest-scraper)
- [Instagram Influencer Analyzer & Sponsored Post Tracker](https://apify.com/scrapemint/instagram-scraper)
- [YouTube Channel Intelligence Pro: Videos, Comments, Transcripts](https://apify.com/scrapemint/youtube-scraper)
- [YouTube Video & Channel Scraper](https://apify.com/scrapemint/youtube-video-scraper)
- [Bluesky Scraper: Profiles, Posts & Followers](https://apify.com/scrapemint/bluesky-scraper)
- [Telegram Channel Scraper (No Login)](https://apify.com/scrapemint/telegram-channel-scraper)
- [Substack Newsletter Scraper: Subscribers, Posts & Writers](https://apify.com/scrapemint/substack-newsletter-intelligence)
- [Medium Scraper: Articles, Claps & Full Text](https://apify.com/scrapemint/medium-scraper)
- [Twitch Scraper: Channels, Streams, Clips & VODs](https://apify.com/scrapemint/twitch-scraper)
- [Username Checker: Availability on 50 Sites](https://apify.com/scrapemint/username-checker)
- [Product Hunt Launch Tracker: New Launches and Topic Alerts](https://apify.com/scrapemint/producthunt-launch-tracker)
- [Hacker News Scraper: Stories, Comments & Search](https://apify.com/scrapemint/hacker-news-scraper)
- [Google News Scraper (No Login)](https://apify.com/scrapemint/google-news-scraper)
- [Bloomberg Headlines Feed: Latest News by Keyword](https://apify.com/scrapemint/bloomberg-headlines-feed)
- [Global News & Media Monitor (GDELT)](https://apify.com/scrapemint/global-news-media-monitor)
- [RSS Feed Scraper](https://apify.com/scrapemint/rss-feed-scraper)
- [Wikipedia Trends Scraper: Top Articles by Country](https://apify.com/scrapemint/wikipedia-trends-scraper)
- [Wikipedia Article Data: Summary, Facts & Images](https://apify.com/scrapemint/wikipedia-article-data)
- [Music Charts Tracker: Apple Music Ranks by Country](https://apify.com/scrapemint/music-charts-tracker)
- [Spotify Scraper: Play Counts, Monthly Listeners & Stats](https://apify.com/scrapemint/spotify-scraper)
- [Snapchat Profile Scraper: Subscribers & Spotlight](https://apify.com/scrapemint/snapchat-profile-scraper)
- [X (Twitter) Trends Scraper: 62 Countries, Hourly](https://apify.com/scrapemint/x-twitter-trends-scraper)
- [Threads Scraper: Profiles, Posts, Replies & Engagement](https://apify.com/scrapemint/threads-scraper)
- [Truth Social Scraper & Monitor: Trump Posts, Keyword Alerts](https://apify.com/scrapemint/truth-social-monitor)
- [Podcast Charts Tracker: Apple Ranks by Country & Genre](https://apify.com/scrapemint/podcast-charts-tracker)
- [Streaming Availability Scraper: Where to Watch by Country](https://apify.com/scrapemint/streaming-availability-scraper)
- [TV Schedule & Shows Scraper](https://apify.com/scrapemint/tv-schedule-scraper)

### Research, science & patents

- [Google Patents Intelligence: Claims, Citations, Family Tree](https://apify.com/scrapemint/google-patents-scraper)
- [arXiv Papers Scraper: AI & Science Research Tracker](https://apify.com/scrapemint/arxiv-papers-scraper)
- [Research Papers Scraper: Citations, Authors & Experts](https://apify.com/scrapemint/research-papers-scraper)
- [PubMed & ClinicalTrials.gov Scraper: Papers and Trials](https://apify.com/scrapemint/pubmed-clinical-trials-intelligence)
- [Research vs Patent Trends: Scholar Papers + Patent Filings](https://apify.com/scrapemint/research-patent-radar-pipeline)
- [NIH Research Grant Finder: Awards & PIs](https://apify.com/scrapemint/nih-grant-finder)
- [Grant Opportunity Finder: US Federal Grants with Deadlines](https://apify.com/scrapemint/grant-opportunity-finder)
- [US College Finder: Admission Rate, Cost & Type by State](https://apify.com/scrapemint/us-college-finder)
- [Satellite Tracking Data: Orbits, Constellations, Launches](https://apify.com/scrapemint/satellite-tracking-data)
- [Book Data Scraper: ISBN & Title Lookup](https://apify.com/scrapemint/book-data-scraper)

### Government, legal & company records

- [Federal Register Monitor: New Rules & Notices](https://apify.com/scrapemint/federal-register-monitor)
- [Government Tenders Scraper: EU TED, UK & World Bank](https://apify.com/scrapemint/government-tender-finder)
- [World Bank Projects & Tenders: Funded Work by Country](https://apify.com/scrapemint/world-bank-projects-tenders)
- [Lobbying Disclosure Scraper (US Senate)](https://apify.com/scrapemint/lobbying-disclosure-scraper)
- [Court Records Scraper: Case Law & Dockets](https://apify.com/scrapemint/court-records-scraper)
- [Crime Data Scraper (US Cities)](https://apify.com/scrapemint/crime-data-scraper)
- [Sanctions & Watchlist Screening Scraper: OFAC + UK](https://apify.com/scrapemint/sanctions-watchlist-scraper)
- [Import Duty & Tariff Calculator, HS Code Lookup](https://apify.com/scrapemint/import-duty-tariff-calculator)
- [Customs Ruling Finder, HTS Classification Precedent](https://apify.com/scrapemint/customs-ruling-finder)
- [Antidumping Duty Checker, AD/CVD Orders & Case Status](https://apify.com/scrapemint/antidumping-duty-tracker)
- [Consumer Complaints Scraper (CFPB)](https://apify.com/scrapemint/cfpb-complaints-scraper)
- [Financial Advisor & Broker Check (FINRA)](https://apify.com/scrapemint/financial-advisor-check)
- [US Bank Data Finder: FDIC Banks, Branches & Failures](https://apify.com/scrapemint/us-bank-data-finder)
- [Global Company Verification: Registry & Ownership Lookup](https://apify.com/scrapemint/global-company-verification)
- [Company Data Worldwide: Industry, Owners and Listings](https://apify.com/scrapemint/company-data-worldwide)
- [Business Locations Worldwide: Shops, Restaurants, Services](https://apify.com/scrapemint/business-locations-worldwide)

### Health, safety & environment

- [FDA Drug Adverse Events & Side Effects (openFDA)](https://apify.com/scrapemint/fda-drug-adverse-events)
- [Prescription Drug Price Tracker (CMS NADAC)](https://apify.com/scrapemint/drug-price-tracker)
- [Doctor Payments Scraper (CMS Open Payments)](https://apify.com/scrapemint/doctor-payments-scraper)
- [Doctor Prescribing Patterns (Medicare Part D)](https://apify.com/scrapemint/doctor-prescribing-patterns)
- [Care Facility Ratings Scraper (CMS)](https://apify.com/scrapemint/care-facility-ratings-scraper)
- [Product Recall Finder: Unsafe Food, Drugs, Toys & More](https://apify.com/scrapemint/product-recall-finder)
- [Vehicle Defect Complaints & Recalls (NHTSA) by Model](https://apify.com/scrapemint/vehicle-defect-tracker)
- [Car Info & Safety Check: VIN Decoder & Recalls](https://apify.com/scrapemint/car-safety-check)
- [Environmental Violations Scraper (EPA ECHO)](https://apify.com/scrapemint/environmental-violations-scraper)
- [Natural Disaster & Earthquake Tracker](https://apify.com/scrapemint/natural-disaster-tracker)
- [US Weather Alerts & Warnings Tracker](https://apify.com/scrapemint/weather-alerts-tracker)
- [Weather Scraper: Forecast, Current & History](https://apify.com/scrapemint/weather-forecast-scraper)
- [Food Product Data Scraper: Barcode & Name Lookup](https://apify.com/scrapemint/food-product-data-scraper)

### Travel & local

- [Google Hotels Scraper: Prices & Booking Sites](https://apify.com/scrapemint/google-hotels-scraper)
- [Airbnb Revenue Estimator: Prices, Occupancy & Comps](https://apify.com/scrapemint/airbnb-market-intelligence)
- [Eventbrite Scraper: Events, Prices & Organizer Leads](https://apify.com/scrapemint/eventbrite-events-scraper)
- [Luma & Meetup Events Scraper](https://apify.com/scrapemint/luma-meetup-events-scraper)
- [Flight Price Tracker: Google Flights Fares by Route](https://apify.com/scrapemint/flight-price-tracker)
- [Flight Delay & Cancellation Tracker](https://apify.com/scrapemint/flight-delay-tracker)
- [Cheapest Flight Fares: Ryanair One-Way & Round-Trip Prices](https://apify.com/scrapemint/ryanair-cheapest-fares)
- [TripAdvisor Property Rank & Competitor Benchmark Tracker](https://apify.com/scrapemint/tripadvisor-property-rank-tracker)
- [Viator Tours Intelligence: Activities, Prices, Reviews](https://apify.com/scrapemint/viator-tours-tracker)
- [Public Holidays Finder: 187 Countries, Any Year](https://apify.com/scrapemint/public-holidays-finder)

### Ecommerce & retail

- [Amazon Product Scraper: Search, Best Sellers & ASINs](https://apify.com/scrapemint/amazon-product-scraper)
- [Flipkart Scraper: Prices, Ratings & Specs](https://apify.com/scrapemint/flipkart-scraper)
- [AliExpress Scraper: Products, Prices & Units Sold](https://apify.com/scrapemint/aliexpress-scraper)
- [Vinted Scraper: Prices, Brands & Sellers](https://apify.com/scrapemint/vinted-scraper)
- [Craigslist Scraper: Listings, Housing, Jobs & Cars](https://apify.com/scrapemint/craigslist-scraper)
- [Kleinanzeigen Scraper: Listings, Prices & Sellers](https://apify.com/scrapemint/kleinanzeigen-scraper)
- [AutoScout24 Scraper: Cars, Prices & Dealer Phones](https://apify.com/scrapemint/autoscout24-scraper)
- [Shopify Store Products Scraper: Full Catalog, Prices, Stock](https://apify.com/scrapemint/shopify-store-products-scraper)
- [Shopify Price & Stock Monitor: Change Alerts Any Store](https://apify.com/scrapemint/shopify-price-monitor)
- [Google Shopping Scraper & Price Tracker: Prices, Sellers, Deals](https://apify.com/scrapemint/google-shopping-price-tracker)
- [Woolworths & Coles Scraper: Australian Grocery Prices](https://apify.com/scrapemint/australia-grocery-prices)
- [Amazon Best Sellers Scraper & Rank Tracker: Top 100](https://apify.com/scrapemint/amazon-bestsellers-rank-tracker)
- [App Store Top Charts Tracker: Ranks by Country & Category](https://apify.com/scrapemint/app-store-top-charts-tracker)
- [Car Fuel Economy Scraper: MPG, EV Range & CO2 by Model](https://apify.com/scrapemint/car-fuel-economy-scraper)

### Developer & security tools

- [GitHub Repo Stats: Stars, Forks, Issues & More](https://apify.com/scrapemint/github-repo-stats)
- [GitHub Issue and PR Alert Monitor by Keyword](https://apify.com/scrapemint/github-issue-monitor)
- [GitHub Trending and Repo Mover Tracker](https://apify.com/scrapemint/github-trending-scraper)
- [Stack Overflow Scraper: Questions, Answers & Tags](https://apify.com/scrapemint/stackoverflow-scraper)
- [Package Adoption Tracker: npm & PyPI Download Trends](https://apify.com/scrapemint/package-adoption-tracker)
- [Hugging Face Scraper: Trending AI Models, Datasets & Spaces](https://apify.com/scrapemint/huggingface-ai-models-scraper)
- [AI Model Prices: Cost, Speed and Uptime by Provider](https://apify.com/scrapemint/ai-model-prices)
- [Security Vulnerability Tracker (CVE)](https://apify.com/scrapemint/cve-vulnerability-tracker)
- [Open Source Dependency Vulnerability Scanner](https://apify.com/scrapemint/dependency-vulnerability-scanner)
- [Ransomware Victims Tracker: Who Got Hit, By Which Group](https://apify.com/scrapemint/ransomware-victims-tracker)
- [Internet Infrastructure Data: Networks, IP Ranges, Peering](https://apify.com/scrapemint/internet-infrastructure-data)
- [Internet Outage Alerts: Connectivity Drops by Country](https://apify.com/scrapemint/internet-outage-alerts)

### SEO & marketing

- [Google Trends Scraper: Interest, Regions, Rising Queries](https://apify.com/scrapemint/google-trends-scraper)
- [Google Autocomplete Scraper: Keyword Suggestions](https://apify.com/scrapemint/google-keyword-suggestions-scraper)
- [Amazon Autocomplete Keyword Scraper: 20 Marketplaces](https://apify.com/scrapemint/amazon-keyword-suggestions)
- [Bulk Domain Authority Checker: Rank, Backlinks & Age](https://apify.com/scrapemint/domain-authority-checker)
- [Google AI Overview Tracker: Brand Mentions & Citations](https://apify.com/scrapemint/ai-overview-brand-tracker)
- [Google Images Scraper: Full-Size URLs, Sizes & Sources](https://apify.com/scrapemint/google-images-scraper)
- [Google Local Rank Tracker: Map Pack Rankings & Competitors](https://apify.com/scrapemint/google-local-rank-tracker)
- [Google Ads Transparency Scraper (No Login)](https://apify.com/scrapemint/google-ads-transparency-scraper)
- [SEO Site Audit Scraper: On-Page Issues for Every Page](https://apify.com/scrapemint/seo-site-audit-scraper)
- [Lighthouse & PageSpeed Bulk Auditor: Core Web Vitals](https://apify.com/scrapemint/lighthouse-pagespeed-auditor)
- [Sitemap Change Monitor: New & Removed Page Alerts](https://apify.com/scrapemint/sitemap-change-monitor)
- [SaaS Outage Monitor: Status Page Incidents for 134 Vendors](https://apify.com/scrapemint/saas-outage-monitor)
- [Website Technology Stack Detector (BuiltWith Alternative)](https://apify.com/scrapemint/website-tech-stack-detector)
- [Shopify Theme & App Detector: Store Tech Lookup](https://apify.com/scrapemint/shopify-theme-app-detector)
- [WordPress Theme & Plugin Detector (Bulk)](https://apify.com/scrapemint/wordpress-theme-plugin-detector)
- [ads.txt & app-ads.txt Checker + sellers.json](https://apify.com/scrapemint/ads-txt-checker)
- [Website Screenshot Generator: Bulk, Full Page, Mobile](https://apify.com/scrapemint/website-screenshot-generator)
- [Company Logo & Brand Asset Scraper](https://apify.com/scrapemint/company-logo-scraper)
- [Journalist Request Finder: HARO Alternative for PR & Backlinks](https://apify.com/scrapemint/journalist-request-finder)

### Web utilities & lookups

- [Website Content Scraper: Clean Markdown for AI and RAG](https://apify.com/scrapemint/website-content-scraper)
- [Wayback Machine Checker: Website History in Bulk](https://apify.com/scrapemint/website-history-checker)
- [Domain WHOIS & Age Checker: Bulk RDAP Registration Data](https://apify.com/scrapemint/domain-whois-checker)
- [DNS Records Checker: Full DNS Report for Any Domain](https://apify.com/scrapemint/dns-records-checker)
- [SSL Certificate & Subdomain Finder for Any Website](https://apify.com/scrapemint/ssl-subdomain-finder)
- [Lookalike Domain Finder: Typosquat & Phishing Detection](https://apify.com/scrapemint/lookalike-domain-finder)
- [IP Address Lookup: Location, Company & Proxy Check](https://apify.com/scrapemint/ip-address-lookup)
- [Phone Number Checker: Validate, Format & Find Country](https://apify.com/scrapemint/phone-number-checker)
- [Postal Code Checker: Global ZIP & Postcode Lookup](https://apify.com/scrapemint/postal-code-checker)
- [US Address Checker & GPS Finder: Verify & Geocode](https://apify.com/scrapemint/us-address-checker)
- [EU VAT Number Checker: Validate & Get Company Details](https://apify.com/scrapemint/vat-number-checker)
- [IBAN Checker: Validate Bank Account Numbers in Bulk](https://apify.com/scrapemint/iban-checker)
- [Bulk QR Code Generator: URLs & Text to PNG or SVG](https://apify.com/scrapemint/bulk-qr-code-generator)
- [Bulk Barcode Generator: EAN, UPC, Code 128 to PNG or SVG](https://apify.com/scrapemint/bulk-barcode-generator)

<!-- CATALOG:END -->

---

Built with Node, Crawlee, and Playwright. Pricing is pay per event on Apify, so a small test run costs only a few cents before you scale.
