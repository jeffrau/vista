// The headset's pages (WEBXR-PLAN.md: kept apart from vista's code): twins of the start page (xr/index.html), the 230's
// (xr/230/index.html) and the help page (xr/help/index.html), each its page itself, every path its own by a <base>,
// linked from nowhere and kept out of search engines; the start page's with xr/xr.js, and each with xr/stay.js, which
// keeps their links to the headset's pages (the user's: "if we start in VR, we stay in VR"). Written from the pages, so
// that they never drift from them (tests/xr.test.js checks that they are current).
// Development time only: node tools/xr-page.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);

// [the page, its twin, the twin's base (its page's folder, from the twin's), the scripts besides (from the base)]
export const TWINS = [
  ['index.html', 'xr/index.html', '../', ['xr/xr.js']],
  ['230/index.html', 'xr/230/index.html', '../../230/', ['../xr/stay.js']],
  ['help/index.html', 'xr/help/index.html', '../../help/', ['../xr/stay.js']],
];

export function xrPage(html, base = '../', scripts = ['xr/xr.js']) {
  const marks = [['<meta charset="utf-8">', `<meta charset="utf-8">\n  <base href="${base}">\n  <meta name="robots" content="noindex">`],
    [/Vista<\/title>/, 'Vista VR</title>'],
    ['</head>', `  <!-- In a headset (WEBXR-PLAN.md): apart from vista's code. -->\n${scripts.map(src => `  <script type="module" src="${src}"></script>\n`).join('')}</head>`]];
  for (const [from, to] of marks) {
    if (!(typeof from === 'string' ? html.includes(from) : from.test(html))) throw new Error(`the page has no ${from}`);
    html = html.replace(from, to);
  }
  return html;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [page, twin, base, scripts] of TWINS) {
    mkdirSync(new URL(twin.replace(/[^/]+$/, ''), root), { recursive: true });
    writeFileSync(new URL(twin, root), xrPage(readFileSync(new URL(page, root), 'utf8'), base, scripts));
    console.log('wrote', twin);
  }
}
