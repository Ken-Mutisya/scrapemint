// Tennis Rankings & Elo: ATP, WTA, surface Elo and player profiles
//
// Strategy
// --------
// Keyless pages that answer Apify datacenter IPs (verified 2026-12-01; the ATP
// site itself 403s and the WTA API needs undocumented params, so neither is used):
//   www.tennisexplorer.com/ranking/{atp-men|wta-women}/?page=N    official ranking,
//       50 rows per page: rank, movement, player, country, points
//   tennisabstract.com/reports/{atp|wta}_elo_ratings.html        Elo leaderboard:
//       Elo, hard/clay/grass Elo and ranks, peak Elo, official rank (~550 players)
//   www.tennisabstract.com/cgi-bin/{player|wplayer}.cgi?p=FirstLast  profile vars
// Rankings rows are joined to Elo by name (TennisExplorer prints "Surname First",
// Tennis Abstract "First Surname": both are reduced to a sorted token key).
//
// Pay per event
// -------------
//   row ($0.002)      one ranking or Elo row
//   profile ($0.003)  one player profile
//   The first row of every run is free. Notes are free.

import { Actor, log } from 'apify';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FREE_TIER_ROWS = 1;
const TE = 'https://www.tennisexplorer.com';
const TA = 'https://www.tennisabstract.com';

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const { mode = 'rankings', tours = ['atp', 'wta'], depth = 100, players = [], country = '' } = input;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) => String(s ?? '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const text = (h) => decode(String(h ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const num = (v) => { const x = Number(String(v ?? '').replace(/[^\d.\-+]/g, '')); return v === '' || v === null || v === undefined || !Number.isFinite(x) ? null : x; };
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019`.]/g, '').replace(/[^a-z\s-]/g, ' ');
// Single letters (middle initials) are dropped so "Stephens Sloane A." keys like "Sloane Stephens".
const tokens = (name) => fold(name).split(/[\s-]+/).filter((t) => t.length > 1);
const key = (name) => tokens(name).sort().join(' ');
// Fallback when exact keys differ (extra given names, hyphenated first names):
// one name's tokens all appear in the other's, with at least two tokens in common.
function looseFind(elo, name, surnameFirst = true) {
    const a = new Set(tokens(name));
    if (a.size < 2) return null;
    const hits = elo.rows.filter((r) => { const b = tokens(r.player); const inA = b.every((t) => a.has(t)); const inB = [...a].every((t) => b.includes(t)); return (inA || inB) && Math.min(a.size, b.length) >= 2; });
    if (hits.length === 1) return hits[0];
    // Transliterations (Darya/Daria, Yulia/Yuliia, Xinyu/Xin Yu): the SURNAME
    // must be identical (TennisExplorer prints it first, Tennis Abstract last)
    // and the first given name must start with the same letter; unique only.
    const ta = tokens(name);
    const sur = surnameFirst ? ta[0] : ta[ta.length - 1];
    const given = surnameFirst ? ta[1] : ta[0];
    if (!sur || sur.length < 3 || !given) return null;
    const t2 = elo.rows.filter((r) => { const b = tokens(r.player); return b[b.length - 1] === sur && b[0] && b[0][0] === given[0]; });
    return t2.length === 1 ? t2[0] : null;
}
const tourList = (Array.isArray(tours) ? tours : [tours]).map((t) => String(t).toLowerCase()).filter((t) => t === 'atp' || t === 'wta');
if (!tourList.length) tourList.push('atp');
const cap = Math.max(1, Math.min(2500, Number(depth) || 100));
const countryFilter = fold(country).trim();

async function getText(url) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(40_000) });
            if (res.ok) return await res.text();
            if (res.status === 404) return null;
            log.warning(`HTTP ${res.status} ${url} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} ${url} (attempt ${attempt})`); }
        await sleep(1500 * attempt);
    }
    return null;
}

let billable = 0;
let stop = false;
async function emit(row, eventName) {
    await Actor.pushData({ ...row, scrapedAt: new Date().toISOString() });
    billable += 1;
    if (billable > FREE_TIER_ROWS) {
        try { const r = await Actor.charge({ eventName }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
    }
}
async function note(text) { await Actor.pushData({ note: `${text} Not charged.` }); log.info(text); }

// ---------- Elo leaderboard (Tennis Abstract) ----------
const eloCache = new Map();
async function eloTable(tour) {
    if (eloCache.has(tour)) return eloCache.get(tour);
    const html = await getText(`https://tennisabstract.com/reports/${tour}_elo_ratings.html`);
    const rows = [];
    let updated = null;
    if (html) {
        updated = (html.match(/Last update:\s*(\d{4}-\d{2}-\d{2})/) || [])[1] ?? null;
        for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
            const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => text(m[1]));
            if (cells.length < 16 || !/^\d+$/.test(cells[0])) continue;
            const href = (tr.match(/href="([^"]*player\.cgi\?p=[^"]+)"/) || [])[1] ?? null;
            rows.push({
                tour, eloRank: num(cells[0]), player: cells[1], age: num(cells[2]), elo: num(cells[3]),
                hardEloRank: num(cells[5]), hardElo: num(cells[6]), clayEloRank: num(cells[7]), clayElo: num(cells[8]),
                grassEloRank: num(cells[9]), grassElo: num(cells[10]), peakElo: num(cells[12]), peakEloMonth: cells[13] || null,
                officialRank: num(cells[15]), profileUrl: href ? href.replace(/^http:/, 'https:') : null,
            });
        }
    }
    const out = { rows, updated, byKey: new Map(rows.map((r) => [key(r.player), r])) };
    eloCache.set(tour, out);
    return out;
}

// ---------- Official rankings (TennisExplorer) ----------
async function rankings(tour) {
    const slug = tour === 'atp' ? 'atp-men' : 'wta-women';
    const elo = await eloTable(tour);
    const seen = new Set();
    let n = 0;
    for (let page = 1; n < cap && !stop; page++) {
        const html = await getText(`${TE}/ranking/${slug}/?page=${page}`);
        if (!html) break;
        const date = (html.match(/<option[^>]*selected[^>]*>\s*(\d{1,2}\.\s*\d{1,2}\.\s*\d{4})/) || [])[1]?.replace(/\s/g, '') ?? null;
        let found = 0;
        for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
            if (!/class="rank first"/.test(tr)) continue;
            const cell = (c) => text((tr.match(new RegExp(`<td[^>]*class="${c}"[^>]*>([\\s\\S]*?)</td>`)) || [])[1]);
            const rank = num(cell('rank first'));
            if (rank === null || seen.has(rank)) continue;
            seen.add(rank); found += 1;
            const name = cell('t-name'); // "Sinner Jannik"
            const ctry = cell('tl');
            if (countryFilter && !fold(ctry).includes(countryFilter)) continue;
            const move = cell('prevrank');
            const e = elo.byKey.get(key(name)) ?? looseFind(elo, name);
            await emit({
                dataType: 'ranking', tour, rank, movement: move === '-' || move === '' ? 0 : num(move), player: e?.player ?? (name.split(' ').length === 2 ? name.split(' ').reverse().join(' ') : name),
                playerSurnameFirst: name, country: ctry || null, points: num(cell('long-point')), rankingDate: date ? date.split('.').reverse().join('-').replace(/-(\d)(?!\d)/g, '-0$1') : null,
                elo: e?.elo ?? null, eloRank: e?.eloRank ?? null, hardElo: e?.hardElo ?? null, clayElo: e?.clayElo ?? null, grassElo: e?.grassElo ?? null,
                age: e?.age ?? null, playerUrl: `${TE}${(tr.match(/href="(\/player\/[^"]+)"/) || [])[1] ?? ''}`,
            }, 'row');
            n += 1;
            if (n >= cap || stop) break;
        }
        if (!found) break;
        await sleep(400);
    }
    log.info(`${tour.toUpperCase()} rankings: ${n} row(s).`);
}

// ---------- Elo mode ----------
async function eloRows(tour) {
    const elo = await eloTable(tour);
    if (!elo.rows.length) { await note(`${tour.toUpperCase()} Elo report unavailable right now.`); return; }
    let n = 0;
    for (const r of elo.rows) {
        if (stop || n >= cap) break;
        await emit({ dataType: 'elo', ...r, eloUpdated: elo.updated }, 'row');
        n += 1;
    }
    log.info(`${tour.toUpperCase()} Elo: ${n} row(s), updated ${elo.updated}.`);
}

// ---------- Player profiles (Tennis Abstract) ----------
const v = (html, k) => { const m = html.match(new RegExp(`var\\s+${k}\\s*=\\s*([^;]+);`)); if (!m) return null; const s = m[1].trim().replace(/^['"]|['"]$/g, '').replace(/^"|"$/g, ''); return s === '' || s === 'UNR' || s === '"UNR"' ? null : s; };
const ymd = (s) => (/^\d{8}$/.test(String(s ?? '')) ? `${String(s).slice(0, 4)}-${String(s).slice(4, 6)}-${String(s).slice(6, 8)}` : null);
async function profile(name) {
    const atp = await eloTable('atp'); const wta = await eloTable('wta');
    const k = key(name);
    const ae = atp.byKey.get(k) ?? looseFind(atp, name, false); const we = wta.byKey.get(k) ?? looseFind(wta, name, false);
    const hit = ae ? { tour: 'atp', e: ae } : we ? { tour: 'wta', e: we } : null;
    const slug = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '');
    const tries = hit?.e?.profileUrl ? [hit.e.profileUrl] : [`${TA}/cgi-bin/player.cgi?p=${slug}`, `${TA}/cgi-bin/wplayer.cgi?p=${slug}`];
    for (const url of tries) {
        const html = await getText(url);
        if (!html || !v(html, 'fullname')) continue;
        const tour = hit?.tour ?? (/wplayer/.test(url) ? 'wta' : 'atp');
        const e = hit?.e ?? (await eloTable(tour)).byKey.get(key(v(html, 'fullname')));
        const dob = ymd(v(html, 'dob'));
        return {
            dataType: 'profile', tour, player: v(html, 'fullname'), country: v(html, 'country'),
            officialRank: num(v(html, 'currentrank')), careerHighRank: num(v(html, 'peakrank')), careerHighFirstReached: ymd(v(html, 'peakfirst')),
            doublesRank: num(v(html, 'current_dubs')), careerHighDoublesRank: num(v(html, 'peak_dubs')),
            dateOfBirth: dob, age: dob ? Math.floor((Date.now() - Date.parse(dob)) / 31557600000 * 10) / 10 : null,
            heightCm: num(v(html, 'ht')), plays: { R: 'right-handed', L: 'left-handed' }[v(html, 'hand')] ?? null,
            backhand: { 1: 'one-handed', 2: 'two-handed' }[v(html, 'backhand')] ?? null, twitter: v(html, 'twitter'),
            elo: e?.elo ?? num(v(html, 'elo_rating')), eloRank: e?.eloRank ?? num(v(html, 'elo_rank')),
            hardElo: e?.hardElo ?? null, clayElo: e?.clayElo ?? null, grassElo: e?.grassElo ?? null,
            hardEloRank: e?.hardEloRank ?? null, clayEloRank: e?.clayEloRank ?? null, grassEloRank: e?.grassEloRank ?? null,
            peakElo: e?.peakElo ?? null, peakEloMonth: e?.peakEloMonth ?? null, profileUrl: url,
        };
    }
    return null;
}

const m = String(mode).toLowerCase();
log.info(`Mode ${m} | tours ${tourList.join(', ')} | depth ${cap}`);
if (m === 'players') {
    const names = (Array.isArray(players) ? players : String(players).split(/[\n,]+/)).map((s) => String(s).trim()).filter(Boolean);
    if (!names.length) await note('players mode needs at least one player name, e.g. "Jannik Sinner".');
    for (const nm of names) {
        if (stop) break;
        const p = await profile(nm);
        if (!p) { await note(`no Tennis Abstract profile found for "${nm}". Use the full name as on the ATP/WTA site.`); continue; }
        await emit(p, 'profile');
        await sleep(300);
    }
} else {
    for (const t of tourList) {
        if (stop) break;
        if (m === 'elo') await eloRows(t); else await rankings(t);
    }
}
await Actor.setValue('SUMMARY', { mode: m, tours: tourList, depth: cap });
log.info('Done.');
await Actor.exit();
