// Fight odds: UFC, every other MMA promotion, and boxing.
//
// BestFightOdds (MMA) and its sister site ProBoxingOdds (boxing) list every
// upcoming fight with the moneyline at DraftKings, FanDuel, BetMGM, Caesars,
// BetRivers, Unibet and BetWay. Plain HTML, no key, reachable from Apify
// datacenter IPs (verified 2026-12-02, same parser as ufc-mma-fight-odds).
//
// Each event is two tables: names (left) and odds (right). The odds <thead>
// names the books (data-b = book id) and every odds cell carries
// data-li="[book, side, matchup]", so cells are read by id, never by column
// position (boxing rows carry an extra time cell). Rows with class "pr" are
// prop bets. Kalshi and Polymarket columns are skipped: this actor compares
// sportsbooks, and a zero-margin exchange price would fake best prices.
//
// "Future Events" (fights without a date) are skipped: their lines are often
// stale at one book, which shows up as a fake arbitrage.

const SITES = { mma: 'https://www.bestfightodds.com', boxing: 'https://www.proboxingodds.com' };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SKIP_BOOKS = new Set(['kalshi', 'polymarket']);
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const text = (h) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();

function eventDate(s) {
    const m = String(s ?? '').toLowerCase().match(/([a-z]+)\s+(\d{1,2})/);
    if (!m || !MONTHS.includes(m[1])) return null;
    const now = new Date();
    const mo = MONTHS.indexOf(m[1]);
    let y = now.getUTCFullYear();
    if (mo < now.getUTCMonth() - 1) y += 1; // a December page listing January
    return `${y}-${String(mo + 1).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
}

async function getText(url, log) {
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

/**
 * Returns fights as plain objects:
 * { kind, event, eventDate, startTimeUtc, eventUrl, matchupId,
 *   fighters: [{ name, url, prices: { bookKey: americanOdds } }, ...] }
 * `onlyUfc` keeps events whose name starts with "UFC".
 */
export async function fetchFights(kind, { onlyUfc = false, log }) {
    const base = SITES[kind];
    const html = await getText(`${base}/`, log);
    if (!html) return [];
    const out = [];
    for (const blk of html.split('<div class="table-outer-wrapper"').slice(1)) {
        const header = (blk.match(/<div class="table-header">([\s\S]*?)<div class="share-area"/) || [])[1] ?? '';
        const h1 = text((header.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1]);
        let name; let dateTxt;
        if (kind === 'boxing') { dateTxt = h1.replace(/\s*Boxing Odds$/i, ''); name = `Boxing ${dateTxt}`; }
        else { name = h1.replace(/\s*Odds$/, ''); dateTxt = text((header.match(/class="table-header-date">([\s\S]*?)<\/span>/) || [])[1]); }
        if (/future events/i.test(name)) continue;
        if (onlyUfc && !/^ufc\b/i.test(name)) continue;
        if (/^ufc bjj/i.test(name)) continue; // grappling, not a fight card
        const date = eventDate(dateTxt);
        if (!date) continue;
        const eventPath = (header.match(/href="(\/events\/[^"]+)"/) || [])[1] ?? null;
        const odds = (blk.match(/<table[\s\S]*?<\/table>/g) ?? [])[1];
        if (!odds) continue;
        const bookName = new Map([...((odds.match(/<thead>[\s\S]*?<\/thead>/) || [''])[0].matchAll(/<th[^>]*data-b="(\d+)"[^>]*>([\s\S]*?)<\/th>/g))]
            .map((m) => [m[1], text(m[2]).replace(/\s*\$\d+\s*Bonus.*$/i, '').trim()]));
        const fights = new Map();
        for (const r of odds.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
            if (/^<tr[^>]*class="pr"/.test(r)) continue;
            const fighter = text((r.match(/<th scope="row"[^>]*>([\s\S]*?)<\/th>/) || [])[1]);
            if (!fighter) continue;
            const link = (r.match(/href="(\/fighters\/[^"]+)"/) || [])[1] ?? null;
            const time = (r.match(/data-time="([^"]+)"/) || [])[1] ?? null;
            let mu = null; let sideNo = null; const prices = {};
            for (const m of r.matchAll(/<td[^>]*data-li="\[(\d+),(\d),(\d+)\]"[^>]*>([\s\S]*?)<\/td>/g)) {
                mu = m[3]; sideNo = m[2];
                const book = String(bookName.get(m[1]) ?? `book${m[1]}`).toLowerCase().replace(/[^a-z0-9]+/g, '');
                const p = text(m[4]).match(/([+-]\d{3,5})/);
                if (!p || SKIP_BOOKS.has(book)) continue;
                prices[book] = Number(p[1]);
            }
            mu = mu ?? (r.match(/data-admin-matchup="(\d+)"/) || [])[1] ?? (r.match(/data-mu="(\d+)"/) || [])[1] ?? null;
            if (!mu) continue;
            const f = fights.get(mu) ?? {};
            const slot = sideNo ?? (f[1] ? '2' : '1');
            if (!f[slot]) f[slot] = { name: fighter, url: link ? `${base}${link}` : null, prices, time };
            fights.set(mu, f);
        }
        for (const [mu, f] of fights) {
            if (!f[1] || !f[2]) continue;
            if (!Object.keys(f[1].prices).length && !Object.keys(f[2].prices).length) continue;
            const t = f[1].time && /^\d{1,2}:\d{2}$/.test(f[1].time) ? `${date}T${f[1].time.padStart(5, '0')}:00.000Z` : null;
            out.push({
                kind, event: name, eventDate: date, startTimeUtc: t,
                eventUrl: eventPath ? `${base}${eventPath}` : null, matchupId: mu,
                fighters: [f[1], f[2]],
            });
        }
    }
    return out;
}
