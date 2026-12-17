// Google Keyword Suggestions Scraper (Autocomplete)
//
// Strategy
// --------
// Google's autocomplete endpoint is keyless JSON:
//   GET https://suggestqueries.google.com/complete/search?client=firefox&q=<query>&hl=<lang>&gl=<country>
// (&ds=yt switches the source to YouTube search suggestions.)
// One request returns up to 10 suggestions. To expand a seed keyword we fan
// out modifier queries: the seed itself, seed + each letter a-z, seed + each
// digit 0-9, question prefixes (how/what/why/...), and preposition suffixes
// (for/with/without/vs/near). Results are deduped across modifiers and
// emitted one row per unique suggestion. No login, no API key, no browser.
//
// People also ask (optional, src/paa.js): the seed's Google results page,
// fetched through Apify's GOOGLE_SERP proxy ($0.0025 per page), gives its
// "People also ask" questions and "People also search for" related searches,
// one row each (same suggestion_row event). paaDepth > 1 searches each
// question found for the next layer. SERP spend is capped at 70% of charged
// revenue by proxy-guard, so a page is only fetched while rows pay for it.
//
// Pay per event
// -------------
//   suggestion_row ($0.001) charged when a suggestion row is pushed.
//   First 1 row per run is free so buyers can validate output.

import { Actor, log } from 'apify';
import { installResume } from './resume.js';
import { ProxyGuard } from './proxy-guard.js';
import { parsePaa, isBlockedSerp, serpUrl } from './paa.js';

const ROW_PRICE = 0.001;

const FREE_TIER_ROWS = 1;
const HARD_CAP = 20000;
const REQUEST_DELAY_MS = 120;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGITS = '0123456789'.split('');
const QUESTIONS = ['how', 'what', 'why', 'when', 'where', 'which', 'who', 'can', 'is', 'are', 'best'];
const PREPOSITIONS = ['for', 'with', 'without', 'vs', 'versus', 'near', 'like', 'to'];
// Stop early on platform timeouts so pushed rows and charges are not lost.
const timeoutAtMs = process.env.ACTOR_TIMEOUT_AT ? Date.parse(process.env.ACTOR_TIMEOUT_AT) : null;
const deadlineMs = timeoutAtMs ? timeoutAtMs - 30000 : null;

await Actor.init();
await installResume(Actor);

const input = (await Actor.getInput()) ?? {};
const {
    keywords = [],
    source = 'google',
    language = 'en',
    country = 'us',
    expandLetters = true,
    expandDigits = false,
    expandQuestions = true,
    expandPrepositions = true,
    maxRowsPerKeyword = 400,
    maxRows = 2000,
    proxyConfiguration: proxyInput,
    includeAutocomplete = true,
    includePeopleAlsoAsk = false,
    includeRelatedSearches = true,
    paaDepth = 1,
    maxPaaQuestionsPerKeyword = 40,
} = input;

const seeds = (Array.isArray(keywords) ? keywords : [keywords])
    .map((k) => String(k || '').trim().toLowerCase()).filter(Boolean);
if (!seeds.length) {
    log.warning('Provide at least one seed keyword in "keywords", e.g. ["project management software"].');
    await Actor.exit();
}

const ds = source === 'youtube' ? 'yt' : '';
const hl = String(language || 'en').trim().toLowerCase() || 'en';
const gl = String(country || 'us').trim().toLowerCase() || 'us';
const perSeedCap = Math.max(1, Math.min(2000, Number(maxRowsPerKeyword) || 400));
const cap = Math.max(1, Math.min(HARD_CAP, Number(maxRows) || 2000));

let dispatcher = null;
const proxyConfiguration = await Actor.createProxyConfiguration(sanitizeProxyInput(proxyInput));
if (proxyConfiguration) {
    const proxyUrl = await proxyConfiguration.newUrl();
    if (proxyUrl) {
        try {
            const { ProxyAgent } = await import('undici');
            dispatcher = new ProxyAgent(proxyUrl);
        } catch (err) {
            log.warning(`Proxy requested but undici ProxyAgent unavailable, continuing direct: ${err?.message}`);
        }
    }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function suggestions(query) {
    const params = new URLSearchParams({ client: 'firefox', q: query, hl, gl });
    if (ds) params.set('ds', ds);
    const res = await fetch(`https://suggestqueries.google.com/complete/search?${params}`, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
            Accept: 'application/json',
        },
        ...(dispatcher ? { dispatcher } : {}),
    });
    if (!res.ok) throw new Error(`suggest HTTP ${res.status}`);
    const body = await res.json();
    return Array.isArray(body?.[1]) ? body[1].map((s) => String(s)) : [];
}

let totalRowsPushed = 0;
// pushData and charge are awaited so a fast exit cannot drop the write/charge.
async function flushRow(row) {
    await Actor.pushData(row);
    totalRowsPushed += 1;
    if (totalRowsPushed > FREE_TIER_ROWS) {
        try {
            await Actor.charge({ eventName: 'suggestion_row' });
            guard?.addRevenue(ROW_PRICE);
        } catch (err) {
            log.warning(`charge failed: ${err?.message}`);
        }
    }
}

function buildModifierQueries(seed) {
    const queries = [{ query: seed, modifier: 'base' }];
    if (expandLetters) for (const l of LETTERS) queries.push({ query: `${seed} ${l}`, modifier: `letter:${l}` });
    if (expandDigits) for (const d of DIGITS) queries.push({ query: `${seed} ${d}`, modifier: `digit:${d}` });
    if (expandQuestions) for (const q of QUESTIONS) queries.push({ query: `${q} ${seed}`, modifier: `question:${q}` });
    if (expandPrepositions) for (const p of PREPOSITIONS) queries.push({ query: `${seed} ${p}`, modifier: `preposition:${p}` });
    return queries;
}

const guard = includePeopleAlsoAsk ? new ProxyGuard({ tiers: ['serp'], share: 0.7, floorUsd: 0.01, isBlocked: isBlockedSerp }) : null;
const depthCap = Math.max(1, Math.min(3, Number(paaDepth) || 1));
const paaCap = Math.max(1, Math.min(500, Number(maxPaaQuestionsPerKeyword) || 40));

// People also ask + related searches for one seed, breadth first.
async function peopleAlsoAsk(seed, seen, room) {
    let pushed = 0;
    let questions = 0;
    const asked = new Set();
    let layer = [seed];
    for (let depth = 1; depth <= depthCap && layer.length; depth++) {
        const next = [];
        for (const q of layer) {
            if (room() - pushed <= 0 || questions >= paaCap) return pushed;
            if (deadlineMs && Date.now() > deadlineMs) return pushed;
            if (asked.has(q.toLowerCase())) continue;
            asked.add(q.toLowerCase());
            if (!guard.canSpend('serp')) return pushed;
            const res = await guard.get(serpUrl(q, hl, gl), { timeoutMs: 60_000 });
            if (!res) { log.warning(`People also ask: no Google page for "${q}" (blocked or proxy budget). Skipped.`); continue; }
            const { questions: qs, related } = parsePaa(res.body);
            const rows = [
                ...qs.map((t, i) => ({ t, kind: 'people_also_ask', i })),
                ...(includeRelatedSearches ? related.map((t, i) => ({ t, kind: 'related_search', i })) : []),
            ];
            for (const { t, kind, i } of rows) {
                const key = t.toLowerCase();
                if (key === seed || seen.has(key)) continue;
                if (kind === 'people_also_ask') { if (questions >= paaCap) continue; questions += 1; next.push(t); }
                if (room() - pushed <= 0) return pushed;
                seen.add(key);
                await flushRow({
                    suggestion: t,
                    seedKeyword: seed,
                    modifier: kind,
                    position: i + 1,
                    wordCount: t.split(/\s+/).length,
                    source: kind === 'people_also_ask' ? 'google_people_also_ask' : 'google_related_searches',
                    isQuestion: kind === 'people_also_ask',
                    depth,
                    parentQuery: q,
                    language: hl,
                    country: gl,
                    scrapedAt,
                });
                pushed += 1;
            }
        }
        layer = next;
    }
    return pushed;
}

const scrapedAt = new Date().toISOString();
log.info(`Expanding ${seeds.length} seed keyword(s)${includeAutocomplete ? ` via ${source === 'youtube' ? 'YouTube' : 'Google'} autocomplete` : ''}${guard ? ' with People also ask' : ''} (${hl}/${gl}).`);

let stopped = false;
for (const seed of seeds) {
    if (stopped || totalRowsPushed >= cap) break;
    const seen = new Set();
    let pushedForSeed = 0;
    let failures = 0;
    if (guard && source !== 'youtube') {
        const n = await peopleAlsoAsk(seed, seen, () => Math.min(cap - totalRowsPushed, perSeedCap - pushedForSeed));
        pushedForSeed += n;
        log.info(`Seed "${seed}": ${n} People also ask / related search row(s).`);
    }
    for (const { query, modifier } of (includeAutocomplete ? buildModifierQueries(seed) : [])) {
        if (totalRowsPushed >= cap || pushedForSeed >= perSeedCap) break;
        if (deadlineMs && Date.now() > deadlineMs) {
            log.warning('Approaching run timeout; stopping early with results so far.');
            stopped = true;
            break;
        }
        let list;
        try {
            list = await suggestions(query);
            failures = 0;
        } catch (err) {
            failures += 1;
            log.warning(`Query "${query}" failed: ${err?.message}`);
            if (failures >= 5) {
                log.warning('Five consecutive failures; Google may be rate limiting this IP. Stopping.');
                stopped = true;
                break;
            }
            await sleep(1500);
            continue;
        }
        for (let i = 0; i < list.length; i++) {
            const s = list[i].trim().toLowerCase();
            if (!s || s === seed || seen.has(s)) continue;
            seen.add(s);
            if (totalRowsPushed >= cap || pushedForSeed >= perSeedCap) break;
            await flushRow({
                suggestion: s,
                seedKeyword: seed,
                modifier,
                position: i + 1,
                wordCount: s.split(/\s+/).length,
                source: source === 'youtube' ? 'youtube' : 'google',
                language: hl,
                country: gl,
                scrapedAt,
            });
            pushedForSeed += 1;
        }
        await sleep(REQUEST_DELAY_MS);
    }
    log.info(`Seed "${seed}": ${pushedForSeed} unique suggestion(s).`);
}

if (guard) await Actor.setValue('SUMMARY', { rows: totalRowsPushed, ...guard.report() });
log.info(`Done. Pushed ${totalRowsPushed} suggestion row(s); ${Math.max(0, totalRowsPushed - FREE_TIER_ROWS)} chargeable.`);
await Actor.exit();

// Buyer-selected RESIDENTIAL or SERP proxy groups bill the developer under
// pay-per-event pricing, and this data source works from datacenter IPs, so
// those groups are stripped (buyer-supplied proxyUrls pass through untouched).
function sanitizeProxyInput(p) {
    if (!p || typeof p !== 'object') return p;
    const out = { ...p };
    if (Array.isArray(out.apifyProxyGroups)) {
        const kept = out.apifyProxyGroups.filter((g) => !/RESIDENTIAL|SERP/i.test(String(g)));
        if (kept.length !== out.apifyProxyGroups.length) {
            log.warning('Ignoring RESIDENTIAL/SERP proxy groups: this source works from datacenter IPs and premium groups only raise run costs.');
        }
        if (kept.length) out.apifyProxyGroups = kept;
        else delete out.apifyProxyGroups;
    }
    return out;
}
