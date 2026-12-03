// The sidebar's Structure section: what the file says the structure is (find-gamma's structure panel,
// web/viewer3d.py _structure_rows); folded, what the reader had to mend in it; and, at the foot, open, where the file
// comes from: its references, its database entry and its name (Sources, the user's: not at the top).
import { cellHtml, displayFormula, escapeHtml, fileSpaceGroup, formulaHtml, math, nameHtml, referenceHtml, sameComposition, settingOf, spaceGroupTex } from './format.js';

const section = (title, open, body) => {
  const details = document.createElement('details');
  details.className = 'side-section';
  details.open = open;
  details.innerHTML = `<summary>${title}</summary>${body}`;
  return details;
};

const table = rows => `<table class="side-kv structure-rows">${rows.map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`).join('')}</table>`;

export function structureRows(structure, data, { katex = null, moyo = null, symmetry = null } = {}) {
  const meta = structure.metadata;
  const rows = [];
  // A 230 crystal's formula as its list writes it (its ideal one), and the file's where that is another composition
  // (the user's, #160 schorl: NaFe₃Al₆(BO₃)₃Si₆O₁₈(OH)₄, its file's analysed K₀.₀₁Na₀.₈₈Li₀.₀₆…).
  if (meta.listFormula) {
    rows.push(['Formula', nameHtml(meta.listFormula)]);
    if (meta.formula && !sameComposition(meta.listFormula, meta.formula)) rows.push(['File Formula', formulaHtml(displayFormula(meta.formula))]);
  } else if (meta.formula) rows.push(['Formula', formulaHtml(displayFormula(meta.formula))]);
  rows.push(['Cell', cellHtml(katex, structure.parameters)]);
  const magnetic = data.sites.filter(site => site[7]).length;
  const partial = structure.sites.some(site => site.occupancy < 0.995) ? ' <span class="muted">(partial occupancy)</span>' : '';
  rows.push(['Sites', `${structure.sites.length} in the cell${structure.magnetic ? `, ${magnetic} magnetic` : ''}${partial}`]);
  const number = value => (value ? ` <span class="muted">(#${escapeHtml(value)})</span>` : '');
  const group = (symbol, n) => {  // (its setting in words, after its number: R3m (#160, hexagonal axes))
    const { symbol: bare, words } = settingOf(fileSpaceGroup(symbol, n, moyo));
    const notes = [n ? `#${escapeHtml(n)}` : '', words ?? ''].filter(Boolean);
    return math(katex, spaceGroupTex(bare)) + (notes.length ? ` <span class="muted">(${notes.join(', ')})</span>` : '');
  };
  // (named as the Symmetry page's Group switch names the two: the crystal's space group, the magnetic group)
  const found = symmetry ? math(katex, spaceGroupTex(symmetry.symbol.replace(/ /g, ''))) + number(String(symmetry.number)) : '';
  if (meta.parent.symbol) rows.push(['Space Group', group(meta.parent.symbol, meta.parent.number)]);
  else if (meta.spaceGroup.symbol) rows.push(['Space Group', group(meta.spaceGroup.symbol, meta.spaceGroup.number)]);
  else if (symmetry) rows.push(['Space Group', found]);  // (found)
  // The group vista finds, where it is not the file's (the one the Symmetry page plays).
  const filed = Number(meta.parent.number || meta.spaceGroup.number || 0);
  if (symmetry && filed && filed !== symmetry.number) rows.push(['Found Group', found]);
  if (meta.magneticGroup.bns) {
    const bns = meta.magneticGroup.bnsNumber ? ` <span class="muted">(BNS #${escapeHtml(meta.magneticGroup.bnsNumber)})</span>` : ' <span class="muted">(BNS)</span>';
    rows.push(['Magnetic Group', math(katex, spaceGroupTex(meta.magneticGroup.bns)) + bns]);
  }
  // The spin group (N12): its international symbol and its spin point group's (src/symmetry/spin-symbol.js: as
  // FINDSPINGROUP writes them), and its parent group, the group of its spatial parts (the paper's G).
  const spin = data.spinGroup;
  if (spin) {
    rows.push(['Spin Group', `<span class="spin-symbol">${math(katex, spin.tex)}</span>`]);
    rows.push(['Spin Point<br>Group', `<span class="spin-symbol">${math(katex, spin.point.tex)}</span>`]);  // (on two lines: the labels' column no wider for it)
    rows.push(['Parent Group', math(katex, spaceGroupTex(spin.parent.symbol)) + number(String(spin.parent.number))]);
  }
  // The transition's T_C where the order has a net moment (a ferro- or ferrimagnet's: Fe3O4, Co3Sn2S2), else T_N.
  const net = [0, 1, 2].map(k => structure.sites.reduce((sum, site) => sum + (site.moment?.[k] ?? 0) * (site.occupancy ?? 1), 0));
  const total = structure.sites.reduce((sum, site) => sum + (site.moment ? Math.hypot(...site.moment) : 0), 0);
  const curie = total > 0 && Math.hypot(...net) > 1e-3 * total;
  const temperatures = [];
  if (meta.transitionTemperature) temperatures.push(`${math(katex, curie ? 'T_\\mathrm{C}' : 'T_\\mathrm{N}')} = ${escapeHtml(meta.transitionTemperature)} K`);
  if (meta.experimentTemperature) temperatures.push(`data at ${escapeHtml(meta.experimentTemperature)} K`);
  if (temperatures.length) rows.push(['Temperatures', temperatures.join(', ')]);
  return rows;
}

export function sourceRows(structure) {
  const meta = structure.metadata;
  const rows = [];
  if (meta.citations.length) rows.push([meta.citations.length > 1 ? 'References' : 'Reference', meta.citations.map(referenceHtml).join('<br>')]);
  if (meta.database?.name === 'COD') {
    rows.push(['Source', `<a href="https://www.crystallography.net/cod/${encodeURIComponent(meta.database.id)}.html" rel="noopener" target="_blank">COD ${escapeHtml(meta.database.id)}</a>`]);
  } else if (meta.database?.name === 'MAGNDATA') {
    rows.push(['Source', `MAGNDATA ${escapeHtml(meta.database.id)}`]);
  }
  if (structure.name) rows.push(['File', `<span class="file-row">${escapeHtml(structure.name)}</span>`]);
  return rows;
}

// The sections, as the viewer takes them (options.sections): each a function that makes its element.
export function structureSections(structure, data, context = {}) {
  const sections = [() => section('Structure', true, table(structureRows(structure, data, context)))];
  if (structure.warnings.length) {
    sections.push(() => section('Reading Notes', false,
      `<ul class="side-notes">${structure.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`));
  }
  const sources = sourceRows(structure);
  if (sources.length) sections.push(() => section('Sources', true, table(sources)));
  return sections;
}
