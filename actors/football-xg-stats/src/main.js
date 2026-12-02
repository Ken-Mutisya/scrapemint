// Football xG Stats: team xG tables and match xG
//
// Strategy (rebuilt 2026-12-02)
// -----------------------------
// FotMob's API started answering 401 to unauthenticated requests on
// 2026-12-02 and Understat has been in maintenance since 2026-11-24, so the
// actor now uses two keyless sources that answer Apify datacenter IPs:
//   teams    ESPN core API, per team per season:
//            sports.core.api.espn.com/v2/sports/soccer/leagues/{code}/seasons/{year}/types/1/teams/{id}/statistics
//            -> appearances, goals, goals conceded, avg xG, avg xG conceded, avg xG difference
//   matches  Flashscore day feeds (x-fsign public header) for the last N days
//            (Flashscore keeps 7 days back) + df_st_1_{id} match stats -> match xG, xGOT, shots
//   players  no keyless source with player xG right now: a free note explains it
//
// Pay per event
// -------------
//   row ($0.002) one team or match row. The first row of every run is free. Notes are free.

import { Actor, log } from 'apify';

const FREE_TIER_ROWS = 1;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/leagues';
const FS_FEED = 'https://www.flashscore.com/x/feed/';
const FSIGN = 'SW9D1eZo';
// friendly name -> [ESPN code, Flashscore "COUNTRY: League" label]
const LEAGUES = {
    'premier league': ['eng.1', 'ENGLAND: Premier League'], epl: ['eng.1', 'ENGLAND: Premier League'],
    championship: ['eng.2', 'ENGLAND: Championship'], laliga: ['esp.1', 'SPAIN: LaLiga'], 'la liga': ['esp.1', 'SPAIN: LaLiga'],
    'serie a': ['ita.1', 'ITALY: Serie A'], bundesliga: ['ger.1', 'GERMANY: Bundesliga'], 'ligue 1': ['fra.1', 'FRANCE: Ligue 1'],
    eredivisie: ['ned.1', 'NETHERLANDS: Eredivisie'], 'liga portugal': ['por.1', 'PORTUGAL: Liga Portugal'], 'primeira liga': ['por.1', 'PORTUGAL: Liga Portugal'],
    mls: ['usa.1', 'USA: MLS'], 'champions league': ['uefa.champions', 'EUROPE: Champions League'], ucl: ['uefa.champions', 'EUROPE: Champions League'],
    'europa league': ['uefa.europa', 'EUROPE: Europa League'], 'liga mx': ['mex.1', 'MEXICO: Liga MX'], 'scottish premiership': ['sco.1', 'SCOTLAND: Premiership'],
    'super lig': ['tur.1', 'TURKEY: Super Lig'], 'belgian pro league': ['bel.1', 'BELGIUM: Jupiler Pro League'], 'saudi pro league': ['ksa.1', 'SAUDI ARABIA: Saudi Professional League'],
};

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const { mode = 'teams', leagues = ['Premier League'], season = '', lastMatches = 0, maxRows = 1000 } = input;

const arr = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[\n,]+/)).map((s) => String(s ?? '').trim()).filter(Boolean);
const cap = Math.max(1, Math.min(20000, Number(maxRows) || 1000));
const num = (v) => { if (v === undefined || v === null || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; };
const r2 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = new Date();
const seasonYear = (() => { const m = String(season ?? '').match(/(\d{4})/); return m ? Number(m[1]) : (now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1); })();

async function get(url, headers = {}, kind = 'json') {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: kind === 'json' ? 'application/json' : '*/*', ...headers }, signal: AbortSignal.timeout(40000) });
            if (res.ok) return kind === 'json' ? await res.json() : await res.text();
            if (res.status === 404) return null;
            log.warning(`${url.slice(0, 100)}: HTTP ${res.status} (attempt ${attempt})`);
        } catch (err) { log.warning(`${url.slice(0, 100)}: ${err.message} (attempt ${attempt})`); }
        await sleep(1500 * attempt);
    }
    return null;
}

let pushed = 0; let billable = 0; let stop = false;
async function emit(row) {
    if (pushed >= cap) { stop = true; return; }
    await Actor.pushData({ ...row, scrapedAt: new Date().toISOString() });
    pushed += 1; billable += 1;
    if (billable > FREE_TIER_ROWS) {
        try { const r = await Actor.charge({ eventName: 'row' }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
    }
}
async function note(text) { await Actor.pushData({ note: `${text} Not charged.` }); log.info(text); }
function resolve(raw) { const k = String(raw).toLowerCase().trim(); return LEAGUES[k] ?? (/^[a-z]{2,6}\.[a-z0-9.]+$/.test(k) ? [k, null] : null); }

// ---------- teams: ESPN season xG ----------
async function teams(raw, code) {
    const list = await get(`${ESPN_SITE}/${code}/teams`);
    const ts = (list?.sports?.[0]?.leagues?.[0]?.teams ?? []).map((t) => t.team).filter(Boolean);
    if (!ts.length) { await note(`${raw}: no teams found.`); return; }
    const rows = [];
    for (const t of ts) {
        if (stop) break;
        const d = await get(`${ESPN_CORE}/${code}/seasons/${seasonYear}/types/1/teams/${t.id}/statistics`);
        const stats = {};
        for (const c of d?.splits?.categories ?? []) for (const s of c.stats ?? []) if (!(s.name in stats)) stats[s.name] = num(s.value);
        const games = stats.appearances ?? stats.gamesPlayed ?? null;
        const xgPg = stats.avgExpectedGoals ?? null; const xgaPg = stats.avgExpectedGoalsConceded ?? null;
        if (games === null || xgPg === null) continue;
        const goals = stats.totalGoals ?? null; const conceded = stats.goalsConceded ?? null;
        rows.push({
            mode: 'teams', league: raw, season: `${seasonYear}/${seasonYear + 1}`, team: t.displayName, teamId: t.id, games,
            goals, goalsConceded: conceded, xg: r2(xgPg * games), xgConceded: xgaPg === null ? null : r2(xgaPg * games),
            xgDifference: xgaPg === null ? null : r2((xgPg - xgaPg) * games),
            xgPerGame: r2(xgPg), xgConcededPerGame: r2(xgaPg), xgDifferencePerGame: r2(stats.avgExpectedGoalDifferential ?? (xgaPg === null ? null : xgPg - xgaPg)),
            goalsMinusXg: goals === null ? null : r2(goals - xgPg * games), concededMinusXga: conceded === null || xgaPg === null ? null : r2(conceded - xgaPg * games),
            shots: stats.totalShots ?? null, shotsOnTarget: stats.shotsOnTarget ?? stats.totalShotsOnTarget ?? null,
            logo: t.logos?.[0]?.href ?? null, source: 'ESPN',
        });
        await sleep(120);
    }
    if (!rows.length) { await note(`${raw}: ESPN publishes no xG for this league/season.`); return; }
    rows.sort((a, b) => (b.xgDifference ?? -1e9) - (a.xgDifference ?? -1e9));
    rows.forEach((r, i) => { r.xgDifferenceRank = i + 1; });
    for (const r of rows) { if (stop) break; await emit(r); }
    log.info(`${raw}: ${rows.length} team(s).`);
}

// ---------- matches: Flashscore match xG ----------
function records(text) {
    if (!text) return [];
    return text.split('~').map((rec) => { const o = {}; for (const kv of rec.split('¬')) { const i = kv.indexOf('÷'); if (i < 1) continue; const k = kv.slice(0, i); if (!(k in o)) o[k] = kv.slice(i + 1); } return o; }).filter((o) => Object.keys(o).length);
}
function parseStats(text) {
    const out = {}; let section = null;
    for (const r of records(text)) { if (r.SE) { section = r.SE; continue; } if (!r.SG || section !== 'Match' || r.SG in out) continue; out[r.SG] = { home: r.SH ?? null, away: r.SI ?? null }; }
    return out;
}
const statNum = (s, name, side) => { const v = s?.[name]?.[side]; const m = String(v ?? '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
const feed = (path) => get(FS_FEED + path, { 'x-fsign': FSIGN, Referer: 'https://www.flashscore.com/' }, 'text');
const dayCache = new Map();
async function dayMatches(offset) {
    if (dayCache.has(offset)) return dayCache.get(offset);
    const recs = records(await feed(`f_1_${offset}_3_en_1`));
    const out = []; let t = {};
    for (const r of recs) { if (r.ZA) { t = r; continue; } if (r.AA) out.push({ e: r, t }); }
    dayCache.set(offset, out); return out;
}
async function matches(raw, fsName) {
    if (!fsName) { await note(`${raw}: match xG needs a known league name (e.g. Premier League, LaLiga).`); return; }
    const days = 7;
    let n = 0;
    const seen = new Set(); // a match can sit in two neighbouring day feeds
    for (let off = 0; off >= -days && !stop; off--) {
        for (const { e, t } of await dayMatches(off)) {
            if (stop) break;
            if (t.ZA !== fsName || e.AB !== '3' || seen.has(e.AA)) continue;
            seen.add(e.AA);
            const st = parseStats(await feed(`df_st_1_${e.AA}`));
            const hx = statNum(st, 'Expected goals (xG)', 'home'); const ax = statNum(st, 'Expected goals (xG)', 'away');
            await emit({
                mode: 'matches', league: raw, matchId: e.AA, date: e.AD ? new Date(Number(e.AD) * 1000).toISOString() : null, round: e.ER ?? null,
                homeTeam: e.AE ?? null, awayTeam: e.AF ?? null, homeScore: num(e.AG), awayScore: num(e.AH),
                homeXg: hx, awayXg: ax, homeXgot: statNum(st, 'xG on target (xGOT)', 'home'), awayXgot: statNum(st, 'xG on target (xGOT)', 'away'),
                homeShots: statNum(st, 'Total shots', 'home'), awayShots: statNum(st, 'Total shots', 'away'),
                homeShotsOnTarget: statNum(st, 'Shots on target', 'home'), awayShotsOnTarget: statNum(st, 'Shots on target', 'away'),
                homePossession: statNum(st, 'Ball possession', 'home'), awayPossession: statNum(st, 'Ball possession', 'away'),
                homeBigChances: statNum(st, 'Big chances', 'home'), awayBigChances: statNum(st, 'Big chances', 'away'),
                xgWinner: hx === null || ax === null ? null : hx > ax ? 'home' : hx < ax ? 'away' : 'draw',
                url: `https://www.flashscore.com/match/${e.AA}/#/match-summary`, source: 'Flashscore',
            });
            n += 1; await sleep(150);
        }
    }
    if (!n) await note(`${raw}: no finished matches in the last 7 days.`);
    log.info(`${raw}: ${n} match(es).`);
}

const m = String(mode).toLowerCase();
log.info(`Mode ${m} | season ${seasonYear}/${seasonYear + 1} | leagues ${arr(leagues).join(', ')}`);
if (m === 'players') {
    await note('Player xG is temporarily unavailable: FotMob now requires sign-in and Understat is offline for maintenance. Use mode "teams" for the xG table or "matches" for match xG; player xG returns when a free source is back.');
} else {
    for (const raw of arr(leagues)) {
        if (stop) break;
        const lg = resolve(raw);
        if (!lg) { await note(`unknown league "${raw}". Try Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie, MLS, Champions League.`); continue; }
        if (m === 'matches') await matches(raw, lg[1]); else await teams(raw, lg[0]);
    }
}
await Actor.setValue('SUMMARY', { mode: m, leagues: arr(leagues), rows: pushed });
log.info(`Done. ${pushed} row(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
