// The pages' modules asked for at once (the user's: the start page's cards came two seconds late, 29 October): each page
// preloads its module's static imports, all the way down and nothing else, so that none waits for the module importing
// it to come first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { build } from '../tools/build.mjs';
import { THREE_MODULES } from '../src/viewer/libraries.js';

const root = new URL('..', import.meta.url);
const PAGES = [['index.html', 'src/start-page.js'], ['230/index.html', 'src/space-groups-page.js']];

// A module's relative static imports (and re-exports), all the way down, as URLs.
function imports(url, found = new Set()) {
  const text = readFileSync(url, 'utf8');
  for (const [, from, bare] of text.matchAll(/^\s*(?:import|export)\s[^'";]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]/gm)) {
    const next = new URL(from ?? bare, url).href;
    if (!found.has(next)) { found.add(next); imports(new URL(next), found); }
  }
  return found;
}

for (const [page, module] of PAGES) {
  test(`${page}: its module's imports preloaded, all of them, and nothing else`, () => {
    const pageUrl = new URL(page, root), html = readFileSync(pageUrl, 'utf8');
    const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => new URL(m[1], pageUrl).href);
    assert.equal(new Set(preloaded).size, preloaded.length, 'none twice');
    assert.deepEqual(new Set(preloaded), imports(new URL(module, root)));
  });
}

// The first file without the wait (the user's, 10 November: "speed it up"): three.js and the viewer's add-ons asked for
// together and as the page loads, never one after another; and on a structure's address everything its view needs
// asked for from the page's head, before the stylesheets (a script after a stylesheet waits for it).
test("the viewer's libraries: asked for together, once, as the page loads", () => {
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const viewer = read('src/viewer/viewer.js'), main = read('src/main.js');
  assert.doesNotMatch(viewer, /await import\(\s*['"`]three/, 'no library awaited by itself');  // (an option's own, asked for when it is turned on, is another matter)
  assert.match(viewer, /= await loadThree\(\);/);
  assert.match(read('src/viewer/libraries.js'), /Promise\.all\(THREE_MODULES\.map\(name => import\(name\)\)\)/);
  assert.match(main, /^loadThree\(\)/m, 'asked for as src/main.js loads');
  // (ConvexGeometry's own import beside it, not after it)
  assert.ok(THREE_MODULES.includes('three/addons/math/ConvexHull.js') && THREE_MODULES[0] === 'three');
});

for (const page of ['index.html', 'xr/index.html']) {
  test(`${page}: a structure's address asks for all its view needs at once, before the stylesheets`, () => {
    const html = readFileSync(new URL(page, root), 'utf8');
    const script = html.match(/<script>\s*if \(location\.hash[^]*?<\/script>/)?.[0];
    assert.ok(script, 'its script');
    // (the add-ons the viewer loads, the same list)
    const addons = [...script.match(/const addons = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => `three/addons/${m[1]}`);
    assert.deepEqual(['three', ...addons], THREE_MODULES);
    for (const asked of ["/*main*/'src/main.js'/*main*/", 'imports.three', 'imports.katex', 'imports.moyo', 'moyo_wasm_bg.wasm']) assert.ok(script.includes(asked), asked);
    // (the import map, then the script, then the first stylesheet)
    const at = text => html.indexOf(text);
    assert.ok(at('<script type="importmap">') >= 0 && at('<script type="importmap">') < at(script) && at(script) < at('<link rel="stylesheet"'));
  });
}

test("the published page: a structure's address asks for the page's later code by its chunks", async () => {
  const out = '/var/tmp/vista/site-loading-test';
  await build(out);
  for (const page of ['index.html', 'xr/index.html']) {
    const html = readFileSync(`${out}/${page}`, 'utf8');
    assert.ok(!html.includes('/*main*/') && !html.includes("'src/main.js'"), `${page}: the sources' list replaced`);
    const list = html.match(/for \(const href of \[([^\]]*?), imports\.three/)[1];
    const files = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.ok(files.some(file => /^src\/main-[A-Z0-9]{8}\.js$/.test(file)), `${page}: src/main.js's chunk (${files.join(', ')})`);
    for (const file of files) assert.ok(existsSync(`${out}/${file}`), `${file} is in the site`);
    // (and none the page preloads already)
    const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => m[1]);
    assert.deepEqual(files.filter(file => preloaded.includes(file)), []);
  }
});
