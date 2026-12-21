// ForexFactory Economic Calendar Scraper (No Login)
//
// Strategy
// --------
// ForexFactory itself publishes its weekly calendar as a free static JSON
// feed on a CDN (faireconomy.media). For the common ranges we fetch that
// feed over plain HTTP: no browser, no proxy, near-zero compute. Each feed
// entry is { title, country, date (ISO+offset), impact, forecast, previous }.
//
// For ranges the feed cannot serve (this_month, next_month, custom spans,
// or when the caller wants per-event detail pages) we fall back to scraping
// the public HTML calendar with Playwright. The HTML page accepts:
//   ?day=may9.2026          single day
//   ?week=may3.2026         week starting Sunday
//   ?month=may.2026         full month
//   ?range=may1.2026-may7.2026   custom span
// Each event is a `tr.calendar__row` with cells for time, currency,
// impact, title, actual, forecast, previous. Day-breaker rows reset the
// current date as we walk the table top to bottom.
//
// Output schema is identical for both paths so downstream pipelines do not
// care which path produced a row.
//
// Pay-per-event:
//   event_row ($0.01) charged when an event row is pushed.
//   First 2 event rows per run are free.

import { Actor, log } from 'apify';
import { PlaywrightCrawler } from 'crawlee';

const FREE_TIER_ROWS = 2;
const BASE = 'https://www.forexfactory.com';
const FEED_BASE = 'https://nfs.faireconomy.media';
// Our own archive of the weekly feed: one record { weeks: { 'YYYY-MM-DD' (Sunday): [feed entries] } }.
// Seeded from public Wayback Machine copies (which rate-limit cloud IPs, so
// they are not read at run time) and refreshed daily by our private
// ff-archive-updater actor. Read through a signed, read-only record URL.
const ARCHIVE_URL = 'https://api.apify.com/v2/key-value-stores/FI4qUpm2JbmzrOvx2/records/weeks?signature=NXGp3yopoTP2xBDZGO8J';
const FEED_THISWEEK = `${FEED_BASE}/ff_calendar_thisweek.json`;
let archiveCache = null;
const MONTH_ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Browser detail pages cost a full residential nav each; at $0.01/row anything
// beyond this cap runs at a loss, so the detail queue is hard-capped per run.
const DETAIL_CAP = 50;
// Stop the crawler before the platform kills the run so flushed rows and
// charges survive (a hard timeout costs the full compute and loses the tail).
const timeoutAtMs = process.env.ACTOR_TIMEOUT_AT ? Date.parse(process.env.ACTOR_TIMEOUT_AT) : null;
// 150s of headroom, not 60s. The deadline is only tested at the START of a
// request handler, so a handler already running when it passes still gets to
// finish; with the old 60s margin one slow page overshot the platform timeout
// and the run was killed as TIMED-OUT, which loses the closing summary and
// leaves the buyer with a failed-looking run. 372 of 3193 runs in the 30 days
// to 2026-08-10 ended that way, 11.7%, on the actor with the highest unit
// price in the fleet.
const deadlineMs = timeoutAtMs ? timeoutAtMs - 150000 : null;
const pastDeadline = () => deadlineMs && Date.now() > deadlineMs;

await Actor.init();

const input = (await Actor.getInput()) ?? {};
const {
    range = 'this_week',
    startDate = '',
    endDate = '',
    currencies = [],
    impactLevels = ['high', 'medium'],
    includeDetail = false,
    includeActuals = false,
    maxEvents = 1000,
    concurrency = 3,
    proxyConfiguration: proxyInput,
} = input;

const cleanCurrencies = new Set((Array.isArray(currencies) ? currencies : [currencies])
    .map((c) => String(c || '').trim().toUpperCase()).filter(Boolean));
const cleanImpacts = new Set((Array.isArray(impactLevels) ? impactLevels : [impactLevels])
    .map((i) => String(i || '').trim().toLowerCase()).filter(Boolean));
if (cleanImpacts.size === 0) { ['high', 'medium'].forEach((i) => cleanImpacts.add(i)); }

let totalRowsPushed = 0;
let calendarBlockedGlobal = false;

// ---------- Path selection: cheap HTTP feed first, browser only if needed ----------

// The weekly JSON feed never carries released actual values. When the buyer
// wants actuals and the range includes days that already happened, read the
// calendar page instead.
const PAST_RANGES = new Set(['today', 'yesterday', 'this_week', 'last_week']);
const wantsActuals = includeActuals && PAST_RANGES.has(String(range || 'this_week').toLowerCase());
// The calendar PAGE answers Apify datacenter IPs with 403 most of the time
// (6 of 6 tries on 2026-12-21), and only the this-week feed exists
// (lastweek/nextweek/thismonth feeds are 404). Past weeks are therefore read
// from public Wayback Machine copies of that same this-week feed, which is
// archived nearly every day. Future weeks have no published feed yet.
const span = rangeSpan(range, startDate, endDate);
let served = false;
if (!includeDetail && !wantsActuals && span) {
    log.info(`Reading weekly feed + archive for ${span.fromYmd}..${span.toYmd} (range=${range}).`);
    served = await runFromFeed(span);
}

if (!served) {
    if (includeDetail) log.info('includeDetail set: using browser path for detail pages.');
    else if (wantsActuals) log.info('includeActuals set: using browser path to read released actual values.');
    else log.info(`Range "${range}" not covered by the weekly feed or its archive; using browser path.`);
    await runPlaywright({ quietIfBlocked: Boolean(span) });
    // Page blocked and nothing returned: still give the scheduled values
    // (forecast/previous) from the feed and archive instead of an empty run.
    if (totalRowsPushed === 0 && calendarBlockedGlobal && span) {
        log.info('Calendar page blocked; serving the same events from the weekly feed and archive (no actual values).');
        served = await runFromFeed(span, { note: 'The calendar page was blocked, so these rows come from the weekly feed and its archive: forecast and previous are filled, actual is empty.' });
        if (!served) await pushBlockedNote();
    }
}

log.info(`Run complete. Events pushed: ${totalRowsPushed}.`);
// Ask satisfied users for a rating; only after runs that returned data.
if (totalRowsPushed > 0) log.info('If this run saved you time, a quick rating helps keep this actor maintained: https://apify.com/scrapemint/forexfactory-economic-calendar/reviews');
await Actor.exit();

// ---------- JSON feed path ----------

// Resolve any input range to an inclusive YYYY-MM-DD span (UTC dates).
function rangeSpan(r, sd, ed) {
    const key = String(r || 'this_week').toLowerCase();
    const today = new Date();
    const ymd = (d) => d.toISOString().slice(0, 10);
    const wk = startOfWeek(today);
    const span = (a, b) => ({ fromYmd: ymd(a), toYmd: ymd(b) });
    if (key === 'today') return span(today, today);
    if (key === 'tomorrow') return span(addDays(today, 1), addDays(today, 1));
    if (key === 'yesterday') return span(addDays(today, -1), addDays(today, -1));
    if (key === 'this_week') return span(wk, addDays(wk, 6));
    if (key === 'next_week') return span(addDays(wk, 7), addDays(wk, 13));
    if (key === 'last_week') return span(addDays(wk, -7), addDays(wk, -1));
    if (key === 'this_month' || key === 'next_month') {
        const m = today.getUTCMonth() + (key === 'next_month' ? 1 : 0);
        return span(new Date(Date.UTC(today.getUTCFullYear(), m, 1)), new Date(Date.UTC(today.getUTCFullYear(), m + 1, 0)));
    }
    if (key === 'custom') {
        const s = parseYmd(sd);
        const e = parseYmd(ed);
        if (!s || !e || e < s) return null;
        if ((e - s) > 30 * 86400000) e.setTime(s.getTime() + 30 * 86400000);
        return span(s, e);
    }
    return null;
}


async function getJson(url, label) {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const ac = new AbortController();
            const timer = setTimeout(() => ac.abort(), 30000);
            const res = await fetch(url, { signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ScrapemintCalendar/1.0)', Accept: 'application/json' } });
            clearTimeout(timer);
            if (res.ok) return await res.json();
            log.info(`${label}: HTTP ${res.status}`);
            if (res.status !== 429 && res.status < 500) return null;
        } catch (e) {
            log.warning(`${label} fetch failed: ${e?.message}`);
        }
        await new Promise((x) => setTimeout(x, 3000 * (attempt + 1)));
    }
    return null;
}

async function loadArchive() {
    if (archiveCache) return archiveCache;
    const d = await getJson(ARCHIVE_URL, 'Archive');
    archiveCache = (d && typeof d.weeks === 'object') ? d.weeks : {};
    return archiveCache;
}

async function fetchFeed(name) {
    const url = `${FEED_BASE}/ff_calendar_${name}.json`;
    try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 30000);
        const res = await fetch(url, {
            signal: ac.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; ScrapemintCalendar/1.0)',
                Accept: 'application/json',
            },
        });
        clearTimeout(timer);
        if (!res.ok) { log.info(`Feed ${name}: HTTP ${res.status}`); return null; }
        const data = await res.json();
        return Array.isArray(data) ? data : null;
    } catch (e) {
        log.warning(`Feed ${name} fetch failed: ${e?.message}`);
        return null;
    }
}

function feedEntryToEvent(fe) {
    const iso = String(fe.date || '');
    const date = iso.slice(0, 10) || null;
    const timePart = iso.length >= 16 ? iso.slice(11, 16) : null;
    const impact = mapFeedImpact(fe.impact);
    const isAllDay = impact === 'holiday' && (!timePart || timePart === '00:00');
    const off = iso.match(/([+-]\d{2}:\d{2})$/);
    const displayTimezone = off ? `GMT${off[1]}` : 'ForexFactory display zone';
    return {
        eventIdRaw: null,
        date,
        time: isAllDay ? null : timePart,
        isAllDay,
        // Full ISO string with offset; downstream Date.parse() resolves to UTC.
        timestamp: iso || null,
        currency: fe.country ? String(fe.country).toUpperCase() : null,
        impact,
        title: fe.title || null,
        actual: null, // weekly feed does not carry the released actual value
        forecast: fe.forecast || null,
        previous: fe.previous || null,
        revised: null,
        detailUrl: null,
        displayTimezone,
    };
}

function mapFeedImpact(s) {
    const t = String(s || '').toLowerCase();
    if (t.includes('high')) return 'high';
    if (t.includes('medium')) return 'medium';
    if (t.includes('low')) return 'low';
    if (t.includes('holiday') || t.includes('non-economic')) return 'holiday';
    return null;
}

// Serve [fromYmd, toYmd] week by week: the live feed for the current week,
// archived copies of it for past weeks. Returns false (browser fallback) only
// when no week in the span could be served.
async function runFromFeed(span, { note = null } = {}) {
    const today = new Date();
    const curWs = startOfWeek(today).toISOString().slice(0, 10);
    const from = parseYmd(span.fromYmd);
    const to = parseYmd(span.toYmd);
    const weeks = [];
    for (let ws = startOfWeek(from); ws <= to; ws = addDays(ws, 7)) weeks.push(new Date(ws.getTime()));
    const merged = [];
    const missing = [];
    for (const ws of weeks) {
        const wsY = ws.toISOString().slice(0, 10);
        let rows = null;
        if (wsY === curWs) rows = await fetchFeed('thisweek');
        else if (wsY < curWs) rows = (await loadArchive())[wsY] || null;
        if (rows) merged.push(...rows); else missing.push(wsY);
    }
    if (missing.length === weeks.length) {
        log.warning(`No feed or archive copy for week(s) ${missing.join(', ')}.`);
        return false;
    }

    const seen = new Set();
    let pushed = 0;
    for (const fe of merged) {
        if (totalRowsPushed >= maxEvents) break;
        const ev = feedEntryToEvent(fe);
        if (!ev.title) continue;
        if (!ev.date || ev.date < span.fromYmd || ev.date > span.toYmd) continue;
        if (cleanCurrencies.size > 0 && ev.currency && !cleanCurrencies.has(ev.currency)) continue;
        if (!ev.impact || !cleanImpacts.has(ev.impact)) continue;

        const dedupeKey = `${ev.date}|${ev.time}|${ev.currency}|${ev.title}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const row = buildRow(ev);
        row.displayTimezone = ev.displayTimezone || 'America/New_York';
        await flushRow(row);
        pushed += 1;
    }
    log.info(`Feed/archive path pushed ${pushed} events.`);
    if (missing.length || note) {
        const future = missing.filter((w) => w > curWs);
        const past = missing.filter((w) => w < curWs);
        const parts = [];
        if (note) parts.push(note);
        if (future.length) parts.push(`Week(s) starting ${future.join(', ')} are not published yet: ForexFactory releases each week's calendar feed at the start of that week.`);
        if (past.length) parts.push(`No archived copy was found for week(s) starting ${past.join(', ')}.`);
        // Free note row, never charged.
        await Actor.pushData({ range, startDate: span.fromYmd, endDate: span.toYmd, found: pushed > 0, partial: missing.length > 0, note: parts.join(' ') });
    }
    return true;
}

// ---------- Browser fallback path ----------

async function runPlaywright({ quietIfBlocked = false } = {}) {
// SERP and RESIDENTIAL proxy groups are stripped. ForexFactory answers the
// calendar page with 403 from datacenter IPs; we do not route around that
// block with residential IPs. Past and current weeks are served from the
// public weekly feed and its archive instead. Buyer-owned proxyUrls pass
// through untouched.
function sanitizeProxyInput(p) {
    if (!p || typeof p !== 'object') return p;
    const out = { ...p };
    if (Array.isArray(out.apifyProxyGroups)) {
        const serpStripped = out.apifyProxyGroups.filter((g) => !/SERP|RESIDENTIAL/i.test(String(g)));
        if (serpStripped.length !== out.apifyProxyGroups.length) {
            log.warning('Ignoring SERP/RESIDENTIAL proxy groups: this actor uses datacenter proxy or the public weekly feed only.');
        }
        if (serpStripped.length) out.apifyProxyGroups = serpStripped;
        else delete out.apifyProxyGroups;
    }
    return out;
}

let calendarBlocked = false;
const proxyConfiguration = await Actor.createProxyConfiguration(sanitizeProxyInput(proxyInput));
const calendarUrl = buildCalendarUrl({ range, startDate, endDate });
log.info(`Calendar URL: ${calendarUrl}`);

const crawler = new PlaywrightCrawler({
    proxyConfiguration,
    maxConcurrency: Math.max(1, Math.min(10, Number(concurrency) || 3)),
    headless: true,
    // A single page must not be able to eat the whole run budget. At 60s
    // navigation plus 120s per handler plus 2 retries, one bad URL could burn
    // roughly 360s of a 600s run, which is how this actor produced an 11.7%
    // TIMED-OUT rate. Blocked is blocked, so a second retry rarely converts.
    navigationTimeoutSecs: 45,
    requestHandlerTimeoutSecs: 60,
    maxRequestRetries: 1,
    useSessionPool: true,
    persistCookiesPerSession: true,
    sessionPoolOptions: {
        maxPoolSize: 50,
        sessionOptions: { maxUsageCount: 6, maxErrorScore: 1 },
    },
    launchContext: {
        launchOptions: {
            args: [
                '--disable-blink-features=AutomationControlled',
                '--disable-features=IsolateOrigins,site-per-process',
                // Images are the bulk of residential bandwidth and the parser
                // only reads text. Blink flag, NOT page.route (route aborts
                // kill the browser cache and cost more than they save).
                '--blink-settings=imagesEnabled=false',
            ],
        },
    },
    preNavigationHooks: [
        async ({ page, browserController }, gotoOptions) => {
            gotoOptions.waitUntil = 'domcontentloaded';
            gotoOptions.timeout = 90000;
            await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
            // Force UTC timezone display and 24h time format.
            try {
                const ctx = browserController?.browserContext || page.context();
                await ctx.addCookies([
                    { name: 'fftimezoneoffset', value: '0', domain: '.forexfactory.com', path: '/' },
                    { name: 'fftimeformat', value: '1', domain: '.forexfactory.com', path: '/' },
                ]);
            } catch (e) {
                log.debug(`cookie set failed: ${e?.message}`);
            }
        },
    ],
    async requestHandler(ctx) {
        if (pastDeadline()) {
            log.warning('Approaching actor timeout; stopping crawl so pushed rows and charges survive.');
            await ctx.crawler.stop();
            return;
        }
        const t = ctx.request.userData.type;
        if (t === 'calendar') return handleCalendar(ctx);
        if (t === 'event_detail') return handleEventDetail(ctx);
    },
    failedRequestHandler({ request, error }) {
        const msg = String(error?.message || '');
        if (/403/.test(msg) && request.userData?.type === 'calendar') calendarBlocked = true;
        log.warning(`Failed: ${request.url} -> ${msg}`);
    },
});

await crawler.addRequests([{
    url: calendarUrl,
    userData: { type: 'calendar' },
    uniqueKey: `calendar:${calendarUrl}`,
}]);
await crawler.run();

// A blocked calendar page and a genuinely empty week both end with zero rows,
// which is indistinguishable to the caller. Say which one happened, and never
// charge for it.
calendarBlockedGlobal = calendarBlocked;
if (calendarBlocked && totalRowsPushed === 0 && !quietIfBlocked) await pushBlockedNote();

// A run that stopped on its own budget used to say so only in the log, where a
// buyer reading the dataset never sees it, and the rows it did return looked
// like the whole answer. Free note, never charged.
if (pastDeadline()) {
    await Actor.pushData({
        range,
        startDate: startDate || null,
        endDate: endDate || null,
        found: totalRowsPushed > 0,
        partial: true,
        note: `stopped early to stay inside the run timeout, so this is a partial calendar: ${totalRowsPushed} row(s) returned and only those were charged. `
            + 'A day or week range reads a JSON feed and finishes in seconds; month, custom and detail ranges open the calendar page and are far slower.',
    });
}
}

async function pushBlockedNote() {
    const advice = 'ForexFactory blocks its calendar page from cloud IPs. Past weeks and the current week are served from the public weekly feed and its archive (forecast and previous, no actual values); run without includeDetail and includeActuals to use that path. Next week\'s calendar appears in the feed when that week starts.';
    log.warning(`Calendar page blocked (403): ${advice}`);
    await Actor.pushData({
        range,
        startDate: startDate || null,
        endDate: endDate || null,
        found: false,
        blocked: true,
        note: `calendar page returned 403; no rows returned and nothing charged. ${advice}`,
    });
}

// ---------- Handlers ----------

async function handleCalendar({ page, request, crawler: c }) {
    await dismissBanners(page);
    log.info(`Loading calendar page: ${request.url}`);

    try {
        await page.waitForSelector('table.calendar__table, .calendar__row', { timeout: 20000 });
    } catch {
        log.warning('Calendar table did not render; page may be gated.');
    }

    // The week table lazy-renders as you scroll, so a fixed scroll count raced
    // the parse and often captured only the first day (counts swung 9..76 run
    // to run). Scroll and poll until the row count stabilizes and more than one
    // day section is present, so the whole week is in the DOM before parsing.
    await waitForFullCalendar(page);

    const events = await extractCalendarEvents(page);
    log.info(`Parsed ${events.length} candidate events.`);

    // ForexFactory renders times in its display zone. Extract the GMT offset from
    // the settings panel so downstream pipelines can convert to UTC.
    const displayTimezone = await page.evaluate(() => {
        const body = document.body?.textContent || '';
        // FF settings panel renders e.g. "(GMT -04:00) Eastern Time".
        const m = body.match(/\(GMT\s*([+-])\s*(\d{1,2}):(\d{2})\)\s*([A-Za-z][A-Za-z /\-]{1,40})?/);
        if (m) {
            const sign = m[1];
            const hh = m[2].padStart(2, '0');
            const mm = m[3];
            const label = (m[4] || '').trim();
            return `GMT${sign}${hh}:${mm}${label ? ` (${label})` : ''}`;
        }
        return 'ForexFactory display zone';
    }).catch(() => 'ForexFactory display zone');
    log.info(`Display timezone: ${displayTimezone}`);

    const pendingDetailFetches = [];

    for (const ev of events) {
        if (totalRowsPushed >= maxEvents) break;

        if (cleanCurrencies.size > 0 && ev.currency && !cleanCurrencies.has(ev.currency)) continue;
        if (!ev.impact || !cleanImpacts.has(ev.impact)) continue;
        if (!ev.title) continue;

        const row = buildRow(ev);
        row.displayTimezone = displayTimezone || 'America/New_York';

        if (includeDetail && ev.detailUrl) {
            pendingDetailFetches.push({ row, detailUrl: ev.detailUrl });
        } else {
            await flushRow(row);
        }
    }

    if (pendingDetailFetches.length > DETAIL_CAP) {
        log.warning(`includeDetail matched ${pendingDetailFetches.length} events; fetching detail for the first ${DETAIL_CAP}, pushing the rest without detail.`);
    }
    for (const { row } of pendingDetailFetches.slice(DETAIL_CAP)) {
        await flushRow(row);
    }
    for (const { row, detailUrl } of pendingDetailFetches.slice(0, DETAIL_CAP)) {
        await c.addRequests([{
            url: detailUrl,
            userData: { type: 'event_detail', row },
            uniqueKey: `event_detail:${row.eventId}`,
        }]);
    }
}

async function handleEventDetail({ page, request }) {
    await dismissBanners(page);
    const { row } = request.userData;

    try {
        await page.waitForSelector('.calendarspecs, .calendarspecs__cell, h1, .calendar__details', { timeout: 12000 });
    } catch {}

    const detail = await extractEventDetail(page);
    Object.assign(row, detail);
    await flushRow(row);
}

// ---------- Extraction ----------

async function dismissBanners(page) {
    try {
        await page.evaluate(() => {
            const sel = [
                '#onetrust-accept-btn-handler',
                'button[aria-label*="accept" i]',
                'button[aria-label*="agree" i]',
                '[class*="cookie"] button',
                '#hg-cookie-consent button',
            ];
            for (const s of sel) {
                const el = document.querySelector(s);
                if (el) { el.click(); break; }
            }
        });
        await page.waitForTimeout(400);
    } catch {}
}

async function autoScroll(page, rounds = 2) {
    for (let i = 0; i < rounds; i += 1) {
        await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight));
        await page.waitForTimeout(700);
    }
}

// Scroll to the bottom repeatedly, polling the calendar row count until it stops
// growing across two consecutive checks (and at least two day sections exist),
// or a hard cap is hit. This makes the whole week render before we parse it.
async function waitForFullCalendar(page, { maxRounds = 22, settleRounds = 3, minRounds = 6 } = {}) {
    const count = () => page.evaluate(() => document.querySelectorAll('tr.calendar__row, .calendar__row').length).catch(() => 0);

    let prev = -1;
    let stable = 0;
    for (let i = 0; i < maxRounds; i += 1) {
        await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight)).catch(() => {});
        await page.waitForTimeout(900);
        const rows = await count();
        if (rows === prev) stable += 1;
        else stable = 0;
        // Only allow an early exit after a minimum number of rounds, so a brief
        // mid-load plateau (e.g. the first day rendered before the rest) does
        // not end the wait prematurely.
        if (i + 1 >= minRounds && stable >= settleRounds) break;
        prev = rows;
    }
    // Scroll back to top so any top-anchored rows are in view for extraction.
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    await page.waitForTimeout(400);
}

async function extractCalendarEvents(page) {
    return page.evaluate(() => {
        const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
        const out = [];

        // Day-breaker rows carry no year ("Mon May 10"), so the year has to come
        // from the page we asked for, not from the clock. Anchoring on today made
        // every historical pull stamp the current year: values correct, dates
        // wrong. Reported 2026-08-18 against a 2024 range.
        //
        // Every URL this actor builds carries the year already:
        //   ?month=aug.2026  ?week=aug18.2026  ?range=aug18.2026-sep2.2026
        const ANCHOR = (() => {
            const M = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
            const m = (location.search || '')
                .match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\d{0,2}\.(\d{4})/i);
            // A bare /calendar means "today", where the clock is the right anchor.
            return m ? { month: M[m[1].toLowerCase()], year: parseInt(m[2], 10) } : null;
        })();
        let currentDate = null;
        let currentDateStr = null;

        const rows = [...document.querySelectorAll('tr.calendar__row, .calendar__row')];
        let lastTime = null;

        for (const tr of rows) {
            const cls = tr.className || '';

            if (cls.includes('day-breaker') || cls.includes('calendar__row--day-breaker')) {
                const dateText = text(tr);
                const parsed = parseDateBreaker(dateText);
                if (parsed) {
                    currentDate = parsed;
                    currentDateStr = isoDate(parsed);
                    lastTime = null;
                }
                continue;
            }

            // Skip filter rows etc.
            if (!tr.querySelector('.calendar__currency, .calendar__event, .calendar__impact')) continue;

            const timeRaw = text(tr.querySelector('.calendar__time'));
            const currency = text(tr.querySelector('.calendar__currency'));

            let impact = null;
            const impactCell = tr.querySelector('.calendar__impact');
            if (impactCell) {
                const titleEl = impactCell.querySelector('[title]');
                if (titleEl) {
                    const t = (titleEl.getAttribute('title') || '').toLowerCase();
                    if (t.includes('high')) impact = 'high';
                    else if (t.includes('medium')) impact = 'medium';
                    else if (t.includes('low')) impact = 'low';
                    else if (t.includes('holiday') || t.includes('non-economic')) impact = 'holiday';
                }
                if (!impact) {
                    const html = (impactCell.innerHTML || '').toLowerCase();
                    if (/impact-red|ff-impact-red/.test(html)) impact = 'high';
                    else if (/impact-ora|ff-impact-ora/.test(html)) impact = 'medium';
                    else if (/impact-yel|ff-impact-yel/.test(html)) impact = 'low';
                    else if (/impact-gra|ff-impact-gra/.test(html)) impact = 'holiday';
                }
            }

            const titleEl = tr.querySelector('.calendar__event-title, .calendar__event');
            const title = text(titleEl);

            const actualText = text(tr.querySelector('.calendar__actual'));
            const forecastText = text(tr.querySelector('.calendar__forecast'));
            const previousEl = tr.querySelector('.calendar__previous');
            const previousText = text(previousEl);

            // Revised: ForexFactory shows revised value via tooltip (.calendar__previous span[title]) or as <span class="revised">.
            let revisedText = null;
            const revisedEl = tr.querySelector('.calendar__previous .revised, .revised, .calendar__previous span[title]');
            if (revisedEl) {
                revisedText = text(revisedEl) || revisedEl.getAttribute('title') || null;
                // Some templates put the original in title and revised in text.
                if (revisedText && /revised/i.test(revisedEl.getAttribute('title') || '')) {
                    revisedText = revisedText.replace(/^.*revised:?\s*/i, '');
                }
            }

            const detailLink = tr.querySelector('.calendar__detail a, .calendar__event-link, a.calendar__detail-toggler');
            let detailUrl = null;
            if (detailLink) {
                const href = detailLink.getAttribute('href');
                if (href) detailUrl = href.startsWith('http') ? href : `https://www.forexfactory.com${href}`;
            }
            const eventIdAttr = tr.getAttribute('data-event-id') || tr.getAttribute('data-eventid') || null;

            // Some rows continue the time from the previous row (blank time cell).
            let time = (timeRaw || '').replace(/\s+/g, '');
            if (!time && lastTime) time = lastTime;
            if (time) lastTime = time;

            const isAllDay = /all day|tentative/i.test(time);
            const timestamp = currentDateStr && time && !isAllDay ? buildIsoTimestamp(currentDateStr, time) : null;

            out.push({
                eventIdRaw: eventIdAttr,
                date: currentDateStr,
                time: isAllDay ? null : (time || null),
                isAllDay,
                timestamp,
                currency: currency ? currency.toUpperCase() : null,
                impact,
                title: title || null,
                actual: actualText || null,
                forecast: forecastText || null,
                previous: previousText || null,
                revised: revisedText || null,
                detailUrl,
            });
        }

        return out;

        function parseDateBreaker(s) {
            if (!s) return null;
            // Examples: "Mon May 10", "Monday, May 10", "May 10"
            const monthMap = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
            const m = s.toLowerCase().match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})/);
            if (!m) return null;
            const month = monthMap[m[1]];
            const day = parseInt(m[2], 10);
            // Year is implicit in the row, so take it from the requested page and
            // fall back to the clock only for a bare /calendar (which means today).
            const now = new Date();
            const base = ANCHOR || { month: now.getUTCMonth(), year: now.getUTCFullYear() };
            let year = base.year;
            // A single calendar page can straddle a Dec-Jan boundary, so roll the
            // year relative to the anchor month rather than to today.
            if (month < base.month - 6) year += 1; // forward
            if (month > base.month + 6) year -= 1; // backward
            return new Date(Date.UTC(year, month, day));
        }
        function isoDate(d) {
            return d.toISOString().slice(0, 10);
        }
        function buildIsoTimestamp(dateStr, timeStr) {
            // timeStr formats: "12:30", "12:30am", "8:30pm", "08:30"
            let s = timeStr.toLowerCase().replace(/\s+/g, '');
            let ampm = null;
            if (s.endsWith('am')) { ampm = 'am'; s = s.slice(0, -2); }
            else if (s.endsWith('pm')) { ampm = 'pm'; s = s.slice(0, -2); }
            const m = s.match(/^(\d{1,2}):?(\d{2})$/);
            if (!m) return null;
            let hours = parseInt(m[1], 10);
            const mins = parseInt(m[2], 10);
            if (ampm === 'pm' && hours < 12) hours += 12;
            if (ampm === 'am' && hours === 12) hours = 0;
            if (hours > 23 || mins > 59) return null;
            const hh = String(hours).padStart(2, '0');
            const mm = String(mins).padStart(2, '0');
            // Naive datetime in ForexFactory's display timezone (carried per-row as displayTimezone).
            return `${dateStr}T${hh}:${mm}:00`;
        }
    });
}

async function extractEventDetail(page) {
    return page.evaluate(() => {
        const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
        const grab = (label) => {
            const labels = [...document.querySelectorAll('.calendarspecs__name, .calendarspecs__label, .calendar__details-label, dt, th')];
            for (const l of labels) {
                if (text(l).toLowerCase().startsWith(label.toLowerCase())) {
                    const val = l.nextElementSibling || l.parentElement?.querySelector('.calendarspecs__value, .calendar__details-value, dd, td');
                    if (val) return text(val);
                }
            }
            return null;
        };

        const description = (() => {
            const sel = document.querySelector('.calendarspecs__description, .calendar__details-description, .description');
            if (sel) return text(sel).slice(0, 1200);
            const meta = document.querySelector('meta[name="description"]');
            return meta?.getAttribute('content')?.slice(0, 1200) || null;
        })();

        return {
            source: grab('Source') || grab('Released by'),
            frequency: grab('Frequency') || grab('Released'),
            description,
        };
    });
}

// ---------- Routing helpers ----------

function buildRow(ev) {
    const slug = (ev.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const eventId = ev.eventIdRaw
        ? `ff-${ev.eventIdRaw}`
        : `${ev.date || 'na'}-${ev.currency || 'NA'}-${slug || 'event'}`;

    const actualParsed = parseValue(ev.actual);
    const forecastParsed = parseValue(ev.forecast);
    const previousParsed = parseValue(ev.previous);
    const revisedParsed = parseValue(ev.revised);

    return {
        eventId,
        url: ev.detailUrl || `${BASE}/calendar`,
        date: ev.date || null,
        time: ev.time || null,
        timestamp: ev.timestamp || null,
        currency: ev.currency || null,
        impact: ev.impact || null,
        title: ev.title || null,
        actual: ev.actual || null,
        actualNumeric: actualParsed.numeric,
        forecast: ev.forecast || null,
        forecastNumeric: forecastParsed.numeric,
        previous: ev.previous || null,
        previousNumeric: previousParsed.numeric,
        revised: ev.revised || null,
        revisedNumeric: revisedParsed.numeric,
        unit: actualParsed.unit || forecastParsed.unit || previousParsed.unit || null,
        isAllDay: !!ev.isAllDay,
        // Detail fields populated by detail handler when includeDetail is on.
        source: null,
        frequency: null,
        description: null,
        scrapedAt: null,
    };
}

function parseValue(s) {
    if (!s) return { numeric: null, unit: null };
    const raw = String(s).trim();
    const m = raw.match(/(-?[\d,]+(?:\.\d+)?)\s*([%KMBkmb]|bps|trillion|billion|million|thousand)?/);
    if (!m) return { numeric: null, unit: null };
    let n = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(n)) return { numeric: null, unit: null };
    const u = (m[2] || '').toLowerCase();
    if (u === 'k' || u === 'thousand') { n *= 1e3; }
    else if (u === 'm' || u === 'million') { n *= 1e6; }
    else if (u === 'b' || u === 'billion') { n *= 1e9; }
    else if (u === 'trillion') { n *= 1e12; }
    return { numeric: n, unit: m[2] || null };
}

// Persist and bill one row. pushData and charge MUST be awaited: the feed path
// emits all rows in a tight synchronous loop and then calls Actor.exit(), so an
// un-awaited write would never flush before the process exits (the dataset would
// come back empty and the charge would be dropped).
async function flushRow(row) {
    row.scrapedAt = new Date().toISOString();
    await Actor.pushData(row);
    totalRowsPushed += 1;
    if (totalRowsPushed > FREE_TIER_ROWS) {
        // Tiered since 2026-10-01. Traders act on high-impact releases; a bank
        // holiday row is filler. Pricing follows that instead of charging one
        // flat rate for both. `event_row` stays in the published schedule as a
        // legacy name so a build pushed after 10-01 but before this code lands
        // still bills, rather than failing on an event the schedule knows
        // nothing about.
        const tier = row.impact === 'high' ? 'high' : row.impact === 'medium' ? 'medium' : 'low';
        try {
            await Actor.charge({ eventName: `event_row_${tier}` });
        } catch (err) {
            log.warning(`charge failed: ${err?.message}`);
        }
    }
}

// ---------- URL helpers ----------

function buildCalendarUrl({ range, startDate, endDate }) {
    const r = String(range || 'this_week').toLowerCase();
    const today = new Date();

    if (r === 'today') return `${BASE}/calendar?day=${ffDate(today)}`;
    if (r === 'tomorrow') {
        const d = addDays(today, 1);
        return `${BASE}/calendar?day=${ffDate(d)}`;
    }
    if (r === 'yesterday') {
        const d = addDays(today, -1);
        return `${BASE}/calendar?day=${ffDate(d)}`;
    }
    if (r === 'this_week') {
        const start = startOfWeek(today);
        return `${BASE}/calendar?week=${ffDate(start)}`;
    }
    if (r === 'next_week') {
        const start = addDays(startOfWeek(today), 7);
        return `${BASE}/calendar?week=${ffDate(start)}`;
    }
    if (r === 'last_week') {
        const start = addDays(startOfWeek(today), -7);
        return `${BASE}/calendar?week=${ffDate(start)}`;
    }
    if (r === 'this_month') {
        return `${BASE}/calendar?month=${MONTH_ABBR[today.getUTCMonth()]}.${today.getUTCFullYear()}`;
    }
    if (r === 'next_month') {
        const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
        return `${BASE}/calendar?month=${MONTH_ABBR[d.getUTCMonth()]}.${d.getUTCFullYear()}`;
    }
    if (r === 'custom') {
        const s = parseYmd(startDate);
        const e = parseYmd(endDate);
        if (!s || !e) {
            log.warning(`Custom range needs startDate and endDate (YYYY-MM-DD). Falling back to this_week.`);
            return buildCalendarUrl({ range: 'this_week' });
        }
        if ((e - s) > 30 * 86400000) {
            log.warning('Custom range exceeds 30 days; clamping endDate.');
            e.setTime(s.getTime() + 30 * 86400000);
        }
        return `${BASE}/calendar?range=${ffDate(s)}-${ffDate(e)}`;
    }
    return `${BASE}/calendar`;
}

function ffDate(d) {
    return `${MONTH_ABBR[d.getUTCMonth()]}${d.getUTCDate()}.${d.getUTCFullYear()}`;
}

function addDays(d, n) {
    const x = new Date(d.getTime());
    x.setUTCDate(x.getUTCDate() + n);
    return x;
}

function startOfWeek(d) {
    // ForexFactory weeks start on Sunday.
    const x = new Date(d.getTime());
    const day = x.getUTCDay();
    x.setUTCDate(x.getUTCDate() - day);
    return x;
}

function parseYmd(s) {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}
