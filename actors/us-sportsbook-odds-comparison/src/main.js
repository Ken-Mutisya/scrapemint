// US Sportsbook Odds Comparison: 8 sportsbooks + Kalshi + Polymarket
//
// Strategy
// --------
// Action Network's public scoreboard JSON carries every licensed US book by
// state, no key, reachable from Apify datacenter IPs (verified 2026-12-01):
//   api.actionnetwork.com/web/v1/books                       book ids by brand and state
//   api.actionnetwork.com/web/v2/scoreboard/{league}?bookIds=..&periods=event[&date=YYYYMMDD|&week=N&season=YYYY]
// Book 15 is the consensus line and book 30 the opening line. Kalshi (4727)
// and Polymarket (4795) come priced in American odds like any book.
// NFL and college football boards are weekly (the feed ignores `date`).
//
// Pay per event
// -------------
//   game ($0.004) one game with every book's moneyline, spread and total,
//   best price per side, no-vig consensus, opening line and arbitrage check.
//   The first game of every run is free. Notes are free.

import { Actor, log } from 'apify';

const API = 'https://api.actionnetwork.com';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FREE_TIER_ROWS = 1;
const CONSENSUS = 15;
const OPEN = 30;
const PM = { 4727: 'Kalshi', 4795: 'Polymarket' };
// Action Network book name prefix -> brand
const BRANDS = [['DK ', 'DraftKings'], ['FanDuel ', 'FanDuel'], ['BetMGM ', 'BetMGM'], ['Caesars ', 'Caesars'], ['bet365 ', 'bet365'], ['BetRivers ', 'BetRivers'], ['Fanatics ', 'Fanatics'], ['Unibet', 'Unibet']];
const LEAGUES = { nfl: 'nfl', nba: 'nba', mlb: 'mlb', nhl: 'nhl', wnba: 'wnba', ncaaf: 'ncaaf', 'college football': 'ncaaf', ncaab: 'ncaab', 'college basketball': 'ncaab', soccer: 'soccer' };
const WEEKLY = new Set(['nfl', 'ncaaf']);

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const {
    leagues = ['nfl', 'nba'],
    state = 'NJ',
    includePredictionMarkets = true,
    markets = ['moneyline', 'spread', 'total'],
    date = '',
    days = 1,
    week = null,
    season = null,
    includeStarted = false,
    onlyArbitrage = false,
    outputFormat = 'game',
    maxGames = 500,
} = input;

const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[\n,;]+/)).map((s) => String(s ?? '').trim()).filter(Boolean);
const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r4 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const dec = (am) => (am === null ? null : am > 0 ? 1 + am / 100 : 1 + 100 / Math.abs(am));
const imp = (am) => (am === null ? null : am > 0 ? 100 / (am + 100) : Math.abs(am) / (Math.abs(am) + 100));
const mk = list(markets).map((m) => m.toLowerCase()).filter((m) => ['moneyline', 'spread', 'total'].includes(m));
if (!mk.length) mk.push('moneyline', 'spread', 'total');
const cap = Math.max(1, Math.min(5000, Number(maxGames) || 500));
const st = String(state || 'NJ').trim().toUpperCase();

async function getJson(path) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API}${path}`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(45_000) });
            if (res.ok) return await res.json();
            if (res.status === 404) return null;
            log.warning(`HTTP ${res.status} ${path.slice(0, 110)} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await sleep(2000 * attempt);
    }
    return null;
}
async function note(text) { await Actor.pushData({ note: `${text} Not charged.` }); log.info(text); }

// ---------- books for the state ----------
const bookList = await getJson('/web/v1/books');
const allBooks = bookList?.books ?? bookList ?? [];
const BOOKS = new Map(); // id -> brand
for (const b of allBooks) {
    const name = String(b.display_name ?? b.name ?? '');
    for (const [prefix, brand] of BRANDS) {
        const rest = name.startsWith(prefix) ? name.slice(prefix.length).trim() : (prefix === 'Unibet' && name.startsWith('Unibet') ? name.slice(6).trim() : null);
        if (rest !== null && rest.toUpperCase() === st && ![...BOOKS.values()].includes(brand)) BOOKS.set(Number(b.id), brand);
    }
}
if (!BOOKS.size) {
    await note(`no sportsbooks found for state "${st}" (use a US state code where online betting is legal, e.g. NJ, NY, PA, OH, MI, IL, AZ, CO, VA).`);
    await Actor.exit();
}
if (includePredictionMarkets) for (const [id, n] of Object.entries(PM)) BOOKS.set(Number(id), n);
const ids = [CONSENSUS, OPEN, ...BOOKS.keys()];
log.info(`State ${st}: ${[...BOOKS.values()].join(', ')}`);

// ---------- per-market comparison ----------
// better(side, a, b): is offer a better for the bettor than b?
function better(market, side, a, b) {
    if (!b) return true;
    if (market !== 'moneyline' && a.line !== b.line) {
        if (market === 'spread') return a.line > b.line; // more points (or fewer given) is better
        return side === 'over' ? a.line < b.line : a.line > b.line;
    }
    return dec(a.odds) > dec(b.odds);
}
function sideKey(o, g) {
    if (o.side === 'home' || o.side === 'away' || o.side === 'over' || o.side === 'under' || o.side === 'draw') return o.side;
    if (o.team_id === g.home_team_id) return 'home';
    if (o.team_id === g.away_team_id) return 'away';
    return o.side ?? null;
}
function compare(g, market) {
    const offers = {}; // side -> { books: {brand: {line, odds}}, open, consensus }
    for (const [bid, m] of Object.entries(g.markets ?? {})) {
        const rows = m?.event?.[market] ?? [];
        for (const o of rows) {
            const side = sideKey(o, g);
            if (!side) continue;
            const offer = { line: market === 'moneyline' ? null : num(o.value), odds: num(o.odds) };
            if (offer.odds === null) continue;
            const s = (offers[side] ??= { books: {} });
            const id = Number(bid);
            if (id === CONSENSUS) s.consensus = offer;
            else if (id === OPEN) s.open = offer;
            else if (BOOKS.has(id)) s.books[BOOKS.get(id)] = offer;
        }
    }
    const sides = Object.keys(offers);
    if (!sides.length) return null;
    // no-vig from consensus (computed first: it is the yardstick for outliers)
    const cons = sides.map((sd) => imp(offers[sd].consensus?.odds ?? null));
    if (cons.every((x) => x !== null)) {
        const tot = cons.reduce((x, y) => x + y, 0);
        sides.forEach((sd, i) => { offers[sd].noVigProb = r4(cons[i] / tot); });
    }
    // Best price and arbitrage use sportsbooks only. Kalshi and Polymarket are
    // quoted as zero-margin midpoints (e.g. -174 / +174), which would win "best
    // price" on both sides and fake arbitrages; they get their own best field.
    // Outlier guard: a book whose implied probability sits more than 12 points
    // from the no-vig consensus (same line), or whose two sides are swapped, is
    // flagged and skipped on every side of that market. The feed
    // sometimes swaps a book's home and away prices (BetMGM, 2026-12-01: Rangers
    // -210 while every other book had +165), which faked a 35% "arbitrage".
    const PM_NAMES = new Set(Object.values(PM));
    // A book flagged on any side is dropped from the whole market.
    const bad = new Set();
    const onConsLine = (sd, off) => market === 'moneyline' || off.line === (offers[sd].consensus?.line ?? null);
    for (const sd of sides) {
        const nv = offers[sd].noVigProb ?? null;
        for (const [book, off] of Object.entries(offers[sd].books)) {
            if (!PM_NAMES.has(book) && nv !== null && onConsLine(sd, off) && Math.abs(imp(off.odds) - nv) > 0.12) bad.add(book);
        }
    }
    // Swapped sides (e.g. Unibet over +105 / under -133 against a consensus of
    // over -120 / under -100): the book's two prices fit the consensus better
    // the other way round.
    if (sides.length === 2 && sides.every((sd) => offers[sd].noVigProb !== undefined)) {
        const [s1, s2] = sides; const n1 = offers[s1].noVigProb; const n2 = offers[s2].noVigProb;
        if (Math.abs(n1 - n2) >= 0.02) {
            for (const book of Object.keys(offers[s1].books)) {
                const o1 = offers[s1].books[book]; const o2 = offers[s2].books[book];
                if (PM_NAMES.has(book) || !o2 || !onConsLine(s1, o1) || !onConsLine(s2, o2)) continue;
                const p1 = imp(o1.odds); const p2 = imp(o2.odds);
                const straight = Math.abs(p1 - n1) + Math.abs(p2 - n2);
                const swapped = Math.abs(p1 - n2) + Math.abs(p2 - n1);
                if (swapped + 0.02 < straight) bad.add(book);
            }
        }
    }
    for (const side of sides) {
        let best = null; let bestBook = null; let pm = null; let pmBook = null;
        const outliers = [];
        for (const [book, off] of Object.entries(offers[side].books)) {
            if (PM_NAMES.has(book)) { if (better(market, side, off, pm)) { pm = off; pmBook = book; } continue; }
            if (bad.has(book)) { outliers.push(book); continue; }
            if (better(market, side, off, best)) { best = off; bestBook = book; }
        }
        offers[side].best = best ? { book: bestBook, ...best } : null;
        offers[side].bestPredictionMarket = pm ? { market: pmBook, ...pm } : null;
        offers[side].sportsbooksQuoting = Object.keys(offers[side].books).filter((bk) => !PM_NAMES.has(bk)).length;
        if (outliers.length) offers[side].outlierBooks = outliers;
    }
    // arbitrage on the best prices (same line only for spread/total)
    let arb = null;
    const bests = sides.map((s) => offers[s].best).filter(Boolean);
    const sameLine = market === 'moneyline' || (market === 'spread' ? bests.length === 2 && Math.abs((bests[0].line ?? 0) + (bests[1].line ?? 0)) < 1e-9 : bests.length === 2 && bests[0].line === bests[1].line);
    if (bests.length === sides.length && sides.length >= 2 && sameLine) {
        const s = bests.reduce((a, b) => a + 1 / dec(b.odds), 0);
        arb = { impliedSum: r4(s), isArbitrage: s < 1, profitPct: s < 1 ? r4((1 / s - 1) * 100) : null };
    }
    return { sides: offers, arbitrage: arb };
}

// ---------- games ----------
function dayList() {
    const n = Math.max(1, Math.min(14, Number(days) || 1));
    const m = String(date || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m && n === 1) return [null];
    const d0 = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date();
    return Array.from({ length: n }, (_, i) => { const d = new Date(d0); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10).replace(/-/g, ''); });
}
const now = new Date();
const FOOTBALL_SEASON = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

let pushed = 0; let billable = 0; let stop = false;
for (const raw of list(leagues)) {
    if (stop) break;
    const league = LEAGUES[raw.toLowerCase()];
    if (!league) { await note(`unknown league "${raw}". Use nfl, nba, mlb, nhl, wnba, ncaaf, ncaab or soccer.`); continue; }
    const weekly = WEEKLY.has(league);
    const slots = weekly ? [null] : dayList();
    const seen = new Set();
    for (const day of slots) {
        if (stop) break;
        const when = weekly ? (Number(week) > 0 ? `&week=${Math.floor(Number(week))}&season=${Number(season) || FOOTBALL_SEASON}` : '') : (day ? `&date=${day}` : '');
        const data = await getJson(`/web/v2/scoreboard/${league}?bookIds=${ids.join(',')}&periods=event${when}`);
        const games = data?.games ?? [];
        if (!games.length) { await note(`${league}: no games ${weekly ? 'this week' : day ? `on ${day}` : 'today'} (off-season or no slate yet).`); continue; }
        let n = 0;
        for (const g of games) {
            if (stop || pushed >= cap) { stop = true; break; }
            if (seen.has(g.id)) continue; seen.add(g.id);
            if (!includeStarted && g.status !== 'scheduled') continue;
            const teams = Object.fromEntries((g.teams ?? []).map((t) => [t.id, t]));
            const home = teams[g.home_team_id] ?? {}; const away = teams[g.away_team_id] ?? {};
            const out = {};
            for (const m of mk) { const c = compare(g, m); if (c) out[m] = c; }
            if (!Object.keys(out).length) continue;
            const anyArb = Object.values(out).some((c) => c.arbitrage?.isArbitrage);
            if (onlyArbitrage && !anyArb) continue;
            const base = {
                league, gameId: g.id, startTime: g.start_time ?? null, status: g.status ?? null,
                homeTeam: home.full_name ?? null, homeAbbrev: home.abbr ?? null, awayTeam: away.full_name ?? null, awayAbbrev: away.abbr ?? null,
                state: st,
            };
            if (String(outputFormat).toLowerCase() === 'flat') {
                for (const [market, c] of Object.entries(out)) {
                    for (const [side, s] of Object.entries(c.sides)) {
                        for (const [book, off] of Object.entries(s.books)) {
                            await Actor.pushData({ ...base, market, side, book, line: off.line, odds: off.odds, decimalOdds: r4(dec(off.odds)), isBest: s.best?.book === book, consensusLine: s.consensus?.line ?? null, consensusOdds: s.consensus?.odds ?? null, openLine: s.open?.line ?? null, openOdds: s.open?.odds ?? null, noVigProb: s.noVigProb ?? null, scrapedAt: new Date().toISOString() });
                        }
                    }
                }
            } else {
                await Actor.pushData({ ...base, markets: out, hasArbitrage: anyArb, books: [...BOOKS.values()], scrapedAt: new Date().toISOString() });
            }
            pushed += 1; billable += 1; n += 1;
            if (billable > FREE_TIER_ROWS) {
                try { const r = await Actor.charge({ eventName: 'game' }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
            }
        }
        log.info(`${league}${weekly ? '' : day ? ` ${day}` : ''}: ${games.length} game(s) listed, ${n} returned.`);
        await sleep(400);
    }
}
await Actor.setValue('SUMMARY', { state: st, books: [...BOOKS.values()], games: pushed });
log.info(`Done. ${pushed} game(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
