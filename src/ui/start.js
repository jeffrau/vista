// The start page's cards (U12): the examples, and the files opened lately, each a thumbnail of its view and a few
// facts: its formula, its magnetic group (an MCIF's) or space group, and a magnetic order's kind (no count of atoms:
// the user's). The recent files are kept in this browser alone (IndexedDB), the last eight, each with its text so that it
// opens again; × forgets one. An example's card is made once, by tools/thumbnails.mjs.
import { displayFormula, escapeHtml, fileSpaceGroup, formulaHtml, math, settingOf, spaceGroupTex } from './format.js';

const MOST = 8;  // recent files kept
export const THUMB = [240, 160];  // px, the thumbnails' size (shown at half: sharp on a fine screen)

// What a card says of a structure read: { title (HTML), group (TeX), line }.
export function cardOf(structure, data, { moyo = null, symmetry = null } = {}) {
  const meta = structure.metadata;
  const title = meta.formula ? formulaHtml(displayFormula(meta.formula)) : escapeHtml(meta.name ?? structure.name ?? '');
  const symbol = meta.magneticGroup?.bns
    || (meta.parent?.symbol && fileSpaceGroup(meta.parent.symbol, meta.parent.number, moyo))
    || (meta.spaceGroup?.symbol && fileSpaceGroup(meta.spaceGroup.symbol, meta.spaceGroup.number, moyo))
    || symmetry?.symbol?.replace(/ /g, '') || '';
  const order = structure.magnetic && data.spin?.geometry && data.spin.geometry !== 'nonmagnetic' ? data.spin.geometry : '';
  return { title, group: symbol ? spaceGroupTex(settingOf(symbol).symbol) : '', line: order };  // (its setting's words left out)
}

// A thumbnail of the view: its middle (the corners' keys and triad left out), covering THUMB, as a WebP data URL.
export function thumbnailOf(viewer) {
  const source = viewer.image(1);
  const [w, h] = THUMB;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, w, h);
  const inner = [source.width * 0.72, source.height * 0.72];
  const scale = Math.max(w / inner[0], h / inner[1]);
  const [sw, sh] = [w / scale, h / scale];
  context.imageSmoothingQuality = 'high';  // (averaged, not sampled: the cell's thin lines whole, not dotted: the user's)
  context.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, 0, 0, w, h);
  return canvas.toDataURL('image/webp', 0.86);
}

// A card: a button that opens the file (data-file, or data-recent), the thumbnail filling it and its facts on a strip
// across its foot (the user's); its group set at once where KaTeX is given, else its line kept for it (typesetCards, once
// KaTeX has come).
export function cardElement({ title, group, line, thumb }, { katex = null, file = null, recent = null, onOpen, onForget = null }) {
  const shown = (line ?? '').replace(/(?:^|\s·\s)\d+ atoms?$/, '');  // (a recent file kept before: its count of atoms left out)
  const card = document.createElement('div');
  card.className = 'start-card';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'start-open';
  if (file) button.dataset.file = file;
  if (recent) button.dataset.recent = recent;
  button.innerHTML = `<span class="start-thumb">${thumb ? `<img src="${thumb}" alt="" loading="lazy">` : ''}</span>`
    + `<span class="start-label"><span class="start-title">${title}</span>`
    + `<span class="start-facts">${group ? `<span class="start-group" data-group="${escapeHtml(group)}">${katex ? math(katex, group) : '&nbsp;'}</span>` : ''}`
    + `${shown ? `<span class="start-line">${escapeHtml(shown)}</span>` : ''}</span></span>`;
  button.addEventListener('click', () => onOpen(card));
  card.append(button);
  if (onForget) {
    const forget = document.createElement('button');
    forget.type = 'button';
    forget.className = 'start-forget';
    forget.setAttribute('aria-label', 'Forget');
    forget.title = 'Forget';
    forget.textContent = '×';
    forget.addEventListener('click', () => onForget(card));
    card.append(forget);
  }
  return card;
}

// The recent files: { name, text, title, group, line, thumb, opened } by name, the latest first.
const STORE = 'recent';
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('vista', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'name' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function inStore(mode, work) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const result = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(result?.result);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
export async function recentFiles() {
  try {
    const all = await inStore('readonly', store => store.getAll());
    return (all ?? []).sort((p, q) => q.opened - p.opened);
  } catch { return []; }  // (no IndexedDB here: private browsing, a blocked site's data)
}
export async function keepRecent(entry) {
  try {
    // (what was hidden in it by hand kept, the same file's: A30; its bonds' classes' own looks: A33; its sites', atoms'
    // and sublattices' own colours: A38)
    const old = await inStore('readonly', store => store.get(entry.name)).catch(() => null);
    const same = old?.text === entry.text;
    const hidden = entry.hidden ?? (same ? old.hidden : undefined), classes = entry.classes ?? (same ? old.classes : undefined);
    const colours = entry.colours ?? (same ? old.colours : undefined);
    await inStore('readwrite', store => store.put({ ...entry, ...(hidden ? { hidden } : {}), ...(classes ? { classes } : {}), ...(colours ? { colours } : {}), opened: Date.now() }));
    const all = await recentFiles();
    for (const old of all.slice(MOST)) await forgetRecent(old.name);
  } catch { /* (not kept) */ }
}
// What is hidden by hand in a recent file (A30, HIDING-PLAN.md: kept with one's own files, for good; an example's
// never): its atoms' keys, where the file kept is this text ([] otherwise).
export async function hiddenOf(name, text) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    return entry?.text === text && Array.isArray(entry.hidden) ? entry.hidden : [];
  } catch { return []; }
}
export async function keepHidden(name, text, hidden) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    if (entry?.text === text) await inStore('readwrite', store => store.put({ ...entry, hidden }));
  } catch { /* (not kept) */ }
}
// Its bonds' symmetry classes' own looks (A33: the Display page's bond card), kept as what is hidden is: by the class's
// key, { pair, thickness, colour, style, specular, shininess } ({} otherwise).
export async function classesOf(name, text) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    return entry?.text === text && entry.classes && typeof entry.classes === 'object' ? entry.classes : {};
  } catch { return {}; }
}
export async function keepClasses(name, text, classes) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    if (entry?.text === text) await inStore('readwrite', store => store.put({ ...entry, classes }));
  } catch { /* (not kept) */ }
}
// Its own colours (A38: the Display page's chosen atom's card, the sublattices' key), kept as its bonds' classes' looks
// are: { sites, atoms, classes } ({} otherwise).
export async function coloursOf(name, text) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    return entry?.text === text && entry.colours && typeof entry.colours === 'object' ? entry.colours : {};
  } catch { return {}; }
}
export async function keepColours(name, text, colours) {
  try {
    const entry = await inStore('readonly', store => store.get(name));
    if (entry?.text === text) await inStore('readwrite', store => store.put({ ...entry, colours }));
  } catch { /* (not kept) */ }
}
export async function forgetRecent(name) {
  try { await inStore('readwrite', store => store.delete(name)); } catch { /* (nothing to forget) */ }
}

// The cards' groups set, once KaTeX has come (or not: their TeX as it is).
export function typesetCards(container, katex) {
  container.querySelectorAll('.start-group[data-group]').forEach(span => { span.innerHTML = math(katex, span.dataset.group); });
}
