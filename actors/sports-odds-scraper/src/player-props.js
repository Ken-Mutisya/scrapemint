// Player props for includePlayerProps: opens the game's Bovada event (full
// market depth, not the three headline lines) and returns one compact entry per
// player per prop market. Parser rules are the ones proven in
// sportsbook-player-props:
//
//   shape A, one market per player:  "Total Strikeouts - Shane McClanahan (TB)"
//                                    -> over/under, or a threshold ladder (6+)
//   shape B, one market per stat:    "Anytime Touchdown Scorer" whose outcomes
//                                    are the players, "Name (TEAM)"
//
// Only open markets and open selections. Only games that Bovada also priced
// can carry props (the event link comes from the joined Bovada row).

const BOVADA_EVENT = 'https://www.bovada.lv/services/sports/event/coupon/events/A/description';
const PLAYER_IN_TEXT = /^(.*?)\s*\(([A-Z][A-Z0-9]{1,4})\)\s*$/;

const num = (v) => {
    const n = Number(v);
    return v === null || v === undefined || v === '' || !Number.isFinite(n) ? null : n;
};

// "EVEN" is a valid American price; read from decimal, always present.
function price(p) {
    if (!p) return { american: null, decimal: null, line: null };
    const decimal = num(p.decimal);
    const raw = String(p.american ?? '').trim();
    let american = /^even$/i.test(raw) ? 100 : (raw ? num(raw.replace('+', '')) : null);
    if (american === null && decimal > 1) american = decimal >= 2 ? Math.round((decimal - 1) * 100) : Math.round(-100 / (decimal - 1));
    return { american, decimal, line: num(p.handicap) };
}

const implied = (d) => (d > 1 ? Math.round((100 / d) * 100) / 100 : null);

function selection(o) {
    const p = price(o.price);
    // "6+ Strikeouts" and "To Score 10+ Points" are both ladder rungs.
    const t = /(?:^|\s)(\d+(?:\.\d+)?)\s*\+/.exec(String(o.description || '').trim());
    return {
        label: o.description || null,
        price: p.american,
        priceDecimal: p.decimal,
        line: p.line,
        threshold: t ? Number(t[1]) : null,
        impliedProbabilityPercent: implied(p.decimal),
    };
}

export function bovadaLinkFromSources(sources) {
    for (const s of sources || []) {
        const m = /^https:\/\/www\.bovada\.lv(\/.+)$/.exec(String(s));
        if (m) return m[1];
    }
    return null;
}

// getJson(url) -> parsed JSON or { error }. Returns { props, error }.
export async function fetchGameProps(link, getJson, { maxProps = 150 } = {}) {
    const data = await getJson(`${BOVADA_EVENT}${link}?lang=en`);
    if (!data || data.error) return { props: [], error: data?.error || 'no data' };
    const ev = (Array.isArray(data) ? data : []).flatMap((g) => g.events || [])[0];
    if (!ev) return { props: [], error: 'event not found' };

    const props = [];
    for (const dg of ev.displayGroups || []) {
        for (const m of dg.markets || []) {
            if (String(m.status || '').toUpperCase() !== 'O') continue;
            const open = (m.outcomes || []).filter((o) => String(o.status || '').toUpperCase() === 'O');
            if (!open.length) continue;
            const desc = String(m.description || '');

            // Shape A: "Stat - Player (TEAM)"
            const dash = desc.lastIndexOf(' - ');
            const a = dash > 0 ? PLAYER_IN_TEXT.exec(desc.slice(dash + 3).trim()) : null;
            if (a) {
                const sels = open.map(selection);
                const ladder = sels.some((s) => s.threshold !== null);
                // Alternate lines sit in the same market (Over 11.5, 12.5, ...).
                // The main line is the pair priced closest to even money.
                let over = null;
                let under = null;
                let best = Infinity;
                for (const o of sels.filter((s) => /^over/i.test(s.label || ''))) {
                    const u = sels.find((s) => /^under/i.test(s.label || '') && s.line === o.line);
                    if (!u || !o.priceDecimal || !u.priceDecimal) continue;
                    const gap = Math.abs(o.priceDecimal - u.priceDecimal);
                    if (gap < best) { best = gap; over = o; under = u; }
                }
                if (!over) {
                    over = sels.find((s) => /^over/i.test(s.label || '')) || null;
                    under = sels.find((s) => /^under/i.test(s.label || '')) || null;
                }
                props.push({
                    player: a[1].trim(),
                    team: a[2],
                    stat: desc.slice(0, dash).trim(),
                    group: dg.description || null,
                    type: ladder ? 'threshold_ladder' : (over || under ? 'over_under' : 'other'),
                    line: over?.line ?? under?.line ?? sels.find((s) => s.line !== null)?.line ?? null,
                    over: over ? over.price : null,
                    under: under ? under.price : null,
                    altLines: over || under ? new Set(sels.map((s) => s.line).filter((l) => l !== null)).size : null,
                    selections: sels,
                });
                continue;
            }

            // Shape B: one market, players as outcomes
            const players = open
                .map((o) => ({ o, m: PLAYER_IN_TEXT.exec(String(o.description || '').trim()) }))
                .filter((x) => x.m && x.m[1].trim() && !/^(no |over$|under$|yes$|none)/i.test(x.m[1].trim()));
            if (players.length >= 2) {
                for (const { o, m: pm } of players) {
                    const s = selection(o);
                    props.push({
                        player: pm[1].trim(),
                        team: pm[2],
                        stat: desc || null,
                        group: dg.description || null,
                        type: 'player_to_do',
                        line: s.line,
                        over: null,
                        under: null,
                        selections: [s],
                    });
                }
            }
        }
    }
    return { props: props.slice(0, maxProps), total: props.length };
}
