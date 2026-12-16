// USPTO Trademark Search & New Filings
//
// Sources (both official USPTO, no key, verified 2026-12-16)
// ----------------------------------------------------------
// 1. tmsearch.uspto.gov search API: the Elasticsearch index behind the USPTO's
//    own Trademark Search site. POST a bool query, get full records: mark,
//    status, dates, classes, goods and services, owner, attorney. New filings
//    are searchable the day after filing (12-15 filings loaded 12-16 09:19).
//    The index returns at most 10,000 hits per query, so a filing-date range
//    is walked one day at a time (about 2,500 filings a day).
// 2. tsdr.uspto.gov/statusview/sn<serial>: the TSDR status page. Adds the
//    correspondent name, address and email, DBA and attorney of record. One
//    request per mark; bursts get HTTP 403, so calls are spaced.
//
// Privacy: for owners filed as INDIVIDUAL the street address and the contact
// lookup are skipped. City, state and country stay.
//
// Pay per event
// -------------
//   trademark: one trademark record (contacts included when requested).

import { Actor, log } from 'apify';
import { createHash } from 'node:crypto';

const SEARCH = 'https://tmsearch.uspto.gov/prod-stage-v1-0-0/tmsearch';
const TSDR = 'https://tsdr.uspto.gov/statusview/sn';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAGE = 100;
const WINDOW = 10_000;
const TSDR_GAP_MS = 4500; // from Apify IPs a 1.5s gap drew a 403 on every lookup (2026-12-16)
// "Name (ENTITY; STATE)" with one level of nesting allowed inside.
const ENTITY_SUFFIX = /\s*\((?:[^()]|\([^()]*\))*;(?:[^()]|\([^()]*\))*\)\s*$/;
const ENTITY_THEN_ADDRESS = /\((?:[^()]|\([^()]*\))*;(?:[^()]|\([^()]*\))*\);\s*(.+)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const {
    searchTerms = [],
    ownerNames = [],
    serialNumbers = [],
    filedWithinDays = 0,
    filedFrom = '',
    filedTo = '',
    internationalClasses = [],
    status = 'any',
    excludeIndividuals = false,
    includeContacts = true,
    onlyNew = false,
    maxItems = 100,
} = input;

const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[\n,;]+/)).map((s) => String(s).trim()).filter(Boolean);
const terms = list(searchTerms);
const owners = list(ownerNames);
const serials = list(serialNumbers).map((s) => s.replace(/\D/g, '')).filter((s) => s.length >= 7);
const classes = list(internationalClasses).map((c) => String(c).replace(/\D/g, '')).filter(Boolean).map((c) => c.padStart(3, '0'));
const cap = Math.max(1, Math.min(50_000, Number(maxItems) || 100));
const timeoutAt = process.env.ACTOR_TIMEOUT_AT ? Date.parse(process.env.ACTOR_TIMEOUT_AT) - 60_000 : null;
const nearTimeout = () => timeoutAt && Date.now() > timeoutAt;

const day = (d) => d.toISOString().slice(0, 10);
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s).trim()) && !Number.isNaN(Date.parse(s));
let from = validDate(filedFrom) ? String(filedFrom).trim() : null;
let to = validDate(filedTo) ? String(filedTo).trim() : null;
if (!from && Number(filedWithinDays) > 0) from = day(new Date(Date.now() - Number(filedWithinDays) * 86400e3));
// No search criteria at all: return the newest filings (last 3 days).
if (!terms.length && !owners.length && !serials.length && !from && !to) {
    from = day(new Date(Date.now() - 3 * 86400e3));
    log.info(`No search terms, owners, serial numbers or dates given: returning filings since ${from}.`);
}

// Quote a phrase for query_string; strip characters that break the parser.
const phrase = (s) => `"${String(s).replace(/["\\]/g, ' ').trim()}"`;

function baseFilters() {
    const must = [];
    if (terms.length) must.push({ query_string: { query: terms.map((t) => `wordmark:${phrase(t)}`).join(' OR ') } });
    if (owners.length) must.push({ query_string: { query: owners.map((o) => `ownerName:${phrase(o)}`).join(' OR ') } });
    if (serials.length) must.push({ query_string: { query: serials.map((s) => `id:${s}`).join(' OR ') } });
    if (classes.length) must.push({ query_string: { query: classes.map((c) => `internationalClass:"IC ${c}"`).join(' OR ') } });
    if (status === 'live') must.push({ term: { alive: true } });
    if (status === 'dead') must.push({ term: { alive: false } });
    return must;
}

async function search(body) {
    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            const res = await fetch(SEARCH, {
                method: 'POST',
                headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(60_000),
            });
            if (res.ok) {
                const j = await res.json();
                if (j?.hits) return j.hits;
            }
            log.warning(`search HTTP ${res.status} (attempt ${attempt})`);
        } catch (err) {
            log.warning(`search ${err.message} (attempt ${attempt})`);
        }
        await sleep(2000 * attempt);
    }
    return null;
}

// Query windows: one per filing day (newest first) when a date range is set,
// because the index caps every query at 10,000 hits; else one query.
const windows = [];
if (from || to) {
    const end = to ? new Date(`${to}T00:00:00Z`) : new Date();
    const start = from ? new Date(`${from}T00:00:00Z`) : new Date(end.getTime() - 3650 * 86400e3);
    if (from && (to || !terms.length) && (end - start) / 86400e3 <= 400) {
        for (let t = end.getTime(); t >= start.getTime(); t -= 86400e3) {
            const d = day(new Date(t));
            windows.push({ range: { filedDate: { gte: d, lte: d } } });
        }
    } else {
        windows.push({ range: { filedDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } });
    }
} else {
    windows.push(null);
}

const sortByDate = !terms.length || from || to;
const state = onlyNew ? await Actor.openKeyValueStore('uspto-trademark-search-state') : null;
const stateKey = `SEEN_${createHash('sha1').update(JSON.stringify({ terms, owners, serials, classes, status, excludeIndividuals })).digest('hex').slice(0, 16)}`;
const seen = new Set(state ? (await state.getValue(stateKey)) ?? [] : []);

const first = (v) => (Array.isArray(v) ? v[0] : v) ?? null;
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const isIndividual = (s) => arr(s.ownerEntity).some((e) => /INDIVIDUAL/i.test(e)) && !arr(s.ownerEntity).some((e) => /CORPORATION|COMPANY|LLC|PARTNERSHIP|TRUST|ASSOCIATION/i.test(e));

function toRow(s) {
    const individual = isIndividual(s);
    const fullText = first(s.ownerFullText);
    // ownerFullText: "(APPLICANT) Name (ENTITY; STATE); street, city, STATE zip, COUNTRY"
    // The entity parenthetical can nest: "(limited company (ltd.); China)".
    const address = !individual && fullText ? (String(fullText).match(ENTITY_THEN_ADDRESS)?.[1]?.trim() || null) : null;
    return {
        serialNumber: s.id,
        registrationNumber: s.registrationId && s.registrationId !== '0000000' ? s.registrationId : null,
        mark: s.wordmark ?? null,
        markType: arr(s.markType).join(', ') || null,
        drawingType: s.drawingCodeDescription ?? null,
        status: s.statusDescription ?? null,
        statusCode: s.statusCode ?? null,
        live: s.alive ?? null,
        registered: s.registered ?? null,
        filedDate: s.filedDate ? String(s.filedDate).slice(0, 10) : null,
        registrationDate: s.registrationDate ?? null,
        publishedForOppositionDate: s.publishForOppositionDate ?? null,
        abandonedDate: s.abandonDate ?? null,
        cancelledDate: s.cancelDate ?? null,
        firstUseDate: s.firstUseAnyDate ?? null,
        firstUseInCommerceDate: s.firstUseCommerceDate ?? null,
        filingBasis: arr(s.currentBasis).join(', ') || null,
        internationalClasses: arr(s.internationalClass).map((c) => String(c).replace(/^IC\s*/, '').trim()),
        goodsAndServices: arr(s.goodsAndServices),
        disclaimer: s.disclaimer ?? null,
        designCodes: arr(s.designCodeDescription),
        ownerName: arr(s.ownerName).map((n) => n.replace(ENTITY_SUFFIX, '').trim()).join('; ') || null,
        ownerEntity: arr(s.ownerEntity).join(', ') || null,
        ownerType: s.ownerType ?? null,
        ownerCity: s.ownerCity ?? null,
        ownerStateCountry: s.ownerStateCountryAddress ? String(s.ownerStateCountryAddress).replace(/\s*\d{5}(\d{4})?\b/, '').trim() : null,
        ownerCitizenship: s.ownerCitizenship ?? null,
        ownerAddress: address,
        attorney: s.attorney ?? null,
        tsdrUrl: `https://tsdr.uspto.gov/#caseNumber=${s.id}&caseType=SERIAL_NO&searchType=statusSearch`,
        lastUpdated: s.recordLoadDate ?? null,
    };
}

// ---------- TSDR contacts ----------
let tsdrBlocked = 0;
let tsdrCalls = 0;
let tsdr403 = 0;
const clean = (v) => String(v ?? '').replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();

async function contacts(serial) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (tsdrCalls++ > 0) await sleep(TSDR_GAP_MS);
        try {
            const res = await fetch(`${TSDR}${serial}`, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(30_000) });
            if (res.status === 403 || res.status === 429) {
                tsdrBlocked += 1;
                tsdr403 += 1;
                await sleep([3000, 8000, 15000][attempt - 1]);
                continue;
            }
            if (!res.ok) return { error: `HTTP ${res.status}` };
            tsdrBlocked = 0;
            const html = await res.text();
            const kv = {};
            for (const m of html.matchAll(/<div class="key">\s*([\s\S]*?)\s*<\/div>\s*<div class="value">([\s\S]*?)<\/div>/g)) {
                const k = clean(m[1]).replace(/:$/, '');
                if (!(k in kv)) kv[k] = clean(m[2]);
            }
            // Owner Address holds nested <div>s, which the key/value regex cuts
            // short, so read that block on its own.
            const addrBlock = html.match(/<div class="key">Owner Address:<\/div>\s*<div class="value">\s*<div>([\s\S]*?)<\/div>\s*<div>([\s\S]*?)<\/div>/);
            const ownerAddress = addrBlock ? `${clean(addrBlock[1])}, ${clean(addrBlock[2])}`.replace(/,\s*,/g, ',') : null;
            const email = kv['Correspondent e-mail']?.match(/[^\s,;]+@[^\s,;]+/g) ?? [];
            return {
                correspondentName: kv['Correspondent Name/Address'] || null,
                correspondentEmails: [...new Set(email.map((e) => e.toLowerCase()))],
                attorneyOfRecord: kv['Attorney Name'] || null,
                dba: kv['DBA, AKA, Formerly'] || null,
                stateOrCountryOrganized: kv['State or Country Where Organized'] || null,
                ownerAddress,
            };
        } catch (err) {
            if (attempt === 3) return { error: err.message };
        }
    }
    return { error: 'TSDR refused the request (HTTP 403); contacts skipped' };
}

// ---------- Run ----------
let pushed = 0;
let skippedSeen = 0;
let skippedIndividual = 0;
let totalMatches = 0;
const filters = baseFilters();
let contactsOff = !includeContacts;

outer: for (const w of windows) {
    const must = w ? [...filters, w] : filters;
    for (let offset = 0; offset < WINDOW; offset += PAGE) {
        if (pushed >= cap || nearTimeout()) break outer;
        const body = { query: { bool: { must } }, size: PAGE, from: offset, track_total_hits: true };
        if (sortByDate) body.sort = [{ filedDate: 'desc' }, { id: 'desc' }];
        const hits = await search(body);
        if (!hits) { log.warning('USPTO search unavailable; stopping.'); break outer; }
        if (offset === 0) totalMatches += hits.totalValue ?? 0;
        const page = hits.hits ?? [];
        for (const h of page) {
            if (pushed >= cap || nearTimeout()) break outer;
            const s = h.source ?? h._source;
            if (!s?.id) continue;
            if (seen.has(s.id)) { skippedSeen += 1; continue; }
            const individual = isIndividual(s);
            if (excludeIndividuals && individual) { skippedIndividual += 1; continue; }
            const row = toRow(s);
            if (!contactsOff) {
                if (individual) {
                    row.contactsNote = 'owner is an individual: contact lookup skipped';
                } else {
                    const c = await contacts(s.id);
                    if (c.error) {
                        row.contactsNote = `contacts unavailable: ${c.error}`;
                        if (tsdrBlocked >= 3) {
                            contactsOff = true;
                            log.warning('TSDR keeps refusing requests; contacts are off for the rest of this run.');
                        }
                    } else {
                        const { ownerAddress: tsdrAddress, ...rest } = c;
                        Object.assign(row, rest);
                        if (!row.ownerAddress && tsdrAddress) row.ownerAddress = tsdrAddress;
                    }
                }
            }
            row.scrapedAt = new Date().toISOString();
            await Actor.pushData(row);
            await Actor.charge({ eventName: 'trademark' }).catch(() => {});
            seen.add(s.id);
            pushed += 1;
            if (pushed % 50 === 0) log.info(`${pushed} trademark(s) so far.`);
        }
        if (page.length < PAGE) break;
    }
}

if (state) await state.setValue(stateKey, [...seen].slice(-200_000));
const summary = {
    trademarksReturned: pushed,
    matchesInIndex: totalMatches,
    skippedAlreadySeen: skippedSeen,
    skippedIndividuals: skippedIndividual,
    filedFrom: from,
    filedTo: to,
    contacts: includeContacts ? (contactsOff ? 'stopped early (TSDR refused)' : 'on') : 'off',
    contactLookups: tsdrCalls,
    contactRetries403: tsdr403,
};
await Actor.setValue('SUMMARY', summary);
log.info(`Done. ${JSON.stringify(summary)}`);
if (!pushed) {
    await Actor.pushData({ note: skippedSeen ? 'No new trademarks since the last run (onlyNew). Not charged.' : 'No trademarks matched. Not charged.', ...summary });
} else {
    log.info('If this run saved you time, a quick rating helps keep this actor maintained: https://apify.com/scrapemint/uspto-trademark-search/reviews');
}
await Actor.exit();
