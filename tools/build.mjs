// The site as it is published (the user's, 29 October: the code "together in one file… before it publishes"; built
// here, on this machine, never elsewhere): each page's module and everything it imports bundled and minified by esbuild
// (the start page's, with the viewer's after it; the 230's; the help's), the libraries left to the import map (on
// jsDelivr); the headset's script likewise; the GIF worker beside the viewer's code that starts it; every other file the
// pages use copied as it is. The sources run as they are for development: only the published site is built.
// Code the pages share goes in chunks named by their content. A chunk a publish drops is kept a day (chunks.json), so
// that a page still open, or a page's files still cached (10 minutes on GitHub Pages), never asks for one that is gone.
//   node tools/build.mjs [out]   (/var/tmp/vista/site by default; tools/publish.mjs builds, tries and publishes it)
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const git = (args, encoding = 'utf8') => execFileSync('git', args, { cwd: ROOT, encoding, maxBuffer: 1 << 28 });

// The pages' modules (each page's <script type="module">): bundled together, the code they share in chunks.
const ENTRIES = ['src/start-page.js', 'src/space-groups-page.js', 'src/help-page.js'];
// Left as they are asked for: the import map's libraries and the modules asked for by their URL (jsDelivr's).
const EXTERNAL = ['three', 'three/*', 'katex', 'moyo', 'https://*'];
// Not the site's: the sources bundled, the tests and tools, the notes.
const LEFT = path => /^(src|xr)\/.*\.js$/.test(path) || /^(tests|tools|docs)\//.test(path) || /^[^/]+\.md$/.test(path)
  || /^(package(-lock)?\.json|\.gitignore)$/.test(path);
const CHUNK = /^src\/[\w-]+-[A-Z0-9]{8}\.js$/;
const KEEP = 24 * 3600 * 1000;  // (a chunk kept this long after the last publish that had it)

// The site built into `out`; `previous`, the git ref of the site published last (its chunks kept their day).
export async function build(out = '/var/tmp/vista/site', { previous = null } = {}) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // Every file the pages use, as git has it (nothing untracked, nothing ignored).
  for (const path of git(['ls-files', '-z']).split('\0').filter(Boolean)) {
    if (LEFT(path)) continue;
    mkdirSync(dirname(join(out, path)), { recursive: true });
    cpSync(join(ROOT, path), join(out, path));
  }

  const common = { bundle: true, format: 'esm', minify: true, sourcemap: 'linked', target: 'esnext', charset: 'utf8', external: EXTERNAL, absWorkingDir: ROOT, logLevel: 'warning' };
  const pages = await esbuild.build({ ...common, entryPoints: ENTRIES, outdir: join(out, 'src'), entryNames: '[name]', chunkNames: '[name]-[hash]', splitting: true, metafile: true });
  // The headset's script in one file with what it imports (its panel, its links' rule, the zone's code), beside its own
  // (stay.js finds the site from where it is, and so does the bundle); stay.js alone for the headset's other pages.
  await esbuild.build({ ...common, entryPoints: ['xr/xr.js', 'xr/stay.js'], outdir: join(out, 'xr') });
  // The GIF worker, beside the viewer's code (new URL('./gif-worker.js', import.meta.url)).
  await esbuild.build({ ...common, entryPoints: ['src/viewer/gif-worker.js'], outdir: join(out, 'src') });
  sourcesNamed(out);

  // The chunks: this publish's, and the last ones' still within their day.
  const site = path => posix.normalize(relative(out, resolve(ROOT, path)).split('\\').join('/'));
  const now = Date.now(), chunks = {};
  for (const file of Object.keys(pages.metafile.outputs).map(site)) if (CHUNK.test(file)) chunks[file] = now;
  const before = previous ? JSON.parse(show(previous, 'chunks.json')?.toString() ?? '{}') : {};
  for (const [file, time] of Object.entries(before)) {
    if (file in chunks || now - time > KEEP) continue;
    for (const path of [file, `${file}.map`]) {
      const content = show(previous, path);
      if (content) writeFileSync(join(out, path), content);
    }
    chunks[file] = time;
  }
  writeFileSync(join(out, 'chunks.json'), JSON.stringify(chunks, null, 1) + '\n');

  // Each page's preloads: the chunks its bundle imports at once, in place of the sources' list.
  const imports = {}, later = {};
  for (const [file, output] of Object.entries(pages.metafile.outputs)) {
    imports[site(file)] = output.imports.filter(i => i.kind === 'import-statement' && !i.external).map(i => site(i.path));
    later[site(file)] = output.imports.filter(i => i.kind === 'dynamic-import' && !i.external).map(i => site(i.path));
  }
  // (a file's imports all the way down: what comes with it)
  const withImports = (files, found = new Set()) => {
    for (const file of files) if (!found.has(file)) { found.add(file); withImports(imports[file] ?? [], found); }
    return found;
  };
  for (const page of htmlFiles(out)) {
    let html = readFileSync(join(out, page), 'utf8').replace(/^[ \t]*<link rel="modulepreload"[^>]*>\n/gm, '');
    const from = posix.join(posix.dirname(page), html.match(/<base href="([^"]+)">/)?.[1] ?? '');
    html = html.replace(/^([ \t]*)<script type="module" src="([^"]+)"><\/script>/gm, (line, indent, src) =>
      (imports[posix.join(from, src)] ?? []).map(chunk => `${indent}<link rel="modulepreload" href="${posix.relative(from, chunk)}">\n`).join('') + line);
    // A structure's address asks for the page's later code at once (index.html's script, its list marked /*main*/):
    // the chunks the page's module asks for as it runs (src/main.js's), with all they import, but what the page
    // preloads already.
    if (html.includes('/*main*/')) {
      const entry = posix.join(from, html.match(/<script type="module" src="([^"]+)"><\/script>/)[1]);
      const first = withImports([entry]);
      const asked = [...withImports([...first].flatMap(file => later[file] ?? []))].filter(file => !first.has(file));
      if (!asked.length) throw new Error(`${page}: no later code found for its /*main*/ list`);
      html = html.replace(/\/\*main\*\/[^]*?\/\*main\*\//g, asked.map(file => `'${posix.relative(from, file)}'`).join(', '));
    }
    writeFileSync(join(out, page), html);
  }
  return { out, chunks: Object.keys(chunks).length };
}

// A file of a published site (a git ref), or null.
function show(ref, path) {
  try { return git(['show', `${ref}:${path}`], 'buffer'); } catch { return null; }
}

function htmlFiles(out, dir = '') {
  return readdirSync(join(out, dir), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? htmlFiles(out, posix.join(dir, entry.name)) : entry.name.endsWith('.html') ? [posix.join(dir, entry.name)] : []);
}

// The source maps' sources named as the repository has them (from the map's place in the site), not by this
// machine's folders.
function sourcesNamed(out, dir = '') {
  for (const entry of readdirSync(join(out, dir), { withFileTypes: true })) {
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) { sourcesNamed(out, path); continue; }
    if (!entry.name.endsWith('.js.map')) continue;
    const map = JSON.parse(readFileSync(join(out, path), 'utf8'));
    map.sources = map.sources.map(source => posix.relative(posix.dirname(path), relative(ROOT, resolve(join(out, dir), source)).split('\\').join('/')));
    writeFileSync(join(out, path), JSON.stringify(map));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { out, chunks } = await build(process.argv[2]);
  console.log(`built ${out} (${chunks} chunks)`);
}
