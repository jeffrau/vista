// Character tables (src/groups/charactertables.js): the crystal's point group's on the Representations page, after the
// multipoles, and a chosen site's with its correlation table (the crystal's irreps as the site group's) among the
// selection's cards; and all of them, with the product tables and the correlation and compatibility tables, on the
// group tables' face (src/ui/tablesview.js), which the buttons here turn to (an opentables event: { group, tab }). Each
// column a class, its size and its first operation (Koster's), every one of them on a card while the pointer is on its
// head; the single-valued irreps, then the double-valued (Koster's, on his unbarred operations), and ω where the
// characters need it. A single-valued irrep's label has a card of its basis functions while the pointer is on it (the
// Multipoles cards' functions, in the table's group's frame: functionsOf); in the sidebar, clicked, it is chosen (two at
// most): one chosen, its square and its symmetric and antisymmetric parts, [Γ²] and {Γ²}; two, their product. A table
// too wide for the sidebar is its button alone. On the tables' face an irrep clicked has its card (irrepCardHtml).
import { math, spaceGroupTex } from './format.js';
import { both, notation, pointGroupHtml, schoenfliesTex } from './symmetry.js';
import { functionTips } from './multipoles.js';
import { ROWS, harmonicCards } from '../groups/harmonics.js';
import { element, names } from '../symmetry/elements.js';
import { crystalPointGroup } from '../groups/permutation.js';
import { cubesOf, irrepsOf, product, realityOf, squaresOf, tableFor } from '../groups/charactertables.js';

const tables = new Map(), ids = new WeakMap(), groups = new Map();  // (each table shown, by its id; its group's names)
const idOf = (t, group = null) => {
  if (!ids.has(t)) { ids.set(t, String(tables.size)); tables.set(String(tables.size), t); }
  if (group) groups.set(ids.get(t), group);
  return ids.get(t);
};
const correlations = new Map();  // (each correlation table shown, by its id: { extra }, what its button says of its group)

// An operation's names (TeX, Schoenflies and international), and a class's: its size, then its first operation.
const operationNames = (t, g) => {
  const group = t.group, orthogonal = group.orthogonal;
  return names(element(group.elements[g].rotation, group.lattice, { orthogonal }), { orthogonal });
};
const classHtml = (katex, t, k) => {  // (its size n as n × its operation: 8 × 3⁺₁₁₁)
  const { schoenflies, international } = operationNames(t, t.classes[k].representative);
  const size = t.sizes[k] > 1 ? `${t.sizes[k]}\\times ` : '';
  return both(math(katex, `${size}${schoenflies}`), math(katex, `${size}${international}`));
};
// A character as the table writes it: 0 as it is, every other one signed (+1, −1, +√2, +ω), the columns balanced.
const signed = chi => (chi === '0' || chi.startsWith('-') ? chi : `+${chi}`);
// A decomposition, 2T_{1g} ⊕ E_{g} (a line may break before each ⊕); its terms' TeX, in brackets where asked.
const termsOf = (parts, [open, close] = ['', '']) => parts.map(({ irrep, count }, n) =>
  `${n ? '' : open}${count > 1 ? count : ''}${irrep.label}${n === parts.length - 1 ? close : ''}`);
const sumHtml = (katex, terms) => terms.map(tex => math(katex, tex)).join(`<wbr>${math(katex, '{}\\oplus{}')}`);
const partsHtml = (katex, parts) => sumHtml(katex, termsOf(parts));

// The table, as HTML (its events: characterTableEvents); group: its names ({ schoenflies, international }), for its
// irreps' cards; key: its group's on the tables' face (crystal, site-3), for its buttons (Character Table where it is
// too wide for its place, Product Table, and Correlation Table and Multipoles where asked); bare: the table alone, in
// the face's grid.
export function characterTableHtml(t, { katex = null, group = null, bare = false, key = 'crystal', correlation = false, multipoles = false } = {}) {
  const head = t.classes.map((_, k) => `<th class="c" data-class="${k}" data-j="${k}">${classHtml(katex, t, k)}</th>`).join('');
  const rows = irrepsOf(t).map((irrep, i) => `<tr${irrep.kind === 'double' && t.double[0] === irrep ? ' class="ct-double"' : ''}>`
    + `<th><button type="button" class="ct-irrep" data-irrep="${i}" aria-pressed="false">${math(katex, irrep.label)}</button></th>`
    + irrep.chi.map((chi, k) => `<td class="c" data-j="${k}">${math(katex, signed(chi))}</td>`).join('') + '</tr>').join('');
  const grid = `<table class="${bare ? 'pt-table' : 'side-table'} ct-table"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  const table = (bare ? grid : `<div class="side-scroll">${grid}</div>`)  // (the face's not in the sidebar's scroller: its outline whole)
    + (t.omega ? `<div class="ct-note muted">${math(katex, t.omega)}</div>` : '');
  if (bare) return `<div class="ct" data-ct="${idOf(t, group)}">${table}</div>`;
  return `<div class="ct ct-fit" data-ct="${idOf(t, group)}" data-group="${key}"><div class="ct-fit-body">${table}</div>`
    + '<div class="side-actions"><button type="button" class="side-button ct-wide-open" data-tab="character">Character Table</button>'
    + '<button type="button" class="side-button" data-tab="product">Product Table</button>'
    + (correlation ? '<button type="button" class="side-button" data-tab="correlation">Correlation Table</button>' : '')
    + (multipoles ? '<button type="button" class="side-button" data-tab="multipoles">Multipoles</button>' : '')
    + '</div><div class="ct-products"></div></div>';
}

// A single-valued irrep's basis functions, as the books' character tables give them: its copies in the scalar, the
// polar and axial vectors and the quadrupole (1; x, y, z; R_x, R_y, R_z; the harmonics of rank 2), or where it is in
// none of them, in the first higher rank that has it (to ℓ = 6), each copy one line, its partners together, (x, y).
// A complex pair, ¹E and ²E, the real pair's functions (each copy spans both): its head ¹E ⊕ ²E. Null for a
// double-valued irrep, or one no rank to 6 has.
const harmonics = new WeakMap();  // (each table's cards, made when first asked for: a cubic group's take about 0.2 s)
export function functionsOf(t, irrep) {
  if (irrep.kind !== 'single') return null;
  if (!harmonics.has(t)) harmonics.set(t, harmonicCards(t.group));
  const cards = harmonics.get(t), real = irrep.label.replace(/^\{\}\^\{\d\}/, '');
  const found = ROWS.filter(([, key]) => cards[key]?.parts[real]).map(([, key, ell]) => ({ ell: ell ?? 1, copies: cards[key].parts[real] }));
  const low = found.filter(f => f.ell <= 2);
  const shown = low.length ? low : found.slice(0, 1);
  if (!shown.length) return null;
  const lines = shown.flatMap(f => f.copies.map(partners => (partners.length > 1 ? `(${partners.join(',\\ ')})` : partners[0])));
  const pair = real !== irrep.label ? irrep.label.replace(/^\{\}\^\{\d\}/, '') : null;
  return { irrep: pair ? `{}^{1}${pair} \\oplus {}^{2}${pair}` : irrep.label, about: [], copies: [lines] };
}

// The products of the irreps chosen in a table (the order they were chosen in).
function productsHtml(katex, t, chosen) {
  const all = irrepsOf(t), [a, b] = chosen.map(i => all[i]);
  const line = (tex, parts) => `<tr><th>${math(katex, tex)}</th><td>${partsHtml(katex, parts)}</td></tr>`;
  let body;
  if (b) body = line(`${a.label} \\otimes ${b.label}`, product(t, a, b));
  else {
    const { symmetric, antisymmetric } = squaresOf(t, a);
    body = line(`${a.label} \\otimes ${a.label}`, product(t, a, a)) + line(`[${a.label}^2]`, symmetric)
      + (antisymmetric.length ? line(`\\{${a.label}^2\\}`, antisymmetric) : '');
  }
  return `<div class="side-card"><div class="side-card-head"><span>Direct Products</span></div><table class="side-table ct-product-table"><tbody>${body}</tbody></table></div>`;
}

// The tables' events within root: an irrep's label clicked, chosen or not (the products under its table); a class's
// head, its operations on a card.
export function characterTableEvents(root, { katex = null } = {}) {
  root.addEventListener('click', event => {  // (a table's button: the tables' face, at its group and table)
    const button = event.target instanceof Element ? event.target.closest('.ct-fit [data-tab]') : null;
    const box = button?.closest('[data-group]');
    if (!box) return;
    const detail = { group: box.dataset.group, tab: button.dataset.tab, ...(correlations.get(box.dataset.corr)?.extra ?? {}) };
    button.dispatchEvent(new CustomEvent('opentables', { bubbles: true, detail }));
  });
  // (each table that may be too wide fitted to its place, now and as the sidebar's width changes)
  const watch = node => { if (node instanceof Element) [node, ...node.querySelectorAll('.ct-fit')].filter(e => e.matches('.ct-fit')).forEach(e => fits.observe(e)); };
  watch(root);
  new MutationObserver(records => records.forEach(r => r.addedNodes.forEach(watch))).observe(root, { childList: true, subtree: true });
  root.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('.ct-irrep') : null;
    const box = button?.closest('.ct');
    const t = box && tables.get(box.dataset.ct);
    if (!t) return;
    const i = Number(button.dataset.irrep);
    let chosen = (box.dataset.chosen ?? '').split(',').filter(Boolean).map(Number);
    chosen = chosen.includes(i) ? chosen.filter(j => j !== i) : [...chosen, i].slice(-2);
    box.dataset.chosen = chosen.join();
    box.querySelectorAll('.ct-irrep').forEach(each => {
      const on = chosen.includes(Number(each.dataset.irrep));
      each.classList.toggle('active', on);
      each.setAttribute('aria-pressed', String(on));
    });
    try {
      box.querySelector('.ct-products').innerHTML = chosen.length ? productsHtml(katex, t, chosen) : '';
    } catch (error) {
      console.error(error);
      box.querySelector('.ct-products').innerHTML = '';
    }
  });
  functionTips(root, {  // (a click chooses the irrep: the card not copied)
    selector: '.ct-table .ct-irrep',
    katex,
    copying: false,
    content: button => {
      const t = tables.get(button.closest('.ct')?.dataset.ct);
      return t ? functionsOf(t, irrepsOf(t)[Number(button.dataset.irrep)]) : null;
    },
  });
  functionTips(root, {
    selector: '.ct-table th[data-class]',
    katex,
    content: head => {
      const t = tables.get(head.closest('.ct')?.dataset.ct);
      if (!t) return null;
      const k = Number(head.dataset.class), which = notation();
      const members = t.classes[k].members.map(g => operationNames(t, g)[which]);
      return { irrep: `${t.sizes[k] > 1 ? t.sizes[k] : ''}${members[0]}`, about: ['Class'], copies: [members] };
    },
  });
}

// The product table (Koster's multiplication table), as Katzer's pages set it out: each block a full square (or
// rectangle), one line a cell, Γ_i ⊗ Γ_j in row Γ_i and column Γ_j; on the diagonal the symmetric part of each square
// in brackets, the antisymmetric in braces, [Γ²] ⊕ {Γ²}. Three blocks, each as wide as one kind's irreps: the
// single-valued irreps' products with each other, the double-valued's with the single-valued, and with each other.
export function productTableHtml(t, { katex = null, group = null } = {}) {
  const all = irrepsOf(t), label = r => `<button type="button" class="ct-irrep" data-irrep="${all.indexOf(r)}">${math(katex, r.label)}</button>`;
  const line = terms => terms.map(tex => math(katex, tex)).join(math(katex, '{}\\oplus{}'));  // (no break within: not even a phone's)
  const cell = (a, b) => {
    if (a !== b) return line(termsOf(product(t, a, b)));
    const { symmetric, antisymmetric } = squaresOf(t, a);
    return line([...termsOf(symmetric, ['[', ']']), ...termsOf(antisymmetric, ['\\{', '\\}'])]);
  };
  const block = (rows, columns) => `<table class="pt-table"><thead><tr><th>${math(katex, '\\otimes')}</th>`
    + columns.map((c, j) => `<th data-j="${j}">${label(c)}</th>`).join('') + '</tr></thead><tbody>'
    + rows.map(r => `<tr><th>${label(r)}</th>${columns.map((c, j) => `<td data-j="${j}">${cell(r, c)}</td>`).join('')}</tr>`).join('')
    + '</tbody></table>';
  return `<div class="pt-blocks" data-ct="${idOf(t, group)}">${block(t.single, t.single) + block(t.double, t.single) + block(t.double, t.double)}</div>`;
}

// The events of tables shown at full size (the tables' face): with the pointer on a product table's cell (or a
// compatibility table's), its row's and its column's cells lit and the cell itself ringed; a cell clicked or tapped held
// so until another is, or a click elsewhere (the user's: a phone has no hover); an irrep's label (a
// [data-irrep] in or with a [data-ct]) its basis functions on a card while the pointer is on it, and clicked, onIrrep({
// t, irrep, group }); a class's head its operations on a card. Returns { hide }.
export function tableEvents(root, { katex = null, onIrrep = null } = {}) {
  let lit = [], held = null;
  const unlight = () => { lit.forEach(e => e.classList.remove('pt-lit', 'pt-here')); lit = []; };
  const light = cell => {
    unlight();
    if (!cell?.isConnected) return;
    const table = cell.closest('table'), j = cell.dataset.j;
    lit = [...cell.parentElement.children, ...table.querySelectorAll(`[data-j="${j}"]`)];
    lit.forEach(e => e.classList.add('pt-lit'));
    cell.classList.add('pt-here');
  };
  const cellAt = target => (target instanceof Element ? target.closest('.pt-table td') : null);
  root.addEventListener('pointerover', event => { if (event.pointerType === 'mouse') light(cellAt(event.target) ?? held); });
  root.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') light(held); });
  root.addEventListener('click', event => {
    const cell = cellAt(event.target);
    if (!cell) return;
    held = held === cell ? null : cell;
    light(held ?? (event.pointerType === 'mouse' ? cell : null));
  });
  document.addEventListener('click', event => {  // (elsewhere: let go)
    if (!held || !root.isConnected || cellAt(event.target)) return;
    held = null;
    unlight();
  });
  const irrepAt = target => {
    const id = target.dataset.ct ?? target.closest('[data-ct]')?.dataset.ct, t = tables.get(id);
    const irrep = t ? irrepsOf(t)[Number(target.dataset.irrep)] : null;
    return irrep ? { t, irrep, group: groups.get(id) ?? null } : null;
  };
  root.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest('[data-irrep]') : null;
    const found = target && irrepAt(target);
    if (!found) return;
    root.querySelectorAll('[data-irrep].active').forEach(e => e.classList.remove('active'));
    target.classList.add('active');
    onIrrep?.(found);
  });
  const basis = functionTips(root, {  // (a click shows the irrep's card: this one not copied)
    selector: '[data-irrep]',
    katex,
    copying: false,
    content: target => { const found = irrepAt(target); return found ? functionsOf(found.t, found.irrep) : null; },
  });
  const classes = functionTips(root, {
    selector: '.ct-table th[data-class]',
    katex,
    content: head => {
      const t = tables.get(head.closest('.ct')?.dataset.ct);
      if (!t) return null;
      const k = Number(head.dataset.class), which = notation();
      const members = t.classes[k].members.map(g => operationNames(t, g)[which]);
      return { irrep: `${t.sizes[k] > 1 ? t.sizes[k] : ''}${members[0]}`, about: ['Class'], copies: [members] };
    },
  });
  return { hide: () => { basis.hide(); classes.hide(); unlight(); } };  // (the cards gone with the tables they were of)
}

// The compatibility table (Koster's, as his Table 80 has it but turned: the crystal's irreps down, one column a
// subgroup): each irrep of the crystal's point group (G) as each subgroup's, columns [{ label (HTML), names, H (its
// table), rows (restriction's) }], one line a cell, each subgroup's irreps clickable.
const KINDS = [['site', 'Wyckoff Sites'], ['point', 'High-Symmetry Points'], ['line', 'High-Symmetry Lines']];
export function compatibilityHtml(G, columns, { katex = null, names = null } = {}) {
  const all = irrepsOf(G), first = all.findIndex(r => r.kind === 'double');
  const groupHtml = g => both(math(katex, schoenfliesTex(g.schoenflies)), math(katex, spaceGroupTex(g.international)));
  const gId = idOf(G, names);
  // (the columns in their kinds' order, each kind under its heading, a rule before each but the first)
  const kindOf = c => (c.kind === 'extra' ? 'point' : c.kind);
  columns = KINDS.flatMap(([kind]) => columns.filter(c => kindOf(c) === kind));
  // (each kind's last column ruled on its right, through every row: in collapsed borders the left cell's edge is the one
  // drawn where two meet)
  const split = j => (j < columns.length - 1 && kindOf(columns[j]) !== kindOf(columns[j + 1]) ? ' tv-split' : '');
  const kinds = KINDS.map(([kind, heading]) => [heading, columns.filter(c => kindOf(c) === kind).length]).filter(([, n]) => n);
  const over = kinds.map(([heading, n], i) => `<th colspan="${n}" class="tv-kind${i < kinds.length - 1 ? ' tv-split' : ''}">${heading}</th>`).join('');
  const head = columns.map((c, j) => `<th data-j="${j}" class="${split(j).trim()}"><div>${c.label}</div><div class="muted">${groupHtml(c.names)}</div></th>`).join('');
  const parts = (c, irrep) => {
    const found = c.rows?.find(r => r.irrep === irrep);
    if (!found) return '';
    const hId = idOf(c.H, c.names), hAll = irrepsOf(c.H);
    return found.parts.map(({ irrep: h, count }) => `<button type="button" class="ct-irrep" data-ct="${hId}" data-irrep="${hAll.indexOf(h)}">${math(katex, `${count > 1 ? count : ''}${h.label}`)}</button>`)
      .join(math(katex, '{}\\oplus{}'));
  };
  const body = all.map((irrep, i) => `<tr${i === first ? ' class="ct-double"' : ''}><th><button type="button" class="ct-irrep" data-ct="${gId}" data-irrep="${i}">${math(katex, irrep.label)}</button></th>`
    + columns.map((c, j) => `<td data-j="${j}" class="${split(j).trim()}">${parts(c, irrep)}</td>`).join('') + '</tr>').join('');
  return `<table class="pt-table tv-compat"><thead><tr><th rowspan="2">${names ? groupHtml(names) : ''}</th>${over}</tr><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

// Fitting a table that may be too wide for its place (.ct-fit): its body shown where it fits, else its button.
const fits = typeof ResizeObserver === 'undefined' ? { observe() {} } : new ResizeObserver(entries => entries.forEach(({ target }) => fit(target)));
function fit(box) {
  const width = box.clientWidth;
  if (!width || box.dataset.width === String(width)) return;
  box.dataset.width = String(width);
  box.classList.remove('ct-wide');
  box.classList.add('ct-measuring');
  const inner = box.querySelector('.ct-fit-body .side-scroll, .ct-fit-body .ct-correlation');
  const wide = Boolean(inner) && inner.scrollWidth > inner.clientWidth + 1;
  box.classList.remove('ct-measuring');
  box.classList.toggle('ct-wide', wide);
}

// An irrep's card: its dimension; a single-valued one's other names (Bilbao's, CDML's; Koster's); its basis functions;
// what time reversal makes of it (Frobenius and Schur's indicator s, θ² = ε: εs = 1 itself, s = 0 joined with its
// conjugate, εs = −1 doubled, as the site cards write them); its square, Γ ⊗ Γ, [Γ²] and {Γ²}, and its cube's
// symmetric and antisymmetric parts, [Γ³] and {Γ³}.
export function irrepCardHtml(t, irrep, { katex = null, group = null } = {}) {
  const tex = x => math(katex, x), L = irrep.label, rows = [['Dimension', `${irrep.dim}`]];
  if (irrep.kind === 'single') rows.push(['Bilbao', tex(irrep.bilbao)], ['Koster', tex(irrep.koster)]);
  const s = realityOf(t, irrep), epsilon = irrep.kind === 'double' ? -1 : 1;
  let joined = L;
  if (s === 0) {
    const all = irrepsOf(t);
    const partner = all.find(r => r.kind === irrep.kind && r !== irrep && r.value.every((z, c) => Math.abs(z[0] - irrep.value[c][0]) < 1e-6 && Math.abs(z[1] + irrep.value[c][1]) < 1e-6));
    joined = irrep.kind === 'single' ? L.replace(/^\{\}\^\{\d\}/, '')
      : (partner ? [irrep, partner].sort((p, q) => all.indexOf(p) - all.indexOf(q)).map(r => r.label).join('') : L);
  } else if (epsilon * s === -1) joined = `${L}${L}`;
  rows.push(['Time Reversal', tex(joined)]);
  const f = functionsOf(t, irrep);
  if (f) rows.push([f.irrep === L ? 'Basis' : `Basis (${tex(f.irrep)})`, f.copies[0].map(tex).join('<br>')]);
  const { symmetric, antisymmetric } = squaresOf(t, irrep), cube = cubesOf(t, irrep);
  rows.push([tex(`${L} \\otimes ${L}`), partsHtml(katex, product(t, irrep, irrep))], [tex(`[${L}^2]`), partsHtml(katex, symmetric)]);
  if (antisymmetric.length) rows.push([tex(`\\{${L}^2\\}`), partsHtml(katex, antisymmetric)]);
  rows.push([tex(`[${L}^3]`), partsHtml(katex, cube.symmetric)]);
  if (cube.antisymmetric.length) rows.push([tex(`\\{${L}^3\\}`), partsHtml(katex, cube.antisymmetric)]);
  return `<div class="side-card irrep-card"><div class="side-card-head"><span>${tex(L)}</span>${group ? `<span class="muted">${pointGroupHtml(katex, group)}</span>` : ''}</div>`
    + `<table class="side-kv">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table></div>`;
}

// The Character Table section: the crystal's point group's table.
export function characterTableSection(structure, symmetry, { katex = null } = {}) {
  const section = document.createElement('details');
  section.className = 'side-section character-table';
  section.open = true;
  section.innerHTML = '<summary>Character Table</summary>';
  section.querySelector('summary').insertAdjacentHTML('beforeend', ` <span class="sym-whose">${pointGroupHtml(katex, symmetry.pointGroup)}</span>`);
  setTimeout(() => {
    try {
      const t = tableFor(crystalPointGroup(structure, symmetry).pointGroup);
      if (!t) throw new Error(`no table for ${symmetry.pointGroup.schoenflies}`);
      section.insertAdjacentHTML('beforeend', characterTableHtml(t, { katex, group: symmetry.pointGroup, key: 'crystal', correlation: true, multipoles: true }));
    } catch (error) {
      console.error(error);
      section.remove();
    }
  }, 0);
  characterTableEvents(section, { katex });
  return section;
}

// The correlation table of a site or a wavevector: each irrep of the crystal's point group as the site group's (or
// the little co-group's), Γ → its parts (rows: [{ irrep, parts }], restriction's), the single-valued and the
// double-valued side by side, as a card's (fitted: a button where it is too wide, opening it over the view); G and H
// the two tables (tableFor), crystal and site the two groups' names ({ schoenflies, international }).
export function correlationHtml(rows, { katex = null, key = 'crystal', extra = null } = {}) {
  const id = String(correlations.size);
  correlations.set(id, { extra });
  return `<div class="ct-fit ct-corr" data-corr="${id}" data-group="${key}"><div class="ct-fit-body">${correlationTablesHtml(rows, { katex })}</div>`
    + '<div class="side-actions ct-wide-actions"><button type="button" class="side-button ct-wide-open" data-tab="correlation">Correlation Table</button></div></div>';
}
// Its two tables; on the tables' face, each label clickable (G's irreps, and H's in their parts).
export function correlationTablesHtml(rows, { katex = null, G = null, H = null, crystal = null, site = null, grid = false } = {}) {
  const arrow = math(katex, '\\to');
  const gAll = G ? irrepsOf(G) : null, hAll = H ? irrepsOf(H) : null;
  const gLabel = irrep => (gAll ? `<button type="button" class="ct-irrep" data-ct="${idOf(G, crystal)}" data-irrep="${gAll.indexOf(irrep)}">${math(katex, irrep.label)}</button>` : math(katex, irrep.label));
  const hParts = parts => (hAll ? parts.map(({ irrep, count }) => `<button type="button" class="ct-irrep" data-ct="${idOf(H, site)}" data-irrep="${hAll.indexOf(irrep)}">${math(katex, `${count > 1 ? count : ''}${irrep.label}`)}</button>`)
    .join(`<wbr>${math(katex, '{}\\oplus{}')}`) : partsHtml(katex, parts));
  const table = list => `<table class="${grid ? 'pt-table' : 'side-table'} ct-arrows"><tbody>${list.map(({ irrep, parts }) => `<tr><th>${gLabel(irrep)}</th>`
    + `<td class="ct-arrow" data-j="0">${arrow}</td><td data-j="1">${hParts(parts)}</td></tr>`).join('')}</tbody></table>`;
  return `<div class="ct-correlation">${table(rows.filter(r => r.irrep.kind === 'single'))}${table(rows.filter(r => r.irrep.kind === 'double'))}</div>`;
}
export function correlationGroups(crystal, site, { katex = null } = {}) {
  const groupHtml = g => both(math(katex, schoenfliesTex(g.schoenflies)), math(katex, spaceGroupTex(g.international)));
  return `<span class="muted">${groupHtml(crystal)} ${math(katex, '\\to')} ${groupHtml(site)}</span>`;
}
