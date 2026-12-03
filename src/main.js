// The page: a file chosen, dropped anywhere on the window, or taken from the examples or the recent files is read
// and shown in the viewer, with what the file says about the structure; another file replaces it.
import { EXAMPLES, magnetic } from './examples.js';
import { opening, showRecent } from './start-page.js';
import { cellFormula, readStructure } from './io/structure.js';
import { isVesta, readVesta } from './io/vesta.js';
import { crystalSymmetry } from './symmetry/crystal.js';
import { operationsFromSymbol } from './symmetry/groups.js';
import { symmetryGroups } from './symmetry/operations.js';
import { loadMoyo } from './symmetry/moyo.js';
import { brillouinZone } from './kspace/zone.js';
import { braggPeaks, scatterersOf } from './analysis/diffraction.js';
import { interactionModel } from './analysis/interactions.js';
import { localPointGroup, siteRepresentationsOf } from './groups/site.js';
import { pseudoSpins } from './analysis/pseudospin.js';
import { allowedMoments } from './analysis/moments.js';
import { crystalPointGroup } from './groups/permutation.js';
import { tableFor } from './groups/charactertables.js';
import { cellTranslations } from './kspace/wavevectors.js';
import { createZoneView } from './kspace/view.js';
import { createTablesView } from './ui/tablesview.js';
import { cogroupCorrelations } from './kspace/cogroups.js';
import { propagationVectors } from './kspace/wavevectors.js';
import { displayFormula, escapeHtml, formulaHtml, nameHtml, spaceGroupTex } from './ui/format.js';
import { structureSections } from './ui/structure.js';
import { crystalSitesSection, magneticMomentsSection, notationSwitch, representationSections, restoreNotation } from './ui/symmetry.js';
import { fitBar } from './ui/bar.js';
import { cardOf, classesOf, coloursOf, hiddenOf, keepClasses, keepColours, keepHidden, keepRecent, recentFiles, thumbnailOf } from './ui/start.js';
import { addressOf, parseAddress, sameKey } from './ui/address.js';
import { turning } from './ui/turns.js';
import { fitTables } from './ui/fit.js';
import { viewerData } from './viewer/data.js';
import { loadThree } from './viewer/libraries.js';
import { createViewer } from './viewer/viewer.js';

const input = document.getElementById('file');
const hint = document.getElementById('drop-hint');
const fileName = document.getElementById('file-name');
const tools = document.getElementById('tools');
const notice = document.getElementById('notice');
const main = document.querySelector('main');

// The state the tests look at: the file loaded, the structure read, the viewer, and the symmetry finder (loaded in
// the background; the page works without it, less what needs it).
const vista = Object.assign(window.vista ??= {}, { file: null, structure: null, viewer: null, moyo: loadMoyo() });  // (made by src/start-page.js)
// (the viewer's libraries too, as the page loads and before a file is opened: the first file then waits for neither)
loadThree().catch(() => {});
vista.moyo.catch(error => console.error('moyo could not be loaded:', error));
const katexLoading = import('katex').then(module => module.default ?? module, () => null);
restoreNotation();
notationSwitch(document.getElementById('notation'), katexLoading);
fitBar(document.querySelector('.topbar'));  // (on one line, its short forms as it narrows)
fitTables();  // (the bonds' list: its Allowed cut short, whole on hover: src/ui/fit.js)

let noticeTimer = 0;
function fail(message) {
  if (!document.body.classList.contains('viewing')) {
    hint.textContent = message;
    hint.classList.add('error');
    return;
  }
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 6000);
}

// Each structure shown in turn; while any is coming (asked for, fetched or read, then shown), the viewer's frame over
// the page (body.opening: style.css; the user's, for any file).
let loading = Promise.resolve(), coming = 0;
const coming_ = () => { coming++; document.body.classList.add('opening'); };
const come = () => { if (--coming <= 0) { coming = 0; document.body.classList.remove('opening'); } };
async function whileComing(work) {
  coming_();
  try { return await work(); } finally { come(); }
}
// (the frame painted before the work that holds the page for seconds, a large crystal's: a frame's turn, or a tenth of a
// second where frames wait, a tab behind others)
const painted = () => new Promise(done => { requestAnimationFrame(() => setTimeout(done, 0)); setTimeout(done, 100); });
function load(name, text, about = null) {  // (about: what is known of it besides, the 230's list's formula)
  coming_();
  loading = loading.then(painted).then(() => show(name, text, about)).catch(error => {
    console.error(error);
    fail(`${name} could not be shown`);
  }).finally(come);
  return loading;
}

async function show(name, text, about = null) {
  vista.file = { name, text };
  vista.card = null;  // (what the start page's card says of it, once it is shown: U12)
  const moyo = await vista.moyo.catch(() => null);
  let structure;
  try {
    const reading = isVesta(text) ? readVesta : readStructure;  // (a VESTA file's crystal, as a CIF's: src/io/vesta.js)
    structure = await reading(text, {
      name, moyo,  // (moyo: a VESTA file's moments' group, found)
      spaceGroupSymbol: moyo ? n => moyo.space_group_type(n).hm_short : undefined,
      operationsFromSymbol: moyo ? block => operationsFromSymbol(moyo, block) : undefined,
    });
  } catch (error) {
    fail(`${name}: ${error.message}`);
    return;
  }
  const symmetry = moyo ? crystalSymmetry(moyo, structure) : null;
  const data = viewerData(structure, { symmetry });
  data.look = structure.source?.look ?? null;  // (a VESTA file's look: the Style group's File's Look)
  // The groups the Symmetry page plays: the crystal's, an MCIF's magnetic group, and the spin group where there are
  // moments, each in one setting of its own (src/symmetry/operations.js's symmetryGroups; each left out should it fail).
  const attempt = make => { try { return make(); } catch (error) { console.error(error); return null; } };
  data.symmetries = symmetryGroups(moyo, structure, symmetry);
  data.spinGroup = data.symmetries.spin?.symbols ?? null;  // (the Structure page's rows)
  // Its title as its card has it (the user's): an example's name, one of the 230's (its name, else its formula); else
  // the file's formula; else the file's name for it, as DNA's; else its atoms' formula; the file's own name never (the
  // user's, #171's AFLOW file named by its file). The formula in the Structure page's facts: the file's, else the
  // 230's list's, else its atoms'.
  // (one of the 230's: the list's reference where the file gives none, its DOI where the file's lacks one: the user's)
  if (about?.reference) {
    const cited = structure.metadata.citations;
    if (!cited.length) cited.push({ written: about.reference, doi: about.doi ?? undefined });
    else if (about.doi && !cited.some(c => c.doi)) cited[0].doi = about.doi;
  }
  const formula = structure.metadata.formula || about?.formula || null;
  structure.metadata.formula = formula ?? cellFormula(structure.sites);
  structure.metadata.listFormula = about?.formula ?? null;  // (a 230 crystal's, as its list writes it: the Formula shown)
  const titled = formula ?? (structure.metadata.name ? null : structure.metadata.formula);
  data.title = about?.title ?? (titled ? formulaHtml(displayFormula(titled)) : escapeHtml(structure.metadata.name ?? name));
  const card = attempt(() => ({ ...cardOf(structure, data, { moyo, symmetry }), title: data.title }));
  const katex = await katexLoading;

  // The crystal's Brillouin zone, and an MCIF's propagation vectors (left out should either fail).
  const basis = symmetry?.reciprocalBasis;
  const zone = basis ? attempt(() => brillouinZone({ lattice: basis.conventional, centrings: basis.centrings, number: symmetry.number, rotations: basis.rotations })) : null;
  const wavevectors = zone && structure.magnetic ? attempt(() => propagationVectors(structure, zone, basis.transformation, basis.centrings)) : null;

  vista.viewer?.dispose();
  vista.zoneView?.dispose();
  vista.tablesView?.dispose();
  vista.turns?.dispose();
  vista.box?.remove();
  vista.viewer = vista.zoneView = vista.tablesView = vista.turns = vista.box = null;
  document.body.classList.add('viewing');
  tools.hidden = false;
  // The page's title the compound (its formula), the file's name in the Structure section.
  fileName.innerHTML = data.title;  // (cut short where the bar is narrow, whole in its card: src/ui/bar.js)
  document.title = `${Object.assign(document.createElement('span'), { innerHTML: data.title }).textContent} · vista`;
  vista.structure = structure;
  vista.data = data;
  vista.symmetry = symmetry;
  // The structure's panel, and on its back the zone, turned to with the button at the right of its tools.
  const box = vista.box = document.createElement('div');
  main.append(box);
  box.addEventListener('click', event => {  // (a page chosen: the address follows, no step in history)
    if (event.target instanceof Element && event.target.closest('.side-pages [data-page]')) record('replace');
  });
  // The crystal's ideal frame (x along a, y in the a, b plane): the multipoles', the interactions', and the sublattices'
  // axes past six colours.
  const setting = symmetry ? attempt(() => crystalPointGroup(structure, symmetry)) : null;
  data.axes = setting?.axes ?? null;
  // What the crystal's symmetry allows between spins, for the viewer's Interactions page.
  const interactions = symmetry && setting && data.symmetries.crystal ? attempt(() => {
    const group = data.symmetries.crystal;
    return interactionModel({
      lattice: structure.lattice, sites: structure.sites,
      operations: group.order.flat(2).map(i => group.operations[i]).map(([W, tau]) => ({ W, tau })),
      translations: cellTranslations(basis.transformation, basis.centrings),
      frame: setting.axes, conventional: setting.pointGroup.lattice,
    });
  }) : null;
  vista.site = interactions ? siteRepresentationsOf(structure, interactions) : null;  // (each site's own representations, N25)
  const moments = attempt(() => allowedMoments(structure));  // (N4: an MCIF's; null for a plain CIF)
  const labels = data.sites.map(([species]) => data.labels[species]);  // (each site's species, as HTML: the tables')
  // The crystal's point group's character table, made when first asked for: a site's correlation table's, and a
  // wavevector's (the zone's: src/kspace/cogroups.js).
  const crystalTable = setting ? (() => { let t; return () => (t === undefined ? (t = attempt(() => tableFor(setting.pointGroup))) : t); })() : null;
  // (one's own file, not an example nor one of the 230: what is hidden in it by hand, its bonds' classes' own looks, and
  // its own colours (A38), kept with it among the recent files)
  const own = !about, hiddenKeys = own ? await hiddenOf(name, text) : [], classLooks = own ? await classesOf(name, text) : {};
  const ownColours = own ? await coloursOf(name, text) : {};
  vista.viewer = await createViewer(box, data, {
    katex,
    hidden: hiddenKeys,
    keepHidden: own ? keys => keepHidden(name, text, keys) : null,
    classes: classLooks,
    keepClasses: own ? looks => keepClasses(name, text, looks) : null,
    colours: ownColours,
    keepColours: own ? colours => keepColours(name, text, colours) : null,
    interactions,
    wyckoffAt: symmetry ? x => symmetry.wyckoffAt(x) : null,  // (a bond's midpoint's, on the Symmetry page)
    siteRepresentations: vista.site,  // (N25: the Representations page's)
    pseudo: interactions && vista.site ? pseudoSpins(interactions, vista.site) : null,  // (N26: the Interactions page's doublets)
    moments,
    // The Structure page: its facts, with the crystal's sites and its moments in boxes of their own (the user's), then the
    // reader's notes (after the selection, the viewer's).
    sections: (([facts, ...notes]) => {
      const boxes = [crystalSitesSection(structure, symmetry, { katex, labels }), magneticMomentsSection(structure, symmetry, { katex, labels, moments })].filter(Boolean);
      return [() => { const made = facts(); made.append(...boxes.map(make => make())); return made; }, ...notes];
    })(structureSections(structure, data, { katex, moyo, symmetry })),
    symmetric: Boolean(symmetry),  // (the Symmetry, Representations and Interactions pages: where the symmetry was found)
    representationSections: representationSections(structure, symmetry, { katex }),
    pointGroup: symmetry?.pointGroup ?? null,  // (the crystal's: beside the Wyckoff Orbits' title)
    crystalTable,
  });
  // A wavevector's little co-group's correlation table (the zone's cards' and the group tables'), made when first asked
  // for; its rotations as a key (the same co-group: the same key).
  const correlations = crystalTable && zone ? (() => { let of; return fixed => (of ??= cogroupCorrelations({ setting, basis, lattice: structure.lattice, crystal: crystalTable() }))(fixed); })() : null;
  const signatureOf = fixed => fixed.map(r => r.flat().map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join()).sort().join(';');
  vista.turns = turning(box, vista.viewer.panel);
  if (zone && vista.viewer.panel) {
    vista.zoneView = createZoneView(box, {
      name: name.replace(/\.[^.]+$/, ''), symbol: spaceGroupTex(symmetry.symbol.replace(/ /g, '')), zone,
      stars: wavevectors?.stars ?? null, axes: structure.lattice, rotations: data.crystal_rotations,
      correlations, signatureOf,
      diffraction: diffraction(structure, zone, basis.transformation),
    }, { katex, onBack: () => vista.turns.turn(false) });
    vista.turns.add('zone', vista.zoneView.panel, () => vista.zoneView.show());
    vista.viewer.panel.querySelector('.viewer-head > .viewer-tools:last-child').insertAdjacentHTML('beforebegin',
      '<span class="viewer-tools viewer-turn"><button type="button" data-turn aria-label="Show the Brillouin zone"><span class="bz-full">Brillouin Zone</span><span class="bz-short">BZ</span></button></span>');
    vista.viewer.panel.querySelector('.viewer-head [data-turn]').addEventListener('click', () => {
      vista.turns.turn(true);
    });
  }
  // The group tables' face (src/ui/tablesview.js): the crystal's point group, each Wyckoff orbit's site group but C1 (in
  // its local axes, as its site cards have it), each of the zone's points' and lines' little co-groups; turned to by a
  // table's button (an opentables event) and back to where it was turned to from.
  const entries = symmetry && crystalTable ? attempt(() => [
    { key: 'crystal', kind: 'crystal', label: 'Crystal', names: symmetry.pointGroup, load: () => ({ table: crystalTable(), axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }) },
    ...(interactions ? [...new Set(symmetry.orbits)].filter(i => symmetry.sites[i]?.group && symmetry.sites[i].group.schoenflies !== 'C1').map(i => ({
      key: `site-${i}`, kind: 'site', label: labels[i] ?? escapeHtml(structure.sites[i].species), sub: symmetry.sites[i].wyckoff, names: symmetry.sites[i].group,
      load: () => {
        const frame = interactions.siteFrame(i);
        const { axes, pointGroup } = localPointGroup(interactions.siteRotations(i), frame.natural ? frame.F : null);
        return { table: tableFor(pointGroup), axes };
      },
    })) : []),
    ...(correlations ? [...zone.points.map(p => ['point', p]), ...(zone.lines ?? []).map(l => ['line', l])].filter(([, x]) => x.fixed && x.cogroup).map(([kind, x]) => ({
      key: `k-${x.label}`, kind, label: escapeHtml(x.label), names: x.cogroup, signature: signatureOf(x.fixed),
      load: () => { const made = correlations(x.fixed); return { table: made.table, axes: made.axes }; },
    })) : []),
  ]) : null;
  let tablesFrom = 'structure';
  vista.tablesFrom = () => tablesFrom;
  if (entries) {
    let added = 0;
    vista.tablesView = createTablesView(box, { entries }, {
      katex, onBack: () => vista.turns.show(tablesFrom), onChange: () => record('replace'),
      extra: ({ signature, fixed, label, names }) => (correlations && fixed ? {  // (a point clicked on the zone that the list has not)
        key: `k-${++added}`, kind: 'extra', label, names, signature,
        load: () => { const made = correlations(fixed); return { table: made.table, axes: made.axes }; },
      } : null),
    });
    vista.turns.add('tables', vista.tablesView.panel, () => vista.tablesView.show());
    box.addEventListener('opentables', event => {
      vista.tablesView.open(event.detail);
      vista.turns.show('tables');
    });
  }
  const show = vista.turns.show;
  vista.turns.show = face => {  // (the zone or the tables turned to or from: the address too)
    const before = vista.turns.shown();
    if (face === 'tables' && before !== 'tables') tablesFrom = before;
    show(face);
    record('replace');
  };
  vista.turns.turn = turned => vista.turns.show(turned ? 'zone' : 'structure');
  vista.card = card;
  document.dispatchEvent(new CustomEvent('vista:load', { detail: vista.file }));
  return true;
}

// The Bragg peaks for the zone's Reciprocal Lattice (src/analysis/diffraction.js): the file's cell's, each also in the
// zone's conventional reciprocal basis (h P, P the file's coordinates of the conventional edges) and placed there.
function diffraction(structure, zone, P) {
  const peaks = (radiation, smax) => braggPeaks(structure, { radiation, smax }).map(peak => {
    const conventional = [0, 1, 2].map(j => peak.hkl[0] * P[0][j] + peak.hkl[1] * P[1][j] + peak.hkl[2] * P[2][j]);
    return { ...peak, conventional, at: zone.cartesian(conventional) };
  });
  peaks.magnetic = structure.sites.some(site => site.moment && Math.hypot(...site.moment) > 1e-8);
  peaks.scatterers = radiation => scatterersOf(structure, radiation);  // (the Scattering page's form factors)
  return peaks;
}

const loadFile = file => whileComing(() => loadFile_(file));
async function loadFile_(file) {
  let text;
  try {
    text = await file.text();
  } catch {
    fail(`${file.name} could not be read`);
    return;
  }
  if (await load(file.name, text)) opened({ kind: 'recent', name: file.name }, text);
  remember(file.name, text);
}

// A file of one's own shown (not an example) is kept with the recent files, with a thumbnail of its first view.
vista.thumbnail = () => thumbnailOf(vista.viewer);  // (tools/thumbnails.mjs too)
async function remember(name, text) {
  await new Promise(done => setTimeout(done, 400));  // (its first frames)
  if (vista.file?.name !== name || vista.file.text !== text || !vista.viewer || !vista.card) return;
  let thumb = null;
  try { thumb = vista.thumbnail(); } catch (error) { console.error(error); }
  await keepRecent({ name, text, ...vista.card, thumb, hidden: vista.viewer.hiddenKeys?.(), classes: vista.viewer.classLooks?.(), colours: vista.viewer.ownColours?.() });
  showRecent();
}
// The start page's cards (src/start-page.js, made before this module came): what opens them.
async function openRecent(entry, card) {
  card.classList.add('loading');
  if (await load(entry.name, entry.text)) opened({ kind: 'recent', name: entry.name }, entry.text);
  card.classList.remove('loading');
  remember(entry.name, entry.text);
}

const loadExample = (example, card = null) => whileComing(() => loadExample_(example, card));
async function loadExample_(example, card) {  // (card: its card, marked while it loads)
  card?.classList.add('loading');
  try {
    const response = await fetch(`examples/${example.file}`);
    if (!response.ok) throw new Error(response.statusText);
    const text = await response.text();
    if (await load(example.file, text, { title: example.name })) opened({ kind: 'example', name: example.file }, text);
  } catch {
    fail(`${example.file} could not be fetched`);
  } finally {
    card?.classList.remove('loading');
  }
}

// The examples' cards, the recent files' and a file chosen or dropped (src/start-page.js): opened from here, those
// asked for before now too.
opening((kind, item, card) => (kind === 'example' ? loadExample(item, card) : kind === 'recent' ? openRecent(item, card) : loadFile(item)));

// The bar's Open and Examples, once a structure is shown; on a phone, one menu (Open: a file, or an example).
document.getElementById('open').addEventListener('click', () => input.click());
const examplesButton = document.getElementById('examples-button');
let menu = null;
function closeMenu() {
  menu?.remove();
  menu = null;
  examplesButton.setAttribute('aria-expanded', 'false');
}
examplesButton.addEventListener('click', () => {
  if (menu) { closeMenu(); return; }
  menu = document.createElement('div');
  menu.className = 'top-menu';
  menu.setAttribute('role', 'menu');
  const choose = document.createElement('button');  // (on a phone, where the menu is Open's too: U13)
  choose.type = 'button';
  choose.className = 'menu-file';
  choose.setAttribute('role', 'menuitem');
  choose.textContent = 'Choose a File';
  choose.addEventListener('click', () => { closeMenu(); input.click(); });
  menu.append(choose);
  const grouped = [...EXAMPLES.filter(example => !magnetic(example)), ...EXAMPLES.filter(magnetic)];  // (the nonmagnetic first: the user's)
  for (const example of grouped) {
    if (example === grouped.find(other => magnetic(other) === magnetic(example))) {  // (each group under its name)
      const head = document.createElement('div');
      head.className = 'menu-head';
      head.textContent = magnetic(example) ? 'Magnetic' : 'Nonmagnetic';
      menu.append(head);
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.dataset.file = example.file;
    item.innerHTML = example.name;
    item.addEventListener('click', () => { closeMenu(); loadExample(example); });
    menu.append(item);
  }
  const head = document.createElement('div');  // (then the 230's page: a crystal for each space group)
  head.className = 'menu-head';
  head.textContent = 'Space Groups';
  const list = Object.assign(document.createElement('a'), { href: '230/', textContent: 'The 230 Space Groups' });
  list.setAttribute('role', 'menuitem');
  menu.append(head, list);
  document.body.append(menu);
  const r = examplesButton.getBoundingClientRect();
  menu.style.top = `${r.bottom + 4}px`;
  menu.style.left = `${Math.max(4, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 4))}px`;
  examplesButton.setAttribute('aria-expanded', 'true');
  [...menu.querySelectorAll('button, a')].find(item => item.offsetParent)?.focus();
});
document.addEventListener('pointerdown', event => {
  if (menu && !menu.contains(event.target) && !examplesButton.contains(event.target)) closeMenu();
}, true);
window.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
window.addEventListener('resize', closeMenu);

// Back and Forward (the user's): each structure opened a step in the page's history, so that Back goes to the one
// before and from the first to the start page, and Forward again; each step's file kept while the page is open (Back
// and Forward read nothing again). The address names what is shown and how (src/ui/address.js), so that a link or a
// reload opens it again; the side's page and the zone change the address but are no steps of their own. The brand
// goes to the start page, a step too. A link opened afresh puts the start page before it (but for one of the 230's
// opened from their page, 230/: Back goes there).
const TITLE = document.title;
let shown = null;  // the structure shown: { kind: 'example', 'list' or 'recent', name }, or null (the start page)
let step = null;  // its step's number, the key to its text in kept
let steps = 0, going = 0;  // (going: the latest move through history, the one an earlier one gives way to)
const kept = new Map();
const here = () => location.pathname + location.search;
function viewShown() {  // the side's page and the zone's, as the panels show them; the tables', where they are shown
  const active = panel => panel?.querySelector('.side-pages [data-page].active')?.dataset.page;
  const face = vista.turns?.shown?.() ?? 'structure', tables = face === 'tables' ? vista.tablesView?.state() : null;
  return {
    page: active(vista.viewer?.panel) ?? 'structure', zone: face === 'zone' || (face === 'tables' && vista.tablesFrom?.() === 'zone'),
    zonePage: active(vista.zoneView?.panel) ?? 'zone', tables: Boolean(tables), tablesTab: tables?.tab ?? 'character', tablesGroup: tables?.group ?? 'crystal',
  };
}
function record(how) {  // the history's step: a new one (push), or the one there (replace), as things are now
  const state = { vista: true, step: shown ? step : null };
  const url = here() + (shown ? addressOf({ key: shown, ...viewShown() }) : '');
  if (how === 'push') history.pushState(state, '', url);
  else history.replaceState(state, '', url);
}
function opened(key, text) {  // a structure opened from the page: a step of its own (the one shown again: the same step)
  const again = sameKey(key, shown);
  shown = key;
  step = ++steps;
  kept.set(step, { ...key, text });
  record(again ? 'replace' : 'push');
}
function home() {  // the start page again: the structure let go
  going++;  // (a move through history under way gives way)
  closeMenu();
  vista.viewer?.dispose();
  vista.zoneView?.dispose();
  vista.tablesView?.dispose();
  vista.turns?.dispose();
  vista.box?.remove();
  Object.assign(vista, { viewer: null, zoneView: null, tablesView: null, turns: null, box: null, file: null, structure: null, data: null, card: null });
  shown = step = null;
  document.body.classList.remove('viewing', 'opening');
  tools.hidden = true;
  notice.hidden = true;
  fileName.innerHTML = '';
  document.title = TITLE;
  window.scrollTo(0, 0);
}
function showView({ page, zone, zonePage, tables = false, tablesTab = 'character', tablesGroup = 'crystal' }) {  // as an address has them
  const tab = (panel, name) => panel?.querySelector(`.side-pages [data-page="${name}"]:not(.active)`);
  tab(vista.viewer?.panel, page)?.click();
  const hasZone = vista.turns?.has('zone') ?? false;
  if (vista.turns && (zone && hasZone) !== vista.turns.turned()) vista.turns.turn(zone && hasZone);
  if (zone) tab(vista.zoneView?.panel, zonePage)?.click();
  if (tables && vista.tablesView && vista.turns?.has('tables')) {  // (over the zone where they were opened from it)
    vista.tablesView.open({ group: tablesGroup, tab: tablesTab });
    vista.turns.show('tables');
  }
}
// The 230's list (230/index.json), once asked for: a crystal's formula as the list writes it (SrS2O6·4H2O, where its
// AFLOW file has none and no H).
let listIndex = null;
const listed = async name => ((await (listIndex ??= fetch('230/index.json').then(r => (r.ok ? r.json() : null)).catch(() => null)))?.entries ?? [])
  .find(entry => entry.file === `cif/${name}`) ?? null;
async function textOf(key, number) {  // a step's file: kept, or the example's, or one of the 230's, or this browser's recent file
  const known = number != null ? kept.get(number) : null;
  if (known && sameKey(known, key)) return known.text;
  if (key.kind === 'example') {
    if (!EXAMPLES.some(example => example.file === key.name)) return null;
    const response = await fetch(`examples/${key.name}`).catch(() => null);
    return response?.ok ? response.text() : null;
  }
  if (key.kind === 'list') {  // (230/cif's own names alone: nothing else is fetched)
    if (!/^\d{3}_[A-Za-z0-9._+-]+\.cif$/.test(key.name)) return null;
    const response = await fetch(`230/cif/${key.name}`).catch(() => null);
    return response?.ok ? response.text() : null;
  }
  return (await recentFiles()).find(entry => entry.name === key.name)?.text ?? null;
}
// What an address names, while it is read and shown (a link, one of the 230's opened from their page: a large crystal
// takes seconds): the start page hidden, a turning ring in its place (index.html's, style.css's; the user's: no start
// page and its drop between), and said under the drop's title should it fail; the hint as it was once it is shown.
const HINT = hint.textContent;
function sayOpening(name) {
  if (document.body.classList.contains('viewing')) return null;
  document.body.classList.add('opening');
  hint.classList.remove('error');
  return (hint.textContent = `Opening ${name}…`);
}
// What the address names, shown: the structure (unless it is shown already), then its view; how: the step it is
// (replace: Back or Forward's, or an address typed in) or, a link opened afresh, the start page's step and its own
// after it (link: none where it names nothing to be found).
async function go(how) {
  const move = ++going;
  closeMenu();
  const target = parseAddress(location.hash);
  if (!target) { home(); return; }
  if (!sameKey(target.key, shown)) {
    const saying = sayOpening(target.key.name);
    try {
      const number = history.state?.step ?? null;
      const text = await textOf(target.key, number);
      if (move !== going) return;
      if (text == null) {
        fail(`${target.key.name} could not be found`);
        home();
        record('replace');
        return;
      }
      const entry = target.key.kind === 'list' ? await listed(target.key.name) : null;
      const example = target.key.kind === 'example' ? EXAMPLES.find(e => e.file === target.key.name) : null;
      if (move !== going) return;
      const about = entry ? { formula: entry.formula, title: nameHtml(entry.name || entry.formula), reference: entry.reference, doi: entry.doi ?? null }
        : example ? { title: example.name } : null;
      if (!await load(target.key.name, text, about) || move !== going) return;
      shown = target.key;
      step = number != null && kept.has(number) ? number : ++steps;
      kept.set(step, { ...target.key, text });
    } finally {
      if (saying && hint.textContent === saying) hint.textContent = HINT;
      if (move === going) document.body.classList.remove('opening');
    }
  }
  showView(target);
  // (one of the 230's opened from their page: Back to it, no start page between)
  const fromList = target.key.kind === 'list' && (() => {
    try {
      const from = new URL(document.referrer), list = new URL('230/', location.href);
      return from.origin === list.origin && [list.pathname, `${list.pathname}index.html`].includes(from.pathname);
    } catch { return false; }
  })();
  if (how === 'link' && !fromList) history.replaceState({ vista: true, step: null }, '', here());
  record(how === 'link' && !fromList ? 'push' : 'replace');
}
window.addEventListener('popstate', () => go('replace'));
document.querySelector('.brand').addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;  // (a new tab's)
  event.preventDefault();
  if (!shown && !document.body.classList.contains('viewing')) return;
  home();
  record('push');
});
if (parseAddress(location.hash)) go('link');  // (a link: the start page under it)
else {
  document.body.classList.remove('opening');  // (index.html's, for an address that names nothing)
  history.replaceState({ vista: true, step: null }, '', here());
}
