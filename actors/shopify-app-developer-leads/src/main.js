// Shopify App Store Developer Lead Scraper
//
// Turns the Shopify App Store into B2B leads. For each keyword it name-matches the
// App Store sitemap (all ~22k app handles), then opens each app page and extracts
// the developer's public support email, developer name and partner page, company
// website, app name, rating, review count, and pricing. One lead per app.
//
// Buyers: tool/SDK vendors and agencies that sell to Shopify app developers, app
// review and ASO services, and marketplaces.
//
// Discovery is the keyless App Store sitemap; detail pages are fetched with a
// proxied CheerioCrawler. The support email is published on the listing.
//
// Reviews (optional): /<handle>/reviews?sort_by=newest&page=N, 10 per page,
// each in a data-merchant-review block with stars (aria-label), date, text,
// store name, country, time using the app and the developer's reply. A
// rating filter is ratings[]=N. One row per review, charged as `review`.
//
// Pay-per-event: qualified_lead $0.05, lead $0.02, listing $0.01, review.
// First 10 qualified_lead per run are free so you can validate output.

import { Actor, log } from 'apify';
import { CheerioCrawler } from 'crawlee';

const FREE_TIER_QUALIFIED = 1;
const BASE = 'https://apps.shopify.com';
const SITEMAP = 'https://apps.shopify.com/sitemap_apps_en.xml';
const EMAIL_SHAPE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i;

await Actor.init();

const input = (await Actor.getInput()) ?? {};
const {
    keywords = [],
    maxLeads = 25,
    maxPerKeyword = 80,
    minReviews = 0,
    qualifiedMinReviews = 10,
    requireEmail = false,
    concurrency = 8,
    proxyConfiguration: proxyInput,
    appUrls = [],
    includeReviews = false,
    maxReviewsPerApp = 100,
    reviewSort = 'newest',
    reviewRatings = [],
} = input;

const cleanKeywords = [...new Set((Array.isArray(keywords) ? keywords : [keywords]).map((k) => String(k || '').trim().toLowerCase()).filter(Boolean))];
// Apps named directly: full URLs (apps.shopify.com/<handle>/...) or bare handles.
const directHandles = [...new Set((Array.isArray(appUrls) ? appUrls : String(appUrls || '').split(/[\n,]/))
    .map((u) => String((u && typeof u === 'object') ? u.url : u || '').trim())
    .map((u) => (u.match(/apps\.shopify\.com\/([a-z0-9][a-z0-9-]{1,80})/i) || [null, /^[a-z0-9][a-z0-9-]{1,80}$/i.test(u) ? u : null])[1])
    .filter((h) => h && !/^(partners|categories|collections|stories|search)$/.test(h)).map((h) => h.toLowerCase()))];
if (cleanKeywords.length === 0 && directHandles.length === 0) throw new Error('Provide app URLs (apps.shopify.com/klaviyo-email-marketing) or keywords, e.g. ["email","upsell","reviews","wholesale"].');
const reviewCap = Math.max(1, Math.min(20000, Number(maxReviewsPerApp) || 100));
const ratingFilter = (Array.isArray(reviewRatings) ? reviewRatings : [reviewRatings]).map(Number).filter((n) => n >= 1 && n <= 5);
let reviewCount = 0;

const leadCap = Math.max(1, Math.min(5000, Number(maxLeads) || 200));
const perKwCap = Math.max(1, Math.min(500, Number(maxPerKeyword) || 80));
const minRev = Math.max(0, Number(minReviews) || 0);
const qualRev = Math.max(0, Number(qualifiedMinReviews) || 10);

const proxyConfiguration = await Actor.createProxyConfiguration(proxyInput);

let qualifiedCharged = 0; let qualifiedFree = 0; let leadCount = 0; let listingCount = 0;

// ---------- Stage 1: discover app handles via the sitemap ----------
const picked = [];
const seen = new Set();
for (const h of directHandles) { if (!seen.has(h)) { seen.add(h); picked.push(h); } }
const handles = cleanKeywords.length ? await loadHandles() : [];
if (!handles) { log.error('Could not load the app sitemap. Exiting.'); await Actor.exit(); }
if (cleanKeywords.length) log.info(`Sitemap has ${handles.length} app handles.`);

for (const kw of cleanKeywords) {
    const matches = handles.filter((h) => h.includes(kw));
    matches.sort((a, b) => rankHandle(a, kw) - rankHandle(b, kw) || a.length - b.length);
    let added = 0;
    for (const h of matches) {
        if (added >= perKwCap || picked.length >= leadCap) break;
        if (seen.has(h)) continue;
        seen.add(h); picked.push(h); added += 1;
    }
    log.info(`"${kw}": ${matches.length} handle matches, took ${added} (total ${picked.length}).`);
    if (picked.length >= leadCap) break;
}
if (picked.length === 0) { log.warning('No app handles matched the keywords.'); await Actor.exit(); }

// ---------- Stage 2: scrape each app page (proxied) ----------
const crawler = new CheerioCrawler({
    proxyConfiguration,
    maxConcurrency: Math.max(1, Math.min(20, Number(concurrency) || 8)),
    requestHandlerTimeoutSecs: 60,
    maxRequestRetries: 3,
    additionalMimeTypes: ['text/html'],
    preNavigationHooks: [async ({ request }) => {
        request.headers = {
            ...request.headers,
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
        };
    }],
    async requestHandler({ body, request, crawler: c }) {
        if (request.userData.kind === 'reviews') { await handleReviews(body.toString(), request, c); return; }
        const lead = parseApp(body.toString(), request.userData.handle);
        if (!lead.name) return;
        const direct = directHandles.includes(request.userData.handle);
        if (!direct && minRev > 0 && (lead.reviewCount || 0) < minRev) return;
        if (!direct && requireEmail && !lead.supportEmail) return;
        if (includeReviews && (lead.reviewCount || 0) > 0) {
            await c.addRequests([{ url: reviewsUrl(lead.handle, 1), uniqueKey: `rev:${lead.handle}:1`, userData: { kind: 'reviews', handle: lead.handle, appName: lead.name, page: 1, got: 0 } }]);
        }

        const tier = (lead.supportEmail && (lead.reviewCount || 0) >= qualRev) ? 'qualified_lead'
            : ((lead.supportEmail || lead.website) ? 'lead' : 'listing');
        const row = { rowType: 'app', ...lead, tier, scrapedAt: new Date().toISOString() };
        await Actor.pushData(row);

        if (tier === 'qualified_lead') {
            if (qualifiedFree + qualifiedCharged < FREE_TIER_QUALIFIED) qualifiedFree += 1;
            else { await charge('qualified_lead'); qualifiedCharged += 1; }
        } else if (tier === 'lead') {
            await charge('lead'); leadCount += 1;
        } else {
            await charge('listing'); listingCount += 1;
        }
    },
    failedRequestHandler({ request, error }) {
        log.warning(`Failed: ${request.url} -> ${error?.message}`);
    },
});

await crawler.addRequests(picked.map((h) => ({
    url: `${BASE}/${h}`,
    userData: { handle: h },
    uniqueKey: `app:${h}`,
})));
await crawler.run();

log.info(`Done. qualified_lead charged=${qualifiedCharged} free=${qualifiedFree}, lead=${leadCount}, listing=${listingCount}, reviews=${reviewCount}. Apps=${picked.length}.`);
await Actor.exit();

// ---------- Reviews ----------

function reviewsUrl(handle, page) {
    const u = new URL(`${BASE}/${handle}/reviews`);
    if (reviewSort === 'newest') u.searchParams.set('sort_by', 'newest');
    for (const r of ratingFilter) u.searchParams.append('ratings[]', String(r));
    u.searchParams.set('page', String(page));
    return u.toString();
}

function stripTags(h) { return decodeEntities(String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim(); }
function toDate(t) { const d = t ? new Date(`${t} UTC`) : null; return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null; }

export function parseReviews(html) {
    const out = [];
    const parts = html.split('data-merchant-review=""').slice(1);
    for (const part of parts) {
        const id = (part.match(/^\s*data-review-content-id="(\d+)"/) || [])[1];
        if (!id) continue;
        const [main, replyPart = ''] = part.split('data-merchant-review-reply');
        const stars = Number((main.match(/aria-label="(\d) out of 5 stars"/) || [])[1]) || null;
        const dm = main.match(/tw-text-fg-tertiary">\s*(Edited\s+)?([A-Z][a-z]+ \d{1,2}, \d{4})\s*</);
        const date = dm ? dm[2] : null;
        const body = (main.match(/data-truncate-content-copy[^>]*>([\s\S]*?)<\/div>/) || [])[1];
        const store = (main.match(/<span class="tw-overflow-hidden[^"]*" title="([^"]*)"/) || [])[1];
        const meta = [...main.slice(main.indexOf('data-review-share-link')).matchAll(/<div>([^<]{2,80})<\/div>/g)].map((m) => m[1].trim());
        const usage = meta.find((x) => /using the app|after installing/i.test(x)) || null;
        const country = meta.find((x) => x !== usage) || null;
        const replyDate = (replyPart.match(/replied\s+([A-Z][a-z]+ \d{1,2}, \d{4})/) || [])[1] || null;
        const replyBody = (replyPart.match(/data-reply-id="\d+"[\s\S]*?data-truncate-content-copy>([\s\S]*?)<\/div>/) || [])[1];
        out.push({
            reviewId: id,
            rating: stars,
            date: toDate(date),
            edited: !!dm?.[1],
            text: stripTags(body) || null,
            storeName: store ? decodeEntities(store).trim() : null,
            storeCountry: country,
            timeUsingApp: usage,
            developerReply: replyBody ? stripTags(replyBody) : null,
            developerReplyDate: toDate(replyDate),
        });
    }
    return out;
}

async function handleReviews(html, request, c) {
    const { handle, appName, page, got } = request.userData;
    const rows = parseReviews(html);
    let n = got;
    for (const r of rows) {
        if (n >= reviewCap) break;
        await Actor.pushData({ rowType: 'review', appName, appHandle: handle, appUrl: `${BASE}/${handle}`, ...r, reviewUrl: `${BASE}/${handle}/reviews/${r.reviewId}`, scrapedAt: new Date().toISOString() });
        await charge('review');
        n += 1; reviewCount += 1;
    }
    if (rows.length >= 10 && n < reviewCap && /rel="next"/.test(html)) {
        await c.addRequests([{ url: reviewsUrl(handle, page + 1), uniqueKey: `rev:${handle}:${page + 1}`, userData: { kind: 'reviews', handle, appName, page: page + 1, got: n } }]);
    }
}

// ---------- Stage 1 helper ----------

async function loadHandles() {
    try {
        const res = await fetch(SITEMAP, { headers: { 'User-Agent': 'scrapemint-shopify-leads/1.0' } });
        if (!res.ok) return null;
        const xml = await res.text();
        const handles = [...xml.matchAll(/<loc>https:\/\/apps\.shopify\.com\/([a-z0-9][a-z0-9-]{2,80})<\/loc>/g)]
            .map((m) => m[1])
            .filter((h) => !/^(partners|categories|collections|stories|sitemap)/.test(h));
        return [...new Set(handles)];
    } catch (e) { log.warning(`sitemap fetch failed: ${e?.message}`); return null; }
}

// ---------- parsing ----------

function parseApp(html, handle) {
    let name = decodeEntities((html.match(/<meta property="og:title" content="([^"]+)"/i) || [])[1]);
    if (name) name = name.replace(/\s*\|\s*Shopify App Store\s*$/i, '').split(' - ')[0].trim();

    const supportEmail = pickEmail((html.match(/data-developer-support-email="([^"]+)"/i) || [])[1]);

    // Developer name + partner page: /partners/<slug>">Name<
    const devM = html.match(/href="(https:\/\/apps\.shopify\.com\/partners\/[a-z0-9-]+)"[^>]*>\s*([^<]{2,60})</i);
    const partnerUrl = devM ? devM[1] : null;
    const developerName = devM ? clean(decodeEntities(devM[2])) : null;

    // Company website: domain of the privacy policy (or first external resource link).
    const website = companySite(html);

    const ratingRaw = (html.match(/"ratingValue"[:\s"]*([0-9.]+)/i) || [])[1]
        || (html.match(/aria-label="([0-9.]+) out of 5 stars/i) || [])[1];
    const rating = ratingRaw ? Math.round(parseFloat(ratingRaw) * 10) / 10 : null;
    const reviewCount = numOrNull((html.match(/"reviewCount"[:\s"]*([0-9,]+)/i) || [])[1]
        || (html.match(/([0-9,]{1,9})\s*(?:reviews|Reviews)/) || [])[1]);

    const pricing = (html.match(/data-test-id="pricing-plan-pill"[^>]*>\s*([^<]{2,40})/i) || [])[1]?.trim()
        || (/Free to install/i.test(html) ? 'Free to install' : (/Free plan available/i.test(html) ? 'Free plan available' : (/>\s*Free\s*</.test(html) ? 'Free' : null)));

    return {
        name,
        handle,
        url: `${BASE}/${handle}`,
        developerName,
        partnerUrl,
        supportEmail,
        website,
        rating,
        reviewCount,
        pricing,
    };
}

function companySite(html) {
    // Privacy policy link domain is the most reliable company-site signal.
    const priv = html.match(/href="(https?:\/\/[^"]+)"[^>]*>\s*Privacy policy/i);
    let url = priv ? priv[1] : null;
    if (!url) {
        const ext = html.match(/href="(https?:\/\/(?!apps\.shopify\.com|www\.shopify\.com|help\.shopify\.com|cdn\.shopify\.com)[^"]+)"[^>]*>\s*(?:App documentation|Tutorial|FAQ)/i);
        url = ext ? ext[1] : null;
    }
    if (!url) return null;
    try {
        const host = new URL(url).hostname.replace(/^www\./, '').replace(/^(help|support|docs|academy|developers)\./, '');
        return `https://${host}`;
    } catch { return null; }
}

function rankHandle(h, kw) {
    if (h === kw) return 0;
    if (h.startsWith(`${kw}-`) || h.startsWith(kw)) return 1;
    return 2;
}

function pickEmail(s) {
    if (!s) return null;
    const e = decodeEntities(String(s)).toLowerCase().trim();
    if (!EMAIL_SHAPE.test(e)) return null;
    if (/noreply|no-reply|\.invalid$|@example\./i.test(e)) return null;
    return e;
}

function numOrNull(v) {
    if (v == null) return null;
    const n = Number(String(v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
}

function decodeEntities(s) {
    if (!s) return s;
    return String(s).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function clean(s) { return s ? String(s).replace(/\s+/g, ' ').trim().slice(0, 120) || null : null; }

async function charge(eventName) {
    try { await Actor.charge({ eventName }); }
    catch (err) { log.warning(`charge ${eventName} failed (continuing): ${err?.message}`); }
}
