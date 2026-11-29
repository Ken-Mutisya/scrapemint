// Polymarket Top Traders: leaderboard, open positions, trades and consensus
//
// Strategy
// --------
// Polymarket's public Data API v2, no key, reachable from Apify (verified
// 2026-11-29; v1 and lb-api are retired and answer 410):
//   data-api.polymarket.com/v2/leaderboard?timePeriod=day|week|month|all&orderBy=PNL|VOLUME&category=..&limit=100&cursor=..
//   data-api.polymarket.com/v2/positions?user=WALLET&limit=..   (sorted by current value)
//   data-api.polymarket.com/v2/trades?user=WALLET&limit=..
//   data-api.polymarket.com/v2/value?user=WALLET
// The leaderboard pages by cursor only (offset is rejected).
// Consensus rows aggregate the open positions of every trader read: markets
// (and the side) held by the most top traders, with combined value.
//
// Pay per event
// -------------
//   trader ($0.002)     one trader with rank, profit, volume and portfolio value
//   position ($0.001)   each open position or trade attached to a trader,
//                       and each consensus row
//   The first trader of every run is free. Notes are free.

import { Actor, log } from 'apify';

const API = 'https://data-api.polymarket.com/v2';
const FREE_TIER_ROWS = 1;
const PERIODS = ['day', 'week', 'month', 'all'];
const CATEGORIES = ['politics', 'sports', 'crypto', 'culture', 'economics', 'tech', 'finance', 'weather', 'mentions'];

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const {
    timePeriod = 'month',
    rankBy = 'profit',
    category = 'all',
    topN = 25,
    wallets = [],
    includePositions = true,
    positionsPerTrader = 10,
    minPositionValueUsd = 100,
    includeTrades = false,
    tradesPerTrader = 10,
    consensusRows = 20,
} = input;

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const r2 = (v) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const period = PERIODS.includes(String(timePeriod).toLowerCase()) ? String(timePeriod).toLowerCase() : 'month';
const order = /vol/i.test(String(rankBy)) ? 'VOLUME' : 'PNL';
const cat = CATEGORIES.includes(String(category).toLowerCase()) ? String(category).toLowerCase() : null;
const top = Math.max(1, Math.min(500, Number(topN) || 25));
const posN = Math.max(1, Math.min(100, Number(positionsPerTrader) || 10));
const tradeN = Math.max(1, Math.min(100, Number(tradesPerTrader) || 10));
const minPos = Math.max(0, Number(minPositionValueUsd) || 0);
const timeoutAt = process.env.ACTOR_TIMEOUT_AT ? Date.parse(process.env.ACTOR_TIMEOUT_AT) : null;
const outOfTime = () => timeoutAt && Date.now() > timeoutAt - 30_000;

async function get(path) {
    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            const res = await fetch(`${API}${path}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
            if (res.ok) return await res.json();
            if (res.status === 400 || res.status === 404) { log.warning(`HTTP ${res.status} ${path.slice(0, 100)}: ${(await res.text()).slice(0, 160)}`); return null; }
            if (res.status === 429) { await sleep(3000 * attempt); continue; }
            log.warning(`HTTP ${res.status} ${path.slice(0, 100)} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await sleep(1500 * attempt);
    }
    return null;
}

let billable = 0;
let stop = false;
async function charge(eventName, count = 1) {
    if (!count || stop) return;
    try {
        const r = await Actor.charge({ eventName, count });
        if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; }
    } catch (err) { log.warning(`charge failed: ${err?.message}`); }
}

// ---------- who to read ----------
let traders = [];
const given = (Array.isArray(wallets) ? wallets : String(wallets).split(/[\s,]+/)).map((w) => String(w).trim().toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w));
const rawWallets = (Array.isArray(wallets) ? wallets : String(wallets).split(/[\s,]+/)).map((w) => String(w).trim()).filter(Boolean);
for (const bad of rawWallets.filter((w) => !/^0x[0-9a-fA-F]{40}$/.test(w))) {
    await Actor.pushData({ wallet: bad, note: 'not a Polymarket wallet address (expected 0x followed by 40 hex characters). Not charged.' });
}
if (given.length) {
    traders = given.map((w) => ({ rank: null, user_id: w }));
} else {
    let cursor = null;
    while (traders.length < top) {
        const q = new URLSearchParams({ timePeriod: period, orderBy: order, limit: String(Math.min(100, top - traders.length)) });
        if (cat) q.set('category', cat);
        if (cursor) q.set('cursor', cursor);
        const d = await get(`/leaderboard?${q}`);
        traders.push(...(d?.data ?? []));
        cursor = d?.pagination?.has_more ? d.pagination.next_cursor : null;
        if (!cursor || !(d?.data ?? []).length) break;
    }
}
if (!traders.length) {
    await Actor.pushData({ note: `No traders returned (${period}, ${order}${cat ? `, ${cat}` : ''}). Not charged.` });
    await Actor.exit();
}
log.info(`${traders.length} trader(s) | ${given.length ? 'given wallets' : `top by ${order.toLowerCase()}, ${period}${cat ? `, ${cat}` : ''}`}`);

// ---------- each trader ----------
const consensus = new Map();
const marketUrl = (p) => (p.event_slug ? `https://polymarket.com/event/${p.event_slug}` : null);
let pushed = 0;
for (const t of traders) {
    if (stop || outOfTime()) break;
    const w = t.user_id;
    const [val, pos, trd] = await Promise.all([
        get(`/value?user=${w}`),
        includePositions ? get(`/positions?user=${w}&limit=${Math.min(100, posN * 2)}`) : null,
        includeTrades ? get(`/trades?user=${w}&limit=${tradeN}`) : null,
    ]);
    const open = (pos?.data ?? []).filter((p) => (p.status ?? 'OPEN') === 'OPEN' && (num(p.current_value) ?? 0) >= minPos);
    const positions = open.slice(0, posN).map((p) => ({
        market: p.title ?? null, event: p.event_title ?? null, outcome: p.outcome ?? null,
        shares: r2(num(p.current_size)), avgPrice: num(p.avg_price), currentPrice: num(p.current_price),
        costUsd: r2(num(p.total_cost_usdc)), currentValueUsd: r2(num(p.current_value)),
        unrealizedPnlUsd: r2(num(p.unrealized_pnl)), totalPnlUsd: r2(num(p.total_pnl)), pnlPct: r2(num(p.percent_pnl)),
        endDate: p.end_date ?? null, firstEntryAt: p.first_entry_at ?? null, url: marketUrl(p),
    }));
    for (const p of open) {
        const k = `${p.condition_id}|${p.outcome_index}`;
        const c = consensus.get(k) ?? { condition: p.condition_id, outcomeIndex: p.outcome_index, market: p.title, event: p.event_title, outcome: p.outcome, url: marketUrl(p), endDate: p.end_date, traders: new Set(), valueUsd: 0, price: num(p.current_price) };
        c.traders.add(w); c.valueUsd += num(p.current_value) ?? 0; c.price = num(p.current_price) ?? c.price;
        consensus.set(k, c);
    }
    const trades = (trd?.data ?? []).slice(0, tradeN).map((x) => ({
        time: x.timestamp ? new Date(x.timestamp * 1000).toISOString() : null, side: x.side ?? null, market: x.title ?? null,
        outcome: x.outcome ?? null, shares: r2(num(x.size)), price: num(x.price), usd: r2((num(x.size) ?? 0) * (num(x.price) ?? 0)),
        url: x.event_slug ? `https://polymarket.com/event/${x.event_slug}` : null,
    }));
    const name = t.user_name && !/^0x[0-9a-f]{40}-\d+$/i.test(t.user_name) ? t.user_name : (trd?.data?.[0]?.pseudonym ?? null);
    await Actor.pushData({
        dataType: 'trader', rank: t.rank ?? null, wallet: w, name, xUsername: t.x_username || null, verified: Boolean(t.verified),
        period: given.length ? null : period, rankedBy: given.length ? null : (order === 'PNL' ? 'profit' : 'volume'), category: cat ?? 'all',
        profitUsd: r2(num(t.pnl)), volumeUsd: r2(num(t.volume)), portfolioValueUsd: r2(num(val?.data?.value)),
        openPositionsShown: positions.length, positions: includePositions ? positions : undefined, trades: includeTrades ? trades : undefined,
        profileUrl: `https://polymarket.com/profile/${w}`, scrapedAt: new Date().toISOString(),
    });
    pushed += 1; billable += 1;
    if (billable > FREE_TIER_ROWS) { await charge('trader'); await charge('position', positions.length + trades.length); }
    await sleep(120);
}

// ---------- consensus ----------
const nCons = Math.max(0, Math.min(200, Number(consensusRows) || 0));
if (nCons && includePositions && consensus.size && !stop) {
    const rows = [...consensus.values()].filter((c) => c.traders.size >= 2)
        .sort((a, b) => b.traders.size - a.traders.size || b.valueUsd - a.valueUsd).slice(0, nCons);
    for (const c of rows) {
        // Traders on the other side(s) of the same market: a split market is not a consensus.
        const other = [...consensus.values()].filter((o) => o.condition === c.condition && o.outcomeIndex !== c.outcomeIndex);
        const oppTraders = new Set(other.flatMap((o) => [...o.traders]));
        await Actor.pushData({
            dataType: 'consensus', market: c.market, event: c.event, outcome: c.outcome, topTradersHolding: c.traders.size,
            topTradersOnOtherSide: oppTraders.size, otherSideValueUsd: r2(other.reduce((a, o) => a + o.valueUsd, 0)),
            tradersRead: pushed, combinedValueUsd: r2(c.valueUsd), currentPrice: c.price, endDate: c.endDate ?? null, url: c.url,
            scrapedAt: new Date().toISOString(),
        });
    }
    await charge('position', rows.length);
    log.info(`Consensus: ${rows.length} market side(s) held by 2+ of the ${pushed} traders.`);
}
await Actor.setValue('SUMMARY', { traders: pushed, period, rankedBy: order, category: cat ?? 'all' });
log.info(`Done. ${pushed} trader(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
