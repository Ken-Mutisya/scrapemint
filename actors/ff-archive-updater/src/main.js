// Private maintenance actor: folds ForexFactory's public this-week feed into
// the ff-calendar-archive key-value store (record "weeks", keyed by the week's
// Sunday). forexfactory-economic-calendar reads that record to serve past
// weeks, because ForexFactory blocks its calendar page from cloud IPs and only
// publishes a this-week feed. Runs daily on the ff-archive-daily schedule.
import { Actor, log } from 'apify';

await Actor.init();
const res = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ScrapemintCalendar/1.0)', Accept: 'application/json' },
});
if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
const rows = await res.json();
if (!Array.isArray(rows) || !rows.length) throw new Error('feed empty');
const dates = rows.map((e) => String(e.date || '').slice(0, 10)).filter(Boolean).sort();
const mid = new Date(`${dates[Math.floor(dates.length / 2)]}T00:00:00Z`);
mid.setUTCDate(mid.getUTCDate() - mid.getUTCDay());
const ws = mid.toISOString().slice(0, 10);
const store = await Actor.openKeyValueStore('ff-calendar-archive');
const cur = (await store.getValue('weeks')) || { weeks: {} };
cur.weeks = cur.weeks || {};
cur.weeks[ws] = rows;
cur.updatedAt = new Date().toISOString();
await store.setValue('weeks', cur);
log.info(`Archive updated: week of ${ws}, ${rows.length} events, ${Object.keys(cur.weeks).length} weeks stored.`);
await Actor.exit();
