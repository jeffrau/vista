// The page itself, in headless Chromium: it loads with no errors, takes a file every way it can, shows every example,
// and the viewer answers the mouse, a finger and the keys; images show what the screen shows; it fits a phone.
// Screenshots go to /var/tmp/vista/screens. Skipped where there is no Chromium (or with VISTA_SKIP_BROWSER=1).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

import { EXAMPLES } from '../src/examples.js';
import { slabFrame } from '../src/analysis/slab.js';
import * as la from '../src/math/linalg.js';
import { launch } from '../tools/cdp.mjs';
import { serve } from '../tools/serve.mjs';

const SCREENS = '/var/tmp/vista/screens';
const chromium = (() => { try { execFileSync('which', ['chromium'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const skip = !chromium ? 'no Chromium' : process.env.VISTA_SKIP_BROWSER ? 'VISTA_SKIP_BROWSER' : false;
const errors = logs => logs.filter(entry => ['error', 'exception'].includes(entry.type)).map(entry => entry.text);
const pause = ms => new Promise(done => setTimeout(done, ms));

let server, browser;
before(async () => {
  if (skip) return;
  server = await serve({ port: 0 });
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// An example shown: its card clicked (hidden or not), and a new viewer ready for it (the file may be the one shown).
async function show(page, file) {
  await page.waitFor(`document.querySelector('#examples [data-file="${file}"]')`);
  await page.evaluate(`(window.shownBefore = window.vista?.viewer ?? null, document.querySelector('#examples [data-file="${file}"]').click())`);
  await page.waitFor(`window.vista.file?.name === '${file}' && window.vista.data && window.vista.viewer
    && window.vista.viewer !== window.shownBefore && document.querySelector('.viewer.ready')
    && document.querySelectorAll('.viewer:not(.bz, .tv)').length === 1`, { timeout: 20000 });
  await pause(150);  // the first frames
}

// How many pixels of an image of the view are not white (the drawing's ink).
const ink = `(scale => {
  const canvas = window.vista.viewer.image(scale);
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 235 || pixels[i + 1] < 235 || pixels[i + 2] < 235) n++;
  return n;
})`;

// The atoms nearest the viewer, each well apart from the others on the screen.
const frontAtoms = `(() => {
  const all = window.vista.viewer.positions().sort((p, q) => p.depth - q.depth);
  const box = document.querySelector('.viewer-stage').getBoundingClientRect();
  const inside = all.filter(p => p.x > box.left + 30 && p.x < box.right - 30 && p.y > box.top + 30 && p.y < box.bottom - 30);
  const chosen = [];
  for (const p of inside) if (chosen.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 40)) chosen.push(p);
  return chosen.slice(0, 4);
})()`;

test('the page loads with no errors, and moyo from the CDN', { skip }, async () => {
  await browser.goto(server.url);
  await browser.waitFor('window.vista?.moyo');  // (the page's rest, after the start page's cards: src/start-page.js)
  assert.equal(await browser.evaluate('window.vista.moyo.then(m => m.space_group_type(227).hm_short)'), 'F d -3 m');
  assert.equal(await browser.evaluate("document.querySelectorAll('#examples [data-file]').length"), EXAMPLES.length);
  assert.equal(await browser.evaluate('getComputedStyle(document.body).fontFamily.split(",")[0]'), 'KaTeX_Main');
  // The viewer's libraries asked for as the page loads, before any file, and together (the user's: "speed it up"):
  // each asked for before any of them had come (one after another, each would be asked for after the last came).
  const libraries = 'OrbitControls|ConvexGeometry|ConvexHull|RoomEnvironment|CSS2DRenderer';
  await browser.waitFor(`performance.getEntriesByType('resource').filter(e => /${libraries}/.test(e.name)).length >= 5`);
  const asked = JSON.parse(await browser.evaluate(`JSON.stringify(performance.getEntriesByType('resource').filter(e => /${libraries}/.test(e.name)).map(e => [e.startTime, e.responseEnd]))`));
  assert.ok(Math.max(...asked.map(([start]) => start)) <= Math.min(...asked.map(([, end]) => end)), `asked for together (${JSON.stringify(asked.map(t => t.map(Math.round)))})`);
  await browser.screenshot(`${SCREENS}/start.png`);
  assert.deepEqual(errors(browser.logs), []);
});

test('a chosen file is shown', { skip }, async () => {
  const file = '06_Cr2O3_collinear.mcif';
  await browser.setFiles('#file', [`examples/${file}`]);
  await browser.waitFor(`window.vista.file?.name === '${file}' && document.querySelector('.viewer.ready')`, { timeout: 20000 });
  assert.equal(await browser.evaluate('window.vista.file.text.length'), statSync(`examples/${file}`).size);
  // The bar names the compound, on one line (src/ui/bar.js); the file's name is the Sources' last row.
  assert.equal(await browser.evaluate("document.getElementById('file-name').textContent"), 'Cr2O3');
  assert.equal(await browser.evaluate("getComputedStyle(document.getElementById('file-name')).whiteSpace"), 'nowrap');
  assert.equal(await browser.evaluate("document.querySelector('.file-row')?.textContent"), file);
});

test("a VESTA file is shown; its File's Look, off at first: on, its colours, model, polyhedra and boundary; off, as before", { skip }, async () => {
  const file = 'tests/fixtures/MnF2.vesta';
  await browser.setFiles('#file', [file]);
  await browser.waitFor(`window.vista.file?.name === 'MnF2.vesta' && document.querySelector('.viewer.ready') && !document.body.classList.contains('opening')`, { timeout: 20000 });
  assert.equal(await browser.evaluate("document.getElementById('file-name').textContent"), 'MnF2');
  const state = `(() => { const v = '.viewer:not(.bz, .tv) ', set = document.querySelector(v + '.bond-sets .bond-set');
    const checked = label => [...(set?.querySelectorAll('.side-option') ?? [])].find(o => o.textContent.trim() === label)?.querySelector('input').checked ?? null;
    return JSON.stringify({ swatch: getComputedStyle(document.querySelector(v + '.legend-item[data-index] .swatch')).backgroundColor,
      polyhedra: document.querySelector(v + '[data-polyhedra]').getAttribute('aria-pressed'), bonds: document.querySelectorAll(v + '.bond-sets .bond-set').length,
      bounds: [...document.querySelectorAll(v + '.side-bounds:not([hidden]) .side-bound')].map(box => box.value).join(' '),  // (the cells' rows: a slab's are hidden)
      set: set ? { on: set.querySelector('.bond-pair input[type=checkbox]').checked, outside: checked('Outside'), polyhedra: checked('Polyhedra') } : null }); })()`;
  const row = `[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-row')].find(r => r.textContent.includes('File\u2019s Look'))`;
  assert.ok(await browser.evaluate(`Boolean(${row}) && !${row}.querySelector('input').checked`), "File's Look offered, off");
  const before = await browser.evaluate(state);
  await browser.evaluate(`${row}.querySelector('input').click(), true`);
  await pause(400);
  const on = JSON.parse(await browser.evaluate(state));
  // (its Mn's colour, VESTA's polyhedral model with its Mn–F octahedra, their rule a set of bonds with Polyhedra and
  // Outside on and its bonds drawn, as VESTA draws them; its boundary along c)
  assert.deepEqual(on, { swatch: 'rgb(168, 8, 158)', polyhedra: 'true', bonds: 1, bounds: '0 1 0 1 -0.1 1.1', set: { on: true, outside: true, polyhedra: true } });
  await browser.evaluate(`${row}.querySelector('input').click(), true`);
  await pause(400);
  assert.equal(await browser.evaluate(state), before, 'as before');
});

test("a set of bonds' colour, vista's picker: an automatic one (Species), then its own pasted whole; the arrows' colour, an operation's copy's too", { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const red = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 140 && d[i] > 2 * d[i + 1] && d[i] > 2 * d[i + 2]) n++; return n; })()`;
  const before = await browser.evaluate(red);
  // (vista's picker: its swatch opened, the colour pasted whole into its RGB field)
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-row')].find(r => r.textContent.trim() === 'Colour' && r.closest('fieldset')?.querySelector('legend')?.textContent === 'Moments').querySelector('.colour-swatch').click(), true`);
  await browser.evaluate(`(input => { input.value = '255, 0, 0'; input.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^="RGB"]'))`);
  await pause(400);
  const after = await browser.evaluate(red);
  assert.ok(after > before + 300, `red pixels ${before} → ${after}`);
  await browser.key('Escape');
  // An operation played (4⁺′ along [001]): its moving copy's arrows red as well, not black (the user's: they had gone
  // back to black, whatever the Display page said).
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  await browser.evaluate("[...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')].find(op => /4/.test(op.textContent)).click()");
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(1500);
  const playing = await browser.evaluate(red);
  assert.ok(playing > 0.7 * after, `red pixels mid-operation: ${playing}, ${after} at rest`);
  await browser.evaluate("document.querySelector('[data-stop]').click()");
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  // A set of bonds (Mn–F): its picker's Species, the second species' colour; then #00ff00 pasted into HTML, its own.
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .bond-add')].at(-1).click(), true");
  await pause(300);
  const fill = "getComputedStyle(document.querySelector('.bond-sets .colour-swatch-fill')).backgroundColor";
  await browser.evaluate("document.querySelector('.bond-sets .colour-swatch').click(), true");
  await browser.evaluate("document.querySelector('.colour-picker [data-auto=\"species\"]').click(), true");
  assert.notEqual(await browser.evaluate(fill), 'rgb(198, 198, 198)', 'Species: not the gray');
  await browser.evaluate(`(input => { input.value = '#00ff00'; input.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^="HTML"]'))`);
  assert.equal(await browser.evaluate(fill), 'rgb(0, 255, 0)');
  assert.equal(await browser.evaluate("document.querySelector('.colour-picker input[aria-label^=\"RGB\"]').value"), '0, 255, 0');
  await browser.key('Escape');
  assert.equal(await browser.evaluate("document.querySelector('.colour-picker')"), null, 'Escape closes it');
});

test("the arrows' length: Fitted, or Per μB, its own slider in place of Scale; Reset All back to Fitted", { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const rows = `JSON.stringify([...[...document.querySelectorAll('.viewer:not(.bz, .tv) fieldset')].find(f => f.querySelector('legend')?.textContent === 'Moments')
    .querySelectorAll('.side-row')].filter(r => !r.hidden).map(r => r.querySelector('.side-label')?.textContent))`;
  assert.deepEqual(JSON.parse(await browser.evaluate(rows)).slice(0, 2), ['Length', 'Scale']);
  const ink = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) n++; return n; })()`;
  const fitted = await browser.evaluate(ink);
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .viewer-tools button')].find(b => b.textContent === 'Per \u03bcB').click(), true`);
  await pause(400);
  assert.deepEqual(JSON.parse(await browser.evaluate(rows)).slice(0, 2), ['Length', 'Per \u03bcB']);
  // (2.5 Å to each μB: MnF₂'s 4.6 μB arrows 11.5 Å long, more ink than fitted ones)
  await browser.evaluate(`(() => { const input = ${sideRow('Per \u03bcB')}.querySelector('input[type=range]'); input.value = 2.5; input.dispatchEvent(new Event('input')); return true; })()`);
  await pause(400);
  const long = await browser.evaluate(ink);
  assert.ok(long > fitted * 1.5, `dark pixels: ${fitted} fitted, ${long} at 2.5 Å per μB`);
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(300);
  assert.deepEqual(JSON.parse(await browser.evaluate(rows)).slice(0, 2), ['Length', 'Scale']);
});

test("the Display page's Selection: a clicked atom's species, or a chip's (right-clicked, the page turned to), as a card; its polyhedra's colour; Reset", { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const shown = `(() => { const s = [...document.querySelectorAll('.viewer:not(.bz, .tv) .side-selecting')].find(s => !s.closest('[hidden]'));
    return JSON.stringify({ page: document.querySelector('.viewer:not(.bz, .tv) .side-pages .active')?.dataset.page,
      head: [...s?.querySelectorAll('.side-card > .side-card-head > span') ?? []].map(span => span.textContent),
      rows: [...s?.querySelectorAll('.side-card > .side-row > .side-label') ?? []].map(label => label.textContent) }); })()`;
  // F's chip right-clicked: the Display page, F there, as a card (its head an atom card's: F, at 4f), its size first.
  const f = await browser.evaluate(`[...document.querySelectorAll('.legend-item[data-index]')].findIndex(i => i.textContent.trim() === 'F')`);
  await browser.evaluate(`document.querySelector('.legend-item[data-index="${f}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await pause(200);
  assert.deepEqual(JSON.parse(await browser.evaluate(shown)), { page: 'display', head: ['F', '4f'], rows: ['Size', 'Colour', 'Opacity', 'Specular', 'Shininess', 'Label'] });  // (F no centre, no moments: one card)
  // An Mn atom clicked: Mn there.
  const atom = await browser.evaluate("JSON.stringify(window.vista.viewer.positions().find(p => p.species === 'Mn'))").then(JSON.parse);
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x: atom.x, y: atom.y, button: 'left', clickCount: 1 });
  await pause(300);
  assert.deepEqual(JSON.parse(await browser.evaluate(shown)).head, ['Mn', '2a', 'Mn Moments', 'Mn1', '2a', 'MnF6 Octahedron']);  // (and its arrows', its own (A38's colours) and polyhedra's cards)
  // Its polyhedra green (#00ff00 pasted into its Polyhedron's HTML): the MnF₆ octahedra drawn so; Reset, as before.
  const green = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 150 && d[i] < d[i + 1] - 60 && d[i + 2] < d[i + 1] - 60) n++; return n; })()`;
  const before = await browser.evaluate(green);
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card')].at(-1).querySelector('.colour-swatch').click(), true");  // (its polyhedra's card, the last)
  await browser.evaluate(`(input => { input.value = '#00ff00'; input.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^="HTML"]'))`);
  await browser.key('Escape');
  await pause(400);
  const after = await browser.evaluate(green);
  assert.ok(after > before + 1000, `green pixels ${before} → ${after}`);
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-selecting .side-actions button')].filter(b => b.textContent === 'Reset' && !b.closest('[hidden]')).at(-1).click(), true`);  // (its polyhedra's)
  await pause(400);
  assert.ok(await browser.evaluate(green) < before + 100, 'Reset: as the scheme draws it');
});

// Shading and finish (the user's): the light's share from all round (Ambient), each kind's finish in its own group (the
// atoms', the bonds' and the arrows' Specular and Shininess, the polyhedra's Shininess); a species' own, and its
// polyhedra's opacity, on the Display page's Selection, and two bonded atoms' card, their pair's bonds (thickness,
// style); each back as it was by Reset All, or the card's Reset.
test("Shading: Ambient, each kind's finish; a species' and a pair's own, on the Selection's cards; each back as it was", { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; sum += v; if (v < 150) dark++; } return JSON.stringify({ sum, dark }); })()`;
  const set = (rows, label, value) => browser.evaluate(`(input => { input.value = ${value}; input.dispatchEvent(new Event('input')); return true; })([...document.querySelectorAll(${JSON.stringify(rows)})].find(row => row.querySelector('.side-label')?.textContent === ${JSON.stringify(label)}).querySelector('input'))`);
  const group = legend => `[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group')].find(g => g.querySelector('legend')?.textContent === ${JSON.stringify(legend)})`;
  const labels = legend => browser.evaluate(`[...${group(legend)}.querySelectorAll(':scope > .side-row > .side-label')].map(l => l.textContent)`);
  assert.deepEqual((await labels('Atoms')).slice(0, 4), ['Scale', 'Radii', 'Specular', 'Shininess']);
  assert.deepEqual((await labels('Bonds')).slice(0, 5), ['Thickness', 'Colour', 'Style', 'Specular', 'Shininess']);
  assert.ok((await labels('Moments')).includes('Shininess') && (await labels('Polyhedra')).includes('Shininess'));
  const display = '.viewer:not(.bz, .tv) [data-page=display] .side-group .side-row';  // (Ambient: in Lighting)
  const before = JSON.parse(await browser.evaluate(picture));
  // All the light from one sun: the faces turned from it dark.
  await set(display, 'Ambient', 0);
  await pause(200);
  const sunlit = JSON.parse(await browser.evaluate(picture));
  assert.ok(sunlit.dark > before.dark + 500, `dark pixels ${before.dark} → ${sunlit.dark}`);
  // The atoms' highlight strong and broad: brighter.
  await set(display, 'Ambient', 0.4);
  const atoms = `${group('Atoms')}.querySelectorAll(':scope > .side-row')`;
  await browser.evaluate(`(rows => { for (const [label, v] of [['Specular', 1], ['Shininess', 0.1]]) { const input = [...rows].find(r => r.querySelector('.side-label').textContent === label).querySelector('input'); input.value = v; input.dispatchEvent(new Event('input')); } return true; })(${atoms})`);
  await pause(300);
  const glossy = JSON.parse(await browser.evaluate(picture));
  assert.ok(glossy.sum > before.sum * 1.001, `brightness ${before.sum} → ${glossy.sum}`);
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(400);
  assert.deepEqual(JSON.parse(await browser.evaluate(picture)), before, 'Reset All: as it was');
  // Mn's own Specular and its polyhedra's opacity (its chip, the Display page's Selection), then its Reset.
  const card = '.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card .side-row';
  const mn = await browser.evaluate(`[...document.querySelectorAll('.legend-item[data-index]')].findIndex(i => i.textContent.trim() === 'Mn')`);
  await browser.evaluate(`document.querySelector('.legend-item[data-index="${mn}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await pause(200);
  // (two cards: its atoms', and its polyhedra's own, headed as a polyhedron's card is; a ↺ on every row)
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card-head')].map(h => h.textContent)`), ['Mn2a', 'Mn Moments', 'MnF6 Octahedron']);
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('${card}')].map(r => [r.querySelector('.side-label').textContent, Boolean(r.querySelector('.side-slider-reset'))])`),
    [['Size', true], ['Colour', true], ['Opacity', true], ['Specular', true], ['Shininess', true], ['Label', true], ['Colour', true], ['Head Size', true], ['Head Length', true], ['Tail Width', true],
     ['Colour', true], ['Opacity', true], ['Shininess', true], ['Edge Width', true], ['Edge Colour', true], ['Edge Opacity', true]]);
  const solids = '.viewer:not(.bz, .tv) [data-page=display] .side-selection > .side-card:has(+ .side-actions:last-child) .side-row';  // (the last card's: its polyhedra's)
  await set(card, 'Specular', 1);
  await set(card, 'Shininess', 0.1);
  await pause(300);
  assert.ok(JSON.parse(await browser.evaluate(picture)).sum > before.sum * 1.001, 'Mn glossier');
  await set(solids, 'Opacity', 1);
  await pause(300);
  assert.ok(JSON.parse(await browser.evaluate(picture)).sum < before.sum * 0.99, 'its polyhedra solid');
  // Its polyhedra's ↺ and its atoms' Reset: as it was.
  const undo = (label, rows = card) => browser.evaluate(`[...document.querySelectorAll('${rows}')].find(r => r.querySelector('.side-label').textContent === ${JSON.stringify(label)}).querySelector('.side-slider-reset').click(), true`);
  await undo('Opacity', solids);
  const reset = `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-actions button')].find(b => b.textContent === 'Reset' && !b.closest('[hidden]')).click()`;
  await browser.evaluate(`${reset}, true`);
  await pause(400);
  assert.deepEqual(JSON.parse(await browser.evaluate(picture)), before, 'its ↺ and Reset: as it was');
  // A ↺ is back to the group's as it is now, not to vista's own: the Atoms' Specular at 0.5, Mn's at 1, then its ↺.
  await browser.evaluate(`(rows => { const input = [...rows].find(r => r.querySelector('.side-label').textContent === 'Specular').querySelector('input'); input.value = 0.5; input.dispatchEvent(new Event('input')); return true; })(${atoms})`);
  await pause(200);
  await set(card, 'Specular', 1);
  await undo('Specular');
  assert.equal(await browser.evaluate(`[...document.querySelectorAll('${card}')].find(r => r.querySelector('.side-label').textContent === 'Specular').querySelector('output').textContent`), '0.50');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(400);
  await browser.evaluate(`document.querySelector('.legend-item[data-index="${mn}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await pause(200);
  // The bonds on, an Mn and an F of its octahedron clicked: their bond's class's card (A33; Outside too, the Bonds
  // group's); its bonds thicker, then dashed; Reset.
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .viewer-foot button, .viewer:not(.bz, .tv) button')].find(b => b.textContent.trim() === 'Bonds' && b.offsetParent).click()");
  await pause(500);
  const at = JSON.parse(await browser.evaluate('JSON.stringify(window.vista.viewer.positions())'));
  const [cx, cy] = [at.reduce((t, p) => t + p.x, 0) / at.length, at.reduce((t, p) => t + p.y, 0) / at.length];
  const centre = at.filter(p => p.species === 'Mn').sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))[0];
  const ligand = at.filter(p => p.species === 'F').sort((p, q) => Math.hypot(p.x - centre.x, p.y - centre.y) - Math.hypot(q.x - centre.x, q.y - centre.y))[0];
  for (const point of [centre, ligand]) {
    for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await pause(300);
  }
  assert.match(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card .side-card-head').textContent`), /^Mn–F2\.\d+.*Å$/);
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('${card} > .side-label')].map(l => l.textContent)`), ['Thickness', 'Colour', 'Style', 'Specular', 'Shininess', 'Outside']);
  const bonded = JSON.parse(await browser.evaluate(picture));
  await set(card, 'Thickness', 0.24);
  await pause(300);
  const thick = JSON.parse(await browser.evaluate(picture));
  assert.ok(thick.sum < bonded.sum, `thicker bonds: ${bonded.sum} → ${thick.sum}`);
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card button')].find(b => b.textContent === 'Dashed').click()`);
  await pause(300);
  const dashed = JSON.parse(await browser.evaluate(picture));
  assert.ok(dashed.sum > thick.sum, `dashed: ${thick.sum} → ${dashed.sum}`);
  await browser.evaluate(`${reset}, true`);
  await pause(400);
  assert.deepEqual(JSON.parse(await browser.evaluate(picture)), bonded, 'its Reset: as the Bonds group draws them');
  assert.deepEqual(errors(browser.logs), []);
});

// The style choices proposed and asked for together (the user's, 25 October): labels (their size and colour; a
// species' own on or off), the arrows' pivot and a species' own arrows, the polyhedra's edges (width, colour), the
// cells' lines (width, colour, the back edges dashed), a species' atoms' opacity, the ellipsoids' style, and outlines:
// each changes the picture, and Reset All gives it back as it was.
test('the style choices: labels, pivot, a species\' arrows, edges, cell lines, axes, opacity, ellipsoid style, outlines, Metal, Clearcoat, Glass (the atoms\', the arrows\', the bonds\'); Reset All', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 2 * d[i + 1] + 3 * d[i + 2]; return sum; })()`;
  const rowOf = (group, label) => `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-section .side-row')].find(r => r.querySelector('.side-label')?.textContent === ${JSON.stringify(label)} && (${JSON.stringify(group)} === '' ? !r.closest('.side-group') : r.closest('.side-group')?.querySelector('legend')?.textContent === ${JSON.stringify(group)}))`;
  const slide = (group, label, v) => browser.evaluate(`(input => { input.value = ${v}; input.dispatchEvent(new Event('input')); return true; })(${rowOf(group, label)}.querySelector('input'))`);
  const press = (group, label, text) => browser.evaluate(`[...${rowOf(group, label)}.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(text)}).click(), true`);
  const option = label => browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-option')].find(o => o.textContent.trim() === ${JSON.stringify(label)}).querySelector('input').click(), true`);
  const optionIn = (group, label) => browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-group')].find(g => g.querySelector('legend')?.textContent === ${JSON.stringify(group)})
    .querySelectorAll('.side-option').values().find(o => o.textContent.trim() === ${JSON.stringify(label)}).querySelector('input').click(), true`);
  const before = await browser.evaluate(picture);
  const changes = async (what, step) => {
    const was = await browser.evaluate(picture);
    await step();
    await pause(300);
    const now = await browser.evaluate(picture);
    assert.notEqual(now, was, `${what}: the picture as before`);
  };
  // Labels: their rows only with labels; F's own off, Mn's alone labelled.
  const labelRows = () => browser.evaluate(`[${rowOf('Atoms', 'Label Size')}, ${rowOf('Atoms', 'Label Colour')}].map(r => !r.hidden)`);
  assert.deepEqual(await labelRows(), [false, false]);
  await changes('Labels', () => option('Labels'));
  assert.deepEqual(await labelRows(), [true, true]);
  await changes('Label Size', () => slide('Atoms', 'Label Size', 2));
  const texts = () => browser.evaluate(`[...new Set([...document.querySelectorAll('.viewer:not(.bz, .tv) .atom-label')].map(l => l.textContent))].sort()`);
  assert.deepEqual(await texts(), ['F', 'Mn']);
  const f = await browser.evaluate(`[...document.querySelectorAll('.legend-item[data-index]')].findIndex(i => i.textContent.trim() === 'F')`);
  await browser.evaluate(`document.querySelector('.legend-item[data-index="${f}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await pause(200);
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-row')].find(r => r.querySelector('.side-label').textContent === 'Label').querySelector('input[type=checkbox]').click()`);
  await pause(300);
  assert.deepEqual(await texts(), ['Mn']);
  // The arrows: from their atoms; Mn's own, red and with larger heads (its Moments card).
  await changes('Pivot', () => press('Moments', 'Pivot', 'Tail'));
  const mn = await browser.evaluate(`[...document.querySelectorAll('.legend-item[data-index]')].findIndex(i => i.textContent.trim() === 'Mn')`);
  await browser.evaluate(`document.querySelector('.legend-item[data-index="${mn}"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await pause(200);
  const arrows = '.viewer:not(.bz, .tv) [data-page=display] .side-selection > .side-card:nth-child(3) .side-row';  // (its atoms' card, its Reset, then its arrows')
  assert.equal(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-page=display] .side-selection > .side-card:nth-child(3) .side-card-head').textContent`), 'Mn Moments');
  await changes('Mn\'s heads', () => browser.evaluate(`(input => { input.value = 3; input.dispatchEvent(new Event('input')); return true; })([...document.querySelectorAll('${arrows}')].find(r => r.querySelector('.side-label').textContent === 'Head Size').querySelector('input'))`));
  await changes('Head Length', () => slide('Moments', 'Head Length', 0.5));
  // The polyhedra's edges, wider (three.js's wide lines); the cells' lines wider, their back edges dashed.
  await changes('Edge Width', () => slide('Polyhedra', 'Edge Width', 4));
  // (the edges' opacity apart from the faces': Auto at first, the faces' 0.30 giving 0.15; then 1)
  assert.equal(await browser.evaluate(`${rowOf('Polyhedra', 'Edge Opacity')}.querySelector('output').textContent`), 'Auto');
  await changes('Edge Opacity', () => slide('Polyhedra', 'Edge Opacity', 1));
  assert.equal(await browser.evaluate(`${rowOf('Polyhedra', 'Edge Opacity')}.querySelector('output').textContent`), '1.00');
  await changes('Line Width', () => slide('Unit Cells', 'Line Width', 3));
  await changes('Back Edges', () => press('Unit Cells', 'Back Edges', 'Dashed'));
  // (the axes in the corner off: the view's, and an image's corner, white where they were)
  await changes('Axes', () => optionIn('Unit Cells', 'Axes'));
  // Mn's atoms see-through (its card's Opacity).
  await changes('Mn\'s opacity', () => browser.evaluate(`(input => { input.value = 0.3; input.dispatchEvent(new Event('input')); return true; })([...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-selection > .side-card:first-child .side-row')].find(r => r.querySelector('.side-label').textContent === 'Opacity').querySelector('input'))`));
  // Outlines.
  await changes('Outlines', () => slide('Lighting', 'Outlines', 0.04));
  // Metal, Clearcoat and Glass (the user's experiments, off at first): the atoms, the arrows and the bonds as metal,
  // coated; the polyhedra as glass.
  await changes('Metal', () => optionIn('Atoms', 'Metal'));
  await changes('Clearcoat', () => optionIn('Atoms', 'Clearcoat'));
  await changes('the arrows\' Metal', () => optionIn('Moments', 'Metal'));
  await changes('the arrows\' Clearcoat', () => optionIn('Moments', 'Clearcoat'));
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').click()");  // (the bonds shown, then hidden again)
  await pause(300);
  await changes('the bonds\' Metal', () => optionIn('Bonds', 'Metal'));
  await changes('the bonds\' Clearcoat', () => optionIn('Bonds', 'Clearcoat'));
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').click()");
  await changes('Glass', () => option('Glass'));
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(500);
  assert.equal(await browser.evaluate(picture), before, 'Reset All: as it was');
  assert.deepEqual(await labelRows(), [false, false]);
  assert.equal(await browser.evaluate(`${rowOf('Polyhedra', 'Edge Opacity')}.querySelector('output').textContent`), 'Auto');
  // The ellipsoids' style (a file with displacements): Plain, Ellipses, Octant each its own picture.
  await drop(browser, 'adp.cif', (await import('node:fs')).readFileSync('tests/fixtures/adp.cif', 'utf8'));
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  await option('Ellipsoids');
  await pause(300);
  const styles = [];
  for (const style of ['Plain', 'Ellipses', 'Octant']) { await press('Atoms', 'Ellipsoid Style', style); await pause(300); styles.push(await browser.evaluate(picture)); }
  assert.equal(new Set(styles).size, 3, `three styles, three pictures: ${styles}`);
  assert.deepEqual(errors(browser.logs), []);
});

// Hiding by hand (A30, HIDING-PLAN.md, the user's): a Shift-drag box chooses every atom drawn inside it (ringed, no
// path; counted), Multi-Select then; Delete hides them, with their bonds and polyhedra, in the view and the image alike;
// Ctrl+Z undoes it; a click and Shift+Delete hide the others; Show All gives the picture back exactly; Box mode draws
// one box and goes back to Multi-Select; nothing of the analysis changes. One's own file keeps what is hidden (the
// recent files'), an example forgets it.
// Labels: every atom drawn, or none and the box disabled (the user's: "Show all the labels or disable it"; #89, 1136
// atoms and none magnetic, had had none and the box on): #89 all of them; three of its cells along a, past 2000, none.
test('labels: #89\'s 1136 atoms all labelled; past 2000, none and the box disabled', { skip }, async () => {
  await browser.goto('about:blank');
  await browser.goto(`${server.url}#230/089_Pt4Fe4_ferrocenecarboxylate.cif/display`);
  await browser.waitFor(`window.vista?.viewer && document.querySelector('.viewer.ready') && window.vista.file?.name === '089_Pt4Fe4_ferrocenecarboxylate.cif'`, { timeout: 30000 });
  await pause(500);
  const labels = `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-option')].find(o => o.textContent.trim() === 'Labels').querySelector('input')`;
  const count = () => browser.evaluate(`document.querySelectorAll('.viewer:not(.bz, .tv) .atom-label').length`);
  await browser.evaluate(`${labels}.click(), true`);
  await pause(400);
  const atoms = await browser.evaluate('window.vista.viewer.positions().length');
  assert.ok(atoms > 800 && atoms <= 2000, `${atoms} atoms`);
  assert.equal(await count(), atoms, 'every atom labelled');
  // (three cells along a: past 2000, none, and the box disabled, saying why)
  await browser.evaluate(`(box => { box.value = 3; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); return true; })(document.querySelector('.viewer:not(.bz, .tv) [aria-label="Most along a"]'))`);
  await pause(1200);
  assert.ok(await browser.evaluate('window.vista.viewer.positions().length') > 2000);
  assert.deepEqual([await count(), await browser.evaluate(`${labels}.disabled`)], [0, true]);
  assert.match(await browser.evaluate(`${labels}.closest('label').title`), /^\d+ atoms: too many to label$/);
  assert.deepEqual(errors(browser.logs), []);
});

// A32, the right-click menu (the user's: "right clicking a selected object or set of objects should give a menu with
// some of the common actions"): by what is under the pointer, each item an action vista has; a right-drag pans, no menu.
test('the right-click menu: an atom\'s, a bond\'s, empty space\'s; Hide, Remove Bonds (hiding a drawn class), Add and Remove Bonds (a set), Show All; a right-drag pans; Escape', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').click()");
  await pause(400);
  const right = async ([x, y]) => {
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x, y, button: 'right', buttons: type === 'mousePressed' ? 2 : 0, clickCount: 1 });
    await pause(300);
  };
  const items = () => browser.evaluate(`[...document.querySelectorAll('.viewer-menu:not([hidden]) .viewer-menu-text')].map(i => i.textContent)`);
  const choose = text => browser.evaluate(`[...document.querySelectorAll('.viewer-menu:not([hidden]) .side-menu-item')].find(i => i.querySelector('.viewer-menu-text').textContent === ${JSON.stringify(text)}).click(), true`);
  const hiddenCount = () => browser.evaluate('window.vista.viewer.hiddenKeys().length');
  const front = () => browser.evaluate(`(p => [p.x, p.y])(window.vista.viewer.positions().filter(a => a.species === 'Mn').sort((a, b) => a.depth - b.depth)[0])`);
  const [stage, corner] = await browser.evaluate(`(r => [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 14, r.top + 14]])(document.querySelector('.viewer:not(.bz, .tv) .viewer-stage').getBoundingClientRect())`);
  // An atom: chosen by the right-click, its menu; Escape closes it; right-clicked again (chosen still: no longer a
  // click's toggle), Hide hides it.
  await right(await front());
  assert.deepEqual(await items(), ['Centre View Here', 'Hide', 'Hide Others', 'Label', 'Show Orbit', 'Site Symmetry', 'Site Interactions', 'Site Representations',
    'Edit Style…']);
  // (in groups, ruled apart: the view; hiding; the label; symmetry; the style; each item with its icon)
  assert.equal(await browser.evaluate(`document.querySelectorAll('.viewer-menu:not([hidden]) .viewer-menu-rule').length`), 4);
  assert.equal(await browser.evaluate(`[...document.querySelectorAll('.viewer-menu:not([hidden]) .side-menu-item')].every(i => i.querySelector('.viewer-menu-icon svg'))`), true);
  await browser.key('Escape');
  assert.equal(await browser.evaluate(`document.querySelector('.viewer-menu').hidden`), true, 'Escape closes it');
  await right(await front());
  await choose('Hide');
  assert.equal(await browser.evaluate(`document.querySelector('.viewer-menu').hidden`), true);
  await pause(300);
  assert.equal(await hiddenCount(), 1, 'hidden');
  // A right-drag pans: no menu.
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: stage[0], y: stage[1] });
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: stage[0], y: stage[1], button: 'right', buttons: 2, clickCount: 1 });
  for (let k = 1; k <= 6; k++) await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: stage[0] + 10 * k, y: stage[1], button: 'right', buttons: 2 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: stage[0] + 60, y: stage[1], button: 'right', buttons: 0, clickCount: 1 });
  await pause(300);
  assert.equal(await browser.evaluate(`document.querySelector('.viewer-menu').hidden`), true, 'a pan, no menu');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-view=reset]').click(), true");
  await pause(1500);
  // A bond the view's rules draw (Mn–F): its menu, Remove Bonds (its class hidden; Undo brings it back).
  const bond = await browser.evaluate(`(() => {
    const r = document.querySelector('.viewer:not(.bz, .tv) .viewer-stage canvas').getBoundingClientRect();
    for (let y = r.top + 40; y < r.bottom - 40; y += 4) for (let x = r.left + 40; x < r.right - 40; x += 4) {
      const html = window.vista.viewer.cardAt(x, y); if (!html) continue;
      const head = Object.assign(document.createElement('div'), { innerHTML: html }).querySelector('.side-card-head')?.textContent ?? '';
      if (/^Mn\\d*–F\\d*/.test(head)) return [x, y];
    }
    return null; })()`);
  assert.ok(bond, 'a bond found');
  await right(bond);
  assert.deepEqual(await items(), ['Centre View Here', 'Hide', 'Hide Others', 'Remove Bonds', 'Bond Symmetry', 'Edit Style…']);
  const hiddenBefore = await hiddenCount();
  await choose('Remove Bonds');
  await pause(300);
  assert.ok(await hiddenCount() > hiddenBefore + 1, 'its class hidden');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-undo-hide]').click(), true");
  await pause(300);
  assert.equal(await hiddenCount(), hiddenBefore, 'Undo: back');
  // Empty space: Show All (something is hidden), Reset View, Save Image….
  await right(corner);
  assert.deepEqual(await items(), ['Reset View', 'Show All', 'Save Image…']);
  await choose('Show All');
  await pause(300);
  assert.equal(await hiddenCount(), 0, 'all shown');
  // Two Mn, not bonded: Add Bonds (a set of the Bonds group); then the card's button and the menu say Remove Bonds,
  // which takes the set away.
  const sets = () => browser.evaluate(`document.querySelectorAll('.viewer:not(.bz, .tv) .bond-set').length`);
  const setsBefore = await sets();
  const mn = await browser.evaluate(`window.vista.viewer.positions().filter(a => a.species === 'Mn').sort((a, b) => a.depth - b.depth).slice(0, 2).map(a => [a.x, a.y])`);
  const click = async ([x, y], modifiers = 0) => {
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, modifiers });
    await pause(250);
  };
  await click(mn[0]);
  await click(mn[1], 8);  // (Shift)
  await right(mn[1]);
  assert.ok((await items()).includes('Add Bonds'), JSON.stringify(await items()));
  const displayHead = () => browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card .side-card-head')?.textContent ?? ''`);
  assert.doesNotMatch(await displayHead(), /^Mn–Mn/, 'no bond yet: an atom\'s card');
  await choose('Add Bonds');
  await pause(400);
  assert.equal(await sets(), setsBefore + 1, 'a set added');
  assert.match(await displayHead(), /^Mn–Mn/, 'bonded now: their bond\'s card (the user\'s: it kept the atom\'s)');
  assert.equal(await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-actions button')].map(b => b.textContent).find(t => /Bonds$/.test(t))`), '− Remove Bonds');
  await right(mn[1]);
  assert.ok((await items()).includes('Remove Bonds'), JSON.stringify(await items()));
  await choose('Remove Bonds');
  await pause(400);
  assert.equal(await sets(), setsBefore, 'the set taken away');
  assert.doesNotMatch(await displayHead(), /^Mn–Mn/, 'the bond taken: the atom\'s card again');
  // The pages, from the menu (the user's: the Interactions and Representations pages linked, each named, with its icon):
  // the two Mn's Bond Interactions, the Interactions page turned to with their bond's card; one Mn's Site Interactions,
  // its site's; its Site Representations, that page.
  const page = () => browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) .side-pages .active')?.dataset.page`);
  const head = () => browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-page=interactions] .side-selecting .side-card-head')?.textContent ?? ''`);
  await right(mn[1]);
  assert.ok((await items()).includes('Bond Interactions'), JSON.stringify(await items()));
  await choose('Bond Interactions');
  await pause(400);
  assert.equal(await page(), 'interactions');
  assert.match(await head(), /^Bond\s*Mn\d*\s*–\s*Mn/);
  await click(corner);  // (a click on nothing lets both go; the right-click then chooses one Mn alone)
  await right(mn[0]);
  await choose('Site Interactions');
  await pause(400);
  assert.equal(await page(), 'interactions');
  assert.match(await head(), /^Site Mn/);
  await right(mn[0]);
  await choose('Site Representations');
  await pause(400);
  assert.equal(await page(), 'representations');
  assert.deepEqual(errors(browser.logs), []);
});

// A33: a bond's card styles its symmetry class (the user's: "default to the class… a button that says apply to all";
// the crystal's symmetry; Outside on the card too): one class thickened, the pair's other class not; Apply to All, every
// Mn–F bond; Outside as the Bonds group's; Reset All as it was.
test('bonds styled by symmetry class: a class thickened, Apply to All Mn–F Bonds, Outside on the card, Reset All', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').click()");
  await pause(400);
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 2 * d[i + 1] + 3 * d[i + 2]; return sum; })()`;
  const before = await browser.evaluate(picture);
  // (a Mn–F bond of the four at 2.130 Å, clicked: its class's card)
  const at = await browser.evaluate(`(() => {
    const r = document.querySelector('.viewer:not(.bz, .tv) .viewer-stage canvas').getBoundingClientRect();
    for (let y = r.top + 40; y < r.bottom - 40; y += 4) for (let x = r.left + 40; x < r.right - 40; x += 4) {
      const html = window.vista.viewer.cardAt(x, y); if (!html) continue;
      const card = Object.assign(document.createElement('div'), { innerHTML: html });
      if (/^Mn\\d*–F\\d*/.test(card.querySelector('.side-card-head')?.textContent ?? '') && /2\\.1[23]/.test(card.textContent)) return [x, y];
    }
    return null; })()`);
  assert.ok(at, 'a Mn–F bond at 2.13 Å');
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  await pause(400);
  const card = `document.querySelector('.viewer:not(.bz, .tv) [data-page=display] .side-selecting .side-card')`;
  const rowOf = label => `[...${card}.querySelectorAll('.side-row')].find(r => r.querySelector('.side-label').textContent === ${JSON.stringify(label)})`;
  assert.deepEqual(await browser.evaluate(`[...${card}.querySelectorAll('.side-row .side-label')].map(l => l.textContent)`), ['Thickness', 'Colour', 'Style', 'Specular', 'Shininess', 'Outside']);
  assert.match(await browser.evaluate(`${card}.querySelector('.side-card-head').textContent`), /2\.1297 Å/);
  const buttons = () => browser.evaluate(`[...${card}.parentElement.querySelectorAll(':scope > .side-actions button')].map(b => b.textContent)`);
  assert.deepEqual(await buttons(), ['Reset', 'Apply to All Mn–F Bonds']);
  // Its class thickened: the picture changes; kept as the class's own look, the pair's none.
  await browser.evaluate(`(input => { input.value = 0.24; input.dispatchEvent(new Event('input')); return true; })(${rowOf('Thickness')}.querySelector('input'))`);
  await pause(300);
  const thick = await browser.evaluate(picture);
  assert.notEqual(thick, before, 'the class thickened');
  assert.deepEqual(Object.values(JSON.parse(await browser.evaluate('JSON.stringify(window.vista.viewer.classLooks())'))), [{ pair: 'F–Mn', thickness: 0.24 }]);
  // Apply to All: every Mn–F bond (the two at 2.10 Å too); the classes' own looks let go.
  await browser.evaluate(`[...${card}.parentElement.querySelectorAll(':scope > .side-actions button')].find(b => /^Apply/.test(b.textContent)).click(), true`);
  await pause(300);
  const all = await browser.evaluate(picture);
  assert.notEqual(all, thick, 'every Mn–F bond thick');
  assert.equal(await browser.evaluate('JSON.stringify(window.vista.viewer.classLooks())'), '{}');
  assert.equal(await browser.evaluate(`${rowOf('Thickness')}.querySelector('output').textContent`), '0.24 Å');
  // Outside on the card: the Bonds group's Ion–Ligand Outside with it.
  const groupOutside = `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .bond-switches .side-option')].find(o => o.textContent.trim() === 'Outside').querySelector('input').checked`;
  assert.equal(await browser.evaluate(groupOutside), true);
  await browser.evaluate(`${rowOf('Outside')}.querySelector('input').click(), true`);
  await pause(400);
  assert.equal(await browser.evaluate(groupOutside), false, 'the group\'s Outside off with it');
  assert.notEqual(await browser.evaluate(picture), all, 'no bonds beyond the cells');
  await browser.key('Escape');  // (the bond let go: its dark sheath gone)
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(400);
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').classList.contains('active') || document.querySelector('.viewer:not(.bz, .tv) [data-bonds]').click()");
  await pause(400);
  assert.equal(await browser.evaluate(picture), before, 'Reset All: as it was');
  assert.deepEqual(errors(browser.logs), []);
});

// A31: the Lighting group (the user's: presets, a sphere for the light's direction, "much cooler"; shadows and ambient
// occlusion "would be cool"): each changes the picture; turning with the crystal keeps the light where it is; Reset All
// gives it back as it was.
test('Lighting and Scene: Light, the Direction sphere dragged, Turns With, Brightness, Shadows, Light Size, Occlusion, Colour, Reflections; Background, Floor; Reset All', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 2 * d[i + 1] + 3 * d[i + 2]; return sum; })()`;
  const lighting = `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-group')].find(g => g.querySelector('legend')?.textContent === 'Lighting')`;
  const rowOf = label => `[...${lighting}.querySelectorAll('.side-row')].find(r => r.querySelector('.side-label')?.textContent === ${JSON.stringify(label)})`;
  const slide = (label, v) => browser.evaluate(`(input => { input.value = ${v}; input.dispatchEvent(new Event('input')); return true; })(${rowOf(label)}.querySelector('input'))`);
  const output = label => browser.evaluate(`${rowOf(label)}.querySelector('output').textContent`);
  const pick = text => browser.evaluate(`(() => { document.querySelector('.viewer:not(.bz, .tv) [aria-label="Light"]').click();
    [...document.querySelectorAll('.side-menu-item')].find(i => i.textContent === ${JSON.stringify(text)}).click(); return true; })()`);
  const preset = () => browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [aria-label="Light"]').value`);
  const press = (label, text) => browser.evaluate(`[...${rowOf(label)}.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(text)}).click(), true`);
  const changes = async (what, step) => {
    const was = await browser.evaluate(picture);
    await step();
    await pause(300);
    assert.notEqual(await browser.evaluate(picture), was, `${what}: the picture as before`);
  };
  // (the group, Ambient, Depth Fog and Outlines in it)
  assert.deepEqual(await browser.evaluate(`[...${lighting}.querySelectorAll(':scope > .side-row > .side-label')].map(l => l.textContent)`),
    ['Light', 'Direction', 'Colour', 'Turns With', 'Brightness', 'Ambient', 'Ambient Colour', 'Reflections', 'Occlusion', 'Depth Fog', 'Outlines', 'Light Size']);
  const sizeShown = () => browser.evaluate(`!${rowOf('Light Size')}.hidden`);
  assert.equal(await sizeShown(), false, 'Light Size: only with Shadows');
  const before = await browser.evaluate(picture);
  assert.equal(await preset(), 'studio');
  await changes('Front', () => pick('Front'));
  assert.equal(await preset(), 'front');
  await changes('Flat', () => pick('Flat'));
  assert.deepEqual([await preset(), await output('Ambient')], ['flat', '1.00']);
  await changes('Side', () => pick('Side'));
  assert.deepEqual([await preset(), await output('Ambient')], ['side', '0.40']);
  // The sphere: its spot dragged to the right edge, the light from the right (no preset then).
  await browser.evaluate(`${lighting}.scrollIntoView({ block: 'center' }), true`);
  const ball = await browser.evaluate(`(() => { const r = ${lighting}.querySelector('canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; })()`);
  await changes('Direction', () => browser.drag(ball[0], ball[1], ball[0] + ball[2] - 2, ball[1]));
  assert.equal(await preset(), '');
  // Its arrow keys turn the light alone: the view as it was (they had turned it as well).
  const placed = () => browser.evaluate(`JSON.stringify(window.vista.viewer.positions().map(p => [Math.round(p.x), Math.round(p.y)]))`);
  const still = await placed();
  await changes('the sphere\'s ←', () => browser.evaluate(`${lighting}.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })), true`));
  assert.equal(await placed(), still, 'the view turned with the light');
  // Turns With: Crystal, the light kept where it is (the picture as it was), then fixed to the crystal as the view
  // turns: along a, unlike Studio's light there.
  await pick('Studio');
  await pause(300);
  const studio = await browser.evaluate(picture);
  await press('Turns With', 'Crystal');
  await pause(300);
  assert.equal(await browser.evaluate(picture), studio, 'Crystal: the light where it was');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-view=a]').click(), true");
  await pause(1500);
  const fixed = await browser.evaluate(picture);
  await pick('Studio');
  await pause(300);
  assert.notEqual(await browser.evaluate(picture), fixed, 'the crystal\'s light, not the view\'s');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-view=reset]').click(), true");
  await pause(1500);
  await changes('Brightness', () => slide('Brightness', 1.3));
  // Shadows, from the side; then ambient occlusion (loaded when first wanted), in a larger image too.
  await pick('Side');
  await changes('Shadows', () => browser.evaluate(`${lighting}.querySelector('.side-option input').click(), true`));
  // (sharp at first; soft, as from a lamp of 6°)
  assert.deepEqual([await sizeShown(), await output('Light Size')], [true, '0.0°']);
  await changes('Light Size', () => slide('Light Size', 6));
  await changes('Occlusion', async () => { await slide('Occlusion', 1); await pause(2500); });
  assert.deepEqual(await browser.evaluate(`(c => [c.width, c.height])(window.vista.viewer.image(2))`),
    await browser.evaluate(`(s => [2 * s.clientWidth, 2 * s.clientHeight])(document.querySelector('.viewer:not(.bz, .tv) .viewer-stage'))`));
  // The light's colour (vista's picker), warm.
  await changes('Colour', async () => {
    await browser.evaluate(`${rowOf('Colour')}.querySelector('.colour-swatch').click(), true`);
    await browser.evaluate("(c => { c.value = '#ffd27f'; c.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^=\"HTML\"]'))");
  });
  await browser.key('Escape');
  // (and the light from all round's, cool)
  await changes('Ambient Colour', async () => {
    await browser.evaluate(`${rowOf('Ambient Colour')}.querySelector('.colour-swatch').click(), true`);
    await browser.evaluate("(c => { c.value = '#9fc4ff'; c.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^=\"HTML\"]'))");
  });
  await browser.key('Escape');
  // (what the glossy faces reflect: the room, then the studio from the light again)
  await changes('Reflections: Room', () => press('Reflections', 'Room'));
  await changes('Reflections: Studio', () => press('Reflections', 'Studio'));
  // Scene: the background black (the stage's, an image's corner too), then the floor under the structure.
  const scene = `[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-group')].find(g => g.querySelector('legend')?.textContent === 'Scene')`;
  const sceneRow = label => `[...${scene}.querySelectorAll('.side-row')].find(r => r.querySelector('.side-label')?.textContent === ${JSON.stringify(label)})`;
  await changes('Background', () => browser.evaluate(`[...${sceneRow('Background')}.querySelectorAll('button')].find(b => b.textContent === 'Black').click(), true`));
  assert.deepEqual(await browser.evaluate(`[...window.vista.viewer.image(1).getContext('2d').getImageData(2, 2, 1, 1).data]`), [0, 0, 0, 255]);
  assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('.viewer:not(.bz, .tv) .viewer-stage')).backgroundColor"), 'rgb(0, 0, 0)');
  await changes('Floor', () => browser.evaluate(`${sceneRow('Floor')}.querySelector('input').click(), true`));
  // (below every atom, whatever the view: square to the view's up, under the lowest atom along it, as the view changes)
  for (const view of ['a', 'b', 'c', 'reset']) {
    await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-view=${view}]').click(), true`);
    await pause(1500);
    const { floor, up, lowest } = JSON.parse(await browser.evaluate(`(() => {
      const floor = window.vista.viewer.floorPlace(), camera = window.vista.viewer.positions();
      const lowest = Math.min(...camera.map(atom => atom.at[0] * floor.up[0] + atom.at[1] * floor.up[1] + atom.at[2] * floor.up[2]));
      return JSON.stringify({ floor: floor.height, up: floor.up, lowest });
    })()`));
    assert.ok(lowest >= floor + 0.3, `along ${view}: the lowest atom's middle at ${lowest.toFixed(3)} Å, the floor at ${floor.toFixed(3)} Å (up ${up.map(x => x.toFixed(2))})`);
  }
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(400);
  assert.equal(await browser.evaluate(picture), before, 'Reset All: as it was');
  assert.equal(await preset(), 'studio');
  assert.equal(await sizeShown(), false, 'Reset All: Light Size hidden with Shadows');
  // (the GPU timed, as the first visit on a GPU does: ms a frame empty, plain, with Shadows, with both; the view as it was)
  const times = JSON.parse(await browser.evaluate('window.vista.viewer.timeGpu().then(times => JSON.stringify(times))'));
  assert.ok(times.empty >= 0 && ['plain', 'shadows'].every(key => times[key] > 0 && times[key] < 1000) && (times.both === null || times.both > 0), JSON.stringify(times));
  await pause(300);
  assert.equal(await browser.evaluate(picture), before, 'timed: as it was');
  assert.deepEqual(errors(browser.logs), []);
});

test('hiding by hand: a box, Hide (Delete), Undo, Hide Others (Shift+Delete), Show All; Box mode; kept with one\'s own files', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 2 * d[i + 1] + 3 * d[i + 2]; return sum; })()`;
  const facts = "document.querySelector('.viewer:not(.bz, .tv) [data-page=structure] .side-section:not(.side-selecting)').textContent";
  const factsBefore = await browser.evaluate(facts), before = await browser.evaluate(picture);
  const r = await browser.evaluate("(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }))(document.querySelector('.viewer:not(.bz, .tv) .viewer-stage canvas').getBoundingClientRect())");
  const mouse = (type, x, y, modifiers = 0, buttons = 0) => browser.send('Input.dispatchMouseEvent', { type, x, y, modifiers, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
  let midway = null;  // (the box as it is drawn: shown, and the atoms it would take ringed, the user's)
  const boxDrag = async (x1, y1, x2, y2, modifiers) => {
    await mouse('mouseMoved', x1, y1, modifiers);
    await mouse('mousePressed', x1, y1, modifiers, 1);
    for (let n = 1; n <= 6; n++) await mouse('mouseMoved', x1 + (x2 - x1) * n / 6, y1 + (y2 - y1) * n / 6, modifiers, 1);
    await pause(100);
    midway = { shown: await browser.evaluate("!document.querySelector('.viewer:not(.bz, .tv) .viewer-box').hidden"), picture: await browser.evaluate(picture) };
    await mouse('mouseReleased', x2, y2, modifiers, 0);
    await pause(300);
  };
  const head = "document.querySelector('.viewer:not(.bz, .tv) [data-page=structure] .side-selection .side-card-head')?.textContent ?? ''";
  const mode = "document.querySelector('.viewer:not(.bz, .tv) [data-mode].active')?.dataset.mode";
  const foot = "!document.querySelector('.viewer:not(.bz, .tv) [data-hiding]').hidden";
  assert.equal(await browser.evaluate(foot), false);
  // A Shift-drag box over the view's left half: its atoms chosen, counted, Multi-Select.
  const [x1, y1, x2, y2] = [r.left + 6, r.top + 6, (r.left + r.right) / 2, r.bottom - 6];
  await boxDrag(x1, y1, x2, y2, 8);
  const inBox = (await browser.evaluate('JSON.stringify(window.vista.viewer.positions())').then(JSON.parse)).filter(p => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2).length;
  const counted = Number((await browser.evaluate(head)).match(/^(\d+) Atoms/)?.[1]);
  assert.ok(counted >= inBox && inBox > 0, `the box's atoms: ${counted} chosen, ${inBox} in the cells within it`);
  assert.equal(await browser.evaluate(mode), 'multi');
  assert.ok(midway.shown && midway.picture !== before, 'the box drawn, its atoms ringed, as it was drawn');
  // Delete: hidden, in the image; Undo and Show All in the foot; the facts as they were.
  await browser.key('Delete');
  await pause(400);
  const hid = await browser.evaluate(picture);
  assert.ok(hid > before, `the picture lighter with them hidden: ${before} → ${hid}`);
  assert.equal(await browser.evaluate(foot), true);
  assert.equal(await browser.evaluate(facts), factsBefore, 'the analysis as it was');
  assert.equal(await browser.evaluate(head), '', 'nothing chosen once hidden');
  // Ctrl+Z: back.
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', modifiers: 2 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', modifiers: 2 });
  await pause(400);
  assert.equal(await browser.evaluate(picture), before, 'Undo: as it was');
  // An Mn clicked, Shift+Delete: every other atom hidden but its octahedron's F; then Show All.
  const at = JSON.parse(await browser.evaluate('JSON.stringify(window.vista.viewer.positions())'));
  const [cx, cy] = [at.reduce((t, p) => t + p.x, 0) / at.length, at.reduce((t, p) => t + p.y, 0) / at.length];
  const mn = at.filter(p => p.species === 'Mn').sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))[0];
  await mouse('mouseMoved', mn.x, mn.y);
  await mouse('mousePressed', mn.x, mn.y, 0, 1);
  await mouse('mouseReleased', mn.x, mn.y, 0, 0);
  await pause(300);
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', modifiers: 8 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', modifiers: 8 });
  await pause(400);
  const isolated = await browser.evaluate(picture);
  assert.ok(isolated > hid, `one MnF₆ alone, lighter still: ${hid} → ${isolated}`);
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-show-hidden]').click()");
  await mouse('mouseMoved', r.left + 3, r.top + 3);  // (a click off the atoms: the Mn, kept chosen by Hide Others, let go)
  await mouse('mousePressed', r.left + 3, r.top + 3, 0, 1);
  await mouse('mouseReleased', r.left + 3, r.top + 3, 0, 0);
  await pause(400);
  assert.equal(await browser.evaluate(picture), before, 'Show All: as it was');
  assert.equal(await browser.evaluate(foot), false);
  // Box mode: one plain drag chooses, then Multi-Select; the Hide button hides them.
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-mode=box]').click()");
  await boxDrag(x1, y1, x2, y2, 0);
  assert.ok(/^\d+ Atoms/.test(await browser.evaluate(head)));
  assert.equal(await browser.evaluate(mode), 'multi');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=structure] .side-actions button')].find(b => b.textContent === 'Hide').click()");
  await pause(400);
  assert.equal(await browser.evaluate(picture), hid, 'Hide: as Delete hid them');
  // Stage 2: a bond, then a polyhedron, chosen by clicking it (its card, Hide), and hidden alone, its atoms kept.
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-show-hidden]').click()");
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) button')].find(b => b.textContent.trim() === 'Bonds' && b.offsetParent).click()");
  await pause(500);
  const pointOf = head => browser.evaluate(`(() => {
    const r = document.querySelector('.viewer:not(.bz, .tv) .viewer-stage canvas').getBoundingClientRect(), found = [];
    for (let y = r.top + 40; y < r.bottom - 40; y += 5) for (let x = r.left + 40; x < r.right - 40; x += 5) {
      const html = window.vista.viewer.cardAt(x, y);
      if (html && ${head}.test(Object.assign(document.createElement('div'), { innerHTML: html }).querySelector('.side-card-head')?.textContent ?? '')) found.push({ x, y });
    }
    return found[Math.floor(found.length / 2)] ?? null;
  })()`);
  const kinds = () => browser.evaluate('window.vista.viewer.hiddenKeys().map(key => key[0] === "b" || key[0] === "p" ? key[0] : "a").sort().join("")');
  for (const [pattern, kind] of [['/^Mn\\d*–F\\d*/', 'b'], ['/Octahedron/', 'p']]) {
    const at_ = await pointOf(pattern);
    assert.ok(at_, `a point on a ${kind === 'b' ? 'bond' : 'polyhedron'}`);
    await mouse('mouseMoved', at_.x, at_.y);
    await mouse('mousePressed', at_.x, at_.y, 0, 1);
    await mouse('mouseReleased', at_.x, at_.y, 0, 0);
    await pause(300);
    assert.match(await browser.evaluate(head), kind === 'b' ? /Mn\d*–F/ : /Octahedron/);
    const was = await browser.evaluate(picture);
    await browser.key('Delete');
    await pause(400);
    assert.notEqual(await browser.evaluate(picture), was, 'hidden alone');
  }
  assert.equal(await kinds(), 'bp', 'a bond and a polyhedron hidden, no atom');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-show-hidden]').click()");
  await pause(300);
  // An example forgets: opened again, all shown.
  await show(browser, '01_MnF2_collinear.mcif');
  assert.equal(await browser.evaluate(foot), false, 'an example: nothing kept');
  // One's own file keeps it: dropped, an atom hidden, dropped again (the recent files' entry): still hidden.
  const cif = (await import('node:fs')).readFileSync('examples/COD_1000041_NaCl.cif', 'utf8');
  await drop(browser, 'mine.cif', cif);
  await pause(600);  // (kept with the recent files)
  const one = JSON.parse(await browser.evaluate('JSON.stringify(window.vista.viewer.positions()[0])'));
  await mouse('mouseMoved', one.x, one.y);
  await mouse('mousePressed', one.x, one.y, 0, 1);
  await mouse('mouseReleased', one.x, one.y, 0, 0);
  await pause(300);
  await browser.key('Delete');
  await pause(400);
  assert.equal((await browser.evaluate('window.vista.viewer.hiddenKeys()')).length, 1);
  await drop(browser, 'mine.cif', cif);
  await pause(300);
  assert.equal((await browser.evaluate('window.vista.viewer.hiddenKeys()')).length, 1, 'kept with the file');
  assert.equal(await browser.evaluate(foot), true);
  assert.deepEqual(errors(browser.logs), []);
});

test('a file dropped anywhere is shown, in place of the one before', { skip }, async () => {
  const text = (await import('node:fs')).readFileSync('examples/COD_1000041_NaCl.cif', 'utf8');
  await browser.evaluate(`(() => {
    const data = new DataTransfer();
    data.items.add(new File([${JSON.stringify(text)}], 'dropped.cif'));
    document.querySelector('main').dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  })()`);
  await browser.waitFor("window.vista.file?.name === 'dropped.cif' && document.querySelector('.viewer.ready')", { timeout: 20000 });
  assert.equal(await browser.evaluate("document.querySelectorAll('.viewer:not(.bz, .tv)').length"), 1);
  assert.deepEqual(await browser.evaluate('window.vista.data.species'), ['Na', 'Cl']);
  assert.deepEqual(errors(browser.logs), []);
});

test('a file that is not a CIF says so, and the structure shown stays', { skip }, async () => {
  await browser.evaluate(`(() => {
    const data = new DataTransfer();
    data.items.add(new File(['hello'], 'notes.txt'));
    document.querySelector('main').dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  })()`);
  await browser.waitFor("!document.getElementById('notice').hidden");
  assert.match(await browser.evaluate("document.getElementById('notice').textContent"), /notes\.txt: not a CIF file/);
  assert.deepEqual(await browser.evaluate('window.vista.data.species'), ['Na', 'Cl']);
});

// Back and Forward (the user's): each structure opened a step, the start page before the first; the side's page and
// the zone in the address, no steps of their own; the brand to the start page, a step too; a link opening its place
// again, the start page behind it.
test('Back and Forward through the structures opened, the address naming each, its page and its zone', { skip }, async () => {
  const state = () => browser.evaluate(`({ hash: location.hash, viewing: document.body.classList.contains('viewing'),
    page: document.querySelector('.viewer:not(.bz, .tv) .side-pages [data-page].active')?.dataset.page ?? null,
    zone: window.vista.turns?.turned() ?? null, length: history.length })`);
  const ready = (file, hash) => `window.vista.file?.name === '${file}' && document.querySelector('.viewer.ready') && location.hash === '${hash}'`;
  const move = async (how, until) => { await browser.evaluate(how); await browser.waitFor(until, { timeout: 20000 }); await pause(200); };
  const startPage = "!document.body.classList.contains('viewing') && location.hash === ''";
  await browser.goto(server.url);
  await browser.waitFor(`document.querySelector('#examples [data-file]')`);
  const before = (await state()).length;
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  assert.deepEqual(await state(), { hash: '#01_MnF2_collinear.mcif/symmetry', viewing: true, page: 'symmetry', zone: false, length: before + 1 });
  await show(browser, '09_Er2Ti2O7_psi2.mcif');
  await browser.evaluate("document.querySelector('.viewer-head [data-turn]').click()");
  assert.deepEqual(await state(), { hash: '#09_Er2Ti2O7_psi2.mcif/zone', viewing: true, page: 'structure', zone: true, length: before + 2 });
  await move('history.back()', ready('01_MnF2_collinear.mcif', '#01_MnF2_collinear.mcif/symmetry'));
  assert.equal((await state()).page, 'symmetry');
  await move('history.back()', startPage);
  await move('history.forward()', ready('01_MnF2_collinear.mcif', '#01_MnF2_collinear.mcif/symmetry'));
  await move("document.querySelector('.brand').click()", startPage);
  assert.equal((await state()).length, before + 2);
  await move('history.back()', ready('01_MnF2_collinear.mcif', '#01_MnF2_collinear.mcif/symmetry'));
  // A link: its structure, page and zone; Back, the start page.
  await browser.goto('about:blank');
  await browser.goto(`${server.url}#09_Er2Ti2O7_psi2.mcif/symmetry/zone`);
  await browser.waitFor(ready('09_Er2Ti2O7_psi2.mcif', '#09_Er2Ti2O7_psi2.mcif/symmetry/zone'), { timeout: 20000 });
  assert.deepEqual({ ...(await state()), length: 0 }, { hash: '#09_Er2Ti2O7_psi2.mcif/symmetry/zone', viewing: true, page: 'symmetry', zone: true, length: 0 });
  await move('history.back()', startPage);
  assert.deepEqual(errors(browser.logs), []);
});

for (const example of EXAMPLES) {
  test(`the example is shown: ${example.file}`, { skip }, async () => {
    await show(browser, example.file);
    const species = await browser.evaluate('window.vista.data.species.length');
    assert.equal(await browser.evaluate("document.querySelectorAll('.legend-item[data-index]').length"), species);
    assert.ok(await browser.evaluate(`${ink}(1)`) > 5000, 'the view is drawn');
    assert.ok(await browser.evaluate("document.querySelector('.viewer-side .structure-rows').textContent.includes('in the cell')"));
    await browser.screenshot(`${SCREENS}/${example.file.replace(/\.m?cif$/, '')}.png`);
    assert.deepEqual(errors(browser.logs), []);
  });
}

// (SrTiO3: a test's own file, no longer an example, dropped on the page)
const srtio3 = () => drop(browser, 'COD_7212245_SrTiO3.cif', readFileSync(new URL('fixtures/COD_7212245_SrTiO3.cif', import.meta.url), 'utf8'));

test('polyhedra by default around centres with at most 8 ligands: SrTiO3\'s TiO6, not SrO12', { skip }, async () => {
  await srtio3();
  const groups = "[...document.querySelectorAll('.viewer-side legend')].map(legend => legend.textContent)";
  assert.equal((await browser.evaluate(groups)).includes('Moments'), false);  // a plain CIF: no box for moments
  const centres = await browser.evaluate(`Object.fromEntries([...[...document.querySelectorAll('.side-row')]
    .find(row => row.querySelector('.side-label')?.textContent === 'Centres').querySelectorAll('label')]
    .map(label => [label.textContent.trim(), label.querySelector('input').checked]))`);
  assert.deepEqual(centres, { Sr: false, Ti: true });
});

// A file dropped (its name and text), and a new viewer ready for it.
async function drop(page, name, text) {
  await page.evaluate(`(() => {
    window.shownBefore = window.vista?.viewer ?? null;
    const data = new DataTransfer();
    data.items.add(new File([${JSON.stringify(text)}], ${JSON.stringify(name)}));
    document.querySelector('main').dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  })()`);
  await page.waitFor(`window.vista.file?.name === ${JSON.stringify(name)} && window.vista.viewer !== window.shownBefore && document.querySelector('.viewer.ready')`, { timeout: 20000 });
  await pause(150);
}
const sideRow = label => `[...document.querySelectorAll('.side-row')].find(row => row.querySelector('.side-label')?.textContent === ${JSON.stringify(label)})`;

test('the boundary: a fractional range along each edge, in place of whole cells', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  assert.ok((await browser.evaluate("[...document.querySelectorAll('.viewer-side legend')].map(legend => legend.textContent)")).includes('Moments'));
  await show(browser, 'COD_1000041_NaCl.cif');
  const count = 'window.vista.viewer.positions().length';
  assert.equal(await browser.evaluate(count), 27);  // NaCl's cell, faces, edges and corners included
  const along = (axis, lo, hi) => browser.evaluate(`(() => {
    const [least, most] = ${sideRow(`Along ${axis}`)}.querySelectorAll('input');
    least.value = '${lo}'; least.dispatchEvent(new Event('change'));
    most.value = '${hi}'; most.dispatchEvent(new Event('change'));
  })()`);
  await along('a', 0, 2);
  await browser.waitFor(`${count} === 45`);  // x at 0, ½, 1, 3/2, 2
  await along('a', 0, 0.5);
  await browser.waitFor(`${count} === 18`);
  await browser.evaluate(`(box => { box.value = '2'; box.dispatchEvent(new Event('change')); })(${sideRow('Along a')}.querySelector('input'))`);
  await browser.waitFor(`${count} === 36`);  // the least past the most: the two swapped, ½ to 2
  assert.equal(await browser.evaluate(`[...${sideRow('Along a')}.querySelectorAll('input')].map(box => box.value).join()`), '0.5,2');
  await along('a', -0.1, 1.1);
  await browser.waitFor(`${count} === 27`);  // just past the faces: the same atoms as the cell
  await along('a', 'x', 1);  // unreadable: the box goes back
  assert.equal(await browser.evaluate(`${sideRow('Along a')}.querySelector('input').value`), '-0.1');
  // − and + a whole cell at a time, at each box's sides; up to ten cells each way.
  await along('a', 0, 1);
  await browser.waitFor(`${count} === 27`);
  await browser.evaluate(`${sideRow('Along a')}.querySelectorAll('.side-step')[3].click()`);  // the most's +
  await browser.waitFor(`${count} === 45`);
  await along('a', -20, 20);
  assert.equal(await browser.evaluate(`[...${sideRow('Along a')}.querySelectorAll('input')].map(box => box.value).join()`), '-10,10');
  await along('a', 0, 1);
  await browser.waitFor(`${count} === 27`);
  // A chip in the legend: shown, faded, hidden, shown again.
  const chip = "document.querySelector('.legend-item')";
  const states = [];
  for (let n = 0; n < 3; n++) {
    await browser.evaluate(`${chip}.click()`);
    states.push(await browser.evaluate(`${chip}.classList.contains('ghost') ? 'faded' : ${chip}.classList.contains('off') ? 'hidden' : 'shown'`));
  }
  assert.deepEqual(states, ['faded', 'hidden', 'shown']);
  assert.equal(await browser.evaluate("Boolean(document.querySelector('.legend-item[data-moments]'))"), false);  // (NaCl: no moments)
  // An MCIF's Moments chip: the arrows shown, faded, hidden and back, as a species is.
  await show(browser, '01_MnF2_collinear.mcif');
  const moments = "document.querySelector('.legend-item[data-moments]')";
  const drawn = await browser.evaluate(`${ink}(1)`);
  const cycle = [];
  for (let n = 0; n < 3; n++) {
    await browser.evaluate(`${moments}.click()`);
    await pause(350);  // (the fade)
    cycle.push([await browser.evaluate(`${moments}.classList.contains('ghost') ? 'faded' : ${moments}.classList.contains('off') ? 'hidden' : 'shown'`), await browser.evaluate(`${ink}(1)`)]);
  }
  assert.deepEqual(cycle.map(([state]) => state), ['faded', 'hidden', 'shown']);
  assert.ok(cycle[1][1] < drawn, `hidden moments leave less ink: ${cycle[1][1]} against ${drawn}`);
  assert.equal(cycle[2][1], drawn);
  assert.deepEqual(errors(browser.logs), []);
});

// A wide line in the vector image (the user's: "something's funny if you do an export to SVG when you have some of the
// other annotations, like the arrow from the slab geometry… it gets weirdly squashed"): a line wider than 1 px is drawn
// on the screen by a mesh of one quad, and the image read it as that mesh: a black patch by the origin, and no line.
test('a vector image\'s wide lines: a slab\'s arrow its stem, head and name; the cells\' edges at any Line Width; no patch', { skip }, async () => {
  await show(browser, 'COD_1000041_NaCl.cif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const box = "[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group legend')].find(l => l.textContent === 'Unit Cells').parentElement";
  await browser.evaluate(`[...${box}.querySelectorAll('button')].find(b => b.textContent === 'Slab').click()`);
  await pause(400);
  const drawn = `(() => {
    const root = new DOMParser().parseFromString(window.vista.viewer.vector('#ffffff').svg, 'image/svg+xml').documentElement;
    const lines = [...root.querySelectorAll('#structure > path[stroke]')].map(line => ({ colour: line.getAttribute('stroke'), width: Number(line.getAttribute('stroke-width') ?? 1),
      long: (([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1))(line.getAttribute('d').match(/-?[\\d.]+/g).map(Number)) }));
    return JSON.stringify({ error: root.querySelectorAll('parsererror').length, stem: lines.filter(l => l.colour === '#1b1b1b' && l.width === 1.5).reduce((sum, l) => sum + l.long, 0),
      widths: [...new Set(lines.map(l => l.width))].sort((p, q) => p - q), lines: lines.length, heads: root.querySelectorAll('#structure g[clip-path]').length,
      // (a patch: a flat face, dark and not seen through; the slab's own faces are grey and nearly clear)
      patches: [...root.querySelectorAll('#structure > path[fill^="#"]')].filter(face => !face.hasAttribute('fill-opacity')).length,
      faces: root.querySelectorAll('#structure > path[fill-opacity]').length, text: [...root.querySelectorAll('#text text')].map(t => t.textContent).join(' ') });
  })()`;
  const slab = JSON.parse(await browser.evaluate(drawn));
  assert.equal(slab.error, 0);
  assert.ok(slab.stem > 30, `the arrow's stem, ${slab.stem.toFixed(0)} px of it, 1.5 px wide`);
  assert.equal(slab.heads, 1);  // (its head, a cone)
  assert.equal(slab.patches, 0);
  assert.ok(slab.faces >= 2, 'the slab\'s two faces');
  assert.ok(slab.text.includes('(001)'), slab.text);
  assert.deepEqual(slab.widths, [1, 1.5]);
  // The cells' edges at Line Width 3: lines 3 px wide (the stem with them), and still no patch.
  await browser.evaluate(`(input => { input.value = 3; input.dispatchEvent(new Event('input')); })(${sideRow('Line Width')}.querySelector('input[type=range]'))`);
  await pause(500);
  const wide = JSON.parse(await browser.evaluate(drawn));
  assert.ok(wide.widths.includes(3) && !wide.widths.includes(1.5), `widths ${wide.widths}`);
  assert.equal(wide.patches, 0);
  assert.ok(wide.lines >= slab.lines - 2, `${wide.lines} lines, of ${slab.lines}`);
});

// A rebuild costs what it draws, no more (the user's, FeF3's (111) slab: "it seems to be really taxing my computer"):
// build() had let the last build's materials go before making the new ones, and three.js drops a shader program with
// its last material, so every program (some twenty) was compiled and linked again each rebuild, and a slab's handle
// rebuilds at every move of the pointer; and the instanced meshes' own buffers were never freed.
test('a rebuild makes no shader program again and leaves no buffer behind: a slab\'s faces moved, and the cells\' ranges', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const box = "[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group legend')].find(l => l.textContent === 'Unit Cells').parentElement";
  const typed = (label, value) => browser.evaluate(`(input => { input.value = '${value}'; input.dispatchEvent(new Event('change')); })(${box}.querySelector('[aria-label="${label}"]'))`);
  // (what WebGL is asked for from here on: programs linked; buffers made, less those deleted)
  await browser.evaluate(`(() => {
    window.asked = { linked: 0, buffers: 0 };
    for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
      if (!proto || proto.counted) continue;
      proto.counted = true;
      const { linkProgram, createBuffer, deleteBuffer } = proto;
      proto.linkProgram = function (...args) { window.asked.linked++; return linkProgram.apply(this, args); };
      proto.createBuffer = function (...args) { window.asked.buffers++; return createBuffer.apply(this, args); };
      proto.deleteBuffer = function (...args) { if (args[0]) window.asked.buffers--; return deleteBuffer.apply(this, args); };
    }
  })()`);
  const asked = async () => { await pause(500); await browser.evaluate('window.vista.viewer.image(1), true'); return JSON.parse(await browser.evaluate('JSON.stringify(window.asked)')); };
  const count = 'window.vista.viewer.positions().length';
  // The cells' ranges, changed twelve times: the atoms change, nothing is linked, no buffer more at the end than at the start.
  const cells = await browser.evaluate(count);
  for (let round = 0; round < 6; round++) {
    await browser.evaluate(`(([least, most]) => { least.value = '${round % 2 ? 0 : -0.3}'; least.dispatchEvent(new Event('change')); most.value = '${round % 2 ? 1 : 1.3}'; most.dispatchEvent(new Event('change')); })(${sideRow('Along a')}.querySelectorAll('input'))`);
    await pause(60);
    if (round === 0) assert.ok(await browser.evaluate(count) > cells, 'more atoms within a wider range');
  }
  assert.deepEqual(await asked(), { linked: 0, buffers: 0 });
  // A slab along [111] (what it draws first is new: its faces, its arrow; counted from there), its faces moved twelve times.
  await browser.evaluate(`[...${box}.querySelectorAll('button')].find(b => b.textContent === 'Slab').click()`);
  await pause(300);
  await browser.evaluate(`[...${box}.querySelectorAll('.side-axes button')].find(b => b.textContent === '[111]').click()`);
  await asked();
  await browser.evaluate('window.asked = { linked: 0, buffers: 0 }');
  for (let round = 0; round < 6; round++) {
    await typed('Least along the normal', (0.3 + 0.02 * (round % 3)).toFixed(2));
    await typed('Most along the normal', (1.3 + 0.02 * (round % 2)).toFixed(2));
    await pause(60);
  }
  await typed('Least along the normal', '0.3');
  await typed('Most along the normal', '1.3');
  assert.deepEqual(await asked(), { linked: 0, buffers: 0 });
});

// A5: the boundary as a slab between two planes (hkl), in place of the cells' ranges. NaCl: a grid of atoms half the
// cell's edge apart, so each count is the grid's points within the slab.
test('a slab between two planes: its plane typed or picked by its normal (View\'s symmetry directions), its faces typed and dragged on the strip, wider across, Faces and Arrow off, Cells and Reset All', { skip }, async () => {
  await show(browser, 'COD_1000041_NaCl.cif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  const count = 'window.vista.viewer.positions().length';
  const box = "[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group legend')].find(l => l.textContent === 'Unit Cells').parentElement";
  const press = text => browser.evaluate(`[...${box}.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(text)}).click()`);
  const rows = () => browser.evaluate(`[...${box}.querySelectorAll('.side-row')].filter(r => !r.hidden).map(r => (r.querySelector('.side-label').textContent + ' ' + [...r.querySelectorAll('input[type=text]')].map(i => i.value).join(' ')).trim())`);
  const picks = () => browser.evaluate(`[...${box}.querySelectorAll('.side-axes button')].map(b => b.textContent + (b.classList.contains('active') ? '*' : '')).join(' ')`);
  const directions = () => browser.evaluate(`[...[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group legend')].find(l => l.textContent === 'Crystal Symmetry Directions').parentElement.querySelectorAll('button')].map(b => b.textContent).join(' ')`);
  const range = (label, lo, hi) => browser.evaluate(`(() => {
    const [least, most] = ${sideRow(label)}.querySelectorAll('input');
    least.value = '${lo}'; least.dispatchEvent(new Event('change'));
    most.value = '${hi}'; most.dispatchEvent(new Event('change'));
  })()`);
  const typed = (index, value) => browser.evaluate(`(input => { input.value = '${value}'; input.dispatchEvent(new Event('change')); })(${box}.querySelector('[aria-label="The plane’s ${index}"]'))`);
  const lattice = JSON.parse(await browser.evaluate('JSON.stringify(window.vista.structure.lattice)'));
  const edge = lattice[0][0];
  // (the grid's points within a slab: every point of half-whole fractions whose coordinates in the slab's frame are in its ranges)
  const within = (hkl, [across0, across1, normal]) => {
    const toFrame = la.inverse(la.transpose(slabFrame(lattice, hkl).edges)), ranges = [across0, across1, normal];
    const inside = point => la.apply(toFrame, point).every((x, n) => x > ranges[n][0] - 1e-5 && x < ranges[n][1] + 1e-5);
    let found = 0;
    for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) for (let k = -16; k <= 16; k++) if (inside(la.apply(la.transpose(lattice), [i / 2, j / 2, k / 2]))) found++;
    return { found, inside };
  };
  const drawn = async () => JSON.parse(await browser.evaluate('JSON.stringify(window.vista.viewer.positions().map(p => p.at))'));

  assert.equal(await browser.evaluate(count), 27);
  assert.deepEqual((await rows()).slice(0, 4), ['Boundary', 'Along a 0 1', 'Along b 0 1', 'Along c 0 1']);
  // Slab: the plane the crystal is most layered along ((001), before (100) and (010) as much so), one period thick from
  // the middle of a gap between its planes of atoms, two of the plane's cells (11.3 Å) across each way.
  await press('Slab');
  await browser.waitFor(`${count} === 50`);  // z = 1/2 and 1, 5 × 5 each
  assert.deepEqual((await rows()).slice(0, 5), ['Boundary', 'Plane (hkl) 0 0 1', 'Normal 0.25 1.25', 'Along [100] 0 2', 'Along [010] 0 2']);
  // (the normals to pick from: View's Crystal Symmetry Directions, named and ordered as there; the one chosen marked)
  assert.equal(await picks(), '[100] [010] [001]* [110] [11̄0] [101] [101̄] [011] [011̄] [111] [111̄] [11̄1] [11̄1̄]');
  assert.equal((await picks()).replace('*', ''), await directions());
  assert.equal(await browser.evaluate(`${box}.querySelector('.slab-thick').textContent`), `${edge.toFixed(2)} Å`);
  assert.equal(await browser.evaluate("document.querySelector('.viewer-labels .slab-name')?.textContent"), '(001)');
  // Its faces typed (in the planes' spacing d): one plane of atoms; wider across with a + (the user's: "a bigger plane").
  await range('Normal', 0.25, 0.75);
  await browser.waitFor(`${count} === 25`);
  assert.equal(await browser.evaluate(`${box}.querySelector('.slab-thick').textContent`), `${(edge / 2).toFixed(2)} Å`);
  await browser.evaluate(`${sideRow('Along [100]')}.querySelectorAll('.side-step')[3].click()`);  // the most's +
  await browser.waitFor(`${count} === 35`);
  assert.equal(await browser.evaluate(`[...${sideRow('Along [100]')}.querySelectorAll('input')].map(i => i.value).join()`), '0,3');
  await range('Along [100]', 0, 2);
  await browser.waitFor(`${count} === 25`);
  // A plane picked by its normal, [111]: (111), its own two lattice vectors across it; every atom drawn within it, and
  // every one within it drawn.
  await press('[111]');
  await pause(300);
  assert.deepEqual((await rows()).slice(1, 5), ['Plane (hkl) 1 1 1', 'Normal 0.25 1.25', 'Along [11̄0] 0 2', 'Along [011̄] 0 2']);
  assert.match(await picks(), /\[111\]\* /);
  const oblique = within([1, 1, 1], [[0, 2], [0, 2], [0.25, 1.25]]);
  const atoms = await drawn();
  assert.ok(atoms.length > 20 && atoms.every(oblique.inside), 'every atom drawn is within the slab');
  assert.equal(atoms.length, oblique.found);
  assert.equal(await browser.evaluate("document.querySelector('.viewer-labels .slab-name')?.textContent"), '(111)');
  // A plane typed: (110); indices that are not whole go back.
  await typed('l', 0);
  await pause(300);
  assert.deepEqual((await rows()).slice(1, 3), ['Plane (hkl) 1 1 0', 'Normal 0.25 1.25']);
  assert.match(await picks(), /\[110\]\* /);
  assert.equal((await drawn()).length, within([1, 1, 0], [[0, 2], [0, 2], [0.25, 1.25]]).found);
  await typed('l', '1/2');
  assert.equal((await rows())[1], 'Plane (hkl) 1 1 0');
  // The strip: its upper handle dragged goes where the pointer does (two-fifths of the way to the lower: 0.85), fewer
  // atoms drawn; dragged to within a few px of the middle of a gap between planes of atoms, it is caught there ((110)'s
  // planes are 0.5 d apart: gaps at 0.25, 0.75, 1.25); its arrow keys, a gap at a time.
  await browser.evaluate(`${box}.scrollIntoView({ block: 'center' })`);
  await pause(200);
  const handles = async () => JSON.parse(await browser.evaluate(`JSON.stringify([...${box}.querySelectorAll('.slab-handle circle')].map(c => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }))`));
  const most = async () => Number((await rows())[2].split(' ')[2]);
  const all = await browser.evaluate(count);
  const [lower, upper] = await handles();
  await browser.drag(upper[0], upper[1], upper[0] - 0.4 * (upper[0] - lower[0]), upper[1]);
  await pause(400);
  assert.ok(Math.abs(await most() - 0.85) < 0.02, `where the pointer is: ${await most()}`);
  assert.ok(await browser.evaluate(count) < all, 'a thinner slab: fewer atoms');
  await browser.evaluate(`${box}.querySelectorAll('.slab-handle')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
  await pause(300);
  assert.equal((await rows())[2], 'Normal 0.25 1.25');
  assert.equal(await browser.evaluate(count), all);
  const [, again] = await handles();
  await browser.drag(again[0], again[1], again[0] - 0.49 * (again[0] - lower[0]), again[1]);  // (to 0.76: caught at 0.75)
  await pause(400);
  assert.equal((await rows())[2], 'Normal 0.25 0.75');
  await browser.evaluate(`${box}.querySelectorAll('.slab-handle')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
  await pause(300);
  assert.equal((await rows())[2], 'Normal 0.25 1.25');
  // Faces and Arrow: each off, its marks gone from the view (the faces' tint, the arrow and its name).
  const tone = `(() => { const canvas = window.vista.viewer.image(1), pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0; for (let i = 0; i < pixels.length; i += 4) sum += 765 - pixels[i] - pixels[i + 1] - pixels[i + 2]; return sum; })()`;
  const check = (text, on) => browser.evaluate(`(input => { if (input.checked !== ${on}) input.click(); })([...${box}.querySelectorAll('label.side-option')].find(l => l.textContent.trim() === '${text}').querySelector('input'))`);
  const marked = await browser.evaluate(tone);
  await check('Faces', false);
  await pause(300);
  const plain = await browser.evaluate(tone);
  assert.ok(plain < marked, `the faces' tint gone: ${plain} against ${marked}`);
  await check('Arrow', false);
  await pause(300);
  assert.ok(await browser.evaluate(tone) < plain, 'the arrow gone');
  assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('.viewer-labels .slab-name')).display"), 'none');
  await check('Faces', true);
  await check('Arrow', true);
  await pause(300);
  assert.equal(await browser.evaluate(tone), marked);
  // Cells: the cell as it was, the slab's rows gone; Slab again: the slab as it was left.
  await press('Cells');
  await browser.waitFor(`${count} === 27`);
  assert.deepEqual((await rows()).slice(0, 4), ['Boundary', 'Along a 0 1', 'Along b 0 1', 'Along c 0 1']);
  assert.equal(await browser.evaluate("document.querySelector('.viewer-labels .slab-name')"), null);
  await press('Slab');
  await browser.waitFor(`${count} === ${all}`);
  assert.deepEqual((await rows()).slice(1, 3), ['Plane (hkl) 1 1 0', 'Normal 0.25 1.25']);
  // Reset All: the cells.
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await browser.waitFor(`${count} === 27`);
  assert.deepEqual((await rows()).slice(0, 4), ['Boundary', 'Along a 0 1', 'Along b 0 1', 'Along c 0 1']);
  // A hexagonal cell (quartz): the normals to pick from are View's directions still, each with its own plane, its normal
  // the way the direction points: [100]'s is (2 -1 0), [010]'s (-1 2 0).
  await show(browser, 'COD_1526860_SiO2_quartz.cif');
  await press('Slab');
  await pause(300);
  assert.equal((await picks()).replace('*', ''), await directions());
  assert.equal((await picks()).replace('*', ''), '[100] [010] [001] [110]');
  await press('[100]');
  await pause(300);
  assert.equal((await rows())[1], 'Plane (hkl) 2 -1 0');
  assert.match(await picks(), /^\[100\]\* /);
  await press('[010]');
  await pause(300);
  assert.equal((await rows())[1], 'Plane (hkl) -1 2 0');
  assert.match(await picks(), / \[010\]\* /);
  assert.deepEqual(errors(browser.logs), []);
});

// The user's, 2 December ("Weird stray bond for FeF3"): a slab of FeF₃ along (111), F and the polyhedra off, the
// nearest-neighbour bonds added. Two Fe just past the slab's sides are kept for an F within it that has no other Fe
// drawn (a lone ligand's centres: shown with the polyhedra); a set of bonds had drawn the bond between them, a stick
// with no atom at either end. Nothing is drawn far from the Fe within the slab.
test('a set of bonds draws none between atoms kept beyond the boundary: FeF3\'s (111) slab, F and polyhedra off', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const view = '.viewer:not(.bz, .tv)';
  const box = `[...document.querySelectorAll('${view} .side-group legend')].find(l => l.textContent === 'Unit Cells').parentElement`;
  const typed = (label, value) => browser.evaluate(`(input => { input.value = '${value}'; input.dispatchEvent(new Event('change')); })(${box}.querySelector('[aria-label="${label}"]'))`);
  await browser.evaluate(`[...${box}.querySelectorAll('button')].find(b => b.textContent === 'Slab').click()`);
  for (const index of 'hkl') await typed(`The plane’s ${index}`, 1);
  await typed('Least along the normal', 0.47);
  await typed('Most along the normal', 1.095);
  await typed('Most along the plane’s first vector', 1);
  await typed('Most along the plane’s second vector', 1);
  // The nearest-neighbour bonds (J1, 3.65 Å), from the Interactions page; F off (its chip, twice); the polyhedra off.
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  await browser.waitFor("document.querySelectorAll('.inter-list tr[data-orbit]').length > 1");
  await browser.evaluate("[...document.querySelectorAll('.inter-list tr[data-orbit]')].sort((p, q) => parseFloat(p.cells[1].textContent) - parseFloat(q.cells[1].textContent))[0].click()");
  await browser.evaluate("[...document.querySelectorAll('.inter-chosen button')].find(b => b.textContent === '+ Add Bonds').click()");
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");  // (the Interactions page marks its chosen bonds in the view)
  await browser.evaluate(`(chip => { chip.click(); chip.click(); })([...document.querySelectorAll('${view} .legend-item')].find(c => c.textContent.trim() === 'F'))`);
  await browser.evaluate(`(button => { if (button.getAttribute('aria-pressed') === 'true') button.click(); })(document.querySelector('${view} [data-polyhedra]'))`);
  for (const mark of ['Edges', 'Axes', 'Faces', 'Arrow']) await browser.evaluate(`(input => { if (input.checked) input.click(); })([...${box}.querySelectorAll('label.side-option')].find(l => l.textContent.trim() === '${mark}').querySelector('input'))`);
  // (and the moments' sphere in the corner: Common Origin)
  await browser.evaluate("(input => { if (input?.checked) input.click(); })([...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Common Origin')?.querySelector('input'))");
  // Seen along the slab's normal: one kagome layer and the Fe over its triangles.
  await browser.evaluate(`(row => { row.querySelectorAll('input').forEach(input => { input.value = 1; input.dispatchEvent(new Event('change', { bubbles: true })); }); row.querySelector('button').click(); })(${sideRow('Normal to (hkl)')})`);
  await pause(1500);
  const found = JSON.parse(await browser.evaluate(`(() => {
    // (the image first: it settles the view, a turn or a fit still under way; then the atoms' places in that view)
    const canvas = window.vista.viewer.image(1), pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const iron = window.vista.viewer.positions().filter(p => p.species === 'Fe');
    const stage = document.querySelector('${view} .viewer-stage canvas').getBoundingClientRect();
    const scale = canvas.width / stage.width, within = iron.filter(p => !p.outer).map(p => [(p.x - stage.left) * scale, (p.y - stage.top) * scale]);
    const margin = 45 * scale;  // (an atom's sphere and its moment's arrow)
    const [x0, x1, y0, y1] = [Math.min(...within.map(p => p[0])) - margin, Math.max(...within.map(p => p[0])) + margin, Math.min(...within.map(p => p[1])) - margin, Math.max(...within.map(p => p[1])) + margin];
    let stray = 0, ink = 0;
    const drawn = [Infinity, -Infinity, Infinity, -Infinity];  // (the ink's own box, for the message)
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const i = 4 * (y * canvas.width + x);
      if (pixels[i] > 235 && pixels[i + 1] > 235 && pixels[i + 2] > 235) continue;
      ink++;
      drawn[0] = Math.min(drawn[0], x); drawn[1] = Math.max(drawn[1], x); drawn[2] = Math.min(drawn[2], y); drawn[3] = Math.max(drawn[3], y);
      if (x < x0 || x > x1 || y < y0 || y > y1) stray++;
    }
    return JSON.stringify({ iron: iron.length, outer: iron.filter(p => p.outer).length, ink, stray, drawn, box: [x0, x1, y0, y1].map(Math.round), size: [canvas.width, canvas.height] });
  })()`));
  assert.equal(found.outer, 2, 'two Fe kept beyond the slab, for an F within it');
  assert.equal(found.iron - found.outer, 16);
  assert.ok(found.ink > 5000, `the layer drawn: ${found.ink} px`);
  assert.equal(found.stray, 0, `nothing drawn away from the Fe within the slab: ink over ${found.drawn}, the Fe's box ${found.box}, of ${found.size}`);
  assert.deepEqual(errors(browser.logs), []);
});

test('ellipsoids, where the file gives ADPs, at a probability; none offered where it gives none', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const ellipsoids = `[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Ellipsoids').querySelector('input')`;
  assert.equal(await browser.evaluate(`${ellipsoids}.disabled`), true);  // (offered, greyed out: MnF2 gives no ADPs)
  const cif = (await import('node:fs')).readFileSync('tests/fixtures/adp.cif', 'utf8');
  await drop(browser, 'adp.cif', cif);
  assert.equal(await browser.evaluate(`getComputedStyle(${sideRow('Probability')}).display`), 'none');
  const spheres = await browser.evaluate(`${ink}(1)`);
  assert.equal(await browser.evaluate(`${ellipsoids}.disabled`), false);
  await browser.evaluate(`${ellipsoids}.click()`);
  assert.notEqual(await browser.evaluate(`getComputedStyle(${sideRow('Probability')}).display`), 'none');
  await pause(200);
  const drawn = await browser.evaluate(`${ink}(1)`);
  assert.ok(drawn < spheres, `ellipsoids at 50 % (U ~ 0.01 Å²) are smaller than the spheres: ${drawn} against ${spheres} pixels`);
  await browser.screenshot(`${SCREENS}/ellipsoids.png`);
  assert.deepEqual(errors(browser.logs), []);
});

test('a centre\'s card: its polyhedron measured, and its bond-valence sum (SrTiO3\'s Ti⁴⁺)', { skip }, async () => {
  await srtio3();
  const ti = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Ti').sort((p, q) => p.depth - q.depth)[0]`);
  await browser.click(ti.x, ti.y);
  await browser.waitFor("document.querySelector('.side-selection').textContent.includes('Bond Valence Sum')");
  const text = await browser.evaluate("document.querySelector('.side-selection').innerText");
  assert.match(text, /Distortion Index\s+0\.00000/);
  assert.match(text, /Quadratic Elongation\s+1\.0000/);
  assert.match(text, /Bond Valence Sum\s+4\.1\d\d \(Ti4\+\)/);
  assert.deepEqual(errors(browser.logs), []);
});

test('an atom\'s card shows after a moment under the mouse', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const [atom] = await browser.evaluate(frontAtoms);
  await browser.hover(atom.x, atom.y);
  await pause(60);
  assert.ok(await browser.evaluate("document.querySelector('.atom-tip').hidden"), 'not at once');
  await browser.hover(atom.x + 1, atom.y);
  await pause(400);
  assert.ok(!(await browser.evaluate("document.querySelector('.atom-tip').hidden")), 'after 180 ms');
  assert.match(await browser.evaluate("document.querySelector('.atom-tip').textContent"), new RegExp(atom.label));
  await browser.hover(5, 5);
  await pause(50);
  assert.ok(await browser.evaluate("document.querySelector('.atom-tip').hidden"), 'gone off the atoms');
});

// How far an image of the view is from what the screen shows: the stage captured, both compared pixel by pixel in
// the page; the share of pixels that differ by more than a quarter of the range in any channel.
async function unlike(page, canvas = '.viewer-stage canvas', image = 'window.vista.viewer.image(1)') {
  const box = await page.evaluate(`(r => ({ x: r.x, y: r.y, width: r.width, height: r.height }))(document.querySelector('${canvas}').getBoundingClientRect())`);
  const clip = { x: Math.ceil(box.x), y: Math.ceil(box.y), width: Math.floor(box.width) - 1, height: Math.floor(box.height) - 1 };
  const shot = await page.capture(clip);
  return page.evaluate(`(async () => {
    const screen = new Image();
    screen.src = ${JSON.stringify(shot)};
    await screen.decode();
    const stage = document.querySelector('${canvas}').getBoundingClientRect();
    const image = ${image};
    const canvas = Object.assign(document.createElement('canvas'), { width: screen.width, height: screen.height });
    const context = canvas.getContext('2d');
    // (the image from the canvas's top left, the screenshot from the whole pixel at or after it)
    context.drawImage(image, ${clip.x} - stage.x, ${clip.y} - stage.y, screen.width, screen.height, 0, 0, screen.width, screen.height);
    const ours = context.getImageData(0, 0, screen.width, screen.height).data;
    context.clearRect(0, 0, screen.width, screen.height);
    context.drawImage(screen, 0, 0);
    const theirs = context.getImageData(0, 0, screen.width, screen.height).data;
    let differ = 0;
    for (let i = 0; i < ours.length; i += 4) {
      if (Math.max(Math.abs(ours[i] - theirs[i]), Math.abs(ours[i + 1] - theirs[i + 1]), Math.abs(ours[i + 2] - theirs[i + 2])) > 64) differ++;
    }
    return differ / (ours.length / 4);
  })()`);
}

test('two atoms clicked are measured, and the image is what the screen shows, labels and all', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const [first, second] = await browser.evaluate(frontAtoms);
  await browser.click(first.x, first.y);
  await browser.click(second.x, second.y);
  await browser.waitFor("document.querySelectorAll('.measure-label').length === 1");
  assert.match(await browser.evaluate("document.querySelector('.measure-label').textContent"), /^\d+\.\d{3} Å$/);
  assert.match(await browser.evaluate("document.querySelector('.side-selection').textContent"), /Distance/);
  await browser.evaluate("[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Labels').querySelector('input').click()");
  await browser.waitFor("document.querySelectorAll('.atom-label').length > 0");
  await browser.evaluate("document.querySelector('.viewer-classes').hidden = true");  // (no sublattices here)
  await browser.hover(5, 5);  // the card away: it is not part of the image
  await pause(200);
  const share = await unlike(browser);
  await browser.screenshot(`${SCREENS}/measured.png`);
  assert.ok(share < 0.002, `the image differs from the screen in ${(100 * share).toFixed(2)}% of its pixels`);
  // Without the HTML drawn in, the labels and the distance would be missing: the comparison would see it.
  // And in the vector image (the user's, 5 December: "it draws the text for the angle and the text for the distance,
  // but it doesn't draw the dotted line or the circles"): a ring about each chosen atom, the dashed line between them,
  // and the distance turned along it, as on the screen.
  const marked = JSON.parse(await browser.evaluate(`(() => { const root = new DOMParser().parseFromString(window.vista.viewer.vector('#ffffff').svg, 'image/svg+xml').documentElement;
    const turned = /rotate\\((-?[\\d.]+)deg\\)/.exec(document.querySelector('.measure-label span').style.transform)?.[1];
    return JSON.stringify({ rings: root.querySelectorAll('circle[fill="none"]').length, dashed: root.querySelectorAll('path[stroke-dasharray]').length,
      word: [...root.querySelectorAll('text')].find(t => / Å$/.test(t.textContent))?.getAttribute('transform')?.split(' ')[0], turned }); })()`));
  assert.deepEqual([marked.rings, marked.dashed, marked.word], [2, 1, `rotate(${Number(marked.turned)}`], JSON.stringify(marked));
  assert.deepEqual(errors(browser.logs), []);
});

// The vector image in perspective (the user's, 5 December: "The SVG should follow the view. That's the whole point."):
// drawn from the camera, as the screen is. The file drawn into a canvas and laid on the screen's picture: what is
// drawn on either (darker than 250 of 255), on one and not the other under 1 % of it (MnF2 with its bonds, 0.2 %;
// the screen's picture moved 2 px, 2.4 %: the measure is that sharp). The atoms' axes and the moments' globe in the
// corners left out. And the nearer atoms larger: the whole atoms' circles of one colour not all one size.
test('a vector image in perspective: drawn from the camera, as the screen is, the nearer atoms larger', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const view = '.viewer:not(.bz, .tv)';
  await browser.evaluate(`document.querySelector('${view} [data-bonds]').click()`);
  await browser.evaluate(`document.querySelector('${view} [data-projection=perspective]').click()`);
  await pause(800);
  const laid = JSON.parse(await browser.evaluate(`(async () => {
    const shot = window.vista.viewer.image(1), { svg } = window.vista.viewer.vector('#ffffff'), picture = new Image();
    picture.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await picture.decode();
    const [w, h] = [shot.width, shot.height], canvas = () => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    const [screen, file] = [canvas(), canvas()];
    screen.drawImage(shot, 0, 0);
    file.fillStyle = '#fff';
    file.fillRect(0, 0, w, h);
    file.drawImage(picture, 0, 0, w, h);
    const [a, b] = [screen, file].map(pen => pen.getImageData(0, 0, w, h).data);
    const dark = (d, n) => 0.299 * d[n] + 0.587 * d[n + 1] + 0.114 * d[n + 2] < 250;
    let [apart, either, moved, eitherMoved] = [0, 0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 2; x < w; x++) {
      if ((y < 130 && x > w - 130) || (y > h - 130 && x < 130)) continue;
      const n = 4 * (y * w + x), [p, q, r] = [dark(a, n), dark(b, n), dark(a, n - 8)];
      if (p || q) either++;
      if (p !== q) apart++;
      if (r || q) eitherMoved++;
      if (r !== q) moved++;
    }
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, fills = new Map();
    for (const shape of root.querySelectorAll('#structure > circle[fill^="url(#b"], #structure > ellipse[fill^="url(#b"]')) {
      const fill = shape.getAttribute('fill'), r = Number(shape.getAttribute('r') ?? shape.getAttribute('rx'));
      fills.set(fill, [...(fills.get(fill) ?? []), r]);
    }
    return JSON.stringify({ apart: apart / either, moved: moved / eitherMoved, size: [w, h], spread: [...fills.values()].map(radii => Math.max(...radii) / Math.min(...radii)) });
  })()`));
  assert.ok(laid.apart < 0.01 && laid.moved > 0.015, `${(100 * laid.apart).toFixed(2)} % apart, ${(100 * laid.moved).toFixed(2)} % moved 2 px (${laid.size})`);
  assert.ok(laid.spread.length >= 1 && laid.spread.every(ratio => ratio > 1.1), `${laid.spread}`);  // (F's, 1.27: Mn's are all cut by the octahedra's faces)
});

// A24: the view as a vector image, an SVG of shapes (src/viewer/vector.js), from the Save card's Format.
test('a vector image: the Save card\'s SVG; every atom a shaded circle, sticks and arrows shaded, faces, the axes\' letters as text', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const view = '.viewer:not(.bz, .tv)';
  await browser.evaluate(`document.querySelector('${view} [data-bonds]').click()`);
  await pause(400);
  const made = JSON.parse(await browser.evaluate(`(() => {
    const { svg, shapes, cuts } = window.vista.viewer.vector('#ffffff');
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml'), root = parsed.documentElement;
    const count = selector => root.querySelectorAll(selector).length;
    // (the atoms' places: a whole atom's circle; an atom in pieces by its own gradient, set down 0.28 r left of its
    // middle and 0.36 r above, reaching 1.4 r)
    const places = new Set([...[...root.querySelectorAll('#structure circle')].map(c => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]),
      ...[...root.querySelectorAll('radialGradient[gradientUnits]')].map(g => { const r = Number(g.getAttribute('r')) / 1.4; return [Number(g.getAttribute('cx')) + 0.28 * r, Number(g.getAttribute('cy')) + 0.36 * r]; })]
      .map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)));
    return JSON.stringify({ root: root.nodeName, error: count('parsererror'), size: [root.getAttribute('width'), root.getAttribute('height')], shapes, cuts, bytes: svg.length,
      places: places.size, cut: count('#structure > path[fill^="url(#g"]'), balls: count('radialGradient:not([gradientUnits])'), sticks: count('linearGradient'), cones: count('#structure g[clip-path]'),
      clipped: count('#structure circle[clip-path]'),
      // (flat ends drawn as discs: the tails of the arrows that point away, the bases of their heads)
      discs: count('#structure ellipse'),
      // (the arrows' heads' shading: the one fan, and a use of it a head)
      fans: [count('defs > g[id=k]'), count('defs > g[id=k] path'), count('#structure use')],
      // (outlines written as arcs: the cut atoms' clips, the sticks)
      arcs: [[...root.querySelectorAll('#structure > path[fill^="url(#g"]')], [...root.querySelectorAll('#structure > path[fill^="url(#s"]')]].map(paths => paths.filter(p => /a[\\d.]/.test(p.getAttribute('d'))).length),
      faces: count('#structure path[fill-opacity]'), tones: new Set([...root.querySelectorAll('#structure path[fill-opacity]')].map(face => face.getAttribute('fill'))).size, lines: count('#structure path[stroke]'), text: [...root.querySelectorAll('#text text')].map(t => t.textContent).join(''),
      // (lines that end at an atom's middle: a cell's edge at its corner's Mn, an octahedron's at its F)
      ends: [...root.querySelectorAll('#structure path[stroke]')].filter(line => { const [x1, y1, x2, y2] = line.getAttribute('d').match(/-?[\d.]+/g).map(Number);
        return [...places].some(place => { const [x, y] = place.split(',').map(Number); return Math.hypot(x - x1, y - y1) < 1 || Math.hypot(x - x2, y - y2) < 1; }); }).length,
      background: root.querySelector('rect')?.getAttribute('fill'), title: root.querySelector('title')?.textContent,
      stage: [document.querySelector('${view} .viewer-stage').clientWidth, document.querySelector('${view} .viewer-stage').clientHeight],
      atoms: window.vista.viewer.positions().length }); })()`));
  assert.equal(made.root, 'svg');
  assert.equal(made.error, 0);
  assert.deepEqual(made.size.map(Number), made.stage);  // (the stage's size, px)
  assert.ok(made.places >= made.atoms, `${made.places} atoms' circles for the cell's ${made.atoms} (and the ligands beyond it)`);
  assert.equal(made.balls, 2);  // (a gradient a colour: Mn's and F's)
  assert.ok(made.sticks > 20 && made.cones === 9, `${made.sticks} sticks' gradients, ${made.cones} arrows' heads`);  // (a moment an atom: eight corners and the centre)
  assert.deepEqual(made.fans, [1, 32, 9]);  // (drawn once, 32 wedges; placed on each of the nine heads)
  assert.ok(made.discs > 0, 'an arrow\'s open end towards the eye: a disc');
  assert.ok(made.faces >= 72, `${made.faces} faces' pieces of nine octahedra`);
  assert.ok(made.tones >= 4, `${made.tones} tones`);  // (lit, each by how far it faces the light: the user's "flat shading mostly")
  assert.ok(made.lines >= 12, `${made.lines} lines: the cell's edges and the polyhedra's`);
  assert.equal(made.ends, 0);  // (a line stops where it enters an atom: none is drawn to an atom's middle, across it)
  assert.ok(made.cut > 0 && made.cuts > 0, 'atoms the faces pass through, cut');
  assert.equal(made.clipped, 0);  // (a piece of an atom: a path of its own, filled from the atom's gradient; no circle clipped)
  assert.ok(made.arcs[0] > 0.9 * made.cut && made.arcs[1] > 0, `${made.arcs[0]} of ${made.cut} cut atoms' outlines in arcs, ${made.arcs[1]} sticks'`);
  assert.equal(made.text, 'abc');
  assert.equal(made.background, '#ffffff');
  assert.equal(made.title, '01_MnF2_collinear');  // (the file's name, as the saved file's)
  // The Save card: Format, Raster, Vector or Drawing (the user's, 5 December: "It should probably be raster or
  // vector"); Resolution a Raster's alone; Save as each kind of file: a Raster's PNG or TIFF, a Vector's PDF or SVG.
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  const card = "document.querySelector('.save-card')";
  const rows = `[...${card}.querySelectorAll('.side-row')].filter(r => !r.hidden).map(r => r.querySelector('.side-label').textContent + ': ' + [...r.querySelectorAll('button')].filter(b => !b.hidden).map(b => b.textContent + (b.classList.contains('active') ? '*' : '')).join(' '))`;
  const actions = `[...${card}.querySelectorAll('.side-actions button')].filter(b => b.getClientRects().length).map(b => b.textContent)`;  // (those on the screen)
  assert.deepEqual(await browser.evaluate(rows), ['Format: Raster* Vector Drawing', 'Resolution: 1× 2×* 4×', 'Background: As Shown* None']);
  assert.deepEqual(await browser.evaluate(actions), ['Save as PNG', 'Save as TIFF']);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Vector').click()`);
  assert.deepEqual(await browser.evaluate(rows), ['Format: Raster Vector* Drawing', 'Shading: Gradient* Flat', 'Size: Screen Page Column*', 'Show: ']);
  assert.deepEqual(await browser.evaluate(actions), ['Save as PDF', 'Save as SVG']);
  // An SVG's look (the user's, 5 December): Shading, Gradient or Flat; Highlight (a white dot on each atom), with
  // either; Background, unchecked: none behind it (the user's: "by default have it unchecked, and only add the
  // background if it's checked").
  const highlight = `${card}.querySelector('.save-checks')`, checks = `[...${highlight}.querySelectorAll('label')].map(label => [label.textContent, label.querySelector('input').checked])`;
  assert.equal(await browser.evaluate(`${highlight}.closest('.side-row').hidden`), false);
  assert.deepEqual(await browser.evaluate(checks), [['Highlight', false], ['Background', false]]);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Flat').click()`);
  assert.equal(await browser.evaluate(`${highlight}.closest('.side-row').hidden`), false);
  await browser.evaluate(`${highlight}.querySelector('input').click()`);
  // (each file saved kept, the hook wrapped once a page: wrapped again, each kept twice)
  await browser.evaluate(`(window.saved = [], window.blobs = [], HTMLAnchorElement.prototype.click = function () { window.saved.push([this.download, this.href.slice(0, 5)]); },
    URL.createObjectURL = window.keeping ??= (made => blob => (window.blobs.push(blob), made(blob)))(URL.createObjectURL))`);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as SVG').click()`);
  await pause(300);
  assert.deepEqual(await browser.evaluate('window.saved'), [['01_MnF2_collinear.svg', 'blob:']]);
  assert.equal(await browser.evaluate(card), null);
  // (a column wide, as the Drawing's Size (the user's, 5 December: "It's mainly just for the annotations and
  // things"): 8.6 cm, the axes' letters k times as large, k a pixel of the screen's at 0.5 pt)
  const columned = JSON.parse(await browser.evaluate(`window.blobs[0].text().then(svg => { const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    return JSON.stringify({ width: root.getAttribute('width'), sizes: [...root.querySelectorAll('#text text')].map(t => Number(t.getAttribute('font-size'))), stage: document.querySelector('${view} .viewer-stage').clientWidth,
      back: root.querySelector('rect[width="100%"]')?.getAttribute('fill') ?? null }); })`));
  assert.equal(columned.back, null);  // (Background unchecked: nothing behind it)
  const k = Math.max(1, 0.5 / (8.6 / 2.54 * 72 / columned.stage));
  assert.equal(columned.width, '8.6cm');
  assert.ok(k > 1.2 && columned.sizes.length === 3 && columned.sizes.every(size => Math.abs(size - 16 * k) < 0.01), `${columned.sizes} ${k}`);
  // (and as a PDF at Screen, Background checked: one page, the stage's size at 0.75 pt to the px, the axes' letters
  // words in Times; the view's white behind it, the page's rectangle the first thing in its content)
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Screen').click()`);
  await browser.evaluate(`[...${highlight}.querySelectorAll('label')].find(label => label.textContent === 'Background').querySelector('input').click()`);
  assert.deepEqual(await browser.evaluate(checks), [['Highlight', true], ['Background', true]]);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as PDF').click()`);
  await browser.waitFor('window.saved.length === 2');
  const paper = JSON.parse(await browser.evaluate(`window.blobs[1].arrayBuffer().then(b => { const text = new TextDecoder('latin1').decode(b), stage = document.querySelector('${view} .viewer-stage');
    return JSON.stringify({ name: window.saved[1][0], type: window.blobs[1].type, head: text.slice(0, 8), tail: text.trim().slice(-5), box: /\\/MediaBox \\[([^\\]]*)\\]/.exec(text)?.[1],
      stage: [stage.clientWidth, stage.clientHeight], fonts: [...text.matchAll(/\\/BaseFont \\/([\\w-]+)/g)].map(m => m[1]) }); })`));
  assert.deepEqual([paper.name, paper.type, paper.head, paper.tail, paper.fonts], ['01_MnF2_collinear.pdf', 'application/pdf', '%PDF-1.4', '%%EOF', ['Times-Italic']]);
  assert.equal(paper.box, `0 0 ${paper.stage.map(v => Math.round(750 * v) / 1000).join(' ')}`);
  const backed = await browser.evaluate(`window.blobs[1].arrayBuffer().then(b => { const bytes = new Uint8Array(b), text = Array.from(bytes, c => String.fromCharCode(c)).join('');
    const stream = bytes.slice(text.indexOf('stream\\n') + 7, text.indexOf('\\nendstream'));
    return new Response(new Blob([stream]).stream().pipeThrough(new DecompressionStream('deflate'))).text(); })`);
  assert.match(backed, /^[\d. -]+ cm\n4 M\nq\n1 1 1 rg\n0 0 m\n/);
  // (the file saved as chosen: no gradient, a dot on each atom drawn)
  const flat = JSON.parse(await browser.evaluate(`window.blobs[0].text().then(svg => { const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    return JSON.stringify({ gradients: root.querySelectorAll('radialGradient, linearGradient').length, dots: root.querySelectorAll('#structure circle[fill="#fff"]').length }); })`));
  assert.ok(flat.gradients === 0 && flat.dots >= made.atoms, JSON.stringify(flat));
  // The view's Outlines (Display's Lighting) drawn too: round the atoms (outside the rim), the bonds and the arrows,
  // as on the screen.
  const outlines = value => browser.evaluate(`(input => { input.value = ${value}; input.dispatchEvent(new Event('input')); return true; })([...document.querySelectorAll('${view} [data-page=display] .side-row')].find(r => r.querySelector('.side-label')?.textContent === 'Outlines').querySelector('input'))`);
  await outlines(0.04);
  await pause(400);
  const inked = JSON.parse(await browser.evaluate(`(() => { const root = new DOMParser().parseFromString(window.vista.viewer.vector('#ffffff').svg, 'image/svg+xml').documentElement;
    return JSON.stringify({ atoms: root.querySelectorAll('#structure .a, #structure .r').length, bonds: root.querySelectorAll('#structure .o').length, style: root.querySelector('style')?.textContent,
      heads: [...root.querySelectorAll('#structure g[clip-path]')].filter(g => g.previousElementSibling?.classList.contains('o')).length }); })()`));
  assert.ok(inked.atoms >= made.atoms && inked.bonds > 20, JSON.stringify(inked));
  assert.equal(inked.heads, 9);  // (the arrows outlined too, on the screen and so here: the user's)
  assert.match(inked.style, /\.r,\.a\{stroke-width:[\d.]+\}\.i\{stroke-width:[\d.]+\}/);  // (and ink under each atom's edge)
  await outlines(0);
  await pause(300);
  // (a Raster as a TIFF: 2× the stage, deflated)
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Gradient').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Raster').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as TIFF').click()`);
  await browser.waitFor('window.saved.length === 3');
  const tiff = JSON.parse(await browser.evaluate(`window.blobs[2].arrayBuffer().then(b => { const view = new DataView(b), at = view.getUint32(4, true), tags = {};
    for (let n = 0; n < view.getUint16(at, true); n++) { const e = at + 2 + 12 * n, type = view.getUint16(e + 2, true); tags[view.getUint16(e, true)] = type === 3 ? view.getUint16(e + 8, true) : view.getUint32(e + 8, true); }
    const stage = document.querySelector('${view} .viewer-stage');
    return JSON.stringify({ name: window.saved[2][0], order: view.getUint16(0, true), size: [tags[256], tags[257]], compression: tags[259], stage: [stage.clientWidth, stage.clientHeight] }); })`));
  assert.deepEqual([tiff.name, tiff.order, tiff.size, tiff.compression], ['01_MnF2_collinear.tiff', 0x4949, tiff.stage.map(v => 2 * v), 8]);
  assert.deepEqual(errors(browser.logs), []);
  assert.deepEqual(errors(browser.logs), []);
});

test('a drawing: the Save card\'s Drawing; ink on white, every atom hatched in circles, the Mn dark and the F light, named in a key, the cell\'s hidden edges dashed; Flat and Stipple, every atom and face dotted; a column wide; previewed', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const view = '.viewer:not(.bz, .tv)';
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  const card = "document.querySelector('.save-card')";
  const rows = `[...${card}.querySelectorAll('.side-row')].filter(r => !r.hidden).map(r => r.querySelector('.side-label').textContent + ': ' + [...r.querySelectorAll('button')].filter(b => !b.hidden).map(b => b.textContent + (b.classList.contains('active') ? '*' : '')).join(' '))`;
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Drawing').click()`);
  // (none of the other choices but its own (the user's, 5 December): Shading, Gradient or Flat; Fill, Hatching or Stipple;
  // Size; at first Gradient, Stipple and Column (the user's, 5 December); first Hatching and Screen)
  assert.deepEqual(await browser.evaluate(rows), ['Format: Raster Vector Drawing*', 'Shading: Gradient* Flat', 'Fill: Hatching Stipple*', 'Size: Screen Page Column*']);
  for (const label of ['Hatching', 'Screen']) await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === '${label}').click()`);
  assert.deepEqual(await browser.evaluate(rows), ['Format: Raster Vector Drawing*', 'Shading: Gradient* Flat', 'Fill: Hatching* Stipple', 'Size: Screen* Page Column']);
  await browser.evaluate(`(window.saved = [], window.blobs = [], HTMLAnchorElement.prototype.click = function () { window.saved.push([this.download, this.href.slice(0, 5)]); },
    URL.createObjectURL = window.keeping ??= (made => blob => (window.blobs.push(blob), made(blob)))(URL.createObjectURL))`);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as SVG').click()`);
  await pause(300);
  assert.deepEqual(await browser.evaluate('window.saved'), [['01_MnF2_collinear-drawing.svg', 'blob:']]);
  const drawn = JSON.parse(await browser.evaluate(`window.blobs[0].text().then(svg => { const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    return JSON.stringify({ root: root.nodeName, error: root.querySelectorAll('parsererror').length, size: [root.getAttribute('width'), root.getAttribute('height')],
      inks: [...new Set([...root.querySelectorAll('[fill], [stroke]')].flatMap(e => [e.getAttribute('fill'), e.getAttribute('stroke')]).filter(c => c && c !== 'none'))].sort(),
      key: [...root.querySelectorAll('#key text')].map(t => t.textContent), hatched: root.querySelectorAll('#drawing use').length, marks: new Set([...root.querySelectorAll('#drawing use')].map(use => use.getAttribute('xlink:href'))).size,
      tones: [...root.querySelectorAll('#key use')].map(use => use.getAttribute('xlink:href')),
      dashed: root.querySelectorAll('#drawing path[stroke-dasharray]').length, text: [...root.querySelectorAll('#text text')].map(t => t.textContent).join('') }); })`));
  assert.equal(drawn.root, 'svg');
  assert.equal(drawn.error, 0);
  assert.deepEqual(drawn.size.map(Number), await browser.evaluate(`[document.querySelector('${view} .viewer-stage').clientWidth, document.querySelector('${view} .viewer-stage').clientHeight]`));
  assert.deepEqual(drawn.inks, ['#111111', '#ffffff']);  // (ink and paper alone)
  assert.deepEqual(drawn.key, ['Mn', 'F']);  // (the atoms with moments first)
  assert.ok(drawn.hatched >= 9 && drawn.marks === 2, `${drawn.hatched} atoms (or their pieces) hatched, ${drawn.marks} tones`);  // (every atom, F too)
  assert.equal(drawn.tones.length, 2);  // (each species' tone in the key)
  assert.ok(drawn.dashed >= 1, `${drawn.dashed} hidden edges`);
  assert.equal(drawn.text, 'abc');
  // Flat and Stipple: every atom and face dotted, none in circles; the key's the same; then Gradient, Stipple and Column
  // again.
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  for (const label of ['Flat', 'Stipple', 'Column']) await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === '${label}').click()`);
  assert.deepEqual(await browser.evaluate(rows), ['Format: Raster Vector Drawing*', 'Shading: Gradient Flat*', 'Fill: Hatching Stipple*', 'Size: Screen Page Column*']);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as SVG').click()`);
  await pause(300);
  const dotted = JSON.parse(await browser.evaluate(`window.blobs[1].text().then(svg => { const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const dots = e => e.getAttribute('stroke-linecap') === 'round' && /h0/.test(e.getAttribute('d'));
    return JSON.stringify({ marks: [...root.querySelectorAll('defs > [id]')].filter(e => /^[mk]\\d/.test(e.id)).map(e => e.id + ':' + (dots(e) ? 'dots' : e.getAttribute('d') && /A/.test(e.getAttribute('d')) ? 'arcs' : 'other')),
      faces: [...root.querySelectorAll('#drawing path')].filter(dots).length, size: [root.getAttribute('width'), root.getAttribute('height')], viewBox: root.getAttribute('viewBox') }); })`));
  assert.ok(dotted.marks.length >= 6 && dotted.marks.every(mark => mark.endsWith(':dots')), JSON.stringify(dotted.marks));  // (three of each, the key's too)
  assert.ok(dotted.faces >= 8, `${dotted.faces} faces dotted`);
  // (a column wide, 8.6 cm, the picture as it was)
  assert.equal(dotted.size[0], '8.6cm');
  assert.ok(/^[\d.]+cm$/.test(dotted.size[1]) && dotted.viewBox === `0 0 ${drawn.size.join(' ')}`, JSON.stringify(dotted));
  // (and as a PDF, the same page: 8.6 cm, 243.78 pt, wide; the key's names words in Times)
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as PDF').click()`);
  await browser.waitFor('window.saved.length === 3');
  const paper = JSON.parse(await browser.evaluate(`window.blobs[2].arrayBuffer().then(b => { const text = new TextDecoder('latin1').decode(b);
    return JSON.stringify({ name: window.saved[2][0], box: /\\/MediaBox \\[0 0 ([\\d.]+) ([\\d.]+)\\]/.exec(text)?.slice(1).map(Number), fonts: [...text.matchAll(/\\/BaseFont \\/([\\w-]+)/g)].map(m => m[1]).sort() }); })`));
  assert.deepEqual([paper.name, paper.box[0], paper.fonts], ['01_MnF2_collinear-drawing.pdf', 243.78, ['Times-Italic', 'Times-Roman']]);
  assert.ok(Math.abs(paper.box[1] - 72 / 2.54 * parseFloat(dotted.size[1])) < 0.01, JSON.stringify(paper));
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  for (const label of ['Gradient', 'Stipple', 'Column']) await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === '${label}').click()`);
  // Previewed (the user's, 5 December: "Do number 1"; then "if I rotate when we're in preview mode, it re-renders"):
  // Preview beside Save, a Drawing's alone; the file Save writes, over the view, as large as it; End Preview at the
  // stage's upper right. Turned, the view's own picture, then the Drawing again, of the view turned; End Preview ends it.
  const actions = `[...${card}.querySelectorAll('.side-actions button')].filter(b => b.getClientRects().length).map(b => b.textContent)`;  // (those on the screen)
  assert.deepEqual(await browser.evaluate(actions), ['Preview', 'Save as PDF', 'Save as SVG']);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Preview').click()`);
  const covered = `(cover => !!cover && !cover.hidden && cover.querySelector('img').complete)(document.querySelector('${view} .viewer-preview'))`;
  await browser.waitFor(covered, { timeout: 10000 });
  const shown = JSON.parse(await browser.evaluate(`(cover => fetch(cover.querySelector('img').src).then(r => r.text()).then(svg => JSON.stringify({ svg,
    cover: [cover.clientWidth, cover.clientHeight], stage: [cover.parentNode.clientWidth, cover.parentNode.clientHeight], card: !!document.querySelector('.save-card') })))(document.querySelector('${view} .viewer-preview'))`));
  assert.ok(!shown.card && shown.cover.join() === shown.stage.join(), JSON.stringify({ ...shown, svg: undefined }));
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as SVG').click()`);
  await pause(300);
  assert.equal(shown.svg, await browser.evaluate('window.blobs.at(-1).text()'));
  assert.match(shown.svg, /width="8\.6cm"/);
  const corner = JSON.parse(await browser.evaluate(`(end => JSON.stringify({ text: end?.textContent, end: end && [end.getBoundingClientRect().right, end.getBoundingClientRect().top],
    stage: [end.parentNode.getBoundingClientRect().right, end.parentNode.getBoundingClientRect().top] }))(document.querySelector('${view} .viewer-preview-end'))`));
  assert.ok(corner.text === 'End Preview' && Math.abs(corner.stage[0] - corner.end[0] - 8) <= 1 && Math.abs(corner.end[1] - corner.stage[1] - 8) <= 1, JSON.stringify(corner));  // (8 px in, past the stage's border)
  await browser.evaluate(`document.querySelector('${view} [data-view=a]').click(), true`);
  await browser.waitFor(`document.querySelector('${view} .viewer-preview').hidden`, { timeout: 5000 });
  await browser.waitFor(covered, { timeout: 10000 });
  const turned = await browser.evaluate(`fetch(document.querySelector('${view} .viewer-preview img').src).then(r => r.text())`);
  assert.ok(turned !== shown.svg && /width="8\.6cm"/.test(turned));
  // (its choices changed on the card meanwhile, drawn again with them (the user's, 5 December: "if I switch from
  // stipple to hatching, the preview should update"): the other Fill, then Page, 17.8 cm; Highlight, not a Drawing's,
  // nothing)
  const redrawn = async label => {
    const before = await browser.evaluate(`document.querySelector('${view} .viewer-preview img').src`);
    await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === '${label}').click()`);
    await browser.waitFor(`document.querySelector('${view} .viewer-preview img').src !== '${before}' && ${covered}`, { timeout: 10000 });
    return browser.evaluate(`fetch(document.querySelector('${view} .viewer-preview img').src).then(r => r.text())`);
  };
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  const other = await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => ['Hatching', 'Stipple'].includes(b.textContent) && !b.classList.contains('active')).textContent`);
  const refilled = await redrawn(other);
  assert.ok(refilled !== turned && /width="8\.6cm"/.test(refilled));
  assert.match(await redrawn('Page'), /width="17\.8cm"/);
  assert.ok(await browser.evaluate('!!document.querySelector(".save-card")'), 'the card left open');
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`document.querySelector('${view} .viewer-preview-end').click()`);
  assert.equal(await browser.evaluate(`document.querySelectorAll('${view} .viewer-preview, ${view} .viewer-preview-end').length`), 0);
  // (and Raster again, for the tests after: Save as PNG or TIFF)
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  await browser.evaluate(`[...${card}.querySelectorAll('button')].find(b => b.textContent === 'Raster').click()`);
  assert.deepEqual(await browser.evaluate(actions), ['Save as PNG', 'Save as TIFF']);
  await browser.evaluate(`document.querySelector('${view} [data-save]').click()`);
  assert.deepEqual(errors(browser.logs), []);
});

test('the Brillouin zone: turned to and back, its points and Q, a card, two points measured, the image as the screen', { skip }, async () => {
  await show(browser, '07_MnO_typeII_cubic.mcif');
  await browser.evaluate("document.querySelector('.viewer-head [data-turn]').click()");
  await browser.waitFor("document.querySelector('.turning.turned') && document.querySelector('.bz-stage canvas')");
  await pause(200);
  const labels = await browser.evaluate("[...document.querySelectorAll('.bz-label:not(.vector)')].filter(l => !l.hidden).map(l => l.textContent).sort()");
  assert.deepEqual([...new Set(labels)], ['L', 'W', 'X', 'Γ']);
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-point.q').length"), 2);  // L and −L, on opposite faces
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-key .bz-entry').length"), 2);
  // The card of L, Q: its star and weight.
  const at = await browser.evaluate("(r => [r.left + r.width / 2, r.top + r.height / 2])([...document.querySelectorAll('.bz-point.q')][0].getBoundingClientRect())");
  await browser.hover(at[0], at[1]);
  await browser.waitFor("!document.querySelector('.bz-tip').hidden", { timeout: 2000 });
  assert.match(await browser.evaluate("document.querySelector('.bz-tip').textContent"), /Weight\s*5\.66/);
  // Two points chosen: the distance between them, in the drawing and the sidebar; and the image is the screen.
  const points = await browser.evaluate("[...document.querySelectorAll('.bz-point:not(.corner)')].filter(p => !p.hidden).map(p => (r => [r.left + r.width / 2, r.top + r.height / 2])(p.getBoundingClientRect())).slice(0, 2)");
  for (const [x, y] of points) await browser.click(x, y);
  await browser.waitFor("document.querySelectorAll('.bz-measure').length === 1");
  assert.match(await browser.evaluate("document.querySelector('.bz-side .side-selection').textContent"), /Distance 1–2/);
  await browser.hover(5, 5);
  await pause(200);
  const share = await unlike(browser, '.bz-stage canvas', 'window.vista.zoneView.image(1)');
  await browser.screenshot(`${SCREENS}/zone.png`);
  assert.ok(share < 0.002, `the zone's image differs from the screen in ${(100 * share).toFixed(2)}% of its pixels`);
  // Its Save card: a Raster alone (no Format), saved as a PNG at the resolution chosen (it had thrown, given the card's
  // choices for its scale, and saved nothing).
  await browser.evaluate(`(window.saved = [], window.blobs = [], HTMLAnchorElement.prototype.click = function () { window.saved.push([this.download, this.href.slice(0, 5)]); },
    URL.createObjectURL = window.keeping ??= (made => blob => (window.blobs.push(blob), made(blob)))(URL.createObjectURL), true)`);
  await browser.evaluate("document.querySelector('[data-bz-save]').click()");
  const zoneCard = "document.querySelector('.save-card')";
  assert.deepEqual(await browser.evaluate(`[...${zoneCard}.querySelectorAll('.side-row')].filter(r => !r.hidden).map(r => r.querySelector('.side-label').textContent)`), ['Resolution', 'Background']);
  assert.deepEqual(await browser.evaluate(`[...${zoneCard}.querySelectorAll('.side-actions button')].filter(b => b.getClientRects().length).map(b => b.textContent)`), ['Save as PNG', 'Save as TIFF']);
  await browser.evaluate(`[...${zoneCard}.querySelectorAll('.side-actions button')].find(b => b.textContent === 'Save as PNG').click()`);
  await browser.waitFor('window.saved.length === 1');
  const zoneSaved = JSON.parse(await browser.evaluate(`createImageBitmap(window.blobs[0]).then(i => JSON.stringify({ name: window.saved[0][0], size: [i.width, i.height],
    stage: (c => [c.clientWidth, c.clientHeight])(document.querySelector('.bz-stage canvas')) }))`));
  assert.ok(/-brillouin-zone\.png$/.test(zoneSaved.name) && zoneSaved.size.join() === zoneSaved.stage.map(v => 2 * v).join(), JSON.stringify(zoneSaved));
  // The Stars page, and back to the structure.
  await browser.evaluate("document.querySelector('.bz-side [data-page=stars]').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-star tr[data-arm]').length"), 4);
  await browser.evaluate("document.querySelector('.bz [data-turn]').click()");
  await browser.waitFor("document.querySelector('.turning:not(.turned)')");
  assert.deepEqual(errors(browser.logs), []);
});

test('Bragg peaks in the zone: MnF2 by neutrons, magnetic cores in red, a peak\'s card; the zero layer', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.viewer-head [data-turn]').click()");
  await browser.waitFor("document.querySelector('.turning.turned') && document.querySelector('.bz-stage canvas')");
  const bzRow = label => `[...document.querySelectorAll('.bz-side .side-row')].find(row => row.querySelector('.side-label')?.textContent === ${JSON.stringify(label)})`;
  // The boxes Points and Lines alike (the user's): a size or width, then how they look, then High Symmetry and Labels.
  const boxOf = legend => `[...document.querySelectorAll('.bz-side [data-page=display] .side-group')].find(group => group.querySelector('legend')?.textContent === '${legend}')`;
  const contents = legend => browser.evaluate(`[...${boxOf(legend)}.querySelectorAll('.side-label, .side-option')].map(e => e.textContent.trim())`);
  assert.deepEqual(await contents('Points'), ['Size', 'High Symmetry', 'Labels']);
  assert.deepEqual(await contents('Lines'), ['Width', 'Style', 'Colour', 'High Symmetry', 'Labels']);
  // The peaks drawn with the Scattering page alone (the user's), X-rays' at first, in blue: none on the Structure page.
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-reflections').length"), 0);
  await browser.evaluate("document.querySelector('.bz-side .side-pages [data-page=scattering]').click()");
  await pause(800);
  assert.notEqual(await browser.evaluate(`getComputedStyle(${bzRow('Cutoff')}).display`), 'none');
  assert.ok(await browser.evaluate("document.querySelectorAll('.bz-reflections tbody tr').length") >= 3);
  assert.equal(await browser.evaluate(`getComputedStyle(${bzRow('Part')}).display`), 'none');
  await browser.evaluate(`${bzRow('Scatterer')}.querySelectorAll('button')[2].click()`);
  await pause(800);
  assert.notEqual(await browser.evaluate(`getComputedStyle(${bzRow('Part')}).display`), 'none');
  // A red core well inside (its 7 × 7 pixels all red): its card names the magnetic part.
  const red = `(() => {
    const canvas = window.vista.zoneView.image(1);
    const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const isRed = (x, y) => { const i = 4 * (y * width + x); return data[i] > 150 && data[i + 1] < 110 && data[i + 2] < 110; };
    let count = 0, inside = null;
    for (let y = 3; y < height - 3; y++) for (let x = 3; x < width - 3; x++) {
      if (!isRed(x, y)) continue;
      count++;
      let all = true;
      for (let dy = -3; dy <= 3 && all; dy++) for (let dx = -3; dx <= 3 && all; dx++) all = isRed(x + dx, y + dy);
      if (all && !inside) inside = [x, y];
    }
    return { count, inside };
  })()`;
  const found = await browser.evaluate(red);
  assert.ok(found.count > 200 && found.inside, `red cores drawn: ${found.count} pixels`);
  const box = await browser.evaluate("(r => [r.left, r.top])(document.querySelector('.bz-stage').getBoundingClientRect())");
  await browser.hover(box[0] + found.inside[0], box[1] + found.inside[1]);
  await browser.waitFor("!document.querySelector('.bz-tip').hidden", { timeout: 2000 });
  assert.match(await browser.evaluate("document.querySelector('.bz-tip').innerText"), /M⊥/);
  // The Scattering page (the user's): the reflections, equivalent ones a row ((100), magnetic alone, a row of 4),
  // and the form factors (each element's b, and Mn²⁺'s ⟨j0⟩² drawn, its key naming it).
  const reflections = await browser.evaluate("[...document.querySelectorAll('.bz-reflections tbody tr')].map(row => row.innerText.replace(/\\s+/g, ' ').trim())");
  assert.ok(reflections.length >= 5, `reflections: ${reflections.length}`);
  assert.ok(reflections.some(row => /^\(100\) 4 /.test(row)), `the magnetic (100) a row of 4: ${reflections.slice(0, 4).join('; ')}`);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.bz-side [data-page=scattering] .side-table:not(.bz-reflections) tbody td:first-child')].map(td => td.textContent)"), ['Mn', 'F']);
  assert.match(await browser.evaluate("document.querySelector('.bz-side [data-page=scattering] .line-chart-key').textContent"), /^Mn2\+$/);
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-side [data-page=scattering] .line-chart polyline').length"), 1);
  // A reflection's row picks out its peaks; again, none.
  await browser.evaluate("document.querySelector('.bz-reflections tr[data-group]').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-reflections tr.active').length"), 1);
  await browser.evaluate("document.querySelector('.bz-reflections tr[data-group]').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-reflections tr.active').length"), 0);
  // Part: Magnetic, |M⊥|² alone and ⟨j0⟩² without the b table.
  await browser.evaluate(`[...${bzRow('Part')}.querySelectorAll('button')].find(b => b.textContent === 'Magnetic').click()`);
  await pause(500);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.bz-reflections thead th')].map(th => th.textContent)"), ['hkl', 'Mult.', 'd (Å)', '|M⊥|2 (fm2)']);
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-factors').length"), 0);
  await browser.evaluate(`[...${bzRow('Part')}.querySelectorAll('button')].find(b => b.textContent === 'Both').click()`);
  await pause(500);
  // Down c, the zero layer: (hk0) alone, its magnetic peaks at (100) and (010) among them.
  await browser.evaluate(`(() => {
    const along = [...document.querySelectorAll('.bz-side .side-row')].find(row => row.querySelector('.side-label')?.textContent.startsWith('Along'));
    const [u, v, w] = along.querySelectorAll('input');
    [u.value, v.value, w.value] = [0, 0, 1];
    along.querySelector('button').click();
  })()`);
  await pause(700);
  await browser.evaluate(`${bzRow('Layers')}.querySelectorAll('button')[1].click()`);
  await pause(300);
  const layer = await browser.evaluate(red);
  assert.ok(layer.count > 50 && layer.count < found.count, `the zero layer's red: ${layer.count} pixels, all layers' ${found.count}`);
  await browser.screenshot(`${SCREENS}/bragg-peaks.png`);
  assert.deepEqual(errors(browser.logs), []);
});

test('a crystal without moments: its zone, with no Q and no Stars page', { skip }, async () => {
  await show(browser, 'COD_1000041_NaCl.cif');
  await browser.evaluate("document.querySelector('.viewer-head [data-turn]').click()");
  await browser.waitFor("document.querySelector('.turning.turned') && document.querySelector('.bz-stage canvas')");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-point.q, .bz-point.open').length"), 0);
  // The zone's pages as the structure's: Structure (its points and lines, the selection), Scattering and Display; no
  // Stars.
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.bz-side .side-pages button')].map(b => b.textContent)"), ['Structure', 'Scattering', 'Display']);
  assert.equal(await browser.evaluate("document.querySelector('.bz-side .side-page[data-page=zone]').hidden"), false);
  assert.ok(await browser.evaluate("document.querySelectorAll('.bz-side .bz-points tbody tr').length >= 4"), 'the zone\'s points listed');
  assert.ok(await browser.evaluate("document.querySelectorAll('.bz-side .bz-lines tbody tr').length >= 3"), 'the zone\'s lines listed');
  // A point's row: its star ringed (X's three arms, each on two faces); a line's row: its orbit, its card; again, none.
  await browser.evaluate("[...document.querySelectorAll('.bz-points tr[data-point]')].find(row => row.cells[0].textContent === 'X').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-ring.star').length"), 6);
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-points tr.active').length"), 1);
  // Its correlation table: O_h's irreps as D4h's, T1u → A2u ⊕ Eu; every point's, and a line's (Δ: C4v's).
  const correlation = "[...document.querySelectorAll('.bz-side .side-selection .ct-correlation tbody tr')].map(row => row.textContent.replace(/\\u200b/g, ''))";
  const correlated = await browser.evaluate(correlation);
  assert.equal(correlated.length, 16);
  assert.ok(correlated.includes('T1u→A2u⊕Eu'), correlated.join(' | '));
  for (const label of await browser.evaluate("[...document.querySelectorAll('.bz-points tr[data-point]')].map(row => row.cells[0].textContent).filter(label => label !== 'X')")) {
    await browser.evaluate(`[...document.querySelectorAll('.bz-points tr[data-point]')].find(row => row.cells[0].textContent === '${label}').click()`);
    assert.equal((await browser.evaluate(correlation)).length, 16, label);
  }
  await browser.evaluate("document.querySelector('.bz-lines tr[data-line]').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-ring.star').length"), 0);
  assert.match(await browser.evaluate("document.querySelector('.bz-side .side-selection').textContent"), /^Δ.*Arms6/);
  assert.ok((await browser.evaluate(correlation)).includes('T1u→A1⊕E'));
  await browser.evaluate("document.querySelector('.bz-lines tr[data-line]').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-lines tr.active, .bz-points tr.active').length"), 0);
  assert.equal(await browser.evaluate("document.querySelectorAll('.bz-key .bz-entry').length"), 1);
  await browser.evaluate("document.querySelector('.bz [data-turn]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// Operations' elements kept drawn by right-clicks (the user's: "put it in the hover state so I can see the axis";
// "with more than one symmetry too and click off/etc should get rid of all of them"): two kept, hovering others leaves
// them, a drag turning the view leaves them, a right-click lets one go, a click on the view lets them all go.
test('the Symmetry page: operations right-clicked keep their elements drawn, two at once; a right-click lets one go, a click elsewhere all', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  await pause(400);
  const picture = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 2 * d[i + 1] + 3 * d[i + 2]; return sum; })()`;
  const buttons = await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .sym-op')].filter(b => b.offsetParent)
    .slice(1, 4).map(b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })`);
  const [stage, corner] = await browser.evaluate(`(r => [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 14, r.top + 14]])(document.querySelector('.viewer:not(.bz, .tv) .viewer-stage').getBoundingClientRect())`);
  const press = async ([x, y], button) => {
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: 1 });
    await pause(250);
  };
  const pinned = () => browser.evaluate(`document.querySelectorAll('.viewer:not(.bz, .tv) .sym-op.pinned').length`);
  const before = await browser.evaluate(picture);
  await press(buttons[0], 'right');
  assert.equal(await pinned(), 1);
  const one = await browser.evaluate(picture);
  assert.notEqual(one, before, 'its element drawn');
  await press(buttons[1], 'right');
  assert.equal(await pinned(), 2);
  const two = await browser.evaluate(picture);
  assert.notEqual(two, one, 'both drawn');
  // (a third hovered: the two kept)
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: buttons[2][0], y: buttons[2][1] });
  await pause(450);
  assert.equal(await pinned(), 2);
  // (the second right-clicked again: the first alone)
  await press(buttons[1], 'right');
  assert.equal(await pinned(), 1);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: corner[0], y: corner[1] });
  await pause(300);
  assert.equal(await browser.evaluate(picture), one);
  // (a drag turning the view keeps it; a click on the view's empty corner lets all go)
  await press(buttons[1], 'right');
  await browser.drag(stage[0], stage[1], stage[0] + 80, stage[1] + 20);
  await pause(300);
  assert.equal(await pinned(), 2, 'kept through a drag');
  await press(corner, 'left');
  assert.equal(await pinned(), 0);
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-view=reset]').click(), true");
  await pause(1500);
  assert.equal(await browser.evaluate(picture), before, 'all let go: as before');
  assert.deepEqual(errors(browser.logs), []);
});

test('the Symmetry page: the groups, an operation played to its end, the notation', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const visible = "[...document.querySelectorAll('.sym-lists')].find(lists => !lists.hidden)";
  assert.equal(await browser.evaluate(`${visible}.dataset.regime`), 'magnetic');
  assert.equal(await browser.evaluate(`${visible}.querySelectorAll('.sym-op').length`), 19);
  assert.match(await browser.evaluate("[...document.querySelectorAll('.sym-card')].find(card => !card.hidden).textContent"), /1/);
  await browser.evaluate("document.querySelector('[data-regime-choice=crystal]').click()");
  assert.equal(await browser.evaluate(`${visible}.dataset.regime`), 'crystal');
  assert.equal(await browser.evaluate(`${visible}.querySelectorAll('.sym-op').length`), 19);
  // {4+ 001|1/2,1/2,1/2} of the crystal's group: played to its end (it reverses MnF2's moments: its checks red).
  const four = await browser.evaluate(`${visible}.querySelectorAll('.sym-op').length && [...${visible}.querySelectorAll('.sym-op')].findIndex(b => /4\+001/.test(b.querySelector('.nt-i').textContent.replace(/\s/g, '')))`);
  assert.ok(four >= 0, 'the fourfold is listed');
  await browser.evaluate(`[...${visible}.querySelectorAll('.sym-op')][${four}].click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(1500);
  await browser.screenshot(`${SCREENS}/symmetry-playing.png`);
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });  // the end
  await browser.evaluate("document.querySelector('[data-notation-choice=schoenflies]').click()");
  assert.equal(await browser.evaluate("document.documentElement.dataset.notation"), 'schoenflies');
  assert.equal(await browser.evaluate(`getComputedStyle(${visible}.querySelector('.sym-op .nt-i')).display`), 'none');
  await browser.evaluate("document.querySelector('[data-notation-choice=international]').click()");
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// The spin group (SPIN-PLAN.md): the bar's Spin, its parent group in its title; MnF₂'s lists (the cell's edges, 16 point
// operations, its spin-only operation), {1̄‖4⁺₀₀₁|½,½,½} played to its end and its card's U = −1; the spin-only operation
// played (a half turn, then T); the filter's U = 1 or not; Mn₃Ge's spin parts C₃ about z.
test('the spin group: Spin, its names, MnF₂\'s {1̄‖4⁺₀₀₁|½,½,½} and its spin-only operation played; Mn₃Ge\'s C₃ spin parts', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('#regime [data-regime-choice]')].map(b => b.dataset.regimeChoice)"), ['crystal', 'magnetic', 'spin']);
  assert.equal(await browser.evaluate("document.querySelector('[data-regime-choice=spin]').title"), 'Spin, parent group P42/mnm');
  // Its names: the Structure page's rows (its international symbol, its spin point group's, its parent group), and the
  // symbol over its lists.
  const named = await browser.evaluate("[...document.querySelectorAll('.viewer-side .structure-rows tr')].filter(tr => /Spin|Parent/.test(tr.querySelector('th').textContent)).map(tr => [tr.querySelector('th').innerHTML, tr.querySelector('td').textContent.replace(/[\\s\\u200b]/g, '')])");
  assert.deepEqual(named, [['Spin Group', 'P1ˉ42/1m1ˉn1m∞001m1'], ['Spin Point<br>Group', '1ˉ4/1m1ˉm1m∞001m1'], ['Parent Group', 'P42/mnm(#136)']]);
  await browser.evaluate("document.querySelector('[data-regime-choice=spin]').click()");
  assert.equal(await browser.evaluate("document.querySelector('.sym-lists[data-regime=spin] .sym-name').textContent.replace(/[\\s\\u200b]/g, '')"), named[0][1]);
  const lists = "document.querySelector('.sym-lists[data-regime=spin]')";
  assert.equal(await browser.evaluate(`${lists}.hidden`), false);
  assert.deepEqual(await browser.evaluate(`[...${lists}.querySelectorAll('fieldset')].map(f => [f.querySelector('legend').textContent, f.querySelectorAll('.sym-op').length])`),
    [['Translations', 3], ['Point Operations', 16], ['Spin-Only Operations', 1]]);
  const filter = await browser.evaluate("[...document.querySelectorAll('.sym-filter[data-key=spin] button')].map(b => b.innerHTML)");
  assert.ok(filter[0].includes('U') && filter[1] !== filter[0] && !filter.includes('Primed'), 'the filter U = 1 or not');
  // {1̄‖4⁺₀₀₁|½,½,½}: U = 1̄ (the moments the screw carries reversed back), its card's U = −1.
  const screw = await browser.evaluate(`[...${lists}.querySelectorAll('.sym-op')].findIndex(b => /^\\{1ˉ∥4001\\+/.test(b.querySelector('.nt-i').textContent.replace(/[\\s\\u200b]/g, '')))`);
  assert.ok(screw >= 0, 'the screw listed with U = 1̄');
  await browser.evaluate(`[...${lists}.querySelectorAll('.sym-op')][${screw}].click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  assert.match(await browser.evaluate("document.querySelector('.sym-chosen[data-regime=spin] .sym-card:not([hidden]) .sym-matrix').textContent.replace(/\\s/g, '')"), /^U=.*−1.*−1.*−1/);
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });  // the end
  // The spin-only operation: R⊥(π)T, played to its end.
  await browser.evaluate(`[...${lists}.querySelectorAll('fieldset')].at(-1).querySelector('.sym-op').click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(1500);
  await browser.screenshot(`${SCREENS}/spin-only.png`);
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });
  // Mn₃Ge's coplanar 120° order: spin parts 3⁺ about the cell's c, and two-folds along its in-plane directions, named
  // on the axes the spatial parts are (SETTINGS.md), as the symbol over them names them.
  await show(browser, '03_Mn3Ge_ideal_120deg.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  await browser.evaluate("document.querySelector('[data-regime-choice=spin]').click()");
  const names = await browser.evaluate(`[...${lists}.querySelectorAll('.sym-op .nt-i')].map(n => n.textContent.replace(/[\\s\\u200b]/g, ''))`);
  assert.ok(names.filter(n => /^\{3001\+∥/.test(n)).length >= 2, `3⁺ about c among the spin parts: ${names.slice(0, 8).join(' ')}`);
  assert.ok(names.some(n => /^\{2210∥2100∣/.test(n)), `{2₂₁₀‖2₁₀₀|…} listed: ${names.join(' ')}`);
  await browser.evaluate("document.querySelector('[data-regime-choice=magnetic]').click()");
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// A GIF as the page wrote it: its header and size, its frames, their delays (hundredths) and whether it loops, and
// whether its blocks end where the file does.
const gifSummary = `(bytes => {
  const text = (at, n) => String.fromCharCode(...bytes.slice(at, at + n));
  const word = at => bytes[at] | bytes[at + 1] << 8;
  const summary = { header: text(0, 6), width: word(6), height: word(8), frames: 0, loops: false, delays: [] };
  let at = 13 + (bytes[10] & 0x80 ? 3 * (2 << (bytes[10] & 7)) : 0);
  const blocks = () => { while (bytes[at]) at += bytes[at] + 1; at++; };
  for (;;) {
    const kind = bytes[at++];
    if (kind === 0x3b) break;
    if (kind === 0x21) {
      const label = bytes[at++];
      if (label === 0xff && text(at + 1, 11) === 'NETSCAPE2.0') summary.loops = true;
      if (label === 0xf9 && !summary.delays.includes(word(at + 2))) summary.delays.push(word(at + 2));
      blocks();
    } else if (kind === 0x2c) {
      summary.frames++;
      const flags = bytes[at + 8];
      at += 9 + (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0) + 1;
      blocks();
    } else return { ...summary, error: kind, at };
  }
  return { ...summary, end: at === bytes.length };
})`;

test('films (A21): Record on, the next operation played filmed (a GIF, an MP4), and one stopped by Escape; the card\'s choices kept by Save as Default', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  await browser.evaluate("document.querySelector('[data-regime-choice=crystal]').click()");
  const visible = "[...document.querySelectorAll('.sym-lists')].find(lists => !lists.hidden)";
  const play = async name => {  // (an operation clicked: it plays)
    const n = await browser.evaluate(`[...${visible}.querySelectorAll('.sym-op')].findIndex(b => b.querySelector('.nt-i').textContent.replace(/[\\s\\u200b]/g, '') === '${name}')`);  // (KaTeX's zero-width spaces gone)
    assert.ok(n >= 0, `${name} listed`);
    await browser.evaluate(`[...${visible}.querySelectorAll('.sym-op')][${n}].click()`);
  };
  // The downloads caught: each film's name and bytes, kept in the page.
  await browser.evaluate(`(() => { window.films = []; window.clickBefore = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { const name = this.download; fetch(this.href).then(r => r.arrayBuffer()).then(buffer => window.films.push({ name, bytes: new Uint8Array(buffer) })); }; })()`);
  const filming = "document.querySelector('.viewer.filming') && document.querySelector('.topbar').inert && !document.querySelector('.viewer-film').hidden";
  const stageShape = "(stage => stage.clientWidth / stage.clientHeight)(document.querySelector('.viewer-stage'))";
  const shapeBefore = await browser.evaluate(stageShape);
  // The card's choices at first (the user's): MP4 where this Chromium writes one, 1:1, 720p, 30 a second. (What is
  // shown: rows and options hidden where the format has none.)
  const mp4 = await browser.evaluate("typeof VideoEncoder === 'function'");
  const active = "[...document.querySelectorAll('.save-card .side-row:not([hidden]) .viewer-tools button.active')].map(b => b.textContent)";
  const labels = "[...document.querySelectorAll('.save-card .side-row:not([hidden]) .side-label')].map(label => label.textContent)";
  const resolutions = `[...[...document.querySelectorAll('.save-card .side-row')].find(row => row.querySelector('.side-label').textContent === 'Resolution').querySelectorAll('button:not([hidden])')].map(b => b.textContent)`;
  const pick = texts => browser.evaluate(`(() => { const card = document.querySelector('.save-card'); for (const text of ${JSON.stringify(texts)}) [...card.querySelectorAll('button')].find(b => b.textContent === text).click(); })()`);
  await browser.evaluate("document.querySelector('[data-record]').click()");
  assert.deepEqual(await browser.evaluate(active), mp4 ? ['MP4', '1:1', '720p', '30 fps'] : ['GIF', '1:1', '720p']);
  // (five shapes; 1440p and 2160p an MP4's alone, and the frame rate an MP4's or a WebP's: 2160p, then a GIF, 1080p)
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.save-card button')].map(b => b.textContent).filter(t => t.includes(':'))"), ['16:9', '4:3', '1:1', '4:5', '9:16']);
  if (mp4) {
    assert.deepEqual(await browser.evaluate(resolutions), ['720p', '1080p', '1440p', '2160p']);
    await pick(['2160p', '60 fps', 'GIF']);
    assert.deepEqual(await browser.evaluate(resolutions), ['720p', '1080p']);
    assert.deepEqual(await browser.evaluate(active), ['GIF', '1:1', '1080p']);
    assert.deepEqual(await browser.evaluate(labels), ['Format', 'Aspect', 'Resolution', 'Show', 'Original']);
  }
  await browser.key('Escape');
  const on = async (format, aspect, resolution, rate = null) => {  // Record turned on: nothing filmed yet, the stage in the film's shape
    await browser.evaluate("document.querySelector('[data-record]').click()");
    await pick([format]);
    assert.deepEqual(await browser.evaluate(labels), ['Format', 'Aspect', 'Resolution', ...(format === 'GIF' ? [] : ['Frame Rate']), 'Show', 'Original']);
    assert.deepEqual(await browser.evaluate("(r => [r.value, r.nextElementSibling.textContent])(document.querySelector('.save-card input[type=range]'))"), ['0.16', '16%']);
    // (the annotations, each on at first: the operation's card, its symbol: the user's)
    assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.save-card .save-checks label')].map(label => [label.textContent, label.querySelector('input').checked])"),
      [['Card', true], ['Symbol', true]]);
    await pick([aspect, resolution, ...(rate ? [rate] : []), 'Record']);
    assert.ok(await browser.evaluate("document.querySelector('[data-record]').classList.contains('active') && !document.querySelector('.viewer.filming')"), 'on, not filming');
    const [w, h] = aspect.split(':').map(Number);
    assert.ok(Math.abs(await browser.evaluate(stageShape) - w / h) < 0.01, `the stage ${aspect}`);
  };
  // On, then off again: what plays next is not filmed, and the stage is its own shape again.
  await on('GIF', '1:1', '720p');
  await browser.evaluate("document.querySelector('[data-record]').click()");
  assert.equal(await browser.evaluate("document.querySelector('[data-record]').classList.contains('active')"), false);
  assert.ok(Math.abs(await browser.evaluate(stageShape) - shapeBefore) < 0.01, 'the stage as it was');
  await play('{1∣0}');
  await pause(300);
  assert.ok(await browser.evaluate("!document.querySelector('.viewer.filming') && !document.querySelector('[data-stop]').disabled"), 'played, not filmed');
  await browser.evaluate("document.querySelector('[data-stop]').click()");
  // A GIF of {2₀₀₁|0}, the next played, a phone's 9:16 at 720 pixels across whatever the window (720 × 1280): 25
  // frames a second, looping; then Record off.
  const films = await browser.evaluate('window.films.length');
  await on('GIF', '9:16', '720p');
  // (a tall frame, 1920 px high, drawn in tiles alike from the stage as the window has it: the axes in its corner;
  // they were drawn into a last tile 2 px high, 959 + 959 + 2, and lost: 0 dark pixels in the corner then, 143 now)
  const corner = await browser.evaluate(`(() => {
    const stage = document.querySelector('.viewer-stage'), canvas = window.vista.viewer.image(1920 / stage.clientHeight, '#ffffff');
    const side = Math.round(0.12 * canvas.width), data = canvas.getContext('2d').getImageData(0, canvas.height - side, side, side).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128 && data[i + 1] < 128 && data[i + 2] < 128) ink++;
    return { height: canvas.height, ink };
  })()`);
  assert.ok(corner.height === 1920 && corner.ink > 50, `the axes in a tall frame's corner: ${JSON.stringify(corner)}`);
  await play('{2001∣0}');
  await browser.waitFor(filming, { timeout: 5000 });
  await browser.waitFor(`window.films.length === ${films + 1}`, { timeout: 120000, every: 200 });
  const gif = await browser.evaluate(`(${gifSummary})(window.films.at(-1).bytes)`);
  assert.deepEqual({ ...gif, frames: gif.frames > 100 }, { header: 'GIF89a', width: 720, height: 1280, frames: true, loops: true, delays: [4], end: true });
  assert.equal(await browser.evaluate('window.films.at(-1).name'), '01_MnF2_collinear.gif');
  assert.ok(await browser.evaluate("!document.querySelector('.viewer.filming') && !document.querySelector('.topbar').inert && document.querySelector('.viewer-film').hidden && !document.querySelector('[data-play]').disabled && !document.querySelector('[data-record]').classList.contains('active')"), 'the page as it was, Record off');
  assert.ok(Math.abs(await browser.evaluate(stageShape) - shapeBefore) < 0.01, 'the stage as it was');
  // An MP4 of the identity at 60 frames a second, played by Play, where this Chromium writes one: its box's type
  // first; its frames over its length (the media header's duration, the samples' table's frames), 60 a second.
  if (mp4) {
    await play('{1∣0}');
    await browser.evaluate("document.querySelector('[data-stop]').click()");
    await on('MP4', '4:3', '720p', '60 fps');
    await browser.evaluate("document.querySelector('[data-play]').click()");
    await browser.waitFor(filming, { timeout: 5000 });
    await browser.waitFor(`window.films.length === ${films + 2}`, { timeout: 120000, every: 200 });
    assert.equal(await browser.evaluate("String.fromCharCode(...window.films.at(-1).bytes.slice(4, 8))"), 'ftyp');
    assert.equal(await browser.evaluate('window.films.at(-1).name'), '01_MnF2_collinear.mp4');
    const timing = await browser.evaluate(`(bytes => {
      const at = name => { for (let i = 0; i + 4 <= bytes.length; i++) if (String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]) === name) return i; return -1; };
      const u32 = i => ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
      const m = at('mdhd'), long = bytes[m + 4] === 1;
      const scale = u32(m + (long ? 24 : 16)), duration = long ? u32(m + 28) * 2 ** 32 + u32(m + 32) : u32(m + 20);
      const t = at('stts');
      let frames = 0;
      for (let k = 0; k < u32(t + 8); k++) frames += u32(t + 12 + 8 * k);
      return { frames, seconds: duration / scale };
    })(window.films.at(-1).bytes)`);
    assert.ok(timing.frames > 100 && Math.abs(timing.frames / timing.seconds - 60) < 1, `${timing.frames} frames in ${timing.seconds} s`);
  }
  // An animated WebP of the identity (the user's), where this Chromium writes one: RIFF, WEBP, VP8X (animated, 720 ×
  // 720), ANIM, then its frames, each an ANMF.
  if (await browser.evaluate("[...document.createElement('canvas').toDataURL('image/webp')].join('').startsWith('data:image/webp')")) {
    const before_ = await browser.evaluate('window.films.length');
    await play('{1∣0}');
    await browser.evaluate("document.querySelector('[data-stop]').click()");
    await on('WebP', '1:1', '720p', '30 fps');
    await browser.evaluate("document.querySelector('[data-play]').click()");
    await browser.waitFor(filming, { timeout: 5000 });
    await browser.waitFor(`window.films.length === ${before_ + 1}`, { timeout: 120000, every: 200 });
    const webp = await browser.evaluate(`(bytes => {
      const text = (i, n) => String.fromCharCode(...bytes.slice(i, i + n)), word = (i, n) => bytes.slice(i, i + n).reduce((s, b, k) => s + b * 256 ** k, 0);
      const chunks = [];
      for (let i = 12; i + 8 <= bytes.length;) { const size = word(i + 4, 4); chunks.push(text(i, 4)); i += 8 + size + (size & 1); }
      return { riff: text(0, 4), webp: text(8, 4), flags: bytes[20], width: word(24, 3) + 1, height: word(27, 3) + 1, chunks };
    })(window.films.at(-1).bytes)`);
    assert.deepEqual([webp.riff, webp.webp, webp.flags & 2, webp.width, webp.height, ...webp.chunks.slice(0, 2)], ['RIFF', 'WEBP', 2, 720, 720, 'VP8X', 'ANIM']);
    assert.ok(webp.chunks.length > 10 && webp.chunks.slice(2).every(name => name === 'ANMF'), `frames: ${webp.chunks.length - 2}`);
    assert.equal(await browser.evaluate('window.films.at(-1).name'), '01_MnF2_collinear.webp');
  }
  // One stopped by Escape: nothing kept, the page as it was, and the player plays.
  const kept = await browser.evaluate('window.films.length');
  await on('GIF', '16:9', '720p');
  await play('{4001+∣21,21,21}');
  await browser.waitFor(filming, { timeout: 5000 });
  await pause(1200);
  await browser.key('Escape');
  await browser.waitFor("!document.querySelector('.viewer.filming')", { timeout: 20000 });
  await pause(500);
  assert.equal(await browser.evaluate('window.films.length'), kept);
  assert.ok(await browser.evaluate("!document.querySelector('.topbar').inert && !document.querySelector('[data-play]').disabled && document.querySelector('[data-record]').title === 'Record'"), 'the page as it was');
  await browser.evaluate("document.querySelector('[data-play]').click()");
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await browser.evaluate("document.querySelector('[data-stop]').click()");
  await browser.evaluate('HTMLAnchorElement.prototype.click = window.clickBefore');
  // Save as Default keeps the card's choices (the user's), and the turn's: the next file's cards open on them; Reset
  // All, their own again, what was saved left as it is.
  if (mp4) {
    await browser.evaluate('localStorage.clear()');
    await browser.evaluate("document.querySelector('[data-record]').click()");
    await pick(['MP4', '4:5', '1080p', '60 fps']);
    await browser.key('Escape');
    await browser.evaluate("document.querySelector('[data-film-turn]').click()");
    await pick(['9:16', '10 s']);
    await browser.key('Escape');
    const foot = text => browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === '${text}').click()`);
    await foot('Save as Default');
    await show(browser, '01_MnF2_collinear.mcif');
    await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
    await browser.evaluate("document.querySelector('[data-record]').click()");
    assert.deepEqual(await browser.evaluate(active), ['MP4', '4:5', '1080p', '60 fps']);
    await browser.key('Escape');
    await browser.evaluate("document.querySelector('[data-film-turn]').click()");
    assert.deepEqual(await browser.evaluate(active), ['MP4', '9:16', '720p', '30 fps', '10 s']);
    await browser.key('Escape');
    await foot('Reset All');
    await browser.evaluate("document.querySelector('[data-record]').click()");
    assert.deepEqual(await browser.evaluate(active), ['MP4', '1:1', '720p', '30 fps']);
    await browser.key('Escape');
    assert.notEqual(await browser.evaluate("localStorage.getItem('vista:film')"), null, 'what was saved, left');
    await browser.evaluate('localStorage.clear()');
  }
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

test('a turn filmed (the head\'s Record): one whole turn about the vertical, as Auto turns, its frames as many as its length takes, looping; the view as it was; one stopped by Escape', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate(`(() => { window.films = []; window.clickBefore = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { const name = this.download; fetch(this.href).then(r => r.arrayBuffer()).then(buffer => window.films.push({ name, bytes: new Uint8Array(buffer) })); }; })()`);
  const turn = "document.querySelector('[data-film-turn]')";
  const stageShape = "(stage => stage.clientWidth / stage.clientHeight)(document.querySelector('.viewer-stage'))";
  const where = 'JSON.stringify(window.vista.viewer.positions().slice(0, 4).map(p => [p.x.toFixed(2), p.y.toFixed(2)]))';
  const shapeBefore = await browser.evaluate(stageShape), before = await browser.evaluate(where);
  // The card: Format, Aspect, Resolution, Frame Rate, Length; MP4 where this Chromium writes one, 1:1, 720p, 30 a
  // second, 20 s at first.
  await browser.evaluate(`${turn}.click()`);
  const mp4 = await browser.evaluate("typeof VideoEncoder === 'function'");
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.save-card .side-row:not([hidden]) .side-label')].map(label => label.textContent)"),
    mp4 ? ['Format', 'Aspect', 'Resolution', 'Frame Rate', 'Length'] : ['Format', 'Aspect', 'Resolution', 'Length']);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.save-card .side-row:not([hidden]) .viewer-tools button.active')].map(b => b.textContent)"),
    mp4 ? ['MP4', '1:1', '720p', '30 fps', '20 s'] : ['GIF', '1:1', '720p', '20 s']);
  // A GIF of 10 s: 250 frames at 25 a second, 720 by 720, looping; the stage the film's shape while it is made, the
  // page still but for Record; then the view and the stage as they were.
  const pick = texts => browser.evaluate(`(() => { const card = document.querySelector('.save-card'); for (const text of ${JSON.stringify(texts)}) [...card.querySelectorAll('button')].find(b => b.textContent === text).click(); })()`);
  await pick(['GIF', '1:1', '720p', '10 s', 'Record']);
  await browser.waitFor("document.querySelector('.viewer.filming')", { timeout: 5000 });
  assert.ok(await browser.evaluate(`${turn}.classList.contains('active') && ${turn}.title === 'Stop Recording' && !${turn}.inert && document.querySelector('[data-save]').inert && document.querySelector('.topbar').inert`), 'filming: Record alone');
  assert.ok(Math.abs(await browser.evaluate(stageShape) - 1) < 0.01, 'the stage 1:1');
  await browser.waitFor('window.films.length === 1', { timeout: 180000, every: 250 });
  const gif = await browser.evaluate(`(${gifSummary})(window.films[0].bytes)`);
  assert.deepEqual(gif, { header: 'GIF89a', width: 720, height: 720, frames: 250, loops: true, delays: [4], end: true });
  assert.equal(await browser.evaluate('window.films[0].name'), '01_MnF2_collinear-turn.gif');
  await browser.waitFor("!document.querySelector('.viewer.filming')", { timeout: 5000 });
  await pause(500);
  assert.ok(Math.abs(await browser.evaluate(stageShape) - shapeBefore) < 0.01, 'the stage as it was');
  assert.equal(await browser.evaluate(where), before, 'the view as it was');
  assert.ok(await browser.evaluate(`!${turn}.classList.contains('active') && ${turn}.title === 'Record one turn of the view' && !document.querySelector('[data-save]').inert && !document.querySelector('.topbar').inert`), 'the page as it was');
  // One stopped by Escape: nothing kept, the page as it was.
  await browser.evaluate(`${turn}.click()`);
  await pick(['GIF', '40 s', 'Record']);
  await browser.waitFor("document.querySelector('.viewer.filming')", { timeout: 5000 });
  await pause(800);
  await browser.key('Escape');
  await browser.waitFor("!document.querySelector('.viewer.filming')", { timeout: 20000 });
  await pause(500);
  assert.equal(await browser.evaluate('window.films.length'), 1);
  assert.equal(await browser.evaluate(where), before, 'stopped: the view as it was');
  await browser.evaluate('HTMLAnchorElement.prototype.click = window.clickBefore');
  assert.deepEqual(errors(browser.logs), []);
});

// The sidebar's panes (the user's): on a page with a Selection, the selection in a pane at the top whose height does not
// change with what it holds, the rest under it; the line between them dragged, the sidebar's width dragged, each
// double-clicked back; the Display page's Selection (the user's) in its pane as well.
test('the sidebar: the selection in a pane of its own, the line between and the width dragged', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const box = selector => browser.evaluate(`(r => r && [r.left, r.top, r.width, r.height].map(Math.round))(document.querySelector("${selector}")?.getBoundingClientRect())`);
  const top = '.viewer:not(.bz, .tv) .side-page:not([hidden]) > .side-pane-top', rest = '.viewer:not(.bz, .tv) .side-page:not([hidden]) > .side-pane-rest';
  assert.equal(await browser.evaluate(`document.querySelector('${top} > .side-section > summary').firstChild.textContent`), 'Selection');
  const [before, restBefore] = [await box(top), await box(rest)];
  const side = await box('.viewer:not(.bz, .tv) .viewer-side');
  assert.ok(Math.abs(before[3] - 0.4 * (side[3] - (before[1] - side[1]))) < 20, `the selection's pane two fifths of the page: ${before}`);
  const atom = await browser.evaluate(`${frontAtoms}[0]`);
  await browser.click(atom.x, atom.y);
  await browser.waitFor(`document.querySelector('${top} .side-card')`);
  assert.deepEqual([await box(top), await box(rest)], [before, restBefore], 'nothing moved');
  // The line between dragged down, then double-clicked back.
  const line = await box('.viewer:not(.bz, .tv) .side-page:not([hidden]) > .side-split');
  await browser.drag(line[0] + 100, line[1] + 4, line[0] + 100, line[1] + 104);
  assert.ok(Math.abs((await box(top))[3] - (before[3] + 100)) < 4, 'the selection\'s pane 100 px taller');
  await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) .side-page:not([hidden]) > .side-split').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
  assert.deepEqual(await box(top), before);
  // The sidebar's width dragged, then back.
  const handle = await box('.viewer:not(.bz, .tv) > .side-width');
  await browser.drag(handle[0] + 6, 400, handle[0] + 6 - 80, 400);
  assert.ok(Math.abs((await box('.viewer:not(.bz, .tv) .viewer-side'))[2] - (side[2] + 80)) < 3, 'the sidebar 80 px wider');
  await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) > .side-width').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))");
  assert.deepEqual(await box('.viewer:not(.bz, .tv) .viewer-side'), side);
  // Display: its Selection in a pane of its own too.
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  assert.equal(await browser.evaluate(`document.querySelector('${top} > .side-section > summary').firstChild.textContent`), 'Selection');
  assert.equal(await browser.evaluate("document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-pane').length"), 2);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// The site's card on the Symmetry page and a pair's cards on the Structure page (the user's): FeF₃'s Fe at 16c,
// (0, 0, 0), the magnetic site group D3d(S6), in its local axes the magnetization along z, no polar vector, the
// quadrupole along z; two nearest Fe, their vector, Neighbour Shell, Shared Polyhedra (an F corner) and Vector
// Chirality; three Fe, the Scalar Chirality.
test('the site\'s and the pair\'s cards: Wyckoff coordinates, what the site allows, a bond\'s vector, shell, corner, chiralities', { skip }, async () => {
  const text = selector => browser.evaluate(`document.querySelector('${selector}')?.innerText.replace(/[\\s\\u200b]+/g, '')`);
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const atoms = await browser.evaluate('window.vista.viewer.positions().sort((p, q) => p.depth - q.depth)');
  const box = await browser.evaluate("(r => [r.left, r.top, r.right, r.bottom])(document.querySelector('.viewer-stage').getBoundingClientRect())");
  const inside = p => p.x > box[0] + 60 && p.x < box[2] - 60 && p.y > box[1] + 60 && p.y < box[3] - 60;
  const fe = atoms.find(p => p.species === 'Fe' && inside(p));
  const far = (p, q) => Math.hypot(...p.at.map((v, i) => v - q.at[i]));
  const near = atoms.filter(p => p.species === 'Fe' && p !== fe && inside(p) && Math.hypot(p.x - fe.x, p.y - fe.y) > 20).sort((p, q) => far(p, fe) - far(q, fe));
  await browser.click(fe.x, fe.y);
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const site = await text('[data-page=symmetry] .side-selection .side-card');
  assert.match(site, /Coordinates\(0,0,0\)SiteSymmetry\.3̄m\(D3d\)MagneticD3d\(S6\)/);
  assert.match(site, /LocalAxes.*\[111\]MultipoleAllowedAxialVector\(0,0,mz\)PolarVector\(0,0,0\)Quadrupole.*Qxx.*−2Qxx/);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  await browser.click(near[0].x, near[0].y);
  const pair = await text('[data-page=structure] .side-selection');
  assert.match(pair, /Distance3\.650ÅDirection.*Fractional.*NeighbourShellFe–FeOrder1stCount6aboutFe\d+Next6\.323Å/);
  assert.match(pair, /SharedPolyhedraCornerLigandFe–F–FeLengthsF142\.27°1\.929,1\.929Å/);
  assert.match(pair, /VectorChirality1Fe\d+,2Fe\d+χ=m1×m2\(.*\)μB2∣χ∣10\.39μB2Angle\d+\.\d\d°/);
  // On the Symmetry page (the user's): the bond's midpoint, 48f, 2.mm (C2v), C2v(C2) by the magnetic group; its orbit,
  // J1, 48 in the cell (16 Fe × 6 / 2), 6 at each, not split by the magnetic group.
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const bond = await text('[data-page=symmetry] .side-selection');
  assert.match(bond, /MidpointCoordinates\(.*\)Wyckoff48fSiteSymmetry2\.mm\(C2v\)MagneticC2v\(C2\)/);
  assert.match(bond, /BondOrbitBondJ1IntheCell48PerSite6MagneticJ1\(48\)/);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  const third = near.find(p => p !== near[0] && Math.abs(far(p, fe) - far(near[0], fe)) < 0.01 && Math.abs(far(p, near[0]) - far(near[0], fe)) < 0.01);
  if (third) {
    await browser.click(third.x, third.y);
    assert.match(await text('[data-page=structure] .side-selection'), /ScalarChirality.*χ=m1⋅\(m2×m3\)−?\d+\.\d{3}μB3.*SolidAngleΩ−?\d+\.\d{4}sr/);
  }
  assert.deepEqual(errors(browser.logs), []);
});

// No chirality that is zero (the user's): MnF₂'s two Mn, collinear, no Vector Chirality; Mn₃Ge's three Mn, their
// moments in one plane, no Scalar Chirality, but two of them at 120°, their Vector Chirality.
test('no vector chirality for collinear moments, no scalar chirality for coplanar ones', { skip }, async () => {
  const text = () => browser.evaluate("document.querySelector('[data-page=structure] .side-selection')?.innerText.replace(/[\\s\\u200b]+/g, '')");
  const pick = async (file, count) => {
    await show(browser, file);
    const atoms = await browser.evaluate('window.vista.viewer.positions().sort((p, q) => p.depth - q.depth)');
    const box = await browser.evaluate("(r => [r.left, r.top, r.right, r.bottom])(document.querySelector('.viewer-stage').getBoundingClientRect())");
    const inside = p => p.x > box[0] + 60 && p.x < box[2] - 60 && p.y > box[1] + 60 && p.y < box[3] - 60;
    const mn = atoms.filter(p => p.species === 'Mn' && inside(p));
    const chosen = [mn[0]];
    for (const p of mn) if (chosen.length < count && chosen.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 20)) chosen.push(p);
    for (const p of chosen) await browser.click(p.x, p.y);
    return text();
  };
  const two = await pick('01_MnF2_collinear.mcif', 2);
  assert.match(two, /NeighbourShell/);
  assert.doesNotMatch(two, /VectorChirality/);
  const three = await pick('03_Mn3Ge_ideal_120deg.mcif', 3);
  assert.match(three, /Angle1–2–3/);
  assert.doesNotMatch(three, /ScalarChirality/);
  assert.deepEqual(errors(browser.logs), []);
});

// The bonds turn with the structure (the user's): an operation's moving copy carries them, hydrogen bonds too.
test('an operation\'s moving copy carries the bonds: α-glycine\'s 2-fold screw; coated and metal, finished as they are', { skip }, async () => {
  await show(browser, 'COD_2103307_glycine.cif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const screw = await browser.evaluate("[...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')].findIndex(op => /2010/.test(op.querySelector('.nt-i').textContent.replace(/\\s/g, '')))");
  assert.ok(screw >= 0);
  await browser.evaluate(`[...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')][${screw}].click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(600);
  assert.ok(await browser.evaluate('window.vista.viewer.carriedCount()') > 100);
  await browser.evaluate("document.querySelector('[data-stop]').click()");
  // Again with the atoms and bonds coated, the atoms metal (Clearcoat, Metal): the copy finished as they are.
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  for (const [group, label] of [['Atoms', 'Clearcoat'], ['Bonds', 'Clearcoat'], ['Atoms', 'Metal']]) {
    await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-group')].find(g => g.querySelector('legend')?.textContent === '${group}')
      .querySelectorAll('.side-option').values().find(o => o.textContent.trim() === '${label}').querySelector('input').click(), true`);
  }
  await pause(300);
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  await browser.evaluate(`[...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')][${screw}].click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(600);
  assert.ok(await browser.evaluate('window.vista.viewer.carriedCount()') > 100, 'coated: the bonds carried');
  await browser.evaluate("document.querySelector('[data-stop]').click()");
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

test('the symmetry elements, drawn for every example, and the sites\' coordinates in three columns', { skip }, async () => {
  const switches = names => `(() => {
    // (the Symmetry page's section; a Display group where there is no such page)
    const box = [...document.querySelectorAll('details.side-section, fieldset.side-group')].find(group => group.querySelector('summary, legend')?.textContent.startsWith('Symmetry Elements'));
    for (const label of box.querySelectorAll('label.side-option')) if (${JSON.stringify(names)}.includes(label.textContent)) label.querySelector('input').click();
  })()`;
  for (const example of EXAMPLES) {
    await show(browser, example.file);
    // (pixels changed, not ink counted: the glide planes' sheets lighten some of what was drawn)
    const pixels = "(() => { const c = window.vista.viewer.image(1); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; })()";
    await browser.evaluate(`(window.before = ${pixels}, 0)`);  // (kept in the page, not sent back)
    await browser.evaluate(switches(['Axes', 'Planes', 'Centres']));
    await pause(100);
    const changed = await browser.evaluate(`(after => { let n = 0; for (let i = 0; i < after.length; i += 4) {
      if (Math.abs(after[i] - window.before[i]) + Math.abs(after[i + 1] - window.before[i + 1]) + Math.abs(after[i + 2] - window.before[i + 2]) > 30) n++;
    } return n; })(${pixels})`);
    assert.ok(changed > 2000, `${example.file}: ${changed} pixels changed`);
    assert.deepEqual(errors(browser.logs), [], example.file);
    if (example.file.includes('ZrO2')) await browser.screenshot(`${SCREENS}/elements-ZrO2.png`);
  }
  const head = await browser.evaluate("[...document.querySelectorAll('.site-table thead th')].map(th => th.textContent.trim().at(-1))");
  assert.deepEqual(head.slice(-3), ['x', 'y', 'z']);
});

// The crystal's multipoles, on the group tables' face (Multipoles, under the Representations page's character table):
// those even under the inversion and those odd, every rank k = 0 to 6 in each; a part's functions on a card (Γ_2^+'s
// E_g: yz, xz, in x, y, z).
test('the multipoles of the point group, inversion even and odd, an irrep\'s card of its functions; an atom\'s Γ_perm', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  await browser.waitFor("document.querySelector('.character-table [data-tab=\"multipoles\"]')", { timeout: 5000 });
  await browser.evaluate("document.querySelector('.character-table [data-tab=\"multipoles\"]').click()");
  await browser.waitFor("document.querySelectorAll('.tv .tv-multipoles').length === 2", { timeout: 5000 });
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.tv .tv-caption')].map(c => c.textContent)"), ['Inversion Even', 'Inversion Odd']);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.tv .tv-multipoles')].map(t => t.querySelectorAll('tbody tr')[2].children[2].innerText.replace(/[\\s\\u200b]+/g, ''))"), ['Γ2+', 'Γ2−']);  // (KaTeX's Γ_2^±)
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.tv .tv-multipoles')].map(t => t.querySelectorAll('tbody tr').length)"), [7, 7]);
  const at = await browser.evaluate("(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('.tv .tv-multipoles').querySelectorAll('tbody tr')[2].querySelector('.part[data-part=\"E_{g}\"]').getBoundingClientRect())");
  await browser.hover(at[0], at[1]);
  await browser.waitFor("document.querySelector('.harmonics-tip')", { timeout: 2000 });
  assert.match(await browser.evaluate("document.querySelector('.harmonics-tip').textContent"), /Quadrupole/);
  assert.equal(await browser.evaluate("document.querySelectorAll('.harmonics-tip .harmonics-line').length"), 2);  // yz, xz
  await browser.hover(5, 5);
  await browser.evaluate("document.querySelector('.tv [data-back]').click()");
  // Γ_perm in the data: Mn's (2a) and F's (4f), as the paper's MnF2.
  assert.deepEqual(await browser.evaluate("[...new Set(window.vista.data.site_info.map(info => info[5]))].sort()"),
    ['A<sub>1g</sub> ⊕ B<sub>2g</sub>', 'A<sub>1g</sub> ⊕ B<sub>2g</sub> ⊕ E<sub>u</sub>']);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

test('a plain CIF\'s operation plays its space part alone (no moments, no part for them)', { skip }, async () => {
  await show(browser, 'COD_1000041_NaCl.cif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const visible = "[...document.querySelectorAll('.sym-lists')].find(lists => !lists.hidden)";
  const four = await browser.evaluate(`[...${visible}.querySelectorAll('.sym-op')].findIndex(b => b.querySelector('.nt-i').textContent.replace(/\\s/g, '').includes('4001+'))`);  // (KaTeX writes 4⁺₀₀₁ as 4001+)
  assert.ok(four >= 0, 'the fourfold is listed');
  await browser.evaluate(`[...${visible}.querySelectorAll('.sym-op')][${four}].click()`);
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });  // the end
  assert.doesNotMatch(await browser.evaluate("[...document.querySelectorAll('.sym-card')].find(card => !card.hidden).textContent"), /\+1/);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

test('the Interactions page: a site\'s anisotropy and g-tensor; a bond\'s exchange; the bonds\' list and an orbit', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  await browser.waitFor("document.querySelectorAll('.inter-list tr[data-orbit]').length >= 6");
  const mn = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Mn').sort((p, q) => p.depth - q.depth)[0]`);
  await browser.click(mn.x, mn.y);
  await browser.waitFor("document.querySelector('.inter-chosen').textContent.includes('g-tensor')");
  const site = await browser.evaluate("document.querySelector('.inter-chosen').innerText");
  // (its crystal field a table: k in its header, its ranks the rows' values, 2 to 6)
  const ranks = await browser.evaluate("[...document.querySelectorAll('.inter-chosen .rows-table tbody th')].map(th => th.textContent.replace(/[\\s\\u200b]+/g, ''))");
  assert.ok(ranks.includes('2') && ranks.includes('6'), `ranks ${ranks}`);
  // A site in its local axes (no Global and Local switch: the user's), written as directions under Local Axes.
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-axes').length"), 0);
  assert.match(await browser.evaluate("document.querySelector('.inter-chosen .side-card-head').textContent"), /^Site Mn\d/);
  assert.match(await browser.evaluate("document.querySelector('.inter-chosen').textContent"), /Local Axes/);
  // Flip: the orbit's axes turned over (their line changed); back again.
  const axesLine = "document.querySelector('.inter-chosen .axes-table td').innerHTML";  // (the site's line of its axes)
  const axes = await browser.evaluate(axesLine);
  await browser.evaluate("document.querySelector('.inter-flip').click()");
  assert.notEqual(await browser.evaluate(axesLine), axes);
  await browser.evaluate("document.querySelector('.inter-flip').click()");
  assert.equal(await browser.evaluate(axesLine), axes);
  // A Stevens operator's card: its Cartesian form (𝒪₂⁰ = 2J_z² − J_x² − J_y², MnF₂'s first).
  const operator = await browser.evaluate("(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('.inter-chosen .stevens').getBoundingClientRect())");
  await browser.hover(operator[0], operator[1]);
  await browser.hover(operator[0] + 1, operator[1]);
  await browser.waitFor("document.querySelector('.stevens-tip')", { timeout: 2000 });
  assert.doesNotMatch(await browser.evaluate("document.querySelector('.stevens-tip').textContent"), /symmetrized|=/);  // (its name once, in the head)
  await browser.hover(5, 5);
  // The list: J₁ … J₆ with MnF₂'s distances and coordinations; the second shown with its orbit.
  // More and Less: six shells more, then back to the first six (Less not below them).
  const rows = "document.querySelectorAll('.inter-list tr[data-orbit]').length";
  const shells = await browser.evaluate(rows);
  const press = text => browser.evaluate(`[...document.querySelectorAll('.inter-bonds .side-button')].find(b => b.textContent === '${text}').click()`);
  const less = "[...document.querySelectorAll('.inter-bonds .side-button')].find(b => b.textContent === 'Less').disabled";
  assert.equal(await browser.evaluate(less), true);
  await press('More');
  assert.ok(await browser.evaluate(rows) > shells);
  assert.equal(await browser.evaluate(less), false);
  await press('Less');
  assert.equal(await browser.evaluate(rows), shells);
  const list = await browser.evaluate("[...document.querySelectorAll('.inter-list tr[data-orbit]')].map(tr => [...tr.cells].slice(1, 3).map(td => td.textContent.trim()).join(' '))");
  assert.deepEqual(list.slice(0, 3), ['3.300 Å 2', '3.821 Å 8', '4.874 Å 4']);
  const before = await browser.evaluate(`${ink}(1)`);
  // (no class chosen: no box of its bonds)
  assert.equal(await browser.evaluate("document.querySelector('.inter-members').closest('fieldset').hidden"), true);
  await browser.evaluate("document.querySelectorAll('.inter-list tr[data-orbit]')[1].click()");
  await browser.waitFor("document.querySelector('.inter-list tr.active') && /Hide Orbit/.test(document.querySelector('.inter-chosen').textContent)");
  // Every bond of the class, under the Bond Table (the user's): MnF₂'s second, 8 a site and 2 Mn in the cell, 8 bonds,
  // each its atoms, its translation and its matrix.
  assert.equal(await browser.evaluate("document.querySelector('.inter-members').closest('fieldset').hidden"), false);
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-member-table tbody tr').length"), 8);
  assert.match(await browser.evaluate("document.querySelector('.inter-member-table tbody tr').innerText.replace(/[\\s\\u200b]+/g, '')"), /^Mn\d+–Mn\d+\(−?\d,−?\d,−?\d\)/);
  // (as the bond's card writes it: Spherical too, in the reference's parameters on every bond; Cartesian again)
  await browser.evaluate("[...document.querySelectorAll('.inter-form button')].find(b => b.textContent === 'Spherical').click()");
  assert.ok(await browser.evaluate("[...document.querySelectorAll('.inter-member-table tbody tr')].every(tr => /J±|Jzz/.test(tr.innerText.replace(/[\\s\\u200b]+/g, '')))"), 'every bond in the spherical parameters');
  await browser.evaluate("[...document.querySelectorAll('.inter-form button')].find(b => b.textContent === 'Cartesian').click()");
  const card = await browser.evaluate("document.querySelector('.inter-chosen').innerText");
  assert.match(card, /Distance[\s\S]*Symmetry/);  // (Symmetry: the head says Bond)
  assert.match(await browser.evaluate("document.querySelector('.inter-chosen .side-card-head').textContent"), /^Bond J.*Mn\d+ – Mn\d+$/s);  // (words, its ends beside)
  // A bond's spins in the crystal's axes, global (Generic: the user's; no switch), the whole matrix, then DM below it,
  // and no Local Axes (a spin's are the crystal's).
  assert.match(card, /Exchange[\s\S]*DM/);
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-axes, .inter-chosen .axes-table').length"), 0);
  assert.match(await browser.evaluate("document.querySelector('.inter-chosen').innerText"), /DM/);
  assert.doesNotMatch(await browser.evaluate("document.querySelector('.inter-chosen').innerText"), /Heisenberg/);
  assert.doesNotMatch(await browser.evaluate("document.querySelector('.inter-chosen').innerText"), /Symmetric/);
  await pause(300);
  assert.notEqual(await browser.evaluate(`${ink}(1)`), before, 'the orbit\'s bonds are drawn');
  await browser.screenshot(`${SCREENS}/interactions.png`);
  // Back to the Structure page: the orbit put away.
  await browser.evaluate(`document.querySelector('.side-pages [data-page="structure"]').click()`);
  await pause(200);
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  assert.match(await browser.evaluate("document.querySelector('.inter-chosen').textContent"), /Hide Orbit/);  // (the list's bond back as it was)
  // A class chosen from the list is let go by a second click on it, and by a click on nothing in the view (the user's:
  // as it was at first).
  await browser.evaluate("document.querySelector('.inter-list tr.active').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-list tr.active').length"), 0);
  await browser.evaluate("document.querySelectorAll('.inter-list tr[data-orbit]')[1].click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-list tr.active').length"), 1);
  const corner = await browser.evaluate("(r => [r.left + 6, r.top + 6])(document.querySelector('.viewer-stage canvas').getBoundingClientRect())");
  await browser.click(corner[0], corner[1]);
  await pause(100);
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-list tr.active').length"), 0);
  assert.deepEqual(errors(browser.logs), []);
});

// Every atom named as its species and its number among the cell's sites of it (Co1): never the file's label (CoTa3S6's
// are Co_1_00, Ta1_1_01), nor a subscript. A class further than 6 Å, added as bonds: the slider reaches it, and the
// atoms it reaches beyond the cells can be chosen.
test('names: Co1, never Co_1_00; a far class added as bonds, its range on the slider, its far atoms chosen', { skip }, async () => {
  await show(browser, '05_CoTa3S6_tetrahedral_tripleQ.mcif');
  const [atom] = await browser.evaluate(frontAtoms);
  await browser.click(atom.x, atom.y);
  await pause(100);
  const head = await browser.evaluate("document.querySelector('.side-selection .side-card-head span').innerHTML");
  assert.match(head, /^<b>(Co|Ta|S)\d+<\/b>$/);
  assert.doesNotMatch(await browser.evaluate("document.querySelector('.viewer').textContent"), /[A-Z][a-z]?\d*_\d/);
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  await browser.waitFor("document.querySelectorAll('.inter-list tr[data-orbit]').length > 1");
  await browser.evaluate("[...document.querySelectorAll('.inter-list tr[data-orbit]')].find(tr => parseFloat(tr.cells[1].textContent) > 6).click()");
  await browser.evaluate("[...document.querySelectorAll('.inter-chosen button')].find(b => b.textContent === '+ Add Bonds').click()");
  await pause(300);
  const [lo, hi, top] = await browser.evaluate("(heads => [...heads.map(h => Number(h.getAttribute('aria-valuenow'))), Number(heads[1].getAttribute('aria-valuemax'))])([...[...document.querySelectorAll('.bond-set')].at(-1).querySelectorAll('.side-range-head')])");
  assert.ok(lo > 6 && hi < top, `${lo}–${hi} Å on a slider to ${top} Å`);
  // Outside off at first, its box saying so; then on, for the atoms beyond the cells.
  const outside = "[...document.querySelectorAll('.bond-set')].at(-1).querySelector('.bond-shell-row input')";
  assert.equal(await browser.evaluate(`${outside}.checked`), false);
  await browser.evaluate(`${outside}.click()`);
  await pause(300);
  await browser.evaluate(`document.querySelector('.side-pages [data-page="structure"]').click()`);
  const far = await browser.evaluate(`(() => {
    const box = document.querySelector('.viewer-stage canvas').getBoundingClientRect();
    const near = (x, y) => window.vista.viewer.positions().some(p => Math.hypot(p.x - x, p.y - y) < 25);
    for (let y = box.top + 4; y < box.bottom; y += 6) for (let x = box.left + 4; x < box.right; x += 6) {
      const html = window.vista.viewer.cardAt(x, y);
      const head = html && Object.assign(document.createElement('div'), { innerHTML: html }).querySelector('.side-card-head span')?.textContent;
      if (/^Co\\d+$/.test(head ?? '') && !near(x, y)) return [x, y, head];
    }
    return null;
  })()`);
  assert.ok(far, 'an atom beyond the cells under the pointer');
  await browser.click(far[0], far[1]);
  await pause(100);
  assert.equal(await browser.evaluate("document.querySelector('.side-selection .side-card-head span').textContent"), far[2]);
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  assert.deepEqual(errors(browser.logs), []);
});

test('sublattices past six: the helix\'s moments coloured by their spin axes, with the axes\' key; Legend off, the colours without it', { skip }, async () => {
  await show(browser, '08_Gd3_Ru095Rh005_4_Al12_circular_helix.mcif');
  const box = "[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Show Sublattices').querySelector('input')";
  const legendBox = "[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Legend').querySelector('input')";
  assert.equal(await browser.evaluate(`${box}.disabled`), false);
  assert.equal(await browser.evaluate(`${legendBox}.disabled`), true);  // (greyed out until there are sublattices to show)
  // (the drawing's colour, past the key's corner: how far its pixels are from grey, summed)
  const hue = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) if ((i / 4) % c.width > 200 || (i / 4) / c.width > 80) sum += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); return sum; })()`;
  const before = await browser.evaluate(`${ink}(1)`), greyer = await browser.evaluate(hue);
  await browser.evaluate(`${box}.click()`);
  await browser.waitFor("document.querySelectorAll('.viewer-classes .axes-pair').length === 3");
  await pause(200);
  assert.notEqual(await browser.evaluate(`${ink}(1)`), before);
  // The first pair's + and −, drawn in its swatch; the swatches in a saved image too (its key's colours).
  assert.equal(await browser.evaluate("document.querySelector('.viewer-classes .axes-pair svg').querySelectorAll('line').length"), 3);
  const coloured = await browser.evaluate(`(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, 160, 50).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 80) n++; return n; })()`);
  assert.ok(coloured > 300, `the key's swatches in the image: ${coloured} coloured pixels`);
  await browser.screenshot(`${SCREENS}/sublattices-by-axes.png`);
  // Legend off (the user's): the key put away, in the view and in a saved image, the arrows as coloured as before; on again.
  assert.equal(await browser.evaluate(`${legendBox}.disabled`), false);
  const coloursOn = await browser.evaluate(`${ink}(1)`);
  await browser.evaluate(`${legendBox}.click()`);
  assert.equal(await browser.evaluate("document.querySelector('.viewer-classes').hidden"), true);
  const left = await browser.evaluate(`(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, 160, 50).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 80) n++; return n; })()`);
  assert.ok(left < coloured / 10, `no key in the image: ${left} coloured pixels, ${coloured} with it`);
  const coloursLeft = await browser.evaluate(hue);
  assert.ok(coloursLeft > greyer * 1.05, `the arrows still coloured: ${coloursLeft}, ${greyer} without sublattices`);
  await browser.evaluate(`${legendBox}.click()`);
  assert.equal(await browser.evaluate("document.querySelector('.viewer-classes').hidden"), false);
  assert.equal(await browser.evaluate(`${ink}(1)`), coloursOn);
  assert.deepEqual(errors(browser.logs), []);
});

// A38 (the user's, 9 November): colours below the species', on the Display page's card for the chosen atom; Fe₃O₄'s Fe
// on two sites (8a, 16d).
test('colours per site, per atom, per moment and per sublattice (A38): Fe₃O₄\'s card, Apply to All Fe, the legend\'s picker, Reset All', { skip }, async () => {
  await show(browser, '12_Fe3O4_ferrimagnet.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=display]').click()");
  // (pixels of a kind in an image of the view: blue, yellow, green, magenta)
  const count = test => `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (${test}) n++; } return n; })()`;
  const blue = count('b > r + 80 && b > g + 30'), yellow = count('r > 200 && g > 160 && b < 90'), green = count('g > r + 60 && g > b + 60'), magenta = count('r > 150 && b > 150 && g < 100');
  const card = "[...document.querySelectorAll('[data-page=display] .side-card')].find(c => [...c.querySelectorAll('.side-label')].some(l => l.textContent === 'Moment'))";
  const fe = await browser.evaluate("window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)[0]");
  await browser.click(fe.x, fe.y);
  await browser.waitFor(card);
  assert.deepEqual(await browser.evaluate(`[...${card}.querySelectorAll('.side-label')].map(l => l.textContent)`), ['Site Colour', 'Colour', 'Site Moments', 'Moment']);
  const paste = async (label, rgb) => {
    await browser.evaluate(`[...${card}.querySelectorAll('.side-row')].find(r => r.querySelector('.side-label').textContent === '${label}').querySelector('.colour-swatch').click(), true`);
    await browser.evaluate(`(input => { input.value = '${rgb}'; input.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^="RGB"]'))`);
    await browser.key('Escape');
    await pause(400);
  };
  const kept = () => browser.evaluate('window.vista.viewer.ownColours()');
  // Its site's colour: every Fe on its site, blue; then this atom alone, yellow; then its moment, green.
  const blue0 = await browser.evaluate(blue), yellow0 = await browser.evaluate(yellow), green0 = await browser.evaluate(green);
  await paste('Site Colour', '0, 160, 255');
  const blue1 = await browser.evaluate(blue);
  assert.ok(blue1 > blue0 + 2000, `the site blue: ${blue0} → ${blue1} blue pixels`);
  assert.deepEqual(Object.values((await kept()).sites), [{ colour: '#00a0ff' }]);
  await paste('Colour', '255, 200, 0');
  const yellow1 = await browser.evaluate(yellow);
  assert.ok(yellow1 > yellow0 + 100, `the atom yellow: ${yellow0} → ${yellow1} yellow pixels`);
  assert.deepEqual(Object.values((await kept()).atoms), [{ colour: '#ffc800' }]);
  await paste('Moment', '0, 200, 0');
  const green1 = await browser.evaluate(green);
  assert.ok(green1 > green0 + 30, `its moment green: ${green0} → ${green1} green pixels`);
  // Apply to All Fe: the site's colour the species' (its chip's under the view too), the sites' own let go.
  await browser.evaluate("[...document.querySelectorAll('[data-page=display] .side-actions button')].find(b => b.textContent === 'Apply to All Fe').click()");
  await pause(400);
  assert.deepEqual((await kept()).sites, {});
  assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('.viewer:not(.bz, .tv) .legend-item[data-index] .swatch')).backgroundColor"), 'rgb(0, 160, 255)');
  // Show Sublattices: the card's Sublattice; a sublattice's colour from the legend's swatch, magenta.
  await browser.evaluate(`[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Show Sublattices').querySelector('input').click()`);
  await pause(400);
  assert.ok(await browser.evaluate(`[...${card}.querySelectorAll('.side-label')].some(l => l.textContent === 'Sublattice')`));
  const magenta0 = await browser.evaluate(magenta);
  await browser.evaluate("document.querySelectorAll('.viewer-classes .class-swatch')[1].click(), true");
  await browser.evaluate(`(input => { input.value = '255, 0, 255'; input.dispatchEvent(new Event('input')); return true; })(document.querySelector('.colour-picker input[aria-label^="RGB"]'))`);
  await browser.key('Escape');
  await pause(400);
  const magenta1 = await browser.evaluate(magenta);
  assert.ok(magenta1 > magenta0 + 200, `the sublattice magenta: ${magenta0} → ${magenta1} magenta pixels`);
  assert.deepEqual((await kept()).classes, { 1: '#ff00ff' });
  // Reset All: none of them left, the picture's blue gone with the species' own.
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  await pause(500);
  assert.deepEqual(await kept(), { sites: {}, atoms: {}, classes: {} });
  assert.ok(await browser.evaluate(blue) < blue0 + 200, 'no blue after Reset All');
  await browser.screenshot(`${SCREENS}/a38-colours.png`);
  assert.deepEqual(errors(browser.logs), []);
});

test('on a phone: the layout fits, and a tap shows an atom\'s card at once', { skip }, async () => {
  const phone = await launch({ phone: true });
  try {
    await phone.goto(server.url);
    await phone.waitFor(`document.querySelectorAll('#examples [data-file]').length === ${EXAMPLES.length}`);
    assert.ok(await phone.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'no sideways scrolling');
    await phone.screenshot(`${SCREENS}/phone-start.png`);
    await show(phone, '03_Mn3Ge_ideal_120deg.mcif');
    assert.ok(await phone.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'no sideways scrolling');
    // The bar fits the phone (the window itself not widened to hold it), the compound named; the head's tools one row.
    assert.equal(await phone.evaluate('window.innerWidth'), 390);
    assert.ok(await phone.evaluate("document.getElementById('file-name').getBoundingClientRect().width > 20"), 'the compound in the bar');
    assert.equal(await phone.evaluate("new Set([...document.querySelector('.viewer-head').children].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().top))).size"), 1);
    // Common Origin off where the window is narrow (on where it is wide).
    assert.equal(await phone.evaluate("[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Common Origin').querySelector('input').checked"), false);
    // The sidebar a sheet at the foot: its tabs showing; a tap on one pulls it to half the screen, the stage giving way;
    // a tap on the same tab lets it down.
    const sheet = "(s => [s.dataset.sheet, Math.round(s.getBoundingClientRect().height), Math.round(document.querySelector('.viewer-stage').getBoundingClientRect().height)])(document.querySelector('.viewer-side'))";
    const [state0, peek, stage0] = await phone.evaluate(sheet);
    assert.equal(state0, 'peek');
    assert.ok(peek > 30 && peek < 80, `peek ${peek}`);
    await phone.evaluate("document.querySelector('.viewer-side [role=tab].active').click()");
    await pause(400);
    const [state1, half, stage1] = await phone.evaluate(sheet);
    assert.equal(state1, 'half');
    assert.ok(Math.abs(half - 844 / 2) < 2, `half ${half}`);
    assert.ok(stage1 < stage0 - 200, `the stage ${stage0} → ${stage1}`);
    await phone.screenshot(`${SCREENS}/phone-sheet.png`);
    await phone.evaluate("document.querySelector('.viewer-side [role=tab].active').click()");
    await pause(400);
    assert.equal((await phone.evaluate(sheet))[0], 'peek');
    // Open: one menu on a phone, a file or an example.
    await phone.evaluate("document.getElementById('examples-button').click()");
    assert.equal(await phone.evaluate("[...document.querySelectorAll('.top-menu button')].filter(b => b.offsetParent)[0].textContent"), 'Choose a File');
    await phone.evaluate("document.getElementById('examples-button').click()");
    const [atom] = await phone.evaluate(frontAtoms);
    await phone.tap(atom.x, atom.y);
    await pause(50);
    assert.ok(!(await phone.evaluate("document.querySelector('.atom-tip').hidden")), 'the card at once');
    await phone.screenshot(`${SCREENS}/phone-viewer.png`);
    assert.deepEqual(errors(phone.logs), []);
  } finally {
    await phone.close();
  }
});

// U11: Save as Default keeps the display choices for every later file (in the browser), and Reset All clears them.
test('Save as Default alone keeps the display choices; Reset All undoes them, what was saved left as it is', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate('localStorage.clear()');
  const output = label => `${sideRow(label)}.querySelector('output').textContent`;
  const radii = `[...${sideRow('Radii')}.querySelectorAll('button')].find(b => b.classList.contains('active')).textContent`;
  await browser.evaluate(`(() => {
    const scale = ${sideRow('Scale')}.querySelector('input');
    scale.value = 1.3; scale.dispatchEvent(new Event('input'));
    [...${sideRow('Radii')}.querySelectorAll('button')].find(b => b.textContent === 'Ionic').click();
  })()`);
  assert.equal(await browser.evaluate("localStorage.getItem('vista:display')"), null, 'nothing kept by itself');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Save as Default').click()");
  await show(browser, 'COD_1000041_NaCl.cif');
  assert.equal(await browser.evaluate(output('Scale')), '1.30×');
  assert.equal(await browser.evaluate(radii), 'Ionic');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  assert.equal(await browser.evaluate(output('Scale')), '1.00×');
  assert.equal(await browser.evaluate(radii), 'Fixed');
  assert.notEqual(await browser.evaluate("localStorage.getItem('vista:display')"), null, 'what was saved, left');
  await show(browser, '01_MnF2_collinear.mcif');
  assert.equal(await browser.evaluate(output('Scale')), '1.30×');
  await browser.evaluate('localStorage.clear()');
  assert.deepEqual(errors(browser.logs), []);
});

// A3: a look (another program's: its colours, radii and model, and VESTA's whole: everything it starts a file with), a
// model, and a species' own colour from its chip.
test('styles: VESTA\'s look, whole; vista\'s back; Space-Filling, a species\' own colour from its chip', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const swatch = "document.querySelector('.legend-item[data-index=\"0\"] .swatch').style.background";
  const pick = (menu, text) => browser.evaluate(`(() => { document.querySelector('[aria-label="${menu}"]').click();
    [...document.querySelectorAll('.side-menu-item')].find(i => i.textContent === '${text}').click(); })()`);
  const output = label => browser.evaluate(`${sideRow(label)}.querySelector('output').textContent`);
  const active = label => browser.evaluate(`[...${sideRow(label)}.querySelectorAll('button')].find(b => b.classList.contains('active'))?.textContent`);
  const looks = () => browser.evaluate(`document.querySelector('[aria-label="Looks like"]').value`);
  assert.equal(await browser.evaluate(swatch), 'rgb(156, 122, 199)');  // Jmol's Mn
  assert.equal(await looks(), 'vista');
  const before = { scale: await output('Scale'), fog: await output('Depth Fog'), ambient: await output('Ambient'), specular: await output('Specular'), length: await active('Length') };
  await pick('Looks like', 'VESTA');
  await pause(300);
  assert.equal(await browser.evaluate(swatch), 'rgb(168, 8, 158)');  // VESTA's own Mn
  assert.ok(await browser.evaluate("document.querySelector('[data-bonds]').classList.contains('active')"), 'its bonds shown');
  // (its atomic radii at 40 %, its finish and light, its depth-cueing, its arrows: the largest 3 Å long, through their
  // atoms, 0.5 Å, their heads short and wide)
  assert.deepEqual({ radii: await active('Radii'), scale: await output('Scale'), specular: await output('Specular'), ambient: await output('Ambient'), fog: await output('Depth Fog'),
    length: await active('Length'), per: await output('Per \u03bcB'), head: await output('Head Size'), headLength: await output('Head Length'), tail: await output('Tail Width'),
    pivot: await active('Pivot'), thickness: await output('Thickness') },
  { radii: 'Atomic', scale: '1.00×', specular: '0.80', ambient: '0.13', fog: '0.58×', length: 'Per \u03bcB', per: '0.65 Å', head: '1.93×', headLength: '0.58×', tail: '3.33×',
    pivot: 'Centre', thickness: '0.20 Å' });
  assert.equal(await looks(), 'vesta');
  assert.equal(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [aria-label="Light"]').value`), 'front');  // (VESTA's head-on light)
  await pick('Looks like', 'vista');
  await pause(300);
  assert.deepEqual({ scale: await output('Scale'), fog: await output('Depth Fog'), ambient: await output('Ambient'), specular: await output('Specular'), length: await active('Length') }, before);
  assert.equal(await active('Radii'), 'Fixed');
  assert.equal(await looks(), 'vista');
  await pick('Looks like', 'VESTA');
  await pause(300);
  await pick('Model', 'Space-Filling');
  await pause(300);
  assert.equal(await browser.evaluate(`${sideRow('Scale')}.querySelector('output').textContent`), '2.00×');
  // (its chip right-clicked: the Display page's Selection, its colour there)
  await browser.evaluate("document.querySelector('.legend-item[data-index=\"0\"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))");
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-selecting')].find(s => !s.closest('[hidden]')).querySelector('.colour-swatch').click(), true");
  await browser.evaluate("(c => { c.value = '#ff0000'; c.dispatchEvent(new Event('input')); })(document.querySelector('.colour-picker input[aria-label^=\"HTML\"]'))");
  assert.equal(await browser.evaluate(swatch), 'rgb(255, 0, 0)');
  await browser.screenshot(`${SCREENS}/styles.png`);
  await browser.key('Escape');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  assert.equal(await browser.evaluate(swatch), 'rgb(156, 122, 199)');
  assert.equal(await browser.evaluate("localStorage.getItem('vista:display')"), null);
  assert.deepEqual(errors(browser.logs), []);
});

// U14: cards for more than atoms: a symmetry element (where it lies, its operations), a bond (its length and
// symmetry), a polyhedron (its measures). Found by sweeping the stage for what is under each point.
test('cards for a symmetry element, a bond and a polyhedron', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('[data-bonds]').click()");
  await browser.evaluate("[...document.querySelectorAll('.side-option')].filter(l => ['Axes', 'Planes'].includes(l.textContent)).forEach(l => l.querySelector('input').click())");
  await pause(300);
  const found = await browser.evaluate(`(() => {
    const box = document.querySelector('.viewer-stage canvas').getBoundingClientRect();
    const heads = {};
    for (let y = box.top + 4; y < box.bottom; y += 8) for (let x = box.left + 4; x < box.right; x += 8) {
      const html = window.vista.viewer.cardAt(x, y);
      if (!html) continue;
      const card = Object.assign(document.createElement('div'), { innerHTML: html });
      const head = card.querySelector('.side-card-head').textContent;
      const kind = /Screw Axis/.test(head) ? 'screw' : /Mirror Plane/.test(head) ? 'mirror' : /–/.test(head) ? 'bond' : /Octahedron/.test(head) ? 'polyhedron' : null;
      if (kind && !heads[kind]) heads[kind] = [...card.querySelectorAll('th')].map(th => th.textContent);
    }
    return heads;
  })()`);
  assert.equal(found.screw[0], 'Location');
  assert.match(found.screw[1], /^Operations?$/);  // (a 2_1's one, or a 4_2's several)
  assert.deepEqual(found.mirror, ['Location', 'Operation']);
  assert.deepEqual(found.bond, ['Length', 'Symmetry']);
  assert.deepEqual(found.polyhedron.slice(0, 3), ['Shape', 'Volume', 'Distortion Index']);
  await browser.evaluate("[...document.querySelectorAll('.side-option')].filter(l => ['Axes', 'Planes'].includes(l.textContent)).forEach(l => l.querySelector('input').click())");
  await browser.evaluate("document.querySelector('[data-bonds]').click()");
});

// U15: fractions in the boundary's boxes and in [uvw]: read, kept as typed, and stepped.
test('fractions typed: the boundary to 1/2 along c, kept as typed; arrows step it', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const count = 'window.vista.viewer.positions().length';
  const before = await browser.evaluate(count);
  await browser.evaluate("(box => { box.value = '1/2'; box.dispatchEvent(new Event('change')); })(document.querySelectorAll('.side-bound')[5])");
  await pause(200);
  assert.equal(await browser.evaluate("document.querySelectorAll('.side-bound')[5].value"), '1/2');
  const half = await browser.evaluate(count);
  assert.ok(half < before, `${before} atoms, then ${half}`);
  await browser.evaluate("document.querySelectorAll('.side-bound')[5].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))");
  assert.equal(await browser.evaluate("document.querySelectorAll('.side-bound')[5].value"), '0.6');
  await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-foot button')].find(b => b.textContent === 'Reset All').click()");
  assert.equal(await browser.evaluate(count), before);
  assert.deepEqual(errors(browser.logs), []);
});

// U1: the sidebar's pages, each one kind of thing, Display last of the first row; a second row for group theory.
// Structure: the selection, the facts, the crystal's sites (a row shows its orbit); Symmetry: the selection (the
// chosen atom's site symmetry, its orbit), the operations, the elements (last, folded); Representations: the selection
// (the chosen atom's Γ_perm and Γ_mag), the multipoles; Display: every drawing control and the view, Save as Default
// and Reset All. The player over the view's lower right with the Symmetry page alone.
test('the pages: Structure, Symmetry, Interactions; then Representations, Display', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-pages-row')].map(row => [...row.querySelectorAll('[role=tab]')].map(tab => tab.textContent))"),
    [['Structure', 'Symmetry', 'Interactions'], ['Representations', 'Display']]);  // (peers, spread over two rows; Display last: the user's)
  assert.ok(await browser.evaluate("document.querySelector('.viewer-player').hidden"), 'no player off the Symmetry page');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  assert.ok(await browser.evaluate("!document.querySelector('.viewer-player').hidden && document.querySelector('.viewer-player').closest('.viewer-stage') !== null"), 'the player over the view');
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  const sections = "JSON.stringify(Object.fromEntries([...document.querySelectorAll('.viewer:not(.bz, .tv) .side-page')].map(p => [p.dataset.page, [...p.querySelectorAll(':scope > .side-section > summary, :scope > .side-pane > .side-section > summary')].map(s => s.firstChild.textContent)])))";
  assert.deepEqual(JSON.parse(await browser.evaluate(sections)), {
    structure: ['Selection', 'Structure', 'Sources'], display: ['Selection', 'Display', 'View'],  // (Sources: the file's references, entry and name, the user's)
    symmetry: ['Selection', 'Symmetry Operations', 'Symmetry Elements (ITA Symbols)'],
    interactions: ['Selection', 'Bonds'], representations: ['Selection', 'Wyckoff Orbits', 'Character Table'],
  });
  // (Γ_perm, Γ_mag and Γ_disp, boxes in one section, the user's; each head its definition)
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=representations] .side-section > .side-group > legend')].map(l => l.textContent)"),
    ['Permutation Representations', 'Magnetic Representations', 'Displacement Representations']);
  const flat = "replace(/[\\s\\u200b]+/g, '')";
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .orbit-table thead th:last-child')].map(th => th.textContent.${flat})`),
    ['Γperm', 'Γmag=Γ1+⊗Γperm', 'Γdisp=Γ1−⊗Γperm']);
  // MnF₂'s Γ_disp, rutile's: Mn A2u ⊕ B1u ⊕ 2Eu, F A1g ⊕ A2g ⊕ A2u ⊕ B1g ⊕ B1u ⊕ B2g ⊕ Eg ⊕ 2Eu.
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .orbit-table')[2].querySelectorAll('tbody tr td:last-child')].map(td => td.textContent.${flat})`),
    ['A2u⊕B1u⊕2Eu', 'A1g⊕A2g⊕A2u⊕B1g⊕B1u⊕B2g⊕Eg⊕2Eu']);
  // (Crystal Sites and Magnetic Moments boxes in Structure, the user's, as the Display page's groups)
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=structure] .side-section > .side-group > legend')].map(l => l.textContent)"),
    ['Crystal Sites', 'Magnetic Moments']);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.viewer:not(.bz, .tv) [data-page=display] .side-section:first-of-type > .side-group > legend')].map(l => l.textContent)"),
    ['Style', 'Atoms', 'Moments', 'Bonds', 'Polyhedra', 'Unit Cells', 'Lighting', 'Scene']);
  assert.ok(await browser.evaluate("Boolean(document.querySelector('[data-page=display] .side-foot'))"));
  assert.ok(await browser.evaluate("!document.querySelector('[data-page=symmetry] .structure-rows')"), 'the space group the Structure page\'s alone');
  // Crystal Sites: each site by its element (no number), its coordinates, the file's own (F1 at 0.3046, 0.3046, 0: the
  // crystal written in the file's own cell and origin, SETTINGS.md); Magnetic Moments: Mn's allowed and given.
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.site-table tbody tr')].map(tr => tr.cells[0].textContent + ' ' + [...tr.cells].slice(3).map(td => td.textContent).join(' '))"),
    ['Mn 0 0 0', 'F 0.3046 0.3046 0']);
  assert.match(await browser.evaluate("document.querySelector('.moment-table tbody').innerText.replace(/\\s+/g, ' ')"), /^Mn 2a \(0,\s*0,\s*m.*\(0\.00, 0\.00, 4\.60\)$/);
  assert.ok(await browser.evaluate("![...document.querySelectorAll('[data-page=symmetry] .side-section')].at(-1).open"), 'the elements folded');
  const [atom] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Mn').sort((p, q) => p.depth - q.depth)`);
  await browser.click(atom.x, atom.y);
  await pause(100);
  assert.doesNotMatch(await browser.evaluate("document.querySelector('[data-page=structure] .side-selection').textContent"), /Γ|Show Orbit/);
  assert.match(await browser.evaluate("document.querySelector('[data-page=representations] .side-selection').textContent"), /Γ.*perm.*Γ.*mag/s);
  // The orbit from the Wyckoff label in the atom's card (the user's, in place of Show Orbit): bold while shown.
  const chosen = "document.querySelector('[data-page=symmetry] .side-selection')";
  assert.match(await browser.evaluate(`${chosen}.textContent`), /Site Symmetry/);
  assert.doesNotMatch(await browser.evaluate(`${chosen}.textContent`), /Γ|Show Orbit/);
  assert.equal(await browser.evaluate(`${chosen}.querySelector('.wyckoff-toggle').textContent`), '2a');
  await browser.evaluate(`${chosen}.querySelector('.wyckoff-toggle').click()`);
  assert.ok(await browser.evaluate(`${chosen}.querySelector('.wyckoff-toggle').classList.contains('active')`));
  await browser.evaluate(`${chosen}.querySelector('.wyckoff-toggle').click()`);
  assert.ok(await browser.evaluate(`!${chosen}.querySelector('.wyckoff-toggle').classList.contains('active')`));
  // A row of Crystal Sites: an atom of that site chosen, its orbit shown, the row marked; again, nothing chosen.
  const row = "document.querySelector('[data-page=structure] .site-table tbody tr[data-site]:nth-child(2)')";
  await browser.evaluate(`${row}.click()`);
  assert.ok(await browser.evaluate(`${row}.classList.contains('active')`));
  assert.match(await browser.evaluate("document.querySelector('[data-page=structure] .side-selection .side-card-head').textContent"), /^F\d/);
  assert.ok(await browser.evaluate(`${chosen}.querySelector('.wyckoff-toggle').classList.contains('active')`));  // (its orbit shown)
  await browser.evaluate(`${row}.click()`);
  assert.ok(await browser.evaluate(`!${row}.classList.contains('active') && !document.querySelector('[data-page=structure] .side-selection .side-card')`));
  assert.deepEqual(errors(browser.logs), []);
});

// A term's shapes shelved (the user's): a term hovered or clicked draws nothing and is not marked.
test('a term\'s shapes shelved: nothing drawn, nothing pinned', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  const [fe] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)`);
  await browser.click(fe.x, fe.y);
  await browser.waitFor("document.querySelector('.inter-chosen .inter-term[data-k=\"2\"]')");
  await pause(300);
  const before = await browser.evaluate(`${ink}(1)`);
  const term = await browser.evaluate("(r => [r.left + 3, r.top + r.height / 2])(document.querySelector('.inter-chosen .inter-term[data-k=\"2\"]').getBoundingClientRect())");
  await browser.hover(term[0], term[1]);
  await pause(300);
  await browser.click(term[0], term[1]);
  await browser.hover(5, 5);
  await pause(400);
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-term.pinned').length"), 0);
  assert.ok(Math.abs(await browser.evaluate(`${ink}(1)`) - before) < 0.05 * before, 'nothing drawn');
  await browser.evaluate(`document.querySelector('.side-pages [data-page="structure"]').click()`);
  assert.deepEqual(errors(browser.logs), []);
});

// A part of Γ_perm of three dimensions pictured (FeF3's Fe T2g, as find-gamma's bc00cf2 checks it): each site's arrow in
// the x̂, ŷ, ẑ pairs' colours, the key a colour sphere in the top left corner, in the image as on the stage.
test('a part of Γ_perm pictured in the pairs\' colours, its key a colour sphere in the corner', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const corner = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(8, 8, 132, 132).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 1]) + Math.abs(d[i + 1] - d[i + 2]) > 60) n++; return n; })()`;
  const before = await browser.evaluate(corner);
  const [fe] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)`);
  await browser.click(fe.x, fe.y);
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  await browser.evaluate("[...document.querySelectorAll('[data-page=representations] .perm-part')].find(b => b.textContent.includes('T')).click()");
  await pause(300);
  const after = await browser.evaluate(corner);
  assert.ok(after > before + 1000, `the key's colours in the image's corner: ${before} → ${after} pixels`);
  await browser.screenshot(`${SCREENS}/perm-T2g.png`);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// A12: the ligands and the neighbours each species at each distance one row (F × 4), not one atom a row; a neighbour's
// row chooses the pair.
test('ligands and neighbours by distance: MnF2\'s Mn, F × 2 at 2.100 Å and F × 4 at 2.130 Å; a row chooses the pair', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const [mn] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Mn').sort((p, q) => p.depth - q.depth)`);
  await browser.click(mn.x, mn.y);
  await pause(100);
  const rows = selector => browser.evaluate(`[...document.querySelectorAll('${selector} tbody tr')].map(tr => tr.innerText.replace(/\\s+/g, ' ').trim())`);
  assert.deepEqual(await rows('[data-page=structure] .side-card:nth-of-type(2) .side-table'), ['F × 2 2.100 Å', 'F × 4 2.130 Å']);
  // (A11: its shape, the nearest ideal one by continuous shape measure)
  assert.match(await browser.evaluate("document.querySelector('[data-page=structure] .side-card:nth-of-type(2)').innerText"), /Shape\s+Octahedron\n/);
  assert.doesNotMatch(await browser.evaluate("document.querySelector('[data-page=structure] .side-card:nth-of-type(2)').innerText"), /Trigonal Prism/);  // (none near)
  const neighbours = await rows('.neighbour-table');
  assert.deepEqual(neighbours.slice(0, 3), ['F × 2 2.100 Å', 'F × 4 2.130 Å', 'Mn × 2 3.300 Å']);
  await browser.evaluate("document.querySelectorAll('.neighbour-table tr.pickable')[2].click()");
  assert.match(await browser.evaluate("document.querySelector('[data-page=structure] .side-card').innerText"), /Mn\d+\s*–\s*Mn\d+[\s\S]*3\.300 Å/);
  assert.deepEqual(errors(browser.logs), []);
});

// The crystal's character table (src/ui/charactertables.js). Glycine's C2h fits the sidebar (its characters signed): a
// label clicked, its square with [Γ²] and {Γ²}; two, their product; clicked again, none. MnF₂'s D4h does not: its buttons alone, each turning
// the panel to the group tables' face (src/ui/tablesview.js), its table chosen, the address with it: there a class's
// head has its operations on a card, a label its basis functions, and a label clicked its card in the face's selection
// (its names, its square and cube); the product table in three blocks, one line a cell; the crystal's correlation
// table its compatibility table, a column for each site group and little co-group; a site chosen, its own; Back, the
// structure again.
test('the character table: in the sidebar where it fits, else on the group tables\' face; an irrep\'s card; products, correlations', { skip }, async () => {
  const section = "document.querySelector('[data-page=representations] .character-table')";
  const flat = element => `${element}.innerText.replace(/[\\s\\u200b]+/g, '')`;
  await show(browser, 'COD_2103307_glycine.cif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  await browser.waitFor(`${section}?.querySelector('.ct-irrep') && ${section}.querySelector('.ct-fit').dataset.width`, { timeout: 5000 });
  assert.equal(await browser.evaluate(`${section}.querySelector('.ct-fit').classList.contains('ct-wide')`), false);
  assert.deepEqual(await browser.evaluate(`[...${section}.querySelectorAll('.ct-irrep')].map(b => ${flat('b')})`),
    ['Ag', 'Bg', 'Au', 'Bu', 'Γ3g', 'Γ4g', 'Γ3u', 'Γ4u']);
  assert.deepEqual(await browser.evaluate(`[...${section}.querySelectorAll('.ct-table tbody tr:first-child td')].map(td => ${flat('td')})`), ['+1', '+1', '+1', '+1']);  // (signed)
  const click = label => browser.evaluate(`[...${section}.querySelectorAll('.ct-irrep')].find(b => ${flat('b')} === '${label}').click()`);
  const products = () => browser.evaluate(`${section}.querySelector('.ct-product-table') ? ${flat(`${section}.querySelector('.ct-product-table')`)} : null`);
  await click('Bu');
  assert.match(await products(), /^Bu⊗BuAg\[B(2u|u2)\]Ag$/);  // (Bu ⊗ Bu, [Bu²])
  await click('Γ3g');
  assert.equal(await products(), 'Bu⊗Γ3gΓ4u');
  await click('Bu');
  await click('Γ3g');
  assert.equal(await products(), null);

  await show(browser, '01_MnF2_collinear.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  await browser.waitFor(`${section}?.querySelector('.ct-fit')?.dataset.width`, { timeout: 5000 });
  assert.equal(await browser.evaluate(`${section}.querySelector('.ct-fit').classList.contains('ct-wide')`), true);
  assert.deepEqual(await browser.evaluate(`[...${section}.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.textContent)`), ['Character Table', 'Product Table', 'Correlation Table', 'Multipoles']);
  await browser.evaluate(`${section}.querySelector('[data-tab="character"]').click()`);
  await browser.waitFor("document.querySelector('.turning').dataset.face === 'tables' && document.querySelector('.tv .ct-table')", { timeout: 5000 });
  assert.match(await browser.evaluate('location.hash'), /^#01_MnF2_collinear\.mcif\/representations\/tables$/);
  const at = selector => browser.evaluate(`(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })(${selector})`);
  const irrep = name => `[...document.querySelectorAll('.tv .tv-body .ct-irrep')].find(b => ${flat('b')} === '${name}')`;
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('.tv .tv-body .ct-irrep')].map(b => ${flat('b')})`),
    ['A1g', 'A2g', 'B1g', 'B2g', 'Eg', 'A1u', 'A2u', 'B1u', 'B2u', 'Eu', 'Γ6g', 'Γ7g', 'Γ6u', 'Γ7u']);
  await browser.hover(...await at("document.querySelectorAll('.tv th[data-class]')[1]"));
  await browser.waitFor("document.querySelector('.harmonics-tip')", { timeout: 2000 });
  assert.equal(await browser.evaluate("document.querySelectorAll('.harmonics-tip .harmonics-line').length"), 2);  // (2C4: its two operations)
  await browser.hover(5, 5);
  await browser.hover(...await at(irrep('Eu')));
  await browser.waitFor("document.querySelector('.harmonics-tip')", { timeout: 2000 });
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.harmonics-tip .harmonics-line')].map(l => l.innerText.replace(/[\\s\\u200b]+/g, ''))"), ['(x,y)']);
  await browser.hover(5, 5);
  await browser.evaluate(`${irrep('Eu')}.click()`);
  const card = "document.querySelector('.tv .tv-selection .irrep-card')";
  await browser.waitFor(card, { timeout: 2000 });
  const kv = await browser.evaluate(`Object.fromEntries([...${card}.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.innerText.replace(/[\\s\\u200b]+/g, ''))))`);
  assert.equal(kv.Dimension, '2');
  assert.ok(['Γ5−', 'Γ−5'].includes(kv.Bilbao), kv.Bilbao);  // (Γ_5^−)
  assert.equal(kv.Koster, 'Γ5u');
  assert.equal(kv.Basis, '(x,y)');
  assert.equal(kv['Eu⊗Eu'], 'A1g⊕A2g⊕B1g⊕B2g');
  assert.equal(Object.entries(kv).find(([k]) => k.startsWith('{') && k.includes('2'))?.[1], 'A2g');
  // The product table.
  await browser.evaluate("document.querySelector('.tv [data-tv-tab=\"product\"]').click()");
  await browser.waitFor("document.querySelector('.tv .pt-table')", { timeout: 5000 });
  assert.match(await browser.evaluate('location.hash'), /\/tables\/product$/);
  assert.equal(await browser.evaluate("document.querySelectorAll('.tv .pt-table').length"), 3);
  const cell = (block, row, column) => browser.evaluate(`(() => {
    const table = document.querySelectorAll('.tv .pt-table')[${block}], flat = e => e.innerText.replace(/[\\s\\u200b]+/g, '');
    const j = [...table.querySelectorAll('thead th')].findIndex(th => flat(th) === '${column}');
    const tr = [...table.querySelectorAll('tbody tr')].find(tr => flat(tr.querySelector('th')) === '${row}');
    return flat(tr.children[j]);
  })()`);
  assert.equal(await cell(0, 'Eu', 'Eu'), '[A1g⊕B1g⊕B2g]⊕{A2g}');
  assert.equal(await cell(0, 'A1g', 'Eu'), 'Eu');  // (the whole square)
  assert.equal(await cell(1, 'Γ6g', 'Eu'), 'Γ6u⊕Γ7u');
  assert.equal(await cell(2, 'Γ6g', 'Γ6g'), '[A2g⊕Eg]⊕{A1g}');
  assert.equal(await browser.evaluate("[...document.querySelectorAll('.tv td')].every(td => td.getBoundingClientRect().height < 40)"), true);  // (no cell wrapped)
  // The crystal's correlation table: its compatibility table, a column a site group or a little co-group (MnF₂'s Mn
  // and F sites, then the zone's points and lines); a site chosen, its own (Mn's D2h: Eu → B2u ⊕ B3u).
  await browser.evaluate("document.querySelector('.tv [data-tv-tab=\"correlation\"]').click()");
  await browser.waitFor("document.querySelector('.tv .tv-compat')", { timeout: 5000 });
  const heads = await browser.evaluate("[...document.querySelectorAll('.tv .tv-compat thead tr:nth-child(2) th')].map(th => th.firstElementChild.innerText.replace(/[\\s\\u200b]+/g, ''))");
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.tv .tv-compat th.tv-kind')].map(th => th.textContent)"), ['Wyckoff Sites', 'High-Symmetry Points', 'High-Symmetry Lines']);
  assert.deepEqual(heads.slice(0, 3), ['Mn2a', 'F4f', 'Γ']);
  assert.equal(heads.length, await browser.evaluate("document.querySelectorAll('.tv .tv-list tr[data-group]').length") - 1);
  await browser.evaluate("document.querySelector('.tv .tv-list tr[data-group=\"site-0\"]').click()");
  await browser.waitFor("document.querySelector('.tv .ct-correlation')", { timeout: 5000 });
  assert.match(await browser.evaluate('location.hash'), /\/tables\/correlation\/site-0$/);
  assert.match(await browser.evaluate("document.querySelector('.tv .ct-correlation').innerText.replace(/[\\s\\u200b]+/g, '')"), /Eu→B2u⊕B3u/);
  await browser.evaluate("document.querySelector('.tv [data-back]').click()");
  assert.equal(await browser.evaluate("document.querySelector('.turning').dataset.face"), 'structure');
  assert.match(await browser.evaluate('location.hash'), /^#01_MnF2_collinear\.mcif\/representations$/);
});

// N25: the chosen atom's own representations on the Representations page, after its Γ card: its site multipoles (each
// part's functions on hover), its levels in the single group (s, p, d, f; integer j) and the double group (half-integer
// j). FeF₃'s Fe (−3m): z ∥ [111]; NaCl's Na (m-3m). And the orbits' tables: a part clicked pictured on its orbit.
test('a site\'s own representations: its multipoles, its levels in the single and double groups', { skip }, async () => {
  const text = (selector, n = 0) => browser.evaluate(`document.querySelectorAll('${selector}')[${n}].innerText.replace(/[\\s\\u200b]+/g, '')`);
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const [fe] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)`);
  await browser.click(fe.x, fe.y);
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  const cards = await browser.evaluate("[...document.querySelectorAll('[data-page=representations] .side-selection .side-card-head > span:first-child')].map(s => s.textContent)");
  assert.deepEqual(cards.slice(1), ['Site Multipoles', 'Half-Integer j', 'Character Table', 'Correlation Table']);  // (the integer j and the orbitals the table's: no repeats)
  // The site group's table (D3d: Koster's Γ4g, Γ5g, Γ6g after the single-valued rows), and O_h's irreps as its.
  const site = "[...document.querySelectorAll('[data-page=representations] .side-selection .side-card')].find(c => c.querySelector('.side-card-head').textContent.startsWith('Character Table'))";
  assert.deepEqual(await browser.evaluate(`[...${site}.querySelectorAll('.ct-irrep')].map(b => b.innerText.replace(/[\\s\\u200b]+/g, ''))`),
    ['A1g', 'A2g', 'Eg', 'A1u', 'A2u', 'Eu', 'Γ4g', 'Γ5g', 'Γ6g', 'Γ4u', 'Γ5u', 'Γ6u']);
  const correlation = await text('[data-page=representations] .ct-correlation');
  assert.match(correlation, /T1u→A2u⊕Eu/);
  assert.match(correlation, /Γ8g→Γ4g⊕Γ5g⊕Γ6g/);
  // Γ_k^+ (the multipoles; s, d) and Γ_k^− (p, f): D3d's g and u.
  assert.match(await text('[data-page=representations] .site-rows'), /^kΓk\+Γk−0A1gA1u1A2g⊕EgA2u⊕Eu2A1g⊕2EgA1u⊕2Eu3A1g⊕2A2g⊕2EgA1u⊕2A2u⊕2Eu/);
  assert.match(await text('[data-page=representations] .side-selection'), /LocalAxes.*\[111\]/);
  assert.doesNotMatch(await text('[data-page=representations] .side-selection'), /Allowed/);
  assert.match(await text('[data-page=representations] .site-rows', 1), /^jIrreps21Γ4g23Γ4g⊕Γ5gΓ6g252Γ4g⊕Γ5gΓ6g$/);  // (Koster's, g and u subscripts)
  // A part's functions: in J for Γ_k^+, in x, y, z for Γ_k^− of odd k (the orbitals'), mixed in x, y, z and J for Γ_k^−
  // of even k (J·∇ of a harmonic, written out: the user's).
  for (const [k, parity, tip] of [[1, '+', /A2gDipole,Γ1\+f1,1=Jz/], [1, '-', /A2uDipole,Γ1−f1,1=z/], [2, '-', /A1uQuadrupole,Γ2−f2,1=xJx\+yJy−2zJz/]]) {
    const part = `document.querySelector('.site-rows tr[data-k="${k}"] td[data-parity="${parity}"] .part')`;
    await browser.evaluate(`${part}.scrollIntoView({ block: 'center' })`);
    const box = await browser.evaluate(`(r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))(${part}.getBoundingClientRect())`);
    await browser.hover(box.x, box.y);
    await browser.waitFor("document.querySelector('.harmonics-tip')");
    assert.match(await text('.harmonics-tip'), tip);
    await browser.hover(5, 5);
    await browser.waitFor("!document.querySelector('.harmonics-tip')");
  }
  // A bond (a second Fe, the nearest): its symmetry and each end's local axes, a row for each end.
  const others = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe')`);
  const near = others.filter(p => Math.hypot(p.x - fe.x, p.y - fe.y) > 20).sort((p, q) => Math.hypot(...p.at.map((v, i) => v - fe.at[i])) - Math.hypot(...q.at.map((v, i) => v - fe.at[i])))[0];
  await browser.click(near.x, near.y);
  await browser.waitFor("document.querySelector('[data-page=representations] .side-selection .axes-table .axes-line:nth-child(2)')");
  assert.match(await text('[data-page=representations] .side-selection'), /^Fe\d+–Fe\d+Symmetrymm2\(C2v\)LocalAxes/);
  assert.equal(await browser.evaluate("document.querySelectorAll('[data-page=representations] .side-selection .axes-table .axes-line').length"), 2);
  // The orbits' tables: Fe's Γ_mag's T1g clicked, its first copy pictured on the orbit, the part marked; the table
  // where it was on the screen (the cards the click brings above it not moving it), nothing chosen before.
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');  // (nothing chosen: the cards to come)
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  assert.match(await text('[data-page=representations] .side-selection'), /^Clickanatom\.$/);
  const tTop = "(b => b.getBoundingClientRect().top)([...document.querySelectorAll('.orbit-table .perm-part[data-kind=mag]')].find(b => b.textContent.includes('T')))";
  await browser.evaluate("document.querySelectorAll('.orbit-table')[1].scrollIntoView({ block: 'center' })");
  const topBefore = await browser.evaluate(tTop);
  await browser.evaluate("[...document.querySelectorAll('.orbit-table .perm-part[data-kind=mag]')].find(b => b.textContent.includes('T')).click()");
  assert.ok(Math.abs(await browser.evaluate(tTop) - topBefore) < 1, 'the table stays where it was');
  // (the part named in the view's corner: its irrep, its copy over the subscript, its function in the subscript)
  const corner = "document.querySelector('.viewer-irrep.shown')?.innerText.replace(/[\\s\\u200b]+/g, '')";
  assert.equal(await browser.evaluate(corner), 'T1g,1(1)');  // (T_{1g,1}^{(1)})
  await browser.evaluate("document.querySelector('.orbit-table .perm-part[data-kind=mag].active').click()");
  assert.equal(await browser.evaluate(corner), 'T1g,2(1)');
  assert.ok(await browser.evaluate("document.querySelector('.orbit-table .perm-part[data-kind=mag].active')?.textContent.includes('T')"));
  assert.ok(await browser.evaluate("document.querySelector('[data-page=representations] .side-selection .perm-part[data-kind=mag].active') !== null"), 'the card\'s part too');
  await show(browser, 'COD_1000041_NaCl.cif');
  const [na] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Na').sort((p, q) => p.depth - q.depth)`);
  await browser.click(na.x, na.y);
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  assert.match(await text('[data-page=representations] .site-rows', 1), /^jIrreps21Γ6g.*25Γ7g⊕Γ8g/);
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// N26: a site's spin or a doublet in its place, on the Interactions page (FeF₃'s Fe, D3d): a Doublet menu, None and
// the doublets; Γ5gΓ6g (Koster's) chosen, τ's parts (an octupole, two dipoles), its axes; Generic again, the spins' card; the
// nearest bond's exchange between the two ends' τ (four parameters, the octupole apart).
test('pseudo-spins: a site\'s doublets, τ\'s parts, and a bond\'s exchange between them', { skip }, async () => {
  const text = selector => browser.evaluate(`document.querySelector('${selector}').innerText.replace(/[\\s\\u200b]+/g, '')`);
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  await browser.evaluate(`document.querySelector('.side-pages [data-page="interactions"]').click()`);
  await browser.waitFor("document.querySelectorAll('.inter-list tr[data-orbit]').length >= 1");
  const [fe] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)`);
  await browser.click(fe.x, fe.y);
  // (the Doublet row's menu: None, then the doublets)
  const menu = "document.querySelector('.inter-chosen .side-menu')";
  const choose = n => browser.evaluate(`(${menu}.click(), document.querySelectorAll('.side-menu-list .side-menu-item')[${n}].click())`);
  await browser.waitFor(menu);
  assert.match(await text('.inter-chosen'), /DoubletGeneric/);  // (the spin itself: Generic, the user's)
  await browser.evaluate(`${menu}.click()`);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.side-menu-list .side-menu-item')].map(b => b.innerText.replace(/[\\s\\u200b]+/g, ''))"),
    ['Generic', 'Γ4g', 'Γ5gΓ6g', 'Eg']);
  await browser.evaluate(`${menu}.click()`);
  await choose(2);
  const site = await text('.inter-chosen');
  assert.match(site, /DoubletΓ5gΓ6gTypeKramersg-tensor.*MultipoleIrrepτxOctupoleA1gτyDipoleA2gτzDipoleA2gLocalAxes/);  // (τ's components the rows)
  assert.match(site, /LocalAxes.*\[111\]/);
  assert.doesNotMatch(site, /kCEFOperators/);  // (no single-ion terms in a doublet)
  // None again: the spins' card; then the doublet again, for the bond.
  await choose(0);
  assert.match(await text('.inter-chosen'), /g-tensor.*kCEFOperators2/);
  assert.equal(await browser.evaluate("document.querySelector('.inter-list tr[data-orbit]').lastElementChild.innerText.replace(/[\\s\\u200b]+/g, '')"), 'J,D,Γ');
  await choose(2);
  // (the bonds' list follows: J₁'s Allowed its pseudo-spins' couplings)
  assert.equal(await browser.evaluate("document.querySelector('.inter-list tr[data-orbit]').lastElementChild.innerText.replace(/[\\s\\u200b]+/g, '')"), 'Jxx,Jyy,Jzz,Jyz');
  await browser.evaluate("document.querySelectorAll('.inter-list tr[data-orbit]')[0].click()");
  const bond = await text('.inter-chosen');
  assert.match(bond, /DoubletsΓ5gΓ6g–Γ5gΓ6g/);  // (each end's, in the head's order)
  // (the matrix: its columns' components over it, its rows' at the right, then its entries; its brackets drawn, not text)
  assert.match(bond, /ExchangeCartesianSphericalJ=xyzxyzJxx000JyyJyz0JyzJzz4realparametersLocalAxes/);
  // Spherical (the user's): rows +, −, z by columns −, +, z (the other side daggered); Cartesian again.
  await browser.evaluate("[...document.querySelectorAll('.inter-form button')].find(b => b.textContent === 'Spherical').click()");
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('.inter-chosen .mx-col, .inter-chosen .mx-row')].map(e => e.innerText.replace(/[\\s\\u200b]+/g, ''))"),
    ['−', '+', 'z', '+', '−', 'z']);
  await browser.evaluate("[...document.querySelectorAll('.inter-form button')].find(b => b.textContent === 'Cartesian').click()");
  assert.equal(await browser.evaluate("document.querySelectorAll('.inter-chosen .inter-axes').length"), 0);  // (τ in its local axes alone)
  await browser.evaluate(`document.querySelector('.side-pages [data-page="structure"]').click()`);
  assert.deepEqual(errors(browser.logs), []);
});

// N25 on every example: each orbit's first site's representations made (its site group named), none failing.
test('every example\'s sites: their own representations', { skip }, async () => {
  for (const { file } of EXAMPLES) {
    await show(browser, file);
    const found = await browser.evaluate(`(() => {
      const site = window.vista.site;
      if (!site) return 'none';
      return [...new Set(window.vista.data.site_info.map(info => info[2]))].map(i => { const r = site(i); return r ? r.group.schoenflies : null; });  // (each orbit's first)
    })()`);
    assert.ok(Array.isArray(found) && found.every(Boolean), `${file}: ${JSON.stringify(found)}`);
  }
  assert.deepEqual(errors(browser.logs), []);
});

// N8: Γ_mag under Γ_perm on the Representations page's atom card, each part pictured as Γ_perm's are.
test('Γ_mag on the atom\'s card, under Γ_perm, its parts pictured', { skip }, async () => {
  await show(browser, '04_FeF3_pyrochlore_AIAO.mcif');
  const [fe] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === 'Fe').sort((p, q) => p.depth - q.depth)`);
  await browser.click(fe.x, fe.y);
  await browser.evaluate("document.querySelector('.side-pages [data-page=representations]').click()");
  assert.match(await browser.evaluate("document.querySelector('[data-page=representations] .side-selection').innerText.replace(/[\\s\\u200b]+/g, '')"), /Γmag.*A2g⊕Eg⊕2T1g⊕T2g/);
  await browser.evaluate("document.querySelector('[data-page=representations] .perm-part[data-kind=mag]').click()");
  assert.ok(await browser.evaluate("document.querySelector('[data-page=representations] .perm-part[data-kind=mag]').classList.contains('active')"));
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// A12: the file's standard uncertainties carried to what is measured, as CIFs write them: baddeleyite's cell as its
// file has it, its Zr's ligands 2.037(5) Å and on, a pair's distance and three atoms' angle with theirs.
test('uncertainties: baddeleyite\'s cell as written, Zr–O 2.037(5) Å, a pair\'s distance and an angle with theirs', { skip }, async () => {
  await show(browser, 'COD_2300296_ZrO2_baddeleyite.cif');
  assert.match(await browser.evaluate("document.querySelector('.cell').textContent"), /5\.14770\(10\).*99\.215\(2\)/);
  const all = await browser.evaluate("window.vista.viewer.positions().map(p => ({ ...p })).sort((p, q) => p.depth - q.depth)");
  const zr = all.find(p => p.species.startsWith('Zr'));
  await browser.click(zr.x, zr.y);
  await pause(200);
  const ligands = await browser.evaluate("[...document.querySelectorAll('[data-page=structure] .side-selection .side-card')][1].querySelectorAll('tbody tr')[0].textContent");
  assert.match(ligands, /2\.037\(5\) Å/);
  // (A11, the shapes as near: ZrO7 between the capped octahedron and the capped trigonal prism, not the bipyramid)
  const shape = await browser.evaluate("[...document.querySelectorAll('[data-page=structure] .side-selection .side-card')][1].innerText");
  assert.match(shape, /Capped Octahedron or Capped Trigonal Prism\n/);
  // (each one's S in its tooltip alone)
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('[data-page=structure] .shape-name')].map(s => s.title.match(/S = ([\\d.]+)/)[1])"), ['3.04', '3.54']);
  assert.doesNotMatch(shape, /Pentagonal/);
  const os = all.filter(p => p.species.startsWith('O')).sort((p, q) => Math.hypot(...p.at.map((x, k) => x - zr.at[k])) - Math.hypot(...q.at.map((x, k) => x - zr.at[k])));
  await browser.click(os[0].x, os[0].y);
  await browser.click(os[1].x, os[1].y);
  await pause(200);
  assert.match(await browser.evaluate("document.querySelector('[data-page=structure] .side-selection .side-card').textContent"), /2\.037\(5\) Å.*Angle 1–2–3\d+\.\d+\(\d+\)°/);
  assert.deepEqual(errors(browser.logs), []);
});

// U12: the start page's cards, each example's thumbnail and facts; a file of one's own kept under Recent (with its
// thumbnail), opened again from its card, and forgotten with ×.
test('the start page: the examples as cards with thumbnails; a file opened kept under Recent, opened again, forgotten', { skip }, async () => {
  await browser.goto(server.url);
  await browser.waitFor(`document.querySelectorAll('#examples [data-file]').length === ${EXAMPLES.length}`);
  await browser.waitFor(`[...document.querySelectorAll('#examples img')].every(img => img.complete && img.naturalWidth > 0)`, { timeout: 15000 });
  const mnf2 = await browser.evaluate("document.querySelector('#examples [data-file=\"01_MnF2_collinear.mcif\"]').textContent");
  assert.match(mnf2, /MnF2.*collinear$/);  // (no count of atoms: the user's)
  await browser.setFiles('#file', ['examples/COD_2300296_ZrO2_baddeleyite.cif']);
  await browser.waitFor("window.vista.file?.name === 'COD_2300296_ZrO2_baddeleyite.cif' && document.querySelector('.viewer.ready')", { timeout: 20000 });
  await pause(900);  // (kept after its first frames)
  await browser.goto(server.url);
  // (the latest first; files the tests before opened are there too)
  await browser.waitFor("document.querySelector('#recent [data-recent]')?.dataset.recent === 'COD_2300296_ZrO2_baddeleyite.cif'", { timeout: 10000 });
  const zro2 = await browser.evaluate("document.querySelector('#recent .start-card').textContent");
  assert.match(zro2, /ZrO2/);
  assert.doesNotMatch(zro2, /atoms/);
  assert.ok(await browser.evaluate("document.querySelector('#recent img').src.startsWith('data:image/webp')"));
  await browser.evaluate("document.querySelector('#recent [data-recent]').click()");
  await browser.waitFor("window.vista.file?.name === 'COD_2300296_ZrO2_baddeleyite.cif' && document.querySelector('.viewer.ready')", { timeout: 20000 });
  await browser.goto(server.url);
  await browser.waitFor("document.querySelector('#recent [data-recent]')?.dataset.recent === 'COD_2300296_ZrO2_baddeleyite.cif'", { timeout: 10000 });
  const before = await browser.evaluate("document.querySelectorAll('#recent [data-recent]').length");
  await browser.evaluate("document.querySelector('#recent .start-forget').click()");
  await browser.waitFor(`document.querySelectorAll('#recent [data-recent]').length === ${before - 1}
    && ![...document.querySelectorAll('#recent [data-recent]')].some(card => card.dataset.recent === 'COD_2300296_ZrO2_baddeleyite.cif')`);
  await browser.screenshot(`${SCREENS}/start.png`);
  assert.deepEqual(errors(browser.logs), []);
});

// The 230 (230/), searched as Find Γ's MAGNDATA is (the user's): the start page's box searching their page (230/?q=…),
// Browse All their page; there, one list, each card's number bold with #, filtered by the crystal system's pills (at once)
// and a search (a number, a symbol, a piece of a compound's name or formula; every word of several) applied by Enter or
// Search, not as it is typed, each a step of the history; a card opens its crystal in Vista (#230/<file>), and Back goes
// to the list as it was, no start page between.
test('the 230: searched from the start page; their page filtered by Search and the pills, Back and Forward through them, a card opened and Back to it', { skip }, async () => {
  const settle = async (expression, timeout = 20000) => {  // (across a page's loading: its context may be gone a moment)
    const end = Date.now() + timeout;
    for (;;) {
      try { if (await browser.evaluate(expression)) return; } catch { /* (the page between documents) */ }
      if (Date.now() > end) throw new Error(`timed out waiting for ${expression}`);
      await pause(100);
    }
  };
  const visible = "[...document.querySelectorAll('#list .start-card')].filter(card => !card.hidden)";
  const numbers = () => browser.evaluate(`${visible}.map(card => Number(card.firstElementChild.dataset.number))`);
  const ready = "document.querySelectorAll('#list .start-open').length === 230";
  // The start page's box: what is typed, searched for on their page.
  await browser.goto(server.url);
  await browser.waitFor("document.querySelector('#list-go input') && document.querySelector('#list-go a[href=\"230/\"]')");
  assert.equal(await browser.evaluate("document.querySelector('#list-go button').textContent"), 'Search');
  await browser.evaluate("(document.querySelector('#list-go input').value = 'quartz', document.querySelector('#list-go button').click())");
  await settle(`location.pathname.endsWith('/230/') && location.search === '?q=quartz' && ${ready}`);
  assert.deepEqual(await numbers(), [154, 180]);  // (α-quartz, β-quartz)
  await browser.goto(server.url);
  await browser.waitFor("document.querySelector('#list-go input')");
  await browser.evaluate("(document.querySelector('#list-go input').value = '999', document.querySelector('#list-go button').click())");
  await settle(`location.search === '?q=999' && ${ready}`);
  assert.deepEqual(await numbers(), []);
  assert.equal(await browser.evaluate("document.getElementById('search').getAttribute('aria-invalid')"), 'true');
  // Their page.
  await browser.goto(`${server.url}230/`);
  await browser.waitFor(`${ready} && document.querySelector('.start-group .katex')`, { timeout: 15000 });
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('#systems .pill')].map(p => p.textContent)"),
    ['All', 'Triclinic', 'Monoclinic', 'Orthorhombic', 'Tetragonal', 'Trigonal', 'Hexagonal', 'Cubic']);
  assert.match(await browser.evaluate("document.querySelector('[data-number=\"14\"]').textContent"), /^#14.*Vanadium dioxide \(M1\)$/);
  assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('.list-number')).fontWeight"), '700');
  await browser.waitFor(`${visible}.slice(0, 12).every(card => card.querySelector('img')?.complete && card.querySelector('img').naturalWidth > 0)`, { timeout: 15000 });
  await browser.screenshot(`${SCREENS}/230.png`);
  await browser.evaluate("document.querySelector('#systems input[value=cubic]').click()");  // (a pill: at once)
  assert.equal(await browser.evaluate(`${visible}.length`), 36);
  assert.equal(await browser.evaluate('location.search'), '?system=cubic');
  const search = async query => {  // (typed, then Search)
    await browser.evaluate(`(() => { const box = document.getElementById('search'); box.value = ${JSON.stringify(query)}; box.dispatchEvent(new Event('input')); })()`);
    await browser.evaluate("document.querySelector('#filters button[type=submit]').click()");
    return numbers();
  };
  await browser.evaluate("(() => { const box = document.getElementById('search'); box.value = 'Rutile'; box.dispatchEvent(new Event('input')); })()");
  assert.equal(await browser.evaluate(`${visible}.length`), 36);  // (typed alone: nothing applied yet)
  assert.deepEqual(await search('14'), []);  // (a monoclinic group, the cubic chosen)
  assert.equal(await browser.evaluate("!document.getElementById('none').hidden"), true);
  await browser.evaluate("document.querySelector('#systems input[value=\"\"]').click()");
  assert.deepEqual(await numbers(), [14]);
  assert.deepEqual(await search('Fm-3m'), [225]);
  assert.deepEqual(await search('p21/c'), [14]);
  assert.deepEqual(await search('Rutile'), [136]);
  assert.deepEqual(await search('NbP'), [109]);  // (the poster's compound, NbAs standing for it)
  assert.ok((await search('TiO3')).includes(99));
  assert.deepEqual(await search('cobalt squarate'), [222]);  // (every word)
  // Back and Forward step through the searches.
  await browser.evaluate('history.back()');
  await settle(`location.search === '?q=TiO3' && document.getElementById('search').value === 'TiO3'`);
  assert.ok((await numbers()).includes(99));
  await browser.evaluate('history.forward()');
  await settle(`location.search === '?q=cobalt+squarate'`);
  assert.deepEqual(await numbers(), [222]);
  // A card opens its crystal; Back, the list as it was.
  assert.deepEqual(await search('14'), [14]);
  assert.equal(await browser.evaluate('location.search'), '?q=14');
  await browser.evaluate(`${visible}[0].querySelector('.start-open').click()`);
  await settle("window.vista?.file?.name === '014_VO2.cif' && document.querySelector('.viewer.ready') && location.hash === '#230/014_VO2.cif'");
  assert.equal(await browser.evaluate('window.vista.symmetry.number'), 14);
  await browser.evaluate('history.back()');
  await settle(`location.pathname.endsWith('/230/') && location.search === '?q=14' && ${ready} && ${visible}.length === 1`);
  assert.deepEqual(errors(browser.logs), []);
  await browser.goto(server.url);  // (Vista's page again, for the tests after)
});

// A9: bonds, molecules, hydrogen bonds and contacts. α-Glycine (COD 2103307, a file of one's own): no polyhedra (no
// metal: the centres are metals, or B, C, Si among ligands alone), its molecules whole (some atoms beyond the cell),
// its covalent and N–H···O bonds drawn, Contacts off. MnF2 and Cr2O3: their
// polyhedra, and no A9 switch (no covalent bond to draw: none between two cations, nor a cation and a ligand).
test('A9: glycine\'s molecules whole, covalent and hydrogen bonds, no polyhedra; MnF2 and Cr2O3 as they were', { skip }, async () => {
  await browser.setFiles('#file', ['examples/COD_2103307_glycine.cif']);
  await browser.waitFor("window.vista.file?.name === 'COD_2103307_glycine.cif' && document.querySelector('.viewer.ready')", { timeout: 20000 });
  await pause(300);
  const switches = "[...document.querySelectorAll('.side-page[data-page=display] .bond-kinds .side-option')].map(o => o.textContent.trim() + (o.querySelector('input').checked ? '+' : '-'))";
  assert.deepEqual(await browser.evaluate(switches), ['Covalent+', 'Hydrogen+', 'Contacts-']);
  assert.ok(await browser.evaluate("document.querySelector('.viewer:not(.bz, .tv) [data-polyhedra]').hidden"), 'no polyhedra');
  // (the atoms beyond the cell: their fractional coordinates, by the cell's inverse)
  const outside = `(() => {
    const [[a, b, c], [d, e, f], [g, h, i]] = window.vista.data.lattice;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    const inv = [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map(r => r.map(v => v / det));
    return window.vista.viewer.positions().filter(p => [0, 1, 2].some(k => { const x = p.at[0] * inv[0][k] + p.at[1] * inv[1][k] + p.at[2] * inv[2][k]; return x < -1e-3 || x > 1 + 1e-3; })).length;
  })()`;
  assert.ok(await browser.evaluate(outside) > 0, 'molecules whole, past the cell');
  const before = await browser.evaluate(`${ink}(1)`);
  await browser.evaluate("[...document.querySelectorAll('.bond-kinds .side-option')].find(o => o.textContent.trim() === 'Hydrogen').querySelector('input').click()");
  await pause(400);
  assert.ok(await browser.evaluate(`${ink}(1)`) < before, 'the hydrogen bonds put away');
  await browser.screenshot(`${SCREENS}/a9-glycine.png`);
  for (const file of ['01_MnF2_collinear.mcif', '06_Cr2O3_collinear.mcif']) {
    await show(browser, file);
    assert.equal(await browser.evaluate("document.querySelectorAll('.side-page[data-page=display] .bond-kinds').length"), 0, file);
    assert.ok(await browser.evaluate("!document.querySelector('.viewer:not(.bz, .tv) [data-polyhedra]').hidden"), file);
  }
  assert.deepEqual(errors(browser.logs), []);
});

// A bond's own symmetry (the user's, in place of N1's operations taking one atom onto another): two atoms chosen, the
// Symmetry page's Symmetry Operations section becomes Bond Symmetry, listing the operations of the group shown that fix
// both ends, then those that swap them, each played at a click; nothing chosen, the group's lists again. MnF2's Mn–Mn
// along c (3.300 Å): mmm at its middle, four each way; its corner Mn and its centre one: the identity and the diagonal
// mirror, none swapping.
test('a bond\'s own symmetry: MnF2\'s Mn–Mn along c, four fixing its ends and four swapping them, each played', { skip }, async () => {
  const counts = () => browser.evaluate("[...document.querySelectorAll('[data-page=symmetry] .sym-local .sym-group')].map(group => group.querySelectorAll('[data-local]').length)");
  const title = () => browser.evaluate("document.querySelector('[data-page=symmetry] .sym-local').closest('details').querySelector('summary').textContent");
  const pair = async (near, length) => {
    await show(browser, '01_MnF2_collinear.mcif');
    const mn = await browser.evaluate("window.vista.viewer.positions().filter(p => p.species === 'Mn').map(p => ({ ...p })).sort((p, q) => p.depth - q.depth)");
    const one = mn.find(p => p.site === 0);
    const other = mn.find(p => p.site === near && Math.abs(Math.hypot(...p.at.map((x, k) => x - one.at[k])) - length) < 0.01);
    await browser.click(one.x, one.y);
    await browser.click(other.x, other.y);
    await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
    await pause(200);
  };
  await pair(0, 3.3);
  assert.equal(await browser.evaluate("document.querySelector('[data-page=symmetry] .side-selection .side-card-head').textContent.trim()"), 'Mn1 – Mn1');
  assert.deepEqual(await counts(), [4, 4]);
  assert.equal(await title(), 'Bond Symmetry Mn1 – Mn1');
  assert.ok(await browser.evaluate("[...document.querySelectorAll('[data-page=symmetry] .sym-lists')].every(lists => lists.hidden)"), 'the group\'s lists put away');
  await browser.evaluate("document.querySelector('[data-regime-choice=crystal]').click()");
  await pause(200);
  assert.deepEqual(await counts(), [4, 4]);
  await browser.evaluate("document.querySelector('.sym-local [data-local=\"5\"]').click()");
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  // Played on the bond alone, its ends numbered: the atoms' own in grey, the moving copy's in red.
  await browser.waitFor("document.querySelectorAll('.end-label').length === 4");  // (in the page from the first frame)
  assert.equal(await browser.evaluate("document.querySelectorAll('.end-label.still').length + ':' + document.querySelectorAll('.end-label.moving').length"), '2:2');
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });  // played to its end
  await pair(1, 3.821);
  assert.deepEqual(await counts(), [2, 0]);
  assert.match(await browser.evaluate("document.querySelector('[data-page=symmetry] .sym-local').innerText"), /Ends Swapped\s+None/);
  // A click on nothing: the group's lists again, under their own title.
  const stage = await browser.evaluate("(r => [r.left, r.bottom])(document.querySelector('.viewer-stage').getBoundingClientRect())");
  await browser.click(stage[0] + 12, stage[1] - 12);
  await pause(200);
  assert.equal(await title(), 'Symmetry Operations');
  assert.ok(await browser.evaluate("!document.querySelector('[data-page=symmetry] .sym-lists[data-regime=magnetic]').hidden"));
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// N18, as a bond's: one atom chosen, its site's operations on the Symmetry page's card, each played on it alone (about
// its element through it, the camera still). MnF2's Mn on 2a, mmm: eight; FeF3's Fe on 16c, -3m: twelve. MnO's, in its
// magnetic supercell (each group's translations all of them, not one listed one at a time): its Mn four by the magnetic
// group (2′/m′), forty-eight by the crystal's; its nearest bond eight (m.mm at the midpoint), four swapping its ends.
test('a site\'s own operations: MnF2\'s Mn eight, FeF3\'s Fe twelve, each played on the atom alone; MnO\'s in its supercell', { skip }, async () => {
  await show(browser, '07_MnO_typeII_cubic.mcif');
  await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
  const mn = await browser.evaluate("window.vista.viewer.positions().filter(p => p.species === 'Mn').sort((p, q) => p.depth - q.depth)");
  const other = mn.slice(1).filter(p => Math.hypot(p.x - mn[0].x, p.y - mn[0].y) > 25).sort((p, q) => Math.hypot(...p.at.map((v, i) => v - mn[0].at[i])) - Math.hypot(...q.at.map((v, i) => v - mn[0].at[i])))[0];
  const local = "document.querySelectorAll('[data-page=symmetry] .sym-local [data-local]').length";
  await browser.click(mn[0].x, mn[0].y);
  await pause(200);
  assert.equal(await browser.evaluate(local), 4);
  await browser.evaluate("document.querySelector('[data-regime-choice=crystal]').click()");
  await pause(300);
  assert.equal(await browser.evaluate(local), 48);
  await browser.click(other.x, other.y);
  await pause(300);
  assert.deepEqual(await browser.evaluate("[...document.querySelectorAll('[data-page=symmetry] .sym-local .sym-group')].map(g => g.querySelectorAll('[data-local]').length)"), [4, 4]);
  for (const [file, species, count] of [['01_MnF2_collinear.mcif', 'Mn', 8], ['04_FeF3_pyrochlore_AIAO.mcif', 'Fe', count => count === 12]]) {
    await show(browser, file);
    const [atom] = await browser.evaluate(`window.vista.viewer.positions().filter(p => p.species === '${species}').sort((p, q) => p.depth - q.depth)`);
    await browser.click(atom.x, atom.y);
    await browser.evaluate("document.querySelector('.side-pages [data-page=symmetry]').click()");
    await pause(200);
    const n = await browser.evaluate("document.querySelectorAll('[data-page=symmetry] .sym-local [data-local]').length");
    assert.ok(typeof count === 'function' ? count(n) : n === count, `${file}: ${n} operations`);
  }
  await browser.evaluate("document.querySelector('[data-page=symmetry] .sym-local [data-local=\"3\"]').click()");
  await browser.waitFor("!document.querySelector('[data-stop]').disabled");
  await pause(400);
  assert.equal(await browser.evaluate("document.querySelectorAll('.end-label').length"), 0);  // (one atom: no numbers)
  await browser.waitFor("document.querySelector('[data-stop]').disabled", { timeout: 20000 });
  await browser.evaluate("document.querySelector('.side-pages [data-page=structure]').click()");
  assert.deepEqual(errors(browser.logs), []);
});

// The common-origin view (find-gamma's): every different moment from one point, on a sphere in the stage's top right
// corner, on where the window is wide, and in the saved image; Common Origin puts it away. A plain CIF has none.
test('the common-origin view: MnF2\'s two moments on a sphere in the corner, in the image too; off with its switch', { skip }, async () => {
  await show(browser, '01_MnF2_collinear.mcif');
  const box = "[...document.querySelectorAll('.side-option')].find(o => o.textContent.trim() === 'Common Origin')?.querySelector('input')";
  assert.equal(await browser.evaluate(`${box}.checked`), true);
  const dark = `(() => { const c = window.vista.viewer.image(1); const d = c.getContext('2d').getImageData(c.width - 130, 0, 130, 130).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 150) n++; return n; })()`;
  const on = await browser.evaluate(dark);
  await browser.evaluate(`${box}.click()`);
  await pause(200);
  const off = await browser.evaluate(dark);
  assert.ok(on > off + 50, `the arrows in the image's corner: ${off} dark pixels without, ${on} with`);
  await show(browser, 'COD_1000041_NaCl.cif');
  assert.equal(await browser.evaluate(`!${box}`), true);
  assert.deepEqual(errors(browser.logs), []);
});
