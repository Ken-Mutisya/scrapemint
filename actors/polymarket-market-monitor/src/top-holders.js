// Top holders of a market, flagged against Polymarket's own profit leaderboard.
//
// Polymarket's public Data API v2, no key (verified 2026-12-04):
//   data-api.polymarket.com/v2/holders?condition=<conditionId>&limit=N
//     -> one block per outcome token, holders sorted by shares (max ~50 a side)
//   data-api.polymarket.com/v2/leaderboard?timePeriod=month&orderBy=PNL&limit=100&cursor=..
//     -> the month's most profitable wallets, paged by cursor only
// Each holder is matched by wallet to the leaderboard, so a row can say
// "4 of the month's top 500 traders hold YES, 1 holds NO": the
// smart-money view of a market, read in one extra request per market.

const DATA = 'https://data-api.polymarket.com/v2';
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r2 = (v) => (v === null ? null : Math.round(v * 100) / 100);
// Wallets without a chosen name come back as "0xWALLET-1759935795465".
const cleanName = (h) => (h.name && !/^0x[0-9a-f]{40}-\d+$/i.test(h.name) ? h.name : (h.pseudonym || null));

/** Map wallet -> { rank, profitUsd, name } for the top `size` traders of `period`. */
export async function loadLeaderboard(getJson, { period = 'month', size = 500, log } = {}) {
    const board = new Map();
    let cursor = null;
    while (board.size < size) {
        const q = new URLSearchParams({ timePeriod: period, orderBy: 'PNL', limit: '100' });
        if (cursor) q.set('cursor', cursor);
        let d = null;
        try { d = await getJson(`${DATA}/leaderboard?${q}`); } catch (err) { log?.warning(`Leaderboard: ${err.message}`); }
        for (const t of d?.data ?? []) {
            board.set(String(t.user_id).toLowerCase(), { rank: t.rank, profitUsd: r2(num(t.pnl)), name: t.user_name && !/^0x[0-9a-f]{40}-\d+$/i.test(t.user_name) ? t.user_name : null });
        }
        cursor = d?.pagination?.has_more ? d.pagination.next_cursor : null;
        if (!cursor || !(d?.data ?? []).length) break;
    }
    log?.info(`Leaderboard: ${board.size} top trader(s) of the ${period} loaded for smart-money flags.`);
    return board;
}

/**
 * Returns { holders: { <outcome>: [ {wallet, name, shares, valueUsd, leaderboardRank, monthProfitUsd} ] },
 *           topTradersHolding: { <outcome>: n }, topTraderValueUsd: { <outcome>: usd },
 *           smartMoneySide, leaderboardSize } or null when the API gives nothing.
 */
export async function fetchTopHolders(getJson, { conditionId, outcomes = [], prices = [], limit = 10, board }) {
    const d = await getJson(`${DATA}/holders?condition=${encodeURIComponent(conditionId)}&limit=50`);
    const blocks = Array.isArray(d?.data) ? d.data : [];
    if (!blocks.length) return null;
    const holders = {}; const topTradersHolding = {}; const topTraderValueUsd = {};
    for (const b of blocks) {
        const list = Array.isArray(b.holders) ? b.holders : [];
        if (!list.length) continue;
        const idx = num(list[0].outcome_index) ?? 0;
        const name = outcomes[idx] ?? `outcome_${idx}`;
        const price = num(prices[idx]);
        const rows = list.map((h) => {
            const w = String(h.proxy_wallet || '').toLowerCase();
            const lb = board?.get(w);
            const shares = num(h.amount);
            return {
                wallet: w, name: cleanName(h), shares: r2(shares),
                valueUsd: shares !== null && price !== null ? r2(shares * price) : null,
                leaderboardRank: lb?.rank ?? null, monthProfitUsd: lb?.profitUsd ?? null,
                profileUrl: w ? `https://polymarket.com/profile/${w}` : null,
            };
        });
        // Counts use all ~50 holders read; the list shown is the top `limit`.
        const top = rows.filter((x) => x.leaderboardRank !== null);
        topTradersHolding[name] = top.length;
        topTraderValueUsd[name] = r2(top.reduce((a, x) => a + (x.valueUsd ?? 0), 0));
        holders[name] = rows.slice(0, limit);
    }
    if (!Object.keys(holders).length) return null;
    // A side only "has the smart money" when top traders hold $1,000+ on it
    // and at least twice every other side's dollars; otherwise it is split.
    const sides = Object.entries(topTraderValueUsd).sort((a, b) => b[1] - a[1]);
    const smartMoneySide = sides.length && sides[0][1] >= 1000 && (sides.length < 2 || sides[0][1] >= 2 * sides[1][1]) ? sides[0][0] : null;
    return { holders, topTradersHolding, topTraderValueUsd, smartMoneySide, leaderboardSize: board?.size ?? 0 };
}
