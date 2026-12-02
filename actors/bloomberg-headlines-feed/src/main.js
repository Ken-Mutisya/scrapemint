// Bloomberg Headlines Feed: latest headlines, sections and links
//
// Strategy
// --------
// Bloomberg publishes a Google News sitemap of its latest ~500 stories, no
// key, reachable from Apify datacenter IPs (verified 2026-12-02):
//   www.bloomberg.com/sitemaps/news/latest.xml
// Each <url> has the link, last-modified time and news:title +
// news:publication_date. Article pages are paywalled and bot-protected, so
// the actor returns headlines, times and links only, never article text.
// Section (news, opinion, newsletters, features, live blog) comes from the URL.
//
// Pay per event
// -------------
//   headline ($0.001) one headline. The first headline of every run is free.

import { Actor, log } from 'apify';

const SITEMAP = 'https://www.bloomberg.com/sitemaps/news/latest.xml';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FREE_TIER_ROWS = 1;

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const { keywords = [], excludeKeywords = [], sections = [], hoursBack = 24, onlyNew = false, maxHeadlines = 500 } = input;

const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[\n,]+/)).map((s) => String(s).trim()).filter(Boolean);
const decode = (s) => String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();
const kw = list(keywords).map((k) => k.toLowerCase());
const ex = list(excludeKeywords).map((k) => k.toLowerCase());
// Whole-word match: "oil" must not hit "turmoil", "Fed" must not hit "federal".
const esc = (k) => k.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
const hit = (text, k) => new RegExp(`(^|[^a-z0-9])${esc(k)}([^a-z0-9]|$)`, 'i').test(text);
const sec = list(sections).map((k) => k.toLowerCase());
const cap = Math.max(1, Math.min(2000, Number(maxHeadlines) || 500));
const since = Number(hoursBack) > 0 ? Date.now() - Number(hoursBack) * 3600e3 : 0;

async function getText(url) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/xml,text/xml' }, signal: AbortSignal.timeout(40_000) });
            if (res.ok) return await res.text();
            log.warning(`HTTP ${res.status} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    return null;
}

function sectionOf(url) {
    const p = new URL(url).pathname.split('/').filter(Boolean);
    if (p[0] === 'opinion') return p[1] === 'newsletters' ? 'opinion newsletter' : 'opinion';
    if (p[0] === 'news') return { articles: 'news', newsletters: 'newsletter', features: 'feature', 'live-blog': 'live blog', videos: 'video' }[p[1]] ?? 'news';
    return p[0] ?? 'other';
}

const xml = await getText(SITEMAP);
if (!xml) { await Actor.pushData({ note: 'Bloomberg news sitemap unavailable right now. Not charged.' }); await Actor.exit(); }
const items = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => {
    const u = m[1];
    const get = (tag) => decode((u.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1]);
    const url = get('loc');
    return { headline: get('news:title'), publishedAt: get('news:publication_date') || null, updatedAt: get('lastmod') || null, url, section: url ? sectionOf(url) : null };
}).filter((x) => x.url && x.headline);

const store = onlyNew ? await Actor.openKeyValueStore('bloomberg-headlines-seen') : null;
const seen = new Set(onlyNew ? ((await store.getValue('SEEN')) ?? []) : []);
const out = items
    .filter((x) => !since || Date.parse(x.publishedAt ?? x.updatedAt ?? 0) >= since)
    .filter((x) => !kw.length || kw.some((k) => hit(x.headline, k)))
    .filter((x) => !ex.some((k) => hit(x.headline, k)))
    .filter((x) => !sec.length || sec.some((s) => String(x.section).includes(s)))
    .filter((x) => !onlyNew || !seen.has(x.url))
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))
    .slice(0, cap);

let billable = 0;
for (const x of out) {
    await Actor.pushData({ ...x, matchedKeywords: kw.filter((k) => hit(x.headline, k)), source: 'Bloomberg', scrapedAt: new Date().toISOString() });
    billable += 1;
    if (billable > FREE_TIER_ROWS) {
        try { const r = await Actor.charge({ eventName: 'headline' }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); break; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
    }
}
if (onlyNew) {
    for (const x of items) seen.add(x.url);
    await store.setValue('SEEN', [...seen].slice(-5000));
}
if (!out.length) await Actor.pushData({ note: `No headlines matched (${items.length} in the feed${kw.length ? `, keywords: ${kw.join(', ')}` : ''}${onlyNew ? ', only new since last run' : ''}). Not charged.` });
await Actor.setValue('SUMMARY', { inFeed: items.length, returned: out.length });
log.info(`Done. ${out.length} of ${items.length} headline(s).`);
await Actor.exit();
