// PredictIt and Manifold markets in the same row shape as Polymarket rows.
//
// Both are public JSON APIs with no key (verified 2026-12-16):
//   PredictIt: https://www.predictit.org/api/marketdata/all/
//     -> every open market (~160) with its contracts. One row per contract,
//        since each contract is its own yes/no question with its own price.
//        No volume in this feed, so volume fields are null (unknown), not 0.
//   Manifold:  https://api.manifold.markets/v0/search-markets?term=..&filter=..
//     -> play-money (MANA) markets; binary ones carry a single probability.
// Rows carry `exchange` so mixed results stay easy to split.

const PREDICTIT_ALL = 'https://www.predictit.org/api/marketdata/all/';
const MANIFOLD_SEARCH = 'https://api.manifold.markets/v0/search-markets';
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r4 = (v) => (v === null ? null : Math.round(v * 10000) / 10000);
const iso = (v) => { if (!v || v === 'NA') return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

const matches = (text, queries) => !queries.length
    || queries.some((q) => String(q).toLowerCase().split(/\s+/).filter(Boolean)
        .every((w) => text.toLowerCase().includes(w)));

/** PredictIt: one row per contract of every open market matching any query. */
export async function fetchPredictIt(getJson, { queries = [], limit = 100 } = {}) {
    const d = await getJson(PREDICTIT_ALL);
    const rows = [];
    for (const m of d?.markets || []) {
        const contracts = Array.isArray(m.contracts) ? m.contracts : [];
        for (const c of contracts) {
            const single = contracts.length === 1;
            const question = single ? m.name : `${m.name} - ${c.name}`;
            if (!matches(`${m.name} ${m.shortName || ''} ${c.name || ''}`, queries)) continue;
            const yes = num(c.lastTradePrice);
            rows.push({
                exchange: 'predictit',
                marketId: `predictit-${m.id}-${c.id}`,
                conditionId: null,
                slug: null,
                question,
                eventTitle: m.name,
                outcome: single ? null : c.name,
                category: null,
                startDate: null,
                endDate: iso(c.dateEnd),
                active: String(c.status || m.status).toLowerCase() === 'open',
                closed: String(c.status || m.status).toLowerCase() !== 'open',
                resolved: null,
                outcomes: ['Yes', 'No'],
                outcomePrices: [yes, yes === null ? null : r4(1 - yes)],
                bestBuyYes: num(c.bestBuyYesCost),
                bestSellYes: num(c.bestSellYesCost),
                bestBuyNo: num(c.bestBuyNoCost),
                bestSellNo: num(c.bestSellNoCost),
                lastClosePrice: num(c.lastClosePrice),
                volume24h: null,
                totalVolume: null,
                liquidity: null,
                currency: 'USD',
                url: m.url || null,
                imageUrl: c.image || m.image || null,
                scrapedAt: new Date().toISOString(),
            });
            if (rows.length >= limit) return rows;
        }
    }
    return rows;
}

/** Manifold: search (or top by 24h volume with no query), binary markets only. */
export async function fetchManifold(getJson, { queries = [], limit = 100, status = 'active' } = {}) {
    const filter = { active: 'open', closed: 'closed', resolved: 'resolved' }[status] || 'all';
    const terms = queries.length ? queries : [''];
    const per = Math.max(1, Math.min(1000, Math.ceil(limit / terms.length)));
    const seen = new Set();
    const rows = [];
    for (const term of terms) {
        const qs = new URLSearchParams({ term, filter, contractType: 'BINARY', sort: term ? 'score' : '24-hour-vol', limit: String(per) });
        const list = await getJson(`${MANIFOLD_SEARCH}?${qs}`);
        for (const m of Array.isArray(list) ? list : []) {
            if (seen.has(m.id) || m.outcomeType !== 'BINARY') continue;
            seen.add(m.id);
            const p = num(m.probability);
            rows.push({
                exchange: 'manifold',
                marketId: `manifold-${m.id}`,
                conditionId: null,
                slug: m.slug || null,
                question: m.question || null,
                eventTitle: m.question || null,
                outcome: null,
                category: null,
                startDate: iso(m.createdTime),
                endDate: iso(m.closeTime),
                active: !m.isResolved && (!m.closeTime || m.closeTime > Date.now()),
                closed: !!m.isResolved || (!!m.closeTime && m.closeTime <= Date.now()),
                resolved: !!m.isResolved,
                resolution: m.resolution || null,
                outcomes: ['Yes', 'No'],
                outcomePrices: [p === null ? null : r4(p), p === null ? null : r4(1 - p)],
                volume24h: num(m.volume24Hours) ?? 0,
                totalVolume: num(m.volume) ?? 0,
                liquidity: num(m.totalLiquidity) ?? 0,
                uniqueBettors: num(m.uniqueBettorCount),
                currency: 'MANA (play money)',
                url: m.url || null,
                imageUrl: null,
                scrapedAt: new Date().toISOString(),
            });
            if (rows.length >= limit) return rows;
        }
    }
    return rows;
}
