// Contact extraction for includeContacts. Works on the lowercased homepage HTML
// the detector already fetched, plus up to CONTACT_PAGES same-host contact or
// about pages. Regex only (no HTML parser) so the actor keeps its two
// dependencies. Precision-first, same rules as website-contact-scraper:
// emails from mailto: and on-page text with junk filtered, phones only from
// tel: links (on-page digit runs are too noisy without a DOM), social profile
// links with share/login plumbing dropped.

const CONTACT_PAGES = 2;

const EMAIL_RE = /[a-z0-9._%+\-]+@[a-z0-9._\-]+\.[a-z]{2,}/g;
const EMAIL_SHAPE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const PACKAGE_VERSION = /@\d+\.\d+/;
const JUNK_EMAIL = /\.(png|jpe?g|gif|svg|webp|css|js)$|(^|@|\.)(example|sentry|wixpress|yourdomain)\.|@(domain|email|company)\.|^(no-?reply|donotreply)@|@\dx\.|\.ingest\./i;
const HEX_LOCAL = /^[0-9a-f]{16,}@/i;
const HREF_RE = /href\s*=\s*["']([^"'#][^"']*)["']/g;
const CONTACT_LINK_RE = /contact|about|impressum|kontakt|support|team/;
const CONTACT_PATH_PRIORITY = ['contact', 'kontakt', 'impressum', 'about', 'support', 'team'];

const SOCIAL_HOSTS = {
    linkedin: /(?:^|\.)linkedin\.com$/,
    facebook: /(?:^|\.)facebook\.com$/,
    instagram: /(?:^|\.)instagram\.com$/,
    twitter: /(?:^|\.)(?:twitter|x)\.com$/,
    youtube: /(?:^|\.)youtube\.com$/,
    tiktok: /(?:^|\.)tiktok\.com$/,
    github: /(?:^|\.)github\.com$/,
};
const SOCIAL_JUNK = /sharer|share\.php|\/share|\/intent|\/login|\/signup|\/oauth|\/plugins|\/embed|\/hashtag|\/search|\/help|\/legal|\/policies|\/privacy|^\/?$/;

function decode(s) {
    try { return decodeURIComponent(s); } catch { return s; }
}

function addEmail(set, raw) {
    const e = decode(String(raw)).toLowerCase().trim().replace(/^mailto:/, '').split('?')[0];
    if (EMAIL_SHAPE.test(e) && !PACKAGE_VERSION.test(e) && !JUNK_EMAIL.test(e) && !HEX_LOCAL.test(e)) set.add(e);
}

function hrefs(html) {
    return [...html.matchAll(HREF_RE)].map((m) => m[1].replace(/&amp;/g, '&').trim());
}

function extract(html, baseUrl, found) {
    for (const href of hrefs(html)) {
        if (href.startsWith('mailto:')) { addEmail(found.emails, href); continue; }
        if (href.startsWith('tel:')) {
            const p = decode(href.slice(4)).replace(/[^0-9+]/g, '');
            const n = p.replace('+', '').length;
            if (n >= 7 && n <= 15) found.phones.add(p);
            continue;
        }
        let u;
        try { u = new URL(href, baseUrl); } catch { continue; }
        for (const [network, hostRe] of Object.entries(SOCIAL_HOSTS)) {
            if (!found.socials[network] && hostRe.test(u.hostname) && u.pathname.length > 1 && !SOCIAL_JUNK.test(u.pathname)) {
                found.socials[network] = `${u.origin}${u.pathname}`.replace(/\/$/, '');
            }
        }
    }
    for (const m of html.matchAll(EMAIL_RE)) addEmail(found.emails, m[0]);
}

function contactLinks(html, baseUrl) {
    const base = new URL(baseUrl);
    const out = new Map();
    for (const href of hrefs(html)) {
        if (!CONTACT_LINK_RE.test(href)) continue;
        let u;
        try { u = new URL(href, baseUrl); } catch { continue; }
        if (u.hostname !== base.hostname || !/^https?:$/.test(u.protocol)) continue;
        const clean = `${u.origin}${u.pathname}`;
        if (clean === `${base.origin}${base.pathname}`) continue;
        const rank = CONTACT_PATH_PRIORITY.findIndex((k) => u.pathname.includes(k));
        out.set(clean, rank === -1 ? 99 : rank);
    }
    return [...out.entries()].sort((a, b) => a[1] - b[1]).map(([u]) => u);
}

function pickBestEmail(emails, domain) {
    const score = (e) => (domain && e.endsWith(`@${domain}`) ? -10 : 0)
        + (/^(contact|info|hello|sales|support|hi|office|mail|team)@/.test(e) ? -5 : 0);
    return [...emails].sort((a, b) => score(a) - score(b))[0] || null;
}

// fetchPage(url) -> { html } with lowercased html, same as the detector's fetch.
export async function findContacts(homeHtml, homeUrl, domain, fetchPage) {
    const found = { emails: new Set(), phones: new Set(), socials: {} };
    const pagesScanned = [homeUrl];
    extract(homeHtml, homeUrl, found);
    for (const pageUrl of contactLinks(homeHtml, homeUrl).slice(0, CONTACT_PAGES)) {
        const page = await fetchPage(pageUrl);
        if (!page.html) continue;
        pagesScanned.push(page.finalUrl || pageUrl);
        extract(page.html, page.finalUrl || pageUrl, found);
    }
    return {
        emails: [...found.emails].slice(0, 20),
        bestEmail: pickBestEmail(found.emails, domain),
        phones: [...found.phones].slice(0, 10),
        socials: Object.keys(found.socials).length ? found.socials : null,
        contactPagesScanned: pagesScanned,
    };
}
