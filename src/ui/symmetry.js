// The crystal's sites as moyo finds them (find-gamma's Crystal Sites table, for the Structure page), the Representations
// page's multipoles, and the notation switch (international or Schoenflies) every page's symbols follow.
import { characterTableSection } from './charactertables.js';
import { escapeHtml, math, spaceGroupTex } from './format.js';

const NOTATION_KEY = 'notation';

// The notation shown (international by default, as find-gamma), kept for the next visit by Save as Default alone.
export function notation() {
  return document.documentElement.dataset.notation === 'schoenflies' ? 'schoenflies' : 'international';
}
export function setNotation(value) {
  document.documentElement.dataset.notation = value;
  document.dispatchEvent(new CustomEvent('notationchange', { detail: value }));
}
// The notation's switch (the top bar's, for every page: U5): its buttons [data-notation-choice] in `container`; their
// short labels (a rotation in each notation, for a narrow phone, as Find Γ's: 4₀₀₁, C₄z) typeset once KaTeX has come.
export function notationSwitch(container, katexLoading = null) {
  katexLoading?.then(katex => {
    if (katex) container.querySelectorAll('[data-tex]').forEach(span => { span.innerHTML = math(katex, span.dataset.tex); });
  });
  const buttons = [...container.querySelectorAll('[data-notation-choice]')];
  const show = () => buttons.forEach(button => {
    const on = button.dataset.notationChoice === notation();
    button.classList.toggle('active', on);
    button.setAttribute('aria-pressed', String(on));
  });
  buttons.forEach(button => button.addEventListener('click', () => { setNotation(button.dataset.notationChoice); show(); }));
  document.addEventListener('notationchange', show);
  show();
}
export function keepNotation() {  // (Save as Default)
  try { localStorage.setItem(NOTATION_KEY, notation()); } catch { /* (private browsing: not kept) */ }
}
export function restoreNotation() {
  let value = 'international';
  try { if (localStorage.getItem(NOTATION_KEY) === 'schoenflies') value = 'schoenflies'; } catch { /* (none kept) */ }
  document.documentElement.dataset.notation = value;
}

// A name in both notations, the switch showing one: Schoenflies (international), or international (Schoenflies).
export const both = (schoenflies, international) =>
  `<span class="nt-s">${schoenflies}</span><span class="nt-i">${international}</span>`;
export const schoenfliesTex = name => `${name[0]}${name.length > 1 ? `_{${name.slice(1)}}` : ''}`;
export const pointGroupHtml = (katex, group) => {
  const s = math(katex, schoenfliesTex(group.schoenflies)), i = math(katex, spaceGroupTex(group.international));
  return both(`${s} (${i})`, `${i} (${s})`);
};
// A site's symmetry: its oriented symbol (m.mm) or its Schoenflies name, as the switch has it.
export const siteSymmetryHtml = (katex, oriented, group) =>
  both(group ? math(katex, schoenfliesTex(group.schoenflies)) : '', math(katex, spaceGroupTex(oriented)));

// A box within a section (the user's: Crystal Sites and Magnetic Moments within Structure, as the Display page's groups).
const box = (title, body) => {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'side-group';
  fieldset.innerHTML = `<legend>${title}</legend>${body}`;
  return fieldset;
};

// A coordinate as International Tables writes a special position's, a simple fraction where it is one (½, ⅓, 1/12),
// else to four places.
const VULGAR = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/6': '⅙', '5/6': '⅚', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
const coordinate = x => {
  for (const q of [1, 2, 3, 4, 6, 8, 12]) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) > 1e-4) continue;
    if (p === 0) return '0';
    const d = gcd(Math.abs(p), q), text = `${Math.abs(p) / d}/${q / d}`;
    return `${p < 0 ? '−' : ''}${q / d === 1 ? Math.abs(p) / d : VULGAR[text] ?? text}`;
  }
  return x.toFixed(4).replace('-', '−');
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// A site's name in a table's first column (a table of class fits): a shared site's, its main element and its share then
// … (Na₀.₈₈…), the whole, the most first, in its card (src/ui/fit.js; the user's: the reader names it as find-gamma does,
// alphabetically); one element's as the labels write it. species: the reader's (Fe0.5126Mg0.4874); label: its HTML.
export function siteNameCell(species, label) {
  const parts = [...species.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)];
  if (parts.length <= 1) return `<td class="fit-cell">${label ?? escapeHtml(species)}</td>`;
  parts.sort((p, q) => Number(q[2] || 1) - Number(p[2] || 1));  // (stable: alphabetical where equal)
  const part = ([, element, amount]) => `${element}${amount ? `<sub>${amount}</sub>` : ''}`;
  return `<td class="fit-cell" data-full="${escapeHtml(`(${parts.map(part).join('')})`)}">${part(parts[0])}…</td>`;
}
const siteCell = (structure, labels, i) => siteNameCell(structure.sites[i].species, labels?.[i]);

// The crystal's sites (find-gamma's Crystal Sites table: one row per orbit, its element, Wyckoff position, site
// symmetry and coordinates), for the Structure page, after its facts. Each row names its site (data-site, its orbit's
// first): a click on it shows the orbit (the viewer's). labels: each site's species as HTML (Mn, not Mn1: the user's).
export function crystalSitesSection(structure, symmetry, { katex = null, labels = null } = {}) {
  if (!symmetry) return null;
  const representatives = [...new Set(symmetry.orbits)];
  const rows = representatives.map(i => {
    const site = symmetry.sites[i];
    return `<tr data-site="${i}">${siteCell(structure, labels, i)}<td>${site.wyckoff}</td>`
      + `<td>${siteSymmetryHtml(katex, site.oriented, site.group)}</td>`
      + site.standard.map(x => `<td class="c vec">${coordinate(x)}</td>`).join('') + '</tr>';
  }).join('');
  // (in a scroller of its own where it is wider than the sidebar, never widening the sidebar: a helix's shared sites)
  return () => box('Crystal Sites', `<div class="side-scroll"><table class="side-table site-table fits"><thead><tr><th>Site</th><th>Wyckoff</th>`
    + `<th>Symmetry</th>${['x', 'y', 'z'].map(x => `<th class="c">${math(katex, x)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`);
}

// An MCIF's magnetic sites (the user's: apart from Crystal Sites): one row per orbit of the magnetic group that carries
// a moment, its element and Wyckoff position (the crystal's), the moment the group allows there (N4: along a, b, c,
// each a unit vector, as MCIFs give moments) and the file's own in the same components (μB).
export function magneticMomentsSection(structure, symmetry, { katex = null, labels = null, moments = null } = {}) {
  if (!moments) return null;
  const units = structure.lattice.map(edge => { const n = Math.hypot(...edge); return edge.map(v => v / n); });
  const along = m => solve3(units, m);  // m = Σ c_k â_k
  const rows = moments.flatMap((allowed, i) => {
    const m = structure.sites[i].moment;
    if (!allowed || allowed.of !== i || Math.hypot(...m) < 1e-6) return [];
    const c = along(m).map(v => (Math.abs(v) < 5e-3 ? 0 : v).toFixed(2).replace('-', '−'));
    return [`<tr>${siteCell(structure, labels, i)}<td>${symmetry?.sites[i]?.wyckoff ?? ''}</td>`
      + `<td>${allowed.none ? '<span class="muted">none</span>' : math(katex, `(${allowed.form.join(',\\,')})`)}</td><td class="vec">(${c.join(', ')})</td></tr>`];
  });
  if (!rows.length) return null;
  return () => box('Magnetic Moments', `<table class="side-table moment-table fits"><thead><tr><th>Site</th><th>Wyckoff</th><th>Allowed</th>`
    + `<th>Given (μ<sub>B</sub>)</th></tr></thead><tbody>${rows.join('')}</tbody></table>`);
}
// x with Σ x_k rows[k] = v (rows: three vectors).
function solve3(rows, v) {
  const [[a, b, c], [d, e, f], [g, h, i]] = rows;  // columns of the system: the rows' vectors
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const x = (v[0] * (e * i - f * h) - d * (v[1] * i - v[2] * h) + g * (v[1] * f - v[2] * e)) / det;
  const y = (a * (v[1] * i - v[2] * h) - v[0] * (b * i - c * h) + g * (b * v[2] - c * v[1])) / det;
  const z = (a * (e * v[2] - f * v[1]) - d * (b * v[2] - c * v[1]) + v[0] * (b * f - c * e)) / det;
  return [x, y, z];
}

// The Representations page's own section, after its selection: the crystal's point group's character table (its
// multipoles, with its product and correlation tables, the group tables' face's: src/ui/tablesview.js).
export function representationSections(structure, symmetry, { katex = null } = {}) {
  if (!symmetry) return [];
  return [() => characterTableSection(structure, symmetry, { katex })];
}
