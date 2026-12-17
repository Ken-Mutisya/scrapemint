// Google "People also ask" questions and "People also search for" related
// searches, read from google.com/search through Apify's GOOGLE_SERP proxy.
//
// A results page carries the first four questions as
//   <div class="... related-question-pair" data-q="<question>" ...>
// (answers are fetched by Google's JS only when a question is opened, so the
// page has no answer text). Related searches are /search?q=... links after
// the "People also search for" heading. To go deeper, each question found is
// searched in turn, which surfaces the next questions Google would show.
// Structure verified 2026-12-17 on a GOOGLE_SERP page.

const unhtml = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function parsePaa(html) {
    const questions = [];
    for (const m of html.matchAll(/related-question-pair"[^>]*?data-q="([^"]+)"/g)) {
        const q = unhtml(m[1]).trim();
        if (q && !questions.includes(q)) questions.push(q);
    }
    if (!questions.length) {
        for (const m of html.matchAll(/data-q="([^"]+)"[^>]*?jsaction/g)) {
            const q = unhtml(m[1]).trim();
            if (q.endsWith('?') && !questions.includes(q)) questions.push(q);
        }
    }
    const related = [];
    const i = html.search(/People also search for|Related searches/);
    if (i >= 0) {
        const seg = html.slice(i, i + 25_000);
        for (const m of seg.matchAll(/href="\/search\?[^"]*?\bq=([^&"]+)/g)) {
            let r;
            try { r = decodeURIComponent(unhtml(m[1]).replace(/\+/g, ' ')).trim(); } catch { continue; }
            if (r && !related.includes(r)) related.push(r);
        }
    }
    return { questions, related };
}

export const isBlockedSerp = (r) => r.statusCode !== 200 || /\/sorry\/index|unusual traffic/i.test(r.body.slice(0, 5000));

export function serpUrl(q, hl, gl) {
    return `http://www.google.com/search?${new URLSearchParams({ q, hl, gl })}`;
}
