// Hyperliquid Top Traders: leaderboard, open positions, fills and consensus
//
// Strategy
// --------
// Hyperliquid's public endpoints, no key, reachable from Apify (verified 2026-12-02):
//   GET  stats-data.hyperliquid.xyz/Mainnet/leaderboard   every account (~47k) with
//        account value and PnL / ROI / volume for day, week, month, allTime
//   POST api.hyperliquid.xyz/info {type:"clearinghouseState", user}  open perp positions
//   POST api.hyperliquid.xyz/info {type:"userFills", user}           latest fills
// Many top-PnL wallets have since withdrawn (account value 0), so a minimum
// account value filters the board down to traders who are still active.
// Consensus rows aggregate ALL positions per coin (not only the largest
// positionsPerTrader shown): how many top traders are long
// vs short and the notional on each side.
//
// Pay per event
// -------------
//   trader ($0.002)    one trader with rank, account value and PnL/ROI/volume
//   position ($0.001)  each open position or fill returned, and each consensus row
//   The first trader of every run is free. Notes are free.

import { Actor, log } from 'apify';

const BOARD = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard';
const INFO = 'https://api.hyperliquid.xyz/info';
const FREE_TIER_ROWS = 1;
const WINDOWS = ['day', 'week', 'month', 'allTime'];

await Actor.init();
const input = (await Actor.getInput()) ?? {};
const {
    timeWindow = 'month',
    rankBy = 'pnl',
    topN = 25,
    minAccountValueUsd = 10000,
    wallets = [],
    includePositions = true,
    positionsPerTrader = 10,
    includeFills = false,
    fillsPerTrader = 10,
    consensusRows = 20,
} = input;

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const r2 = (v) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const r4 = (v) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 10000) / 10000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const win = WINDOWS.find((w) => w.toLowerCase() === String(timeWindow).toLowerCase()) ?? 'month';
const by = ['pnl', 'roi', 'vlm', 'volume'].includes(String(rankBy).toLowerCase()) ? (String(rankBy).toLowerCase() === 'volume' ? 'vlm' : String(rankBy).toLowerCase()) : 'pnl';
const top = Math.max(1, Math.min(500, Number(topN) || 25));
const minAv = Math.max(0, Number(minAccountValueUsd) || 0);
const fillN = Math.max(1, Math.min(100, Number(fillsPerTrader) || 10));
const posN = Math.max(1, Math.min(200, Number(positionsPerTrader) || 10));

async function getJson(url, body) {
    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            const res = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) } : { signal: AbortSignal.timeout(120_000) });
            if (res.ok) return await res.json();
            if (res.status === 429) { await sleep(2500 * attempt); continue; }
            log.warning(`HTTP ${res.status} ${url} (attempt ${attempt})`);
        } catch (err) { log.warning(`${err.message} (attempt ${attempt})`); }
        await sleep(1500 * attempt);
    }
    return null;
}
let billable = 0; let stop = false;
async function charge(eventName, count = 1) {
    if (!count || stop) return;
    try { const r = await Actor.charge({ eventName, count }); if (r?.eventChargeLimitReached) { log.warning('Maximum cost per run reached; stopping.'); stop = true; } } catch (err) { log.warning(`charge failed: ${err?.message}`); }
}

// ---------- leaderboard ----------
const perf = (row) => Object.fromEntries((row.windowPerformances ?? []).map(([w, p]) => [w, { pnl: num(p.pnl), roi: num(p.roi), vlm: num(p.vlm) }]));
const given = (Array.isArray(wallets) ? wallets : String(wallets).split(/[\s,]+/)).map((w) => String(w).trim()).filter(Boolean);
for (const bad of given.filter((w) => !/^0x[0-9a-fA-F]{40}$/.test(w))) await Actor.pushData({ wallet: bad, note: 'not a wallet address (0x followed by 40 hex characters). Not charged.' });
const valid = given.filter((w) => /^0x[0-9a-fA-F]{40}$/.test(w)).map((w) => w.toLowerCase());

const board = await getJson(BOARD);
const rows = (board?.leaderboardRows ?? []).map((r) => ({ address: String(r.ethAddress).toLowerCase(), name: r.displayName ?? null, accountValue: num(r.accountValue), perf: perf(r) }));
if (!rows.length && !valid.length) { await Actor.pushData({ note: 'Hyperliquid leaderboard unavailable right now. Not charged.' }); await Actor.exit(); }
let traders;
if (valid.length) {
    const byAddr = new Map(rows.map((r) => [r.address, r]));
    traders = valid.map((a) => byAddr.get(a) ?? { address: a, name: null, accountValue: null, perf: {} });
} else {
    traders = rows.filter((r) => (r.accountValue ?? 0) >= minAv && r.perf[win]?.[by] !== null && r.perf[win]?.[by] !== undefined)
        .sort((a, b) => b.perf[win][by] - a.perf[win][by]).slice(0, top);
}
log.info(`${rows.length} accounts on the board | ${valid.length ? 'given wallets' : `top ${traders.length} by ${by} (${win}), account value >= $${minAv}`}`);

// ---------- each trader ----------
const cons = new Map(); // coin -> {long:Set, short:Set, longUsd, shortUsd}
let pushed = 0;
for (let i = 0; i < traders.length && !stop; i++) {
    const t = traders[i];
    const [state, fills] = await Promise.all([
        includePositions ? getJson(INFO, { type: 'clearinghouseState', user: t.address }) : null,
        includeFills ? getJson(INFO, { type: 'userFills', user: t.address }) : null,
    ]);
    const positions = (state?.assetPositions ?? []).map((x) => x.position).filter(Boolean).map((p) => {
        const size = num(p.szi);
        return {
            coin: p.coin, side: size > 0 ? 'long' : 'short', size: size === null ? null : Math.abs(size), notionalUsd: r2(num(p.positionValue)),
            entryPrice: num(p.entryPx), unrealizedPnlUsd: r2(num(p.unrealizedPnl)), returnOnEquity: r4(num(p.returnOnEquity)),
            leverage: num(p.leverage?.value), leverageType: p.leverage?.type ?? null, liquidationPrice: num(p.liquidationPx), marginUsedUsd: r2(num(p.marginUsed)),
            fundingSinceOpenUsd: r2(num(p.cumFunding?.sinceOpen)),
        };
    }).sort((a, b) => (b.notionalUsd ?? 0) - (a.notionalUsd ?? 0));
    for (const p of positions) {
        const c = cons.get(p.coin) ?? { long: new Set(), short: new Set(), longUsd: 0, shortUsd: 0 };
        c[p.side].add(t.address); c[`${p.side}Usd`] += p.notionalUsd ?? 0; cons.set(p.coin, c);
    }
    const fl = (Array.isArray(fills) ? fills : []).slice(0, fillN).map((f) => ({
        time: f.time ? new Date(f.time).toISOString() : null, coin: f.coin, direction: f.dir ?? null, side: f.side === 'B' ? 'buy' : 'sell',
        price: num(f.px), size: num(f.sz), usd: r2((num(f.px) ?? 0) * (num(f.sz) ?? 0)), closedPnlUsd: r2(num(f.closedPnl)), feeUsd: r4(num(f.fee)),
    }));
    const ms = state?.marginSummary;
    await Actor.pushData({
        dataType: 'trader', rank: valid.length ? null : i + 1, rankedBy: valid.length ? null : by === 'vlm' ? 'volume' : by, window: valid.length ? null : win,
        address: t.address, name: t.name, accountValueUsd: r2(t.accountValue ?? num(ms?.accountValue)),
        pnlDay: r2(t.perf.day?.pnl ?? null), pnlWeek: r2(t.perf.week?.pnl ?? null), pnlMonth: r2(t.perf.month?.pnl ?? null), pnlAllTime: r2(t.perf.allTime?.pnl ?? null),
        roiDay: r4(t.perf.day?.roi ?? null), roiWeek: r4(t.perf.week?.roi ?? null), roiMonth: r4(t.perf.month?.roi ?? null), roiAllTime: r4(t.perf.allTime?.roi ?? null),
        volumeMonth: r2(t.perf.month?.vlm ?? null), volumeAllTime: r2(t.perf.allTime?.vlm ?? null),
        openPositions: includePositions ? positions.length : undefined, positionsShown: includePositions ? Math.min(posN, positions.length) : undefined, totalNotionalUsd: includePositions ? r2(num(ms?.totalNtlPos)) : undefined,
        positions: includePositions ? positions.slice(0, posN) : undefined, fills: includeFills ? fl : undefined,
        profileUrl: `https://app.hyperliquid.xyz/explorer/address/${t.address}`, scrapedAt: new Date().toISOString(),
    });
    pushed += 1; billable += 1;
    if (billable > FREE_TIER_ROWS) { await charge('trader'); await charge('position', Math.min(posN, positions.length) + fl.length); }
    await sleep(120);
}

// ---------- consensus ----------
const nC = Math.max(0, Math.min(200, Number(consensusRows) || 0));
if (nC && includePositions && cons.size && !stop) {
    const list = [...cons.entries()].map(([coin, c]) => ({ coin, longTraders: c.long.size, shortTraders: c.short.size, longNotionalUsd: r2(c.longUsd), shortNotionalUsd: r2(c.shortUsd) }))
        .map((c) => ({ ...c, tradersHolding: c.longTraders + c.shortTraders, netNotionalUsd: r2(c.longNotionalUsd - c.shortNotionalUsd), lean: c.longTraders > c.shortTraders ? 'long' : c.longTraders < c.shortTraders ? 'short' : 'split' }))
        .sort((a, b) => b.tradersHolding - a.tradersHolding || Math.abs(b.netNotionalUsd) - Math.abs(a.netNotionalUsd)).slice(0, nC);
    for (const c of list) await Actor.pushData({ dataType: 'consensus', ...c, tradersRead: pushed, scrapedAt: new Date().toISOString() });
    await charge('position', list.length);
    log.info(`Consensus: ${list.length} coin(s).`);
}
await Actor.setValue('SUMMARY', { traders: pushed, window: win, rankedBy: by, minAccountValueUsd: minAv });
log.info(`Done. ${pushed} trader(s); first ${FREE_TIER_ROWS} free, notes free.`);
await Actor.exit();
