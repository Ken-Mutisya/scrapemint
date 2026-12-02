// UFC, MMA & Boxing Fight Odds: every upcoming fight across sportsbooks
//
// Strategy
// --------
// BestFightOdds (MMA: UFC, ONE, PFL, Cage Warriors, Oktagon, ...) and its sister
// site ProBoxingOdds (boxing) list every upcoming fight with the current
// moneyline at each sportsbook, plain HTML, no key, reachable from Apify
// datacenter IPs (verified 2026-12-02). Same markup on both: each event is two
// tables, names (left) and odds (right). The odds <thead> names the books
// (data-b = book id); every odds cell carries data-li="[book, side, matchup]",
// so cells are read by id, never by column position (boxing rows have an extra
// time cell). Rows with class "pr" are prop bets and are skipped.
// ▲/▼ after a price marks line movement.
//
// Pay per event
// -------------
//   fight ($0.002) one fight with both fighters' prices at every book, best
//   price, average and no-vig probability. The first fight of every run is free.

import { Actor, log } from 'apify';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FREE_TIER_ROWS = 1;
const PM = new Set(['Kalshi', 'Polymarket']);

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const { sports = ['mma', 'boxing'], promotions = [], fighters = [], includeFutureEvents = false, includePredictionMarkets = true, maxFights = 500 } = input;

const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[\n,]+/)).map((s) => String(s).trim()).filter(Boolean);
const text = (h) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
const promoFilter = list(promotions).map((p) => p.toLowerCase());
const fighterFilter = list(fighters).map((p) => p.toLowerCase());
const cap = Math.max(1, Math.min(5000, Number(maxFights) || 500));
const dec = (am) => (am === null ? null : am > 0 ? 1 + am / 100 : 1 + 100 / Math.abs(am));
const imp = (am) => (am === null ? null : am > 0 ? 100 / (am + 100) : Math.abs(am) / (Math.abs(am) + 100));
const r4 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const toAm = (d) => (d === null ? null : d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1)));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function eventDate(s) {
    const m = String(s ?? '').toLowerCase().match(/([a-z]+)\s+(\d{1,2})/);
    if (!m || !MONTHS.includes(m[1])) return null;
    const now = new Date(); const mo = MONTHS.indexOf(m[1]);
    let y = now.getUTCFullYear(); if (mo < now.getUTCMonth() - 1) y += 1; // December page listing January
    return `${y}-${String(mo + 1).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
}

async function getText(url) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(60_000) });
            if (res.ok) return await res.text();
            log.warning(`HTTP ${res.status} ${url} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    return null;
}

const SITES = { mma: 'https://www.bestfightodds.com', boxing: 'https://www.proboxingodds.com' };
const wanted = list(sports).map((x) => x.toLowerCase()).filter((x) => SITES[x]);
let pushed = 0; let billable = 0; let stop = false; let events = 0;
for (const sport of (wanted.length ? wanted : ['mma', 'boxing'])) {
    if (stop) break;
    const base = SITES[sport];
    const html = await getText(`${base}/`);
    if (!html) { log.warning(`${sport}: odds page unavailable`); continue; }
    const blocks = html.split('<div class="table-outer-wrapper"').slice(1);
    for (const blk of blocks) {
        if (stop) break;
        const header = (blk.match(/<div class="table-header">([\s\S]*?)<div class="share-area"/) || [])[1] ?? '';
        const h1 = text((header.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1]);
        let name; let dateTxt;
        if (sport === 'boxing') { dateTxt = h1.replace(/\s*Boxing Odds$/i, ''); name = `Boxing ${dateTxt}`; }
        else { name = h1.replace(/\s*Odds$/, ''); dateTxt = text((header.match(/class="table-header-date">([\s\S]*?)<\/span>/) || [])[1]); }
        const isFuture = /future events/i.test(name);
        if (isFuture && !includeFutureEvents) continue;
        if (promoFilter.length && !promoFilter.some((p) => name.toLowerCase().includes(p) || p === sport)) continue;
        const eventPath = (header.match(/href="(\/events\/[^"]+)"/) || [])[1] ?? null;
        const odds = (blk.match(/<table[\s\S]*?<\/table>/g) ?? [])[1]; if (!odds) continue;
        events += 1;
        // Book names by id from the header; each odds cell says data-li="[book, side, matchup]".
        const bookName = new Map([...((odds.match(/<thead>[\s\S]*?<\/thead>/) || [''])[0].matchAll(/<th[^>]*data-b="(\d+)"[^>]*>([\s\S]*?)<\/th>/g))]
            .map((m) => [m[1], text(m[2]).replace(/\s*\$\d+\s*Bonus.*$/i, '').trim()])); // "Kalshi$55 Bonusi" -> "Kalshi"
        const fights = new Map(); // matchup id -> {1:{fighter,url,prices,time}, 2:{...}}
        for (const r of odds.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
            if (/^<tr[^>]*class="pr"/.test(r)) continue; // prop-bet row
            const fighter = text((r.match(/<th scope="row"[^>]*>([\s\S]*?)<\/th>/) || [])[1]);
            if (!fighter) continue;
            const link = (r.match(/href="(\/fighters\/[^"]+)"/) || [])[1] ?? null;
            const time = (r.match(/data-time="([^"]+)"/) || [])[1] ?? null;
            let mu = null; let sideNo = null; const prices = {};
            for (const m of r.matchAll(/<td[^>]*data-li="\[(\d+),(\d),(\d+)\]"[^>]*>([\s\S]*?)<\/td>/g)) {
                mu = m[3]; sideNo = m[2];
                const book = bookName.get(m[1]) ?? `book ${m[1]}`;
                const raw = text(m[4]); const p = raw.match(/([+-]\d{3,5})/);
                if (!p || (!includePredictionMarkets && PM.has(book))) continue;
                prices[book] = { odds: Number(p[1]), movement: /▲/.test(raw) ? 'up' : /▼/.test(raw) ? 'down' : null };
            }
            mu = mu ?? (r.match(/data-admin-matchup="(\d+)"/) || [])[1] ?? (r.match(/data-mu="(\d+)"/) || [])[1] ?? null;
            if (!mu) continue;
            const f = fights.get(mu) ?? {}; const slot = sideNo ?? (f[1] ? '2' : '1');
            if (!f[slot]) f[slot] = { fighter, url: link ? `${base}${link}` : null, prices, time };
            fights.set(mu, f);
        }
        let n = 0;
        for (const [mu, f] of fights) {
            if (stop) break;
            const pair = [f[1], f[2]];
            if (!pair[0] || !pair[1]) continue;
            if (fighterFilter.length && !pair.some((p) => fighterFilter.some((x) => p.fighter.toLowerCase().includes(x)))) continue;
            if (!Object.keys(pair[0].prices).length && !Object.keys(pair[1].prices).length) continue;
            // Outlier guard: a book whose no-vig price for fighter 1 sits > 12 points
            // from the median of the other books (often a stale line or swapped
            // sides) is kept in the odds but left out of best price and arbitrage.
            const nv = (b) => { const x = pair[0].prices[b]; const y = pair[1].prices[b]; if (!x || !y) return null; const a1 = imp(x.odds); const a2 = imp(y.odds); return a1 / (a1 + a2); };
            const both = Object.keys(pair[0].prices).filter((b) => !PM.has(b) && pair[1].prices[b]);
            const outliers = new Set();
            if (both.length >= 3) {
                for (const b of both) {
                    const others = both.filter((o) => o !== b).map(nv).sort((u, v) => u - v);
                    const med = others.length % 2 ? others[(others.length - 1) / 2] : (others[others.length / 2 - 1] + others[others.length / 2]) / 2;
                    if (Math.abs(nv(b) - med) > 0.12) outliers.add(b);
                }
            }
            const side = (p) => {
                const sb = Object.entries(p.prices).filter(([b]) => !PM.has(b) && !outliers.has(b));
                const best = sb.reduce((acc, [b, o]) => (!acc || dec(o.odds) > dec(acc.odds) ? { book: b, odds: o.odds } : acc), null);
                const avgDec = sb.length ? sb.reduce((a, [, o]) => a + dec(o.odds), 0) / sb.length : null;
                return { best, avgOdds: avgDec ? toAm(avgDec) : null, booksQuoting: sb.length };
            };
            const s1 = side(pair[0]); const s2 = side(pair[1]);
            let p1 = null; let p2 = null;
            if (s1.avgOdds !== null && s2.avgOdds !== null) { const a = imp(s1.avgOdds); const b = imp(s2.avgOdds); p1 = r4(a / (a + b)); p2 = r4(b / (a + b)); }
            const arbSum = s1.best && s2.best ? 1 / dec(s1.best.odds) + 1 / dec(s2.best.odds) : null;
            if (pushed >= cap) { stop = true; break; }
            await Actor.pushData({
                sport, event: name, eventDate: isFuture ? null : eventDate(dateTxt),
                startTimeUtc: !isFuture && pair[0].time && eventDate(dateTxt) ? `${eventDate(dateTxt)}T${pair[0].time}:00Z` : null,
                eventUrl: eventPath ? `${base}${eventPath}` : null, matchupId: mu,
                fighter1: pair[0].fighter, fighter2: pair[1].fighter,
                favorite: p1 === null ? null : p1 >= p2 ? pair[0].fighter : pair[1].fighter,
                fighter1Odds: pair[0].prices, fighter2Odds: pair[1].prices,
                fighter1Best: s1.best, fighter2Best: s2.best, fighter1AvgOdds: s1.avgOdds, fighter2AvgOdds: s2.avgOdds,
                fighter1WinProb: p1, fighter2WinProb: p2, sportsbooksQuoting: Math.max(s1.booksQuoting, s2.booksQuoting),
                // lowConfidence: fewer than 3 sportsbooks quote both sides, or an undated
                // future fight. Those "arbs" are usually one stale line.
                arbitrage: arbSum === null ? null : { impliedSum: r4(arbSum), isArbitrage: arbSum < 1, booksCompared: both.length, lowConfidence: both.length < 3 || isFuture },
                outlierBooks: [...outliers],
                fighter1Url: pair[0].url, fighter2Url: pair[1].url, source: sport === 'boxing' ? 'ProBoxingOdds' : 'BestFightOdds', scrapedAt: new Date().toISOString(),
            });
            pushed += 1; billable += 1; n += 1;
            if (billable > FREE_TIER_ROWS) { try { const r = await Actor.charge({ eventName: 'fight' }); if (r?.eventChargeLimitReached) stop = true; } catch (err) { log.warning(`charge failed: ${err?.message}`); } }
        }
        log.info(`${name}${dateTxt && sport === 'mma' ? ` (${dateTxt})` : ''}: ${n} fight(s), books: ${[...bookName.values()].join(', ')}`);
    }
}
if (!pushed) await Actor.pushData({ note: `No fights matched${promoFilter.length ? ` promotions ${promoFilter.join(', ')}` : ''}${fighterFilter.length ? ` fighters ${fighterFilter.join(', ')}` : ''}. Not charged.` });
await Actor.setValue('SUMMARY', { events, fights: pushed });
log.info(`Done. ${pushed} fight(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
