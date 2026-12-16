// Golf odds from Bovada's public coupon feed (no key, datacenter IPs OK,
// verified 2026-12-16): tournament winner (outright) markets for the PGA Tour,
// majors, DP World Tour, LIV, LPGA, Legends, TGL and the Ryder Cup, plus
// 2-ball and 3-ball round matchups.
//
// One Bovada event becomes one row:
//   - outright: the tournament, with every golfer's price to win
//   - matchup:  one 2-ball or 3-ball group for one round
// Bovada is the only book reachable for golf, so these rows are single book
// (no best price or arbitrage across books).
//
// Bovada keeps finished events in the feed with status "O" (a 2026-12-04
// tournament was still listed on 12-16), so anything that started more than
// STALE_DAYS ago is dropped even when in-play events are requested.

const FEED = 'https://www.bovada.lv/services/sports/event/coupon/events/A/description/golf?marketFilterId=def&lang=en';
const STALE_DAYS = 5;

// Input key -> test on the Bovada path ("Nedbank Golf Challenge > DP World Tour II > Golf").
export const GOLF_SPORTS = {
    golf: () => true,
    golf_pga: (p) => /pga tour|the masters|pga championship|us open|the open championship/i.test(p),
    pga: (p) => /pga tour|the masters|pga championship|us open|the open championship/i.test(p),
    golf_majors: (p) => /the masters|pga championship|us open|the open championship/i.test(p),
    golf_dpwt: (p) => /dp world tour/i.test(p),
    golf_liv: (p) => /\bliv\b/i.test(p),
    golf_lpga: (p) => /lpga/i.test(p),
};

/**
 * @returns {Promise<{events: Array, error?: string}>}
 * Each event: { id, kind: 'outright'|'matchup', tournament, tour, title,
 *   market, startTime (ISO), url, players: [{ name, decimal }] }
 */
export async function fetchGolf(getJson, { filter = () => true } = {}) {
    const data = await getJson(FEED);
    if (data?.error) return { events: [], error: data.error };
    const now = Date.now();
    const events = [];
    for (const group of Array.isArray(data) ? data : []) {
        const pathNames = (group.path || []).map((p) => p.description).filter(Boolean);
        const pathStr = pathNames.join(' > ');
        if (!filter(pathStr)) continue;
        // path[0] is the event group ("Australian Open - 2/3 Balls"), the next
        // entry is the tour; the last is always "Golf".
        const tour = pathNames.length > 2 ? pathNames[pathNames.length - 2] : null;
        for (const ev of group.events || []) {
            const start = Number(ev.startTime);
            if (!Number.isFinite(start) || start < now - STALE_DAYS * 86400_000) continue;
            for (const dg of ev.displayGroups || []) {
                for (const m of dg.markets || []) {
                    if (m.status && m.status !== 'O') continue;
                    const players = [];
                    for (const o of m.outcomes || []) {
                        if (o.status && o.status !== 'O') continue;
                        const decimal = Number(o.price?.decimal);
                        if (!Number.isFinite(decimal) || decimal <= 1) continue;
                        players.push({ name: String(o.description || '').trim(), decimal });
                    }
                    if (players.length < 2) continue;
                    const isMatchup = /ball/i.test(m.description || '') || /ball/i.test(ev.description || '');
                    const tournament = isMatchup
                        ? String(pathNames[0] || '').replace(/\s*-\s*2\/3 Balls$/i, '').trim()
                        : String(ev.description || pathNames[0] || '').trim();
                    events.push({
                        id: `${ev.id}|${m.id ?? m.description}`,
                        kind: isMatchup ? 'matchup' : 'outright',
                        tournament,
                        tour: tour && tour !== tournament ? tour : null,
                        title: String(ev.description || '').trim(),
                        market: String(m.description || '').trim(),
                        startTime: new Date(start).toISOString(),
                        url: ev.link ? `https://www.bovada.lv${ev.link}` : null,
                        players: isMatchup ? players : players.sort((a, b) => a.decimal - b.decimal),
                    });
                }
            }
        }
    }
    return { events };
}
