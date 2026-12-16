// Sports Odds Scraper
//
// Strategy (rebuilt 2026-07-16)
// ----------------------------
// The original DraftKings and Pinnacle endpoints went dark for automated
// access (DK 403s every client), so odds come from keyless feeds reachable
// from datacenter IPs with no proxy: ESPN's public scoreboard, which carries
// one bookmaker's block per game (typically DraftKings), Bovada's own coupon
// feed, and Pinnacle's guest API. One GET per sport per feed covers today plus
// the look-ahead window.
//
// PINNACLE IS BACK, and it is the book that makes this actor's best price and
// arbitrage worth reading. The old note here said Pinnacle blocks cloud IPs;
// that was the original endpoint. guest.api.arcadia.pinnacle.com answered
// HTTP 200 from an Apify datacenter run on 2026-08-10, confirmed three
// independent ways, and needs no key or account. Pinnacle runs low margin and
// high limits, so a price gap against it is a genuine edge, where a gap
// between two recreational books is mostly noise.
//
// Bovada events are joined onto ESPN events on an EXACT key (both team names
// plus the start time to the minute), never a fuzzy match, because a wrong
// pairing would invent an arbitrage edge someone then stakes money on.
//
// Input stays byte-compatible with the original schema so existing
// scheduled runs keep working: `books` is accepted and ignored (both feeds
// are always read), `eventUrls` returns a free explanatory row, everything
// else behaves as before. Output rows keep the same shape (markets[] with
// per-book prices), so downstream buyer pipelines keep parsing.
//
// Pay per event
// -------------
//   odds_row per event row with at least one market. First 2 rows per run
//   free. Events without odds are skipped, never charged.

import { Actor, log } from 'apify';
import { installResume } from './resume.js';
import { fetchPinnacleLeague } from './pinnacle-book.js';
import { fetchFights } from './fight-odds.js';
import { fetchGolf, GOLF_SPORTS } from './golf-odds.js';
import { fetchGameProps, bovadaLinkFromSources } from './player-props.js';

// The actor addresses leagues by ESPN path; Pinnacle is keyed on the Bovada
// style path, and the two disagree for college and soccer. Mapped explicitly
// rather than transformed, because a wrong league would price the wrong games.
const PINNACLE_PATH_BY_SPORT = {
    nfl: 'football/nfl',
    ncaaf: 'football/college-football',
    nba: 'basketball/nba',
    mlb: 'baseball/mlb',
    nhl: 'hockey/nhl',
    soccer_epl: 'soccer/england/premier-league',
    soccer_mls: 'soccer/usa/mls',
};

// Old input keys -> ESPN sport/league paths, plus friendly aliases. Raw
// "sport/league" ESPN paths pass through, so any ESPN-covered league works.
const SPORT_PATHS = {
    nfl: 'football/nfl',
    ncaaf: 'football/college-football',
    nba: 'basketball/nba',
    wnba: 'basketball/wnba',
    ncaab: 'basketball/mens-college-basketball',
    mlb: 'baseball/mlb',
    nhl: 'hockey/nhl',
    ufc: 'mma/ufc',
    soccer_epl: 'soccer/eng.1',
    soccer_laliga: 'soccer/esp.1',
    soccer_bundesliga: 'soccer/ger.1',
    soccer_seriea: 'soccer/ita.1',
    soccer_ligue1: 'soccer/fra.1',
    soccer_mls: 'soccer/usa.1',
    soccer_uefa_cl: 'soccer/uefa.champions',
    soccer_uefa_el: 'soccer/uefa.europa',
    epl: 'soccer/eng.1',
    laliga: 'soccer/esp.1',
    bundesliga: 'soccer/ger.1',
    seriea: 'soccer/ita.1',
    ligue1: 'soccer/fra.1',
    mls: 'soccer/usa.1',
    ucl: 'soccer/uefa.champions',
    uel: 'soccer/uefa.europa',
};
// Fight sports come from BestFightOdds / ProBoxingOdds (src/fight-odds.js):
// seven US sportsbooks per fight. ESPN's UFC feed carries no odds and neither
// Pinnacle nor Bovada paths cover it, so before 2026-12-04 "ufc" returned
// nothing at all.
// Names no prefix rule can join. Keys are teamKey() output.
const TEAM_ALIASES = { uconn: 'connecticut', uconnhuskies: 'connecticuthuskies' };

const FIGHT_SPORTS = {
    ufc: { kind: 'mma', onlyUfc: true },
    mma: { kind: 'mma', onlyUfc: false },
    boxing: { kind: 'boxing', onlyUfc: false },
};
const UNSUPPORTED_NOTE = {
    f1: 'F1 odds are not available from the current source',
    tennis_atp: 'tennis odds are not available from the current source',
    tennis_wta: 'tennis odds are not available from the current source',
    esports_csgo: 'esports odds are not available from the current source',
    esports_lol: 'esports odds are not available from the current source',
    esports_dota2: 'esports odds are not available from the current source',
};

// Rows given away per run. 0 since 2026-10-01: buyers poll this actor all day,
// so an allowance that resets each run billed almost nothing (14% of rows).
const FREE_TIER_ROWS = 0;
const FETCH_TIMEOUT_MS = 30000;
const DEFAULT_LOOKAHEAD_H = 72;
const MAX_LOOKAHEAD_H = 14 * 24;

const timeoutAtMs = process.env.ACTOR_TIMEOUT_AT ? Date.parse(process.env.ACTOR_TIMEOUT_AT) : null;
const deadlineMs = timeoutAtMs ? timeoutAtMs - 45000 : null;
const pastDeadline = () => deadlineMs && Date.now() > deadlineMs;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await Actor.init();
await installResume(Actor);
const __chargeJobs = [];

const input = (await Actor.getInput()) ?? {};
const {
    sports = [],
    eventUrls = [],
    books = [],
    markets = ['h2h', 'spreads', 'totals'],
    oddsFormat = 'american',
    computeBestPrice = true,
    computeArbitrage = false,
    minArbPct = 0,
    minBestEdgePct = 0,
    totalMaxEvents = 50,
    maxEventsPerSport = 100,
    includeStartedEvents = false,
    lookAheadHours = 0,
    dedupe = false,
    includeBettingSplits = false,
    includePlayerProps = false,
    maxPropsPerGame = 150,
} = input;

const sportList = (Array.isArray(sports) ? sports : String(sports || '').split(/[\n,;]+/))
    .map((s) => String(s || '').trim().toLowerCase()).filter(Boolean);
const marketSet = new Set((Array.isArray(markets) && markets.length > 0 ? markets : ['h2h', 'spreads', 'totals']).map((m) => String(m).toLowerCase()));
const cap = Number(totalMaxEvents) > 0 ? Number(totalMaxEvents) : Infinity;
const perSportCap = Number(maxEventsPerSport) > 0 ? Number(maxEventsPerSport) : Infinity;
const lookAheadMs = Math.min(Math.max(Number(lookAheadHours) || 0, 0), MAX_LOOKAHEAD_H) * 3600 * 1000;
const fetchWindowMs = Math.max(lookAheadMs, DEFAULT_LOOKAHEAD_H * 3600 * 1000);

if (Array.isArray(books) && books.length > 0 && !(books.length === 2 && books.includes('draftkings') && books.includes('pinnacle'))) {
    log.info('The "books" input is no longer used: every run reads both available feeds (a bookmaker via ESPN, typically DraftKings, plus Bovada). All events are returned regardless of this setting.');
}

const seenStore = dedupe ? await Actor.openKeyValueStore('sports-odds-scraper-seen') : null;
const seenEventKeys = new Set(seenStore ? (await seenStore.getValue('seen-event-keys')) || [] : []);
let pushedRows = 0;

if (sportList.length === 0 && (!Array.isArray(eventUrls) || eventUrls.length === 0)) {
    log.warning('No input. Provide at least one sport in sports[], e.g. ["mlb", "nba", "soccer_epl"].');
    await Promise.allSettled(__chargeJobs);
    await Actor.exit();
}

async function getJson(url) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            const res = await fetch(url, {
                signal: controller.signal,
                headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36' },
            });
            if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
            if (!res.ok) return { error: `HTTP ${res.status}` };
            return await res.json();
        } catch (err) {
            if (attempt === 3) return { error: err?.message };
            await sleep(attempt * 2000);
        } finally {
            clearTimeout(timer);
        }
    }
    return { error: 'unreachable' };
}

// ---------- ESPN odds parsing ----------

const americanFromStr = (v) => {
    if (v == null) return null;
    const n = typeof v === 'number' ? v : parseInt(String(v).replace(/[^\d+-]/g, ''), 10);
    return Number.isFinite(n) && n !== 0 ? n : null;
};

function americanToDecimal(american) {
    if (!Number.isFinite(american) || american === 0) return null;
    if (american > 0) return Number((american / 100 + 1).toFixed(4));
    return Number((100 / Math.abs(american) + 1).toFixed(4));
}

const closeOdds = (side) => side?.close ?? side?.current ?? side?.open ?? null;

// ESPN writes a total's line as "o7.5" / "u7.5" and a spread's as "-1.5".
// Number("o7.5") is NaN, so a bare cast silently dropped every total's point,
// which left totals unmergeable across books (no shared key to join on).
const lineToNumber = (v) => {
    if (v == null) return null;
    const n = Number(String(v).replace(/[^0-9.+-]/g, ''));
    return Number.isFinite(n) ? n : null;
};

function outcome(name, american, point, participant) {
    const decimal = americanToDecimal(american);
    return {
        name,
        price: convertOdds(decimal, oddsFormat),
        priceDecimal: decimal,
        point: point != null && Number.isFinite(Number(point)) ? Number(point) : null,
        participant: participant ?? null,
    };
}

function parseEspnOdds(odds, home, away) {
    const bookMarkets = [];

    if (marketSet.has('h2h')) {
        const ml = odds.moneyline || {};
        const outcomes = [
            outcome(home, americanFromStr(closeOdds(ml.home)?.odds) ?? americanFromStr(odds.homeTeamOdds?.moneyLine), null, 'home'),
            outcome(away, americanFromStr(closeOdds(ml.away)?.odds) ?? americanFromStr(odds.awayTeamOdds?.moneyLine), null, 'away'),
        ];
        const draw = americanFromStr(closeOdds(ml.draw)?.odds) ?? americanFromStr(odds.drawOdds?.moneyLine);
        if (draw != null) outcomes.push(outcome('Draw', draw, null, 'draw'));
        const priced = outcomes.filter((o) => o.priceDecimal != null);
        if (priced.length > 0) bookMarkets.push({ key: 'h2h', label: ml.displayName || 'Moneyline', outcomes: priced });
    }

    if (marketSet.has('spreads')) {
        const ps = odds.pointSpread || {};
        const homeClose = closeOdds(ps.home);
        const awayClose = closeOdds(ps.away);
        const outcomes = [
            outcome(home, americanFromStr(homeClose?.odds), lineToNumber(homeClose?.line) ?? (odds.spread != null ? odds.spread : null), 'home'),
            outcome(away, americanFromStr(awayClose?.odds), lineToNumber(awayClose?.line) ?? (odds.spread != null ? -odds.spread : null), 'away'),
        ].filter((o) => o.priceDecimal != null);
        if (outcomes.length > 0) bookMarkets.push({ key: 'spreads', label: ps.displayName || 'Spread', outcomes });
    }

    if (marketSet.has('totals')) {
        const t = odds.total || {};
        const overClose = closeOdds(t.over);
        const underClose = closeOdds(t.under);
        const outcomes = [
            outcome('Over', americanFromStr(overClose?.odds), lineToNumber(overClose?.line) ?? odds.overUnder, 'over'),
            outcome('Under', americanFromStr(underClose?.odds), lineToNumber(underClose?.line) ?? odds.overUnder, 'under'),
        ].filter((o) => o.priceDecimal != null);
        if (outcomes.length > 0) bookMarkets.push({ key: 'totals', label: t.displayName || 'Total', outcomes });
    }

    return bookMarkets;
}

// ---------- Bovada: the second bookmaker ----------
//
// ESPN carries ONE provider's prices, which left bestPrice and arbitrage inert
// for months. Bovada publishes its own book keylessly and is reachable from
// datacenter IPs, so it restores a real cross-book comparison.
//
// Events are matched on the SAME eventKey the ESPN path builds, which is
// sport + normalized home + normalized away + the start time to the minute.
// Both feeds publish identical team display names and identical start times,
// so this is an exact join, never a fuzzy one. That matters: a mismatched pair
// would invent an arbitrage edge that does not exist and someone would stake
// money on it. If either side differs the event simply stays single book.

// Only paths verified to return HTTP 200 from a datacenter IP. Bovada 404s on a
// guessed league path, and its soccer paths are not derivable from the ESPN
// league codes (they need a nav lookup), so soccer, UFC and anything else stays
// single book rather than risking a wrong or empty join.
const BOVADA_PATHS = {
    mlb: 'baseball/mlb',
    nfl: 'football/nfl',
    ncaaf: 'football/college-football',
    nba: 'basketball/nba',
    ncaab: 'basketball/college-basketball',
    wnba: 'basketball/wnba',
    nhl: 'hockey/nhl',
};

// Bovada throttles bursts: seven rapid requests earned a 429 that outlasted a
// four second wait. Space the calls, and let getJson's own retry handle the
// rest. A throttled sport just stays single book.
const BOVADA_GAP_MS = 1500;

// Start-time slack when joining books on exact team names; see findBucketKey.
const JOIN_SLACK_MS = 45 * 60 * 1000;

// Bovada names the same bet differently per sport, so match on shape not label.
const BOVADA_MARKET_KEY = (desc) => {
    const d = String(desc || '').toLowerCase();
    if (/moneyline|match winner|to win/.test(d)) return 'h2h';
    if (/runline|run line|point spread|spread|puck line|goal line/.test(d)) return 'spreads';
    if (/^total|total (runs|points|goals)/.test(d)) return 'totals';
    return null;
};

function bovadaOutcome(name, price, point) {
    // The decimal price is always present; the American figure is a STRING and
    // is the word "EVEN" at even money, which Number() turns into NaN. Read the
    // decimal and derive the rest from it.
    const decimal = Number(price?.decimal);
    if (!Number.isFinite(decimal) || decimal <= 1) return null;
    return {
        name,
        price: convertOdds(decimal, oddsFormat),
        priceDecimal: Number(decimal.toFixed(4)),
        point: point != null && Number.isFinite(Number(point)) ? Number(point) : null,
        participant: null,
    };
}

/**
 * Pinnacle as a third book, in the same merge shape as ESPN and Bovada.
 *
 * This is the book that makes best price and arbitrage mean something. ESPN
 * carries one provider's block and Bovada is recreational; Pinnacle runs low
 * margin and high limits, so a gap against it is a real edge rather than two
 * soft books disagreeing.
 *
 * It joins on the SAME exact key as every other feed, sport plus both
 * normalised team names plus the start time to the minute. Verified on a live
 * MLB slate: 10 of 10 Pinnacle games matched ESPN exactly. A near miss stays a
 * separate single book event rather than a fuzzy pairing, which is the failure
 * this actor must have, since a wrong pairing invents an edge someone stakes
 * money on.
 */
async function fetchPinnacleSport(sport) {
    const path = PINNACLE_PATH_BY_SPORT[sport];
    if (!path) return [];
    const res = await fetchPinnacleLeague(path, {
        fetchJson: async (u) => {
            const d = await getJson(u);
            return d?.error ? null : d;
        },
    });
    if (res.unmapped) return [];
    if (res.error) {
        log.info(`${sport}: no Pinnacle prices (${res.error}); events stay on the other books.`);
        return [];
    }

    const out = [];
    for (const g of res.games) {
        const home = g.competitors.find((c) => c.isHome)?.name;
        const away = g.competitors.find((c) => !c.isHome)?.name;
        if (!home || !away || !g.startTime) continue;

        const bookMarkets = [];
        for (const m of g.markets) {
            if (!m.isMainPeriod || !m.isOpen) continue;
            // Team totals are a different bet from the game total and would
            // collide with it on the shared outcome names Over and Under.
            if (String(m.marketName).startsWith('Team Total')) continue;
            const key = m.marketType === 'spread' ? 'spreads'
                : m.marketType === 'total' ? 'totals'
                    : (m.marketType === 'moneyline' || m.marketType === 'moneyline_3way') ? 'h2h' : null;
            if (!key || !marketSet.has(key)) continue;
            const outcomes = [];
            for (const o of m.outcomes) {
                const decimal = Number(o.priceDecimal);
                if (!Number.isFinite(decimal) || decimal <= 1) continue;
                outcomes.push({
                    name: o.outcome,
                    price: convertOdds(decimal, oddsFormat),
                    priceDecimal: Number(decimal.toFixed(4)),
                    point: key === 'h2h' ? null : (Number.isFinite(Number(o.handicap)) ? Number(o.handicap) : null),
                    participant: null,
                });
            }
            if (!outcomes.length) continue;
            bookMarkets.push({ key, label: m.marketName || key, outcomes });
        }
        if (!bookMarkets.length) continue;

        out.push({
            sport,
            home,
            away,
            commenceTime: g.startTime,
            eventKey: makeEventKey(sport, home, away, g.startTime),
            sourceUrl: 'https://www.pinnacle.com',
            book: 'pinnacle',
            bookMarkets,
        });
    }
    return out;
}

async function fetchBovadaSport(sport, path) {
    const url = `https://www.bovada.lv/services/sports/event/coupon/events/A/description/${path}?marketFilterId=def&lang=en`;
    const data = await getJson(url);
    if (data?.error) {
        log.info(`${sport}: no Bovada prices (${data.error}); event stays single book.`);
        return [];
    }

    const out = [];
    for (const group of Array.isArray(data) ? data : []) {
        for (const ev of group.events || []) {
            // "Away @ Home". Anything else is a futures or prop entry, not a game.
            const parts = String(ev.description || '').split(' @ ');
            if (parts.length !== 2) continue;
            const away = parts[0].trim();
            const home = parts[1].trim();
            if (!ev.startTime) continue;
            const commenceTime = new Date(Number(ev.startTime)).toISOString();

            const bookMarkets = [];
            for (const dg of ev.displayGroups || []) {
                for (const m of dg.markets || []) {
                    // period.main separates the game line from first half and
                    // alternate period lines, which sit in the same array.
                    if (m.period?.main !== true) continue;
                    // "S" is suspended and keeps its last price, so including it
                    // publishes a frozen quote as if it were live.
                    if (m.status && m.status !== 'O') continue;
                    const key = BOVADA_MARKET_KEY(m.description);
                    if (!key || !marketSet.has(key)) continue;

                    const outcomes = [];
                    let split = false;
                    for (const o of m.outcomes || []) {
                        if (o.status && o.status !== 'O') continue;
                        // A split handicap settles against two lines at once, so
                        // publishing only the first understates the real bet.
                        if (o.price?.handicap2 != null && String(o.price.handicap2) !== String(o.price.handicap)) {
                            split = true;
                            break;
                        }
                        const built = bovadaOutcome(o.description, o.price, key === 'h2h' ? null : o.price?.handicap);
                        if (built) outcomes.push(built);
                    }
                    if (split || outcomes.length === 0) continue;
                    bookMarkets.push({ key, label: m.description || key, outcomes });
                }
            }
            if (bookMarkets.length === 0) continue;

            out.push({
                sport,
                home,
                away,
                commenceTime,
                eventKey: makeEventKey(sport, home, away, commenceTime),
                sourceUrl: ev.link ? `https://www.bovada.lv${ev.link}` : null,
                book: 'bovada',
                bookMarkets,
            });
        }
    }
    return out;
}

const yyyymmdd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

// ESPN stopped accepting date ranges: ?dates=YYYYMMDD-YYYYMMDD has answered
// HTTP 400 "Failed to get events endpoint" in every league since at least
// 2026-10-19, which silently emptied the ESPN feed and, through the strict
// join, Bovada with it. Single days still work, so ask one day at a time.
// Start a day early: ESPN files games under the US date, so a 00:15Z kickoff
// sits on the previous day.
async function fetchEspnDays(sport, path) {
    const days = [];
    for (let t = Date.now() - 86400_000; t <= Date.now() + fetchWindowMs; t += 86400_000) days.push(yyyymmdd(new Date(t)));
    const seen = new Set();
    const events = [];
    let failed = 0;
    for (const day of days) {
        const data = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${day}&limit=300`);
        if (data?.error) { failed += 1; continue; }
        for (const ev of data?.events || []) {
            if (seen.has(ev.id)) continue;
            seen.add(ev.id);
            events.push(ev);
        }
    }
    if (failed) log.warning(`${sport}: ESPN failed on ${failed} of ${days.length} day(s).`);
    return events;
}

async function fetchEspnSport(sport, path) {
    const out = [];
    for (const ev of await fetchEspnDays(sport, path)) {
        const comp = (ev.competitions || [])[0] || {};
        const competitors = comp.competitors || [];
        const home = competitors.find((c) => c.homeAway === 'home')?.team?.displayName;
        const away = competitors.find((c) => c.homeAway === 'away')?.team?.displayName;
        const commenceTime = ev.date || comp.date || null;
        if (!home || !away || !commenceTime) continue;

        const odds = (comp.odds || [])[0];
        if (!odds) continue;
        const bookMarkets = parseEspnOdds(odds, home, away);
        if (bookMarkets.length === 0) continue;

        const book = String(odds.provider?.name || 'bookmaker').toLowerCase().replace(/[^a-z0-9]+/g, '');
        out.push({
            sport,
            home,
            away,
            commenceTime,
            eventKey: makeEventKey(sport, home, away, commenceTime),
            sourceUrl: (ev.links || [])[0]?.href || null,
            book,
            bookMarkets,
        });
    }
    return out;
}

// ---------- Sweep ----------

const eventBucket = new Map();

for (const sport of sportList) {
    if (pushedRows >= cap) break;
    if (pastDeadline()) { log.warning('Approaching timeout; stopping early.'); break; }

    if (FIGHT_SPORTS[sport]) {
        await sweepFights(sport, FIGHT_SPORTS[sport]);
        continue;
    }
    if (GOLF_SPORTS[sport]) {
        await sweepGolf(sport, GOLF_SPORTS[sport]);
        continue;
    }

    let path = SPORT_PATHS[sport];
    if (!path) {
        const m = sport.match(/^([a-z-]+)\/([a-z0-9.-]+)$/);
        if (m) path = sport;
    }
    if (!path) {
        const note = UNSUPPORTED_NOTE[sport] || `unknown sport "${sport}": use one of ${Object.keys(SPORT_PATHS).slice(0, 10).join(', ')}... or an ESPN sport/league path like soccer/bra.1`;
        await Actor.pushData({ sport, found: false, note: `${note}; not charged` });
        continue;
    }

    let perSportCount = 0;
    const events = await fetchEspnSport(sport, path).catch((err) => {
        log.warning(`${sport} failed: ${err?.message}`);
        return [];
    });
    for (const ev of events) {
        if (perSportCount >= perSportCap) break;
        mergeEvent(ev);
        perSportCount += 1;
    }

    // Third book, and the one that makes best price and arbitrage meaningful.
    //
    // Every book can add events. ESPN used to be the spine, and anything it did
    // not list was dropped: an ESPN 403 (2026-08-10) or its date-range 400
    // (2026-10-19) emptied whole runs, and ESPN only lists odds for games close
    // to kick-off, so 9 of Pinnacle's 11 NFL games were thrown away. A game
    // only one book carries stays honestly single book; best price and
    // arbitrage stay inert on it by design. Joining is still exact on team
    // names (see findBucketKey), so nothing is paired loosely.
    let pinnacleMatched = 0;
    let pinnacleSeeded = 0;
    {
        await sleep(BOVADA_GAP_MS);
        const pinnacleEvents = await fetchPinnacleSport(sport).catch((err) => {
            log.info(`${sport}: Pinnacle unavailable (${err?.message}); events stay on the other books.`);
            return [];
        });
        for (const ev of pinnacleEvents) {
            const key = findBucketKey(ev);
            if (key) {
                mergeEvent({ ...ev, eventKey: key });
                pinnacleMatched += 1;
            } else if (perSportCount < perSportCap) {
                mergeEvent(ev);
                pinnacleSeeded += 1;
                perSportCount += 1;
            }
        }
        if (pinnacleEvents.length) {
            log.info(`${sport}: Pinnacle returned ${pinnacleEvents.length} event(s), ${pinnacleMatched} matched an ESPN event`
                + `${pinnacleSeeded ? `, ${pinnacleSeeded} added that ESPN does not list` : ''}.`);
        }
    }

    // PINNACLE RUNS BEFORE BOVADA on purpose. It is allowed to seed events when
    // ESPN returns none, and Bovada merges only into events that already exist,
    // so seeding first is what lets Bovada still attach during an ESPN outage.
    let bovadaMatched = 0;
    let bovadaSeeded = 0;
    const bovadaPath = BOVADA_PATHS[sport];
    if (bovadaPath) {
        await sleep(BOVADA_GAP_MS);
        const bovadaEvents = await fetchBovadaSport(sport, bovadaPath).catch((err) => {
            log.info(`${sport}: Bovada unavailable (${err?.message}); events stay single book.`);
            return [];
        });
        for (const ev of bovadaEvents) {
            const key = findBucketKey(ev);
            if (key) {
                mergeEvent({ ...ev, eventKey: key });
                bovadaMatched += 1;
            } else if (perSportCount < perSportCap) {
                mergeEvent(ev);
                bovadaSeeded += 1;
                perSportCount += 1;
            }
        }
        log.info(`${sport}: Bovada returned ${bovadaEvents.length} event(s), ${bovadaMatched} matched an existing event${bovadaSeeded ? `, ${bovadaSeeded} added` : ''}.`);
    }

    // events.length is ESPN's count alone, which read as "0 events with odds"
    // on a run that had in fact seeded 10 from Pinnacle.
    log.info(`${sport}: ${events.length + pinnacleSeeded + bovadaSeeded} event(s) with odds.`);
    await sleep(250);
}

if (Array.isArray(eventUrls) && eventUrls.length > 0) {
    const cleaned = eventUrls.map((u) => (typeof u === 'string' ? u : u?.url || '')).filter(Boolean);
    for (const url of cleaned) {
        await Actor.pushData({ url, found: false, note: 'direct event URLs are no longer supported (the sportsbook endpoints they pointed at block automated access); use sports[] instead; not charged' });
    }
}

const now = Date.now();
const merged = [...eventBucket.values()];
const filtered = merged.filter((ev) => {
    // Fight cards often have a date but no start time: the lookahead window
    // uses the date, the "already started" test only a real start time.
    if (!ev.commenceTime) {
        const d = Date.parse(ev.extra?.eventDate ?? '');
        return !(lookAheadMs > 0 && Number.isFinite(d) && d > now + lookAheadMs);
    }
    const ts = Date.parse(ev.commenceTime);
    if (Number.isNaN(ts)) return true;
    if (!includeStartedEvents && ts < now) return false;
    if (lookAheadMs > 0 && ts > now + lookAheadMs) return false;
    return true;
});

const sortTime = (ev) => Date.parse(ev.commenceTime || (ev.extra?.eventDate ? `${ev.extra.eventDate}T23:59:00Z` : 0)) || 0;
filtered.sort((a, b) => sortTime(a) - sortTime(b));

// Public betting splits (% of bets vs % of money) from Action Network,
// attached to game rows at no extra charge when includeBettingSplits is on.
const splitsIndex = includeBettingSplits ? await loadBettingSplits(filtered) : null;
let propsFetched = 0;

for (const ev of filtered) {
    if (pushedRows >= cap) break;
    const key = ev.eventKey;
    if (dedupe && key && seenEventKeys.has(key)) continue;

    const row = finalizeEvent(ev);
    if (row.markets.length === 0) continue;
    if (splitsIndex) row.bettingSplits = findSplits(splitsIndex, row);
    // Player props from the game's Bovada event, no extra charge. Only games
    // Bovada priced have a link; the rest get null with the reason.
    if (includePlayerProps) {
        const link = bovadaLinkFromSources(row.sources);
        if (!link) {
            row.playerProps = null;
            row.playerPropsNote = 'no Bovada event for this game, so no props';
        } else if (pastDeadline()) {
            row.playerProps = null;
            row.playerPropsNote = 'skipped: run near its timeout';
        } else {
            if (propsFetched > 0) await sleep(BOVADA_GAP_MS);
            propsFetched += 1;
            const cap = Math.min(Math.max(Number(maxPropsPerGame) || 150, 1), 1000);
            const res = await fetchGameProps(link, getJson, { maxProps: cap });
            row.playerProps = res.props;
            row.playerPropsCount = res.total ?? res.props.length;
            if (res.error) row.playerPropsNote = `props unavailable: ${res.error}`;
            else if (!res.props.length) row.playerPropsNote = 'Bovada has not posted player props for this game yet (they usually appear 1-2 days before start)';
        }
    }

    if (computeBestPrice || computeArbitrage) attachEdges(row);
    if (computeArbitrage && minArbPct > 0) {
        row.markets = row.markets.map((m) => filterArb(m, minArbPct));
    }

    await Actor.pushData(row);
    if (key) seenEventKeys.add(key);
    pushedRows += 1;
    if (pushedRows > FREE_TIER_ROWS) __chargeJobs.push(Actor.charge({ eventName: 'odds_row' }).catch((err) => log.warning(`charge failed: ${err?.message}`)));
    log.info(`Pushed ${row.sport} ${row.away ? `${row.away} @ ` : ''}${row.home} (${row.commenceTime || '?'}) | markets=${row.markets.length} (${pushedRows})`);
}

if (seenStore && pushedRows > 0) {
    try {
        await seenStore.setValue('seen-event-keys', [...seenEventKeys].slice(-100000));
    } catch (err) {
        log.warning(`could not persist dedupe state: ${err?.message}`);
    }
}
log.info(`Run complete. Events pushed: ${pushedRows}.`);
await Promise.allSettled(__chargeJobs);
// Ask satisfied users for a rating; only after runs that returned data.
if (pushedRows > 0) log.info('If this run saved you time, a quick rating helps keep this actor maintained: https://apify.com/scrapemint/sports-odds-scraper/reviews');
await Actor.exit();

// ---------- Bucketing (unchanged row shape) ----------

function makeEventKey(sport, home, away, commenceTime) {
    // "LA Clippers" (Pinnacle) and "Los Angeles Clippers" (ESPN) are the same
    // team; without this the game was returned, and billed, twice.
    const norm = (s) => String(s).toLowerCase().replace(/^la\s+/, 'los angeles ').replace(/[^a-z0-9]+/g, '');
    return `${sport}|${norm(home)}|${norm(away)}|${String(commenceTime).slice(0, 16)}`;
}

// Bovada stamps the real start (NHL puck drop at 23:08 for a 23:00 game), so
// a to-the-minute key never joined its NHL board to ESPN (0 of 16 on
// 2026-10-19). Team names must still match exactly; only the clock gets
// slack. The same two teams cannot meet twice inside 45 minutes, so this
// cannot pair the wrong game.
function findBucketKey(ev) {
    if (eventBucket.has(ev.eventKey)) return ev.eventKey;
    const teams = ev.eventKey.split('|').slice(0, 3).join('|');
    const t = Date.parse(ev.commenceTime);
    for (const [key, b] of eventBucket) {
        if (!key.startsWith(`${teams}|`)) continue;
        if (Math.abs(Date.parse(b.commenceTime) - t) <= JOIN_SLACK_MS) return key;
    }
    // Books spell teams differently: "Duke Blue Devils" (ESPN) vs "Duke (#13)"
    // (Bovada), "AFC Bournemouth" vs "Bournemouth" (Pinnacle). Exact keys left
    // 6 games of one 2026-12-04 run split in two rows, billed twice and never
    // compared across books. Join only when BOTH teams are compatible, the
    // start is within the slack, and exactly one game qualifies.
    const hits = [];
    for (const [key, b] of eventBucket) {
        if (b.sport !== ev.sport || !b.commenceTime) continue;
        if (Math.abs(Date.parse(b.commenceTime) - t) > JOIN_SLACK_MS) continue;
        if (sameTeam(b.home, ev.home) && sameTeam(b.away, ev.away)) hits.push(key);
    }
    return hits.length === 1 ? hits[0] : null;
}

function mergeEvent(ev) {
    const key = ev.eventKey;
    if (!key) return;
    if (!eventBucket.has(key)) {
        eventBucket.set(key, {
            sport: ev.sport,
            home: ev.home,
            away: ev.away,
            commenceTime: ev.commenceTime,
            eventKey: key,
            books: [],
            markets: [],
            sources: [],
            byBook: {},
        });
    }
    const bucket = eventBucket.get(key);
    if (!bucket.books.includes(ev.book)) bucket.books.push(ev.book);
    if (ev.sourceUrl && !bucket.sources.includes(ev.sourceUrl)) bucket.sources.push(ev.sourceUrl);
    bucket.byBook[ev.book] = (bucket.byBook[ev.book] || []).concat(ev.bookMarkets || []);
}

function finalizeEvent(bucket) {
    const byMarketKey = new Map();
    for (const [book, marketsArr] of Object.entries(bucket.byBook)) {
        for (const m of marketsArr) {
            const existing = byMarketKey.get(m.key) || { key: m.key, label: m.label, outcomes: new Map() };
            for (const o of m.outcomes) {
                const outcomeKey = `${(o.name || '').toLowerCase()}|${o.point ?? ''}`;
                const cur = existing.outcomes.get(outcomeKey) || { name: o.name, point: o.point, prices: {} };
                cur.prices[book] = { price: o.price, decimal: o.priceDecimal };
                existing.outcomes.set(outcomeKey, cur);
            }
            byMarketKey.set(m.key, existing);
        }
    }

    const markets = [];
    for (const m of byMarketKey.values()) {
        markets.push({ key: m.key, label: m.label, outcomes: [...m.outcomes.values()] });
    }

    return {
        sport: bucket.sport,
        home: bucket.home,
        away: bucket.away,
        commenceTime: bucket.commenceTime,
        ...(bucket.extra || {}),
        eventKey: bucket.eventKey,
        books: bucket.books,
        sources: bucket.sources,
        markets,
        scrapedAt: new Date().toISOString(),
    };
}

// ---------- Best price + arbitrage. Live whenever two books priced the same
// outcome; events carried by only one feed fall through untouched. ----------

function attachEdges(row) {
    for (const m of row.markets) {
        for (const o of m.outcomes) {
            const decimals = Object.entries(o.prices)
                .map(([book, p]) => ({ book, decimal: p.decimal }))
                .filter((p) => Number.isFinite(p.decimal));
            if (decimals.length < 2) continue;
            const bestEntry = decimals.reduce((a, b) => (b.decimal > a.decimal ? b : a));
            const avg = decimals.reduce((s, p) => s + p.decimal, 0) / decimals.length;
            const edgePct = avg > 0 ? ((bestEntry.decimal - avg) / avg) * 100 : 0;
            if (computeBestPrice && (minBestEdgePct === 0 || edgePct >= minBestEdgePct)) {
                o.bestPrice = {
                    book: bestEntry.book,
                    price: convertOdds(bestEntry.decimal, oddsFormat),
                    decimal: bestEntry.decimal,
                    averageDecimal: Number(avg.toFixed(4)),
                    edgePctVsAverage: Number(edgePct.toFixed(2)),
                };
            }
        }
        if (computeArbitrage && (m.key === 'h2h' || m.key === 'totals' || m.key === 'spreads')) {
            const arb = detectArb(m);
            if (arb && arb.edgePct >= minArbPct) m.arbitrage = arb;
        }
    }
}

// Arbitrage is only meaningful across a COMPLEMENTARY set: outcomes of which
// exactly one can win. Pairing anything else invents edges that do not exist.
//
// This bit is load bearing. On 2026-08-06 a naive "group by point value" paired
// Mets -1.5 (DraftKings) with Guardians -1.5 (Bovada), because the two books
// disagreed about which team was laying the runs. Both are underdog prices, so
// they summed to 0.72 and were published as a 27.66% guaranteed profit. Nobody
// can bet both sides of that; it is the same side twice.
//
// Rules: a spread pairs +X against -X on two DIFFERENT teams. h2h and totals
// pair distinct names at the same point. The same team, or the same side,
// quoted by two books is never an arbitrage, however far the prices diverge.

function arbCandidates(market) {
    const cands = [];
    if (market.key === 'spreads') {
        const byAbs = new Map();
        for (const o of market.outcomes) {
            const pt = Number(o.point);
            if (!Number.isFinite(pt) || pt === 0) continue;
            const k = Math.abs(pt).toFixed(2);
            if (!byAbs.has(k)) byAbs.set(k, []);
            byAbs.get(k).push(o);
        }
        for (const [k, outs] of byAbs) {
            for (const plus of outs.filter((o) => Number(o.point) > 0)) {
                for (const minus of outs.filter((o) => Number(o.point) < 0)) {
                    if (String(plus.name).toLowerCase() === String(minus.name).toLowerCase()) continue;
                    cands.push({ point: k, outs: [plus, minus] });
                }
            }
        }
        return cands;
    }
    const byPoint = new Map();
    for (const o of market.outcomes) {
        const k = String(o.point ?? '');
        if (!byPoint.has(k)) byPoint.set(k, []);
        byPoint.get(k).push(o);
    }
    for (const [k, outs] of byPoint) {
        const byName = new Map();
        for (const o of outs) {
            const nm = String(o.name).toLowerCase();
            if (!byName.has(nm)) byName.set(nm, o);
        }
        if (byName.size < 2) continue;
        cands.push({ point: k, outs: [...byName.values()] });
    }
    return cands;
}

function detectArb(market) {
    let best = null;
    for (const cand of arbCandidates(market)) {
        const sides = [];
        let complete = true;
        for (const o of cand.outs) {
            let topBook = null;
            let topDec = 0;
            for (const [book, p] of Object.entries(o.prices || {})) {
                if (!Number.isFinite(p.decimal) || p.decimal <= 1) continue;
                if (p.decimal > topDec) { topDec = p.decimal; topBook = book; }
            }
            if (!topBook) { complete = false; break; }
            sides.push({ name: o.name, point: o.point ?? null, book: topBook, decimal: topDec });
        }
        if (!complete || sides.length < 2) continue;
        const inv = sides.reduce((s, x) => s + 1 / x.decimal, 0);
        if (inv >= 1) continue;
        const edgePct = Number(((1 - inv) * 100).toFixed(2));
        if (!best || edgePct > best.edgePct) best = { point: cand.point || null, edgePct, sides };
    }
    return best;
}

function filterArb(market, minPct) {
    if (market.arbitrage && market.arbitrage.edgePct < minPct) {
        const { arbitrage, ...rest } = market;
        return rest;
    }
    return market;
}

// ---------- Odds conversion (unchanged) ----------

function convertOdds(decimal, format) {
    if (!Number.isFinite(decimal) || decimal <= 1) return null;
    if (format === 'decimal') return Number(decimal.toFixed(3));
    if (format === 'american') {
        if (decimal >= 2) return Math.round((decimal - 1) * 100);
        return Math.round(-100 / (decimal - 1));
    }
    if (format === 'fractional') {
        const num = decimal - 1;
        const denom = 1;
        const gcdInt = (a, b) => (b ? gcdInt(b, a % b) : a);
        const scale = 1000;
        const a = Math.round(num * scale);
        const b = Math.round(denom * scale);
        const g = gcdInt(a, b) || 1;
        return `${a / g}/${b / g}`;
    }
    if (format === 'implied_probability') return Number((1 / decimal).toFixed(4));
    return Number(decimal.toFixed(3));
}

// ---------- Fights: UFC, MMA, boxing (src/fight-odds.js) ----------

async function sweepFights(sport, { kind, onlyUfc }) {
    if (!marketSet.has('h2h')) {
        await Actor.pushData({ sport, found: false, note: 'fights only have moneyline odds; add "h2h" to markets; not charged' });
        return;
    }
    const fights = await fetchFights(kind, { onlyUfc, log }).catch((err) => {
        log.warning(`${sport}: fight odds unavailable (${err?.message}).`);
        return [];
    });
    const norm = (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, '');
    let added = 0;
    for (const f of fights) {
        if (added >= perSportCap) break;
        const [a, b] = f.fighters;
        // One key for every fight sport, so picking both "ufc" and "mma" returns
        // (and bills) a UFC fight once.
        const eventKey = `fight|${norm(a.name)}|${norm(b.name)}|${f.eventDate}`;
        // Stale-line guard: with 3+ books pricing both fighters, a book whose
        // no-vig odds sit far from the median of the others (log-odds gap > 0.5,
        // e.g. +550/-910 when three books say +300/-500) is left out, because a
        // stale price at one book shows up as a fake arbitrage.
        const outlierBooks = fightOutliers(a.prices, b.prices);
        const books = new Set([...Object.keys(a.prices), ...Object.keys(b.prices)].filter((k) => !outlierBooks.includes(k)));
        for (const book of books) {
            const outcomes = [
                a.prices[book] != null ? outcome(a.name, a.prices[book], null, 'fighter1') : null,
                b.prices[book] != null ? outcome(b.name, b.prices[book], null, 'fighter2') : null,
            ].filter((o) => o && o.priceDecimal != null);
            if (!outcomes.length) continue;
            mergeEvent({
                sport, home: a.name, away: b.name, commenceTime: f.startTimeUtc, eventKey,
                sourceUrl: f.eventUrl, book, bookMarkets: [{ key: 'h2h', label: 'Moneyline', outcomes }],
            });
        }
        const bucket = eventBucket.get(eventKey);
        if (!bucket || bucket.extra) continue; // already added by another fight sport
        // home/away mean nothing in a fight: home = fighter 1, away = fighter 2.
        bucket.extra = { event: f.event, eventDate: f.eventDate, fighter1Url: a.url, fighter2Url: b.url, ...(outlierBooks.length ? { outlierBooks } : {}) };
        added += 1;
    }
    log.info(`${sport}: ${added} fight(s) with odds from ${kind === 'boxing' ? 'ProBoxingOdds' : 'BestFightOdds'}.`);
    if (!added) await Actor.pushData({ sport, found: false, note: `no upcoming ${sport === 'ufc' ? 'UFC' : kind} fights with odds right now; not charged` });
}

// ---------- Golf: outrights + 2/3-ball matchups (src/golf-odds.js) ----------

async function sweepGolf(sport, filter) {
    if (!marketSet.has('h2h')) {
        await Actor.pushData({ sport, found: false, note: 'golf has winner and matchup odds only; add "h2h" to markets; not charged' });
        return;
    }
    const { events, error } = await fetchGolf(getJson, { filter });
    if (error) log.warning(`${sport}: golf odds unavailable (${error}).`);
    let added = 0;
    let dupes = 0;
    for (const g of events) {
        if (added >= perSportCap) break;
        // One key per Bovada market, so picking both "golf" and "golf_pga"
        // returns (and bills) a tournament once.
        const eventKey = `golf|${g.id}`;
        if (eventBucket.has(eventKey)) { dupes += 1; continue; }
        const outcomes = g.players.map((pl) => {
            const decimal = Number(pl.decimal.toFixed(4));
            return { name: pl.name, price: convertOdds(decimal, oddsFormat), priceDecimal: decimal, point: null, participant: null };
        });
        const isOutright = g.kind === 'outright';
        mergeEvent({
            sport,
            // home/away mean little in golf: an outright row names the
            // tournament; a matchup row names the first player and the rest.
            home: isOutright ? g.tournament : g.players[0].name,
            away: isOutright ? null : g.players.slice(1).map((pl) => pl.name).join(' / '),
            commenceTime: g.startTime,
            eventKey,
            sourceUrl: g.url,
            book: 'bovada',
            bookMarkets: [{ key: isOutright ? 'outright' : 'h2h', label: g.market || (isOutright ? 'Winner' : 'Matchup'), outcomes }],
        });
        eventBucket.get(eventKey).extra = {
            golfMarket: g.kind,
            tournament: g.tournament,
            tour: g.tour,
            event: g.title,
            ...(isOutright ? { favorite: g.players[0].name, fieldSize: g.players.length } : { players: g.players.map((pl) => pl.name) }),
        };
        added += 1;
    }
    log.info(`${sport}: ${added} golf market(s) from Bovada (${events.filter((e) => e.kind === 'outright').length} outright, ${events.filter((e) => e.kind === 'matchup').length} matchup in feed)${dupes ? `, ${dupes} already returned by another golf selection` : ''}.`);
    if (!added && !dupes) await Actor.pushData({ sport, found: false, note: 'no upcoming golf odds for this selection right now (in-play tournaments need includeStartedEvents); not charged' });
}

// ---------- Public betting splits (Action Network consensus) ----------

function splitsLeague(sport) {
    const path = SPORT_PATHS[sport] || (/^[a-z-]+\/[a-z0-9.-]+$/.test(sport) ? sport : null);
    if (!path) return null;
    if (path.startsWith('soccer/')) return 'soccer';
    return {
        'football/nfl': 'nfl', 'football/college-football': 'ncaaf', 'basketball/nba': 'nba',
        'basketball/wnba': 'wnba', 'basketball/mens-college-basketball': 'ncaab', 'baseball/mlb': 'mlb', 'hockey/nhl': 'nhl',
    }[path] ?? null;
}
// Helpers below are function declarations (hoisted): top-level code above
// calls them before a const at the bottom of the module would be initialised.

async function loadBettingSplits(events) {
    const byLeague = new Map(); // league -> Set(yyyymmdd) ; weekly leagues use one call
    for (const ev of events) {
        const lg = splitsLeague(ev.sport);
        if (!lg || !ev.commenceTime) continue;
        const days = byLeague.get(lg) ?? new Set();
        const t = Date.parse(ev.commenceTime);
        // Action Network dates are US days: an evening game is 00:00-05:00 UTC
        // on the next calendar day, so ask for the UTC day and the day before.
        days.add(yyyymmdd(new Date(t)));
        days.add(yyyymmdd(new Date(t - 86400_000)));
        byLeague.set(lg, days);
    }
    const games = [];
    const seenGames = new Set();
    for (const [lg, days] of byLeague) {
        const slots = (lg === 'nfl' || lg === 'ncaaf') ? [''] : [...days].sort().slice(0, 8).map((d) => `&date=${d}`);
        for (const when of slots) {
            if (pastDeadline()) break;
            const data = await getJson(`https://api.actionnetwork.com/web/v2/scoreboard/publicbetting/${lg}?bookIds=15&periods=event${when}`).catch(() => null);
            // Neighbouring dates overlap (an evening game shows on both), and a
            // game listed twice would fail the one-match rule in findSplits.
            for (const g of data?.games ?? []) if (!seenGames.has(`${lg}|${g.id}`)) { seenGames.add(`${lg}|${g.id}`); games.push({ ...g, _league: lg }); }
            await sleep(300);
        }
    }
    const index = [];
    const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
    const side = (o) => {
        if (!o) return null;
        const bets = num(o.bet_info?.tickets?.percent);
        const money = num(o.bet_info?.money?.percent);
        if (bets === null && money === null) return null;
        return { betsPct: bets, moneyPct: money, moneyMinusBets: bets !== null && money !== null ? money - bets : null };
    };
    for (const g of games) {
        const teams = Object.fromEntries((g.teams ?? []).map((t) => [t.id, t]));
        const home = teams[g.home_team_id]?.full_name;
        const away = teams[g.away_team_id]?.full_name;
        if (!home || !away) continue;
        const ev = g.markets?.['15']?.event ?? {};
        const pick = (type, pred) => side((ev[type] ?? []).find(pred));
        const isHome = (o) => o.side === 'home' || o.team_id === g.home_team_id;
        const isAway = (o) => o.side === 'away' || o.team_id === g.away_team_id;
        const s = {
            moneyline: { home: pick('moneyline', isHome), away: pick('moneyline', isAway), draw: pick('moneyline', (o) => o.side === 'draw') },
            spread: { home: pick('spread', isHome), away: pick('spread', isAway) },
            total: { over: pick('total', (o) => o.side === 'over'), under: pick('total', (o) => o.side === 'under') },
            totalBets: num(g.num_bets),
            source: 'Action Network public betting (consensus)',
        };
        if (![s.moneyline.home, s.spread.home, s.total.over].some(Boolean)) continue;
        if (!s.moneyline.draw) delete s.moneyline.draw;
        index.push({ league: g._league, start: Date.parse(g.start_time), home: teams[g.home_team_id], away: teams[g.away_team_id], splits: s });
    }
    log.info(`Betting splits: ${games.length} game(s) read, ${index.length} with splits.`);
    return index;
}

function findSplits(index, row) {
    const league = splitsLeague(row.sport);
    if (!league) return null;
    const t = Date.parse(row.commenceTime);
    if (!Number.isFinite(t)) return null;
    // Action Network names a team three ways ("Bryant Bulldogs", "Bryant",
    // "Bryant"); match on any, both teams, start within 12 hours, one game only.
    const names = (tm) => [tm?.full_name, tm?.display_name, tm?.location].filter(Boolean);
    const fits = (rowTeam, tm) => names(tm).some((n) => sameTeam(rowTeam, n));
    // Same league only: college "Boston" vs "Detroit" also fits the Celtics at Pistons.
    const hits = index.filter((g) => g.league === league && Math.abs(g.start - t) <= 12 * 3600_000
        && ((fits(row.home, g.home) && fits(row.away, g.away)) || (fits(row.home, g.away) && fits(row.away, g.home))));
    if (hits.length !== 1) return null;
    const hit = hits[0];
    const s = JSON.parse(JSON.stringify(hit.splits));
    if (!fits(row.home, hit.home)) { // feeds disagree on home/away: swap sides
        s.moneyline = { ...s.moneyline, home: hit.splits.moneyline.away, away: hit.splits.moneyline.home };
        s.spread = { home: hit.splits.spread.away, away: hit.splits.spread.home };
    }
    return s;
}

function fightOutliers(pa, pb) {
    const dec = (am) => (am > 0 ? 1 + am / 100 : 1 + 100 / Math.abs(am));
    const both = Object.keys(pa).filter((k) => pb[k] != null);
    if (both.length < 3) return [];
    const logit = Object.fromEntries(both.map((k) => {
        const x = 1 / dec(pa[k]); const y = 1 / dec(pb[k]); const p = x / (x + y);
        return [k, Math.log(p / (1 - p))];
    }));
    return both.filter((k) => {
        const others = both.filter((o) => o !== k).map((o) => logit[o]).sort((u, v) => u - v);
        const n = others.length;
        const med = n % 2 ? others[(n - 1) / 2] : (others[n / 2 - 1] + others[n / 2]) / 2;
        return Math.abs(logit[k] - med) > 0.5;
    });
}

// Team-name compatibility for joins: rank marks dropped ("Duke (#13)"),
// then equal, or one name the start or end of the other (4+ letters):
// "Harvard" ~ "Harvard Crimson", "Bournemouth" ~ "AFC Bournemouth".
function teamKey(s) {
    const k = String(s ?? '').toLowerCase().replace(/\(#\d+\)|^#\d+\s+/g, '').replace(/^la\s+/, 'los angeles ').replace(/[^a-z0-9]+/g, '');
    return TEAM_ALIASES[k] ?? k;
}
function sameTeam(a, b) {
    const x = teamKey(a); const y = teamKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return short.length >= 4 && (long.startsWith(short) || long.endsWith(short));
}
