// Player Prop Hit Rates: last N games vs the line
//
// Strategy
// --------
// ESPN's public JSON, no key, reachable from Apify datacenter IPs:
//   site.web.api.espn.com/apis/search/v2?query=NAME           -> athlete id + league
//   site.web.api.espn.com/apis/common/v3/sports/{path}/athletes/{id}/gamelog[?season=YYYY]
// The game log has `names` (stat columns), `events` (date, opponent, home/away,
// result) and seasonTypes[].categories[].events[] with each game's stats in the
// same order as `names`. Regular season and postseason blocks are merged and
// sorted by date. Combined props (PRA, total bases, H+R+RBI...) are computed.
//
// Pay per event
// -------------
//   prop ($0.003) one player + stat (+ line) analysed over the last N games.
//   The first prop of every run is free. Notes are free.

import { Actor, log } from 'apify';

const WEB = 'https://site.web.api.espn.com/apis';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FREE_TIER_ROWS = 1;
const LEAGUE_PATH = {
    nba: 'basketball/nba', wnba: 'basketball/wnba', 'mens-college-basketball': 'basketball/mens-college-basketball',
    nfl: 'football/nfl', 'college-football': 'football/college-football', mlb: 'baseball/mlb', nhl: 'hockey/nhl',
};
const LEAGUE_ALIAS = { ncaab: 'mens-college-basketball', cbb: 'mens-college-basketball', ncaaf: 'college-football', cfb: 'college-football' };

// Friendly stat name -> function(game stats object) -> number|null
const first = (v) => { const n = Number(String(v ?? '').split('-')[0]); return Number.isFinite(n) ? n : null; };
const n = (v) => { if (v === undefined || v === null || v === '' || v === '--') return null; const x = Number(String(v).replace(/,/g, '')); return Number.isFinite(x) ? x : null; };
const sum = (...xs) => (xs.some((x) => x === null) ? null : xs.reduce((a, b) => a + b, 0));
const outs = (ip) => { const x = n(ip); if (x === null) return null; const w = Math.trunc(x); return w * 3 + Math.round((x - w) * 10); };
const STATS = {
    basketball: {
        points: (s) => n(s.points), rebounds: (s) => n(s.totalRebounds), assists: (s) => n(s.assists),
        threes: (s) => first(s['threePointFieldGoalsMade-threePointFieldGoalsAttempted']),
        steals: (s) => n(s.steals), blocks: (s) => n(s.blocks), turnovers: (s) => n(s.turnovers), minutes: (s) => n(s.minutes),
        'field goals made': (s) => first(s['fieldGoalsMade-fieldGoalsAttempted']), 'free throws made': (s) => first(s['freeThrowsMade-freeThrowsAttempted']),
        pra: (s) => sum(n(s.points), n(s.totalRebounds), n(s.assists)), 'points+rebounds': (s) => sum(n(s.points), n(s.totalRebounds)),
        'points+assists': (s) => sum(n(s.points), n(s.assists)), 'rebounds+assists': (s) => sum(n(s.totalRebounds), n(s.assists)),
        'steals+blocks': (s) => sum(n(s.steals), n(s.blocks)),
    },
    football: {
        'passing yards': (s) => n(s.passingYards), 'passing touchdowns': (s) => n(s.passingTouchdowns), completions: (s) => n(s.completions),
        'pass attempts': (s) => n(s.passingAttempts), interceptions: (s) => n(s.interceptions),
        'rushing yards': (s) => n(s.rushingYards), 'rush attempts': (s) => n(s.rushingAttempts), 'rushing touchdowns': (s) => n(s.rushingTouchdowns),
        receptions: (s) => n(s.receptions), 'receiving yards': (s) => n(s.receivingYards), 'receiving touchdowns': (s) => n(s.receivingTouchdowns),
        targets: (s) => n(s.receivingTargets),
        'rush+rec yards': (s) => sum(n(s.rushingYards) ?? 0, n(s.receivingYards) ?? 0),
        'pass+rush yards': (s) => sum(n(s.passingYards) ?? 0, n(s.rushingYards) ?? 0),
        'longest reception': (s) => n(s.longReception), 'longest rush': (s) => n(s.longRushing),
    },
    baseball: {
        hits: (s) => n(s.hits), runs: (s) => n(s.runs), rbis: (s) => n(s.RBIs), 'home runs': (s) => n(s.homeRuns), walks: (s) => n(s.walks),
        strikeouts: (s) => n(s.strikeouts), 'stolen bases': (s) => n(s.stolenBases), doubles: (s) => n(s.doubles),
        singles: (s) => (n(s.hits) === null ? null : n(s.hits) - (n(s.doubles) ?? 0) - (n(s.triples) ?? 0) - (n(s.homeRuns) ?? 0)),
        'total bases': (s) => (n(s.hits) === null ? null : n(s.hits) + (n(s.doubles) ?? 0) + 2 * (n(s.triples) ?? 0) + 3 * (n(s.homeRuns) ?? 0)),
        'hits+runs+rbis': (s) => sum(n(s.hits), n(s.runs), n(s.RBIs)),
        // pitcher columns
        'pitcher strikeouts': (s) => n(s.strikeouts), 'hits allowed': (s) => n(s.hits), 'earned runs': (s) => n(s.earnedRuns),
        'walks allowed': (s) => n(s.walks), 'outs recorded': (s) => outs(s.innings), pitches: (s) => n(s.pitches),
    },
    hockey: {
        goals: (s) => n(s.goals), assists: (s) => n(s.assists), points: (s) => n(s.points), shots: (s) => n(s.shotsTotal),
        'power play points': (s) => sum(n(s.powerPlayGoals) ?? 0, n(s.powerPlayAssists) ?? 0),
        saves: (s) => n(s.saves), 'goals against': (s) => n(s.goalsAgainst), 'shots against': (s) => n(s.shotsAgainst),
    },
};
const STAT_ALIAS = {
    pts: 'points', reb: 'rebounds', rebs: 'rebounds', ast: 'assists', asts: 'assists', '3pm': 'threes', '3s': 'threes', threes: 'threes',
    'three pointers': 'threes', '3-pointers made': 'threes', stl: 'steals', blk: 'blocks', to: 'turnovers', 'pts+reb+ast': 'pra', 'p+r+a': 'pra',
    'pts+reb': 'points+rebounds', 'p+r': 'points+rebounds', 'pts+ast': 'points+assists', 'p+a': 'points+assists', 'reb+ast': 'rebounds+assists',
    'r+a': 'rebounds+assists', stocks: 'steals+blocks', 'pass yds': 'passing yards', 'passing yds': 'passing yards', 'pass tds': 'passing touchdowns',
    'passing tds': 'passing touchdowns', 'rush yds': 'rushing yards', 'rushing yds': 'rushing yards', 'rec yds': 'receiving yards',
    'receiving yds': 'receiving yards', rec: 'receptions', recs: 'receptions', 'rush+rec yds': 'rush+rec yards', 'rushing+receiving yards': 'rush+rec yards',
    'pass+rush yds': 'pass+rush yards', ints: 'interceptions', tb: 'total bases', hrs: 'home runs', hr: 'home runs', rbi: 'rbis',
    'h+r+rbi': 'hits+runs+rbis', 'hits+runs+rbi': 'hits+runs+rbis', ks: 'strikeouts', k: 'strikeouts', so: 'strikeouts', sog: 'shots',
    'shots on goal': 'shots', ppp: 'power play points', ga: 'goals against', 'pitching outs': 'outs recorded', outs: 'outs recorded',
};

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const { props = [], lastN = 10, season = null, maxRows = 500 } = input;

const norm = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const N = Math.max(1, Math.min(82, Number(lastN) || 10));
const cap = Math.max(1, Math.min(5000, Number(maxRows) || 500));
const round = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

async function getJson(url) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
            if (res.ok) return await res.json();
            if (res.status === 404 || res.status === 400) return null;
            log.warning(`HTTP ${res.status} ${url.slice(0, 110)} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await sleep(1500 * attempt);
    }
    return null;
}

// "Nikola Jokic, points, 26.5, nba" | {player, stat, line, league}
function parseProp(p) {
    if (p && typeof p === 'object') return { player: String(p.player ?? '').trim(), stat: norm(p.stat), line: p.line === undefined || p.line === '' ? null : Number(p.line), league: norm(p.league) || null, raw: JSON.stringify(p) };
    const parts = String(p ?? '').split(/[,|;]/).map((x) => x.trim()).filter(Boolean);
    const lineIdx = parts.findIndex((x, i) => i > 0 && /^[ou]?\s*\d+(\.\d+)?$/i.test(x));
    const line = lineIdx > 0 ? Number(parts[lineIdx].replace(/^[ou]\s*/i, '')) : null;
    const rest = parts.filter((_, i) => i !== lineIdx);
    const leagueIdx = rest.findIndex((x, i) => i > 1 && (LEAGUE_PATH[norm(x)] || LEAGUE_ALIAS[norm(x)]));
    const league = leagueIdx > 1 ? norm(rest[leagueIdx]) : null;
    const core = rest.filter((_, i) => i !== leagueIdx);
    return { player: core[0] ?? '', stat: norm(core.slice(1).join(' ')), line, league, raw: String(p) };
}

const playerCache = new Map();
async function findPlayer(name, leagueHint) {
    const key = `${norm(name)}|${leagueHint ?? ''}`;
    if (playerCache.has(key)) return playerCache.get(key);
    const d = await getJson(`${WEB}/search/v2?query=${encodeURIComponent(name)}&limit=10`);
    const hits = (d?.results ?? []).filter((r) => r.type === 'player').flatMap((r) => r.contents ?? []);
    const want = leagueHint ? (LEAGUE_ALIAS[leagueHint] ?? leagueHint) : null;
    const pick = hits.map((h) => ({ h, slug: (h.link?.web ?? '').match(/espn\.com\/([a-z-]+)\/player/)?.[1] }))
        .find((x) => LEAGUE_PATH[x.slug] && (!want || x.slug === want));
    const out = pick ? { id: (pick.h.uid ?? '').match(/~a:(\d+)/)?.[1], name: pick.h.displayName, slug: pick.slug, url: pick.h.link?.web ?? null } : null;
    playerCache.set(key, out);
    return out;
}

const logCache = new Map();
async function gameLog(p) {
    const key = `${p.slug}:${p.id}:${season ?? ''}`;
    if (logCache.has(key)) return logCache.get(key);
    const d = await getJson(`${WEB}/common/v3/sports/${LEAGUE_PATH[p.slug]}/athletes/${p.id}/gamelog${season ? `?season=${season}` : ''}`);
    const names = d?.names ?? [];
    const games = [];
    for (const st of d?.seasonTypes ?? []) {
        for (const cat of st.categories ?? []) {
            for (const e of cat.events ?? []) {
                const meta = d.events?.[e.eventId];
                if (!meta || !Array.isArray(e.stats)) continue;
                games.push({
                    eventId: e.eventId, date: meta.gameDate ?? null, seasonType: st.displayName ?? null,
                    opponent: meta.opponent?.abbreviation ?? meta.opponent?.displayName ?? null,
                    homeAway: meta.atVs === '@' ? 'away' : 'home', result: meta.gameResult ?? null, score: meta.score ?? null,
                    team: meta.team?.abbreviation ?? null,
                    stats: Object.fromEntries(names.map((k, i) => [k, e.stats[i]])),
                });
            }
        }
    }
    const seen = new Set();
    const uniq = games.filter((g) => (seen.has(g.eventId) ? false : seen.add(g.eventId))).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const out = { names, games: uniq };
    logCache.set(key, out);
    return out;
}

function statFn(sport, stat, names) {
    const table = STATS[sport] ?? {};
    const s = STAT_ALIAS[stat] ?? stat;
    // Pitchers: the generic hitter names map onto the pitcher columns.
    if (sport === 'baseball' && names.includes('innings')) {
        const pmap = { strikeouts: 'pitcher strikeouts', hits: 'hits allowed', walks: 'walks allowed' };
        if (pmap[s]) return { key: pmap[s], fn: table[pmap[s]] };
    }
    if (table[s]) return { key: s, fn: table[s] };
    return null;
}

let pushed = 0;
let billable = 0;
let stop = false;
async function note(raw, text) { await Actor.pushData({ input: raw, note: `${text} Not charged.` }); log.info(`${raw}: ${text}`); }

const list = Array.isArray(props) ? props : String(props ?? '').split(/\n+/);
if (!list.filter(Boolean).length) await note('input', 'give at least one prop, e.g. "Nikola Jokic, points, 26.5".');
for (const item of list) {
    if (stop || pushed >= cap) break;
    if (!item || (typeof item === 'string' && !item.trim())) continue;
    const pr = parseProp(item);
    if (!pr.player) { await note(pr.raw, 'could not read a player name.'); continue; }
    const p = await findPlayer(pr.player, pr.league);
    if (!p?.id) { await note(pr.raw, 'no NBA, WNBA, NFL, MLB, NHL or college player found for this name.'); continue; }
    const sport = LEAGUE_PATH[p.slug].split('/')[0];
    const lg = await gameLog(p);
    if (!lg.games.length) { await note(pr.raw, `${p.name}: no games in the ${season ?? 'current'} game log.`); continue; }
    const sf = statFn(sport, pr.stat || (sport === 'basketball' ? 'points' : ''), lg.names);
    if (!sf) { await note(pr.raw, `unknown stat "${pr.stat}" for ${sport}. Try: ${Object.keys(STATS[sport]).join(', ')}.`); continue; }
    const vals = lg.games.map((g) => ({ ...g, value: sf.fn(g.stats) })).filter((g) => g.value !== null);
    if (!vals.length) { await note(pr.raw, `${p.name} has no "${sf.key}" values in the game log (wrong position for this stat?).`); continue; }
    const recent = vals.slice(0, N);
    const line = Number.isFinite(pr.line) ? pr.line : null;
    const grade = (v) => (line === null ? null : v > line ? 'over' : v < line ? 'under' : 'push');
    const count = (arr, r) => arr.filter((g) => grade(g.value) === r).length;
    const rate = (arr) => { const d = arr.filter((g) => grade(g.value) !== 'push').length; return line === null || !d ? null : round((count(arr, 'over') / d) * 100, 1); };
    const avg = (arr) => (arr.length ? round(arr.reduce((a, g) => a + g.value, 0) / arr.length) : null);
    let streak = null;
    if (line !== null && recent.length) {
        const r0 = grade(recent[0].value); let k = 0;
        for (const g of recent) { if (grade(g.value) === r0) k += 1; else break; }
        streak = `${k} ${r0}${k === 1 ? '' : 's'} in a row`;
    }
    const home = recent.filter((g) => g.homeAway === 'home'); const away = recent.filter((g) => g.homeAway === 'away');
    const row = {
        player: p.name, league: p.slug, team: recent[0].team, stat: sf.key, line,
        gamesAnalyzed: recent.length, overs: line === null ? null : count(recent, 'over'), unders: line === null ? null : count(recent, 'under'),
        pushes: line === null ? null : count(recent, 'push'), hitRateOverPct: rate(recent),
        last5HitRateOverPct: rate(recent.slice(0, 5)),
        average: avg(recent), median: median(recent.map((g) => g.value)),
        min: Math.min(...recent.map((g) => g.value)), max: Math.max(...recent.map((g) => g.value)),
        averageMinusLine: line === null ? null : round(avg(recent) - line),
        homeAverage: avg(home), awayAverage: avg(away), homeHitRateOverPct: rate(home), awayHitRateOverPct: rate(away),
        currentStreak: streak,
        seasonGames: vals.length, seasonAverage: avg(vals), seasonHitRateOverPct: rate(vals),
        recentGames: recent.map((g) => ({ date: String(g.date).slice(0, 10), opponent: g.opponent, homeAway: g.homeAway, value: g.value, result: grade(g.value), gameResult: g.result, seasonType: g.seasonType })),
        playerUrl: p.url, input: pr.raw, source: 'ESPN game logs', scrapedAt: new Date().toISOString(),
    };
    await Actor.pushData(row);
    pushed += 1; billable += 1;
    log.info(`${p.name} ${sf.key}${line !== null ? ` ${line}` : ''}: ${row.overs ?? '-'}/${recent.length} over, avg ${row.average}`);
    if (billable > FREE_TIER_ROWS) {
        try { const r = await Actor.charge({ eventName: 'prop' }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
    }
    await sleep(150);
}
await Actor.setValue('SUMMARY', { props: list.length, rows: pushed, lastN: N });
log.info(`Done. ${pushed} prop(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
