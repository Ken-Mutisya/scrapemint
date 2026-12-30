// Twitch official Helix API client (app access token, client-credentials flow).
// Used when TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET are set on the actor.
// Helix pages through whole categories (100 streams per page), where the
// anonymous web GraphQL endpoint stops after the first page with an
// integrity check.
import { log } from 'apify';

const HELIX = 'https://api.twitch.tv/helix';
const TIMEOUT_MS = 25000;

export function helixConfigured() {
    return Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);
}

let token = null;
async function getToken() {
    if (token) return token;
    const body = new URLSearchParams({
        client_id: process.env.TWITCH_CLIENT_ID,
        client_secret: process.env.TWITCH_CLIENT_SECRET,
        grant_type: 'client_credentials',
    });
    const res = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', body });
    if (!res.ok) throw new Error(`Twitch token HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    token = (await res.json()).access_token;
    return token;
}

// GET a Helix path with query params (arrays repeat the key). Retries on 429
// using the rate-limit reset header, and once on 401 with a fresh token.
export async function helix(path, params = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v == null) continue;
        for (const x of (Array.isArray(v) ? v : [v])) qs.append(k, String(x));
    }
    for (let attempt = 0; attempt < 4; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
        try {
            const res = await fetch(`${HELIX}${path}?${qs}`, {
                signal: ac.signal,
                headers: { 'Client-Id': process.env.TWITCH_CLIENT_ID, Authorization: `Bearer ${await getToken()}` },
            });
            if (res.status === 401 && attempt === 0) { token = null; continue; }
            if (res.status === 429) {
                const reset = Number(res.headers.get('ratelimit-reset')) * 1000;
                const wait = Math.min(60000, Math.max(1000, reset ? reset - Date.now() : 5000));
                log.info(`Helix rate limit, waiting ${Math.round(wait / 1000)}s.`);
                await new Promise((r) => setTimeout(r, wait));
                continue;
            }
            if (!res.ok) { log.warning(`Helix ${path} HTTP ${res.status}`); return null; }
            return await res.json();
        } catch (err) {
            log.warning(`Helix ${path} failed: ${err?.message}`);
        } finally {
            clearTimeout(timer);
        }
    }
    return null;
}

export async function gameId(name) {
    const d = await helix('/games', { name });
    return d?.data?.[0]?.id || null;
}

// Pages of live streams in a category: yields arrays of stream objects.
export async function* streamPages(id, maxPages) {
    let after = null;
    for (let p = 0; p < maxPages; p++) {
        const d = await helix('/streams', { game_id: id, first: 100, after });
        const rows = d?.data || [];
        if (!rows.length) return;
        yield rows;
        after = d?.pagination?.cursor;
        if (!after) return;
    }
}

// Pages of channel search results (live and offline).
export async function* searchPages(query, maxPages) {
    let after = null;
    for (let p = 0; p < maxPages; p++) {
        const d = await helix('/search/channels', { query, first: 100, after });
        const rows = d?.data || [];
        if (!rows.length) return;
        yield rows;
        after = d?.pagination?.cursor;
        if (!after) return;
    }
}

// Users by id or login, 100 per request. Returns Map keyed by lowercase login.
export async function usersBy(key, values) {
    const out = new Map();
    for (let i = 0; i < values.length; i += 100) {
        const d = await helix('/users', { [key]: values.slice(i, i + 100) });
        for (const u of d?.data || []) out.set(String(u.login).toLowerCase(), u);
    }
    return out;
}

// Total follower count for a broadcaster (an app token returns the total).
export async function followerTotal(broadcasterId) {
    const d = await helix('/channels/followers', { broadcaster_id: broadcasterId, first: 1 });
    return typeof d?.total === 'number' ? d.total : null;
}

// Run fn over items with limited concurrency, preserving order.
export async function mapLimit(items, limit, fn) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
    }));
    return out;
}
