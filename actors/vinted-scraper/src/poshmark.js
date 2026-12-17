// Poshmark (US) listings: active or sold, from search terms or any Poshmark
// search / brand / category / closet URL.
//
// Poshmark's pages are server-rendered with window.__INITIAL_STATE__, which
// holds 48 listings per page (search and brand pages: $_search / $_brand
// .gridData.data, closets: $_closet.listingsPostData.data). Each listing has
// price, original price, brand, size, condition code, inventory status and
// its change time (the sale date for sold listings), likes, shares, the
// description and the seller's username. Pages are walked with max_id=N.
// The public sold filter is availability=sold_out on the same pages. No key,
// no proxy, no login.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HOST = 'poshmark.com';
const PER_PAGE = 48;
const MAX_PAGES = 105; // Poshmark stops a search at 5,000 results
const SORT = { relevance: null, newest: 'added_desc', price_asc: 'price_asc', price_desc: 'price_desc' };
const STATUS = { available: 'available', sold: 'sold_out', all: 'all' };
const CONDITION = { nwt: 'New with tags', ret: 'New (boutique)', uln: 'Used - like new', ug: 'Used - good', uf: 'Used - fair' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const isPoshmarkUrl = (u) => /(^|\.)poshmark\.com$/.test(u.hostname);

async function getHtml(url) {
    let last;
    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(45_000) });
            if (r.status === 404 || r.status === 410) return null;
            if (r.ok) return await r.text();
            last = new Error(`HTTP ${r.status}`);
        } catch (err) {
            last = err;
        }
        await sleep(2000 * 2 ** attempt);
    }
    throw last;
}

function state(html) {
    const i = html.indexOf('window.__INITIAL_STATE__');
    if (i < 0) return null;
    const s = html.slice(html.indexOf('=', i) + 1);
    // JSON.parse needs the exact end; find it by bracket depth, skipping strings.
    let depth = 0;
    for (let k = 0; k < s.length; k++) {
        const c = s[k];
        if (c === '"') { k++; while (k < s.length && s[k] !== '"') { if (s[k] === '\\') k++; k++; } continue; }
        if (c === '{' || c === '[') depth++;
        else if (c === '}' || c === ']') { depth--; if (depth === 0) return JSON.parse(s.slice(0, k + 1)); }
    }
    return null;
}

// The first array of listing objects anywhere in the state, with its parent.
function listings(o, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 6) return null;
    if (Array.isArray(o)) return null;
    for (const v of Object.values(o)) {
        if (Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object' && 'price_amount' in v[0] && 'inventory' in v[0]) return { data: v, parent: o };
        const r = listings(v, depth + 1);
        if (r) return r;
    }
    return null;
}

export function buildPoshmarkSearches({ urls = [], queries = [], sortBy = 'relevance', status = 'available', minPrice = null, maxPrice = null }) {
    const out = [];
    const avail = STATUS[status] || 'available';
    for (const url of urls) {
        url.searchParams.delete('max_id');
        if (!url.searchParams.has('availability') && status !== 'available') url.searchParams.set('availability', avail);
        out.push({ market: 'poshmark', url, label: url.toString() });
    }
    for (const q of queries) {
        const url = new URL(`https://${HOST}/search`);
        url.searchParams.set('query', q);
        url.searchParams.set('type', 'listings');
        if (SORT[sortBy]) url.searchParams.set('sort_by', SORT[sortBy]);
        url.searchParams.set('availability', avail);
        const lo = Number(minPrice) > 0 ? Number(minPrice) : null;
        const hi = Number(maxPrice) > 0 ? Number(maxPrice) : null;
        if (lo !== null || hi !== null) url.searchParams.append('price[]', `${lo ?? 0}-${hi ?? 100000}`);
        out.push({ market: 'poshmark', url, label: `"${q}" on poshmark.com${status === 'sold' ? ' (sold)' : ''}` });
    }
    return out;
}

// Yields arrays of raw listings, page by page.
export async function* poshmarkSearch(s, stats) {
    for (let page = 1; page <= MAX_PAGES; page++) {
        const url = new URL(s.url);
        if (page > 1) url.searchParams.set('max_id', String(page));
        const html = await getHtml(url.toString());
        if (!html) return;
        const st = state(html);
        const hit = st && listings(st);
        if (!hit) {
            if (st) return; // a real page with no listings
            throw new Error('Poshmark returned a page without listings (blocked or changed).');
        }
        if (page === 1) stats.total = hit.parent.more?.total ?? hit.parent.total_listing_count ?? null;
        yield hit.data;
        if (hit.data.length < PER_PAGE || hit.parent.more?.is_next_max_id_present === false) return;
        await sleep(700);
    }
}

const money = (m) => (m && m.val !== undefined && Number(m.val) > 0 ? Number(m.val) : null);

export function poshmarkRow(p, search) {
    const status = p.inventory?.status || null;
    const sold = status === 'sold_out';
    const pic = (x) => x?.url_large || x?.url || null;
    return {
        itemId: p.id,
        url: `https://${HOST}/listing/${p.id}`,
        title: p.title || null,
        brand: p.brand || p.brand_obj?.canonical_name || null,
        size: p.size_obj?.display_with_size_system || p.size || null,
        condition: CONDITION[p.condition] || (p.condition ? p.condition : 'Not specified'),
        price: money(p.price_amount) ?? (p.price || null),
        originalPrice: money(p.original_price_amount),
        firstListedPrice: money(p.first_user_price_amount),
        currency: p.price_amount?.currency_code || 'USD',
        listingStatus: sold ? 'sold' : status,
        soldAt: sold ? p.inventory?.status_changed_at || null : null,
        listedAt: p.first_published_at || p.created_at || null,
        updatedAt: p.updated_at || null,
        favourites: p.like_count ?? p.aggregates?.likes ?? null,
        shares: p.share_count ?? p.aggregates?.shares ?? null,
        comments: p.comment_count ?? null,
        acceptsOffers: p.has_offer ?? null,
        department: p.department?.display || null,
        category: p.category_v2?.display || p.category || null,
        subcategory: (p.category_features || []).map((c) => c.display).join(', ') || null,
        colors: (p.colors || []).map((c) => c.name).filter(Boolean),
        description: p.description || null,
        sellerId: p.creator_id || null,
        sellerUsername: p.creator_username || null,
        sellerUrl: p.creator_username ? `https://${HOST}/closet/${p.creator_username}` : null,
        imageUrl: pic(p.cover_shot) || p.picture_url || null,
        imageUrls: [p.cover_shot, ...(p.pictures || [])].map(pic).filter(Boolean),
        site: HOST,
        marketplace: 'poshmark',
        search,
        scrapedAt: new Date().toISOString(),
    };
}
