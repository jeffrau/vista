// Text for the page: formulas, group symbols, cells and references, as find-gamma writes them (spinrep/latex.py,
// web/render.py). Mathematics is TeX, set by KaTeX (handed in, as `katex`).
import { ELECTRONEGATIVITY } from '../io/elements.js';
import { written } from '../analysis/uncertainty.js';

export const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// TeX set inline, or the TeX itself (escaped) where KaTeX is not to be had.
export function math(katex, tex) {
  if (!katex) return `<span class="tex">${escapeHtml(tex)}</span>`;
  return katex.renderToString(tex, { throwOnError: false, output: 'html' });
}

// A Hermann–Mauguin or BNS symbol (spglib's, moyo's or a file's) in TeX: P4_2/mnm, P4_2'/mnm', P_C2_12_12_1. Only a
// symbol's own characters are kept, so a file's text cannot reach TeX as commands.
export function spaceGroupTex(symbol) {
  return symbol.replace(/[^A-Za-z0-9_/'.:-]/g, '').replace(/-(\d)/g, '\\bar{$1}').replace(/_(\d)/g, '_{$1}')
    .replace(/:/g, '{:}');  // a setting's colon (Fd-3m:2), not a relation
}

// The element symbols of two letters: a capital and a small letter make one only when they are one of these, so
// KyFe2-xSe2's K has the count y.
const TWO_LETTERS = ('He Li Be Ne Na Mg Al Si Cl Ar Ca Sc Ti Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Zr Nb Mo Tc Ru '
  + 'Rh Pd Ag Cd In Sn Sb Te Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn '
  + 'Fr Ra Ac Th Pa Np Pu Am Cm Bk Cf Es Fm Md No Lr').split(' ');
// An element symbol or closing bracket, then an optional count: 3, 0.5, 2-x, x, y or δ (and n after a bracket).
const FORMULA = new RegExp(`(?<head>${TWO_LETTERS.join('|')}|[A-Z]|[)\\]])`
  + '(?<count>\\d+(?:\\.\\d+)?(?:[-+][xyzδ](?![a-z]))?|[xyzδ](?![a-z])|(?<=[)\\]])n(?![a-z]))?|(?<other>.)', 'gs');

// "Ca3Co2-xMnxO6" -> [["Ca", "3"], ["Co", "2-x"], ["Mn", "x"], ["O", "6"]]: text and its subscript.
export function formulaParts(name) {
  const parts = [];
  for (const match of name.replace(/ /g, '').matchAll(FORMULA)) {
    const { head, count, other } = match.groups;
    if (other !== undefined) {
      if (parts.length && !parts.at(-1)[1]) parts[parts.length - 1] = [parts.at(-1)[0] + other, ''];
      else parts.push([other, '']);
    } else {
      parts.push([head, count === '1' || !count ? '' : count]);
    }
  }
  return parts;
}

// (a place to break after each count, but inside a bracket's close: the user's, #160's file formula one long word that ran
// off the sidebar)
export const formulaHtml = name => formulaParts(name).map(([text, count], i, parts) => escapeHtml(text) + (count ? `<sub>${escapeHtml(count)}</sub>` : '')
  + (count && i < parts.length - 1 && !/^[)\]]/.test(parts[i + 1][0]) ? '<wbr>' : '')).join('');

// A compound's name, or a formula as a person writes it (Sodium hydrazinium hexanitrocobaltate, Na(N2H6)[Co(NO2)6],
// β-NbO2, AlPO4-5): its spaces kept (the user's: #195's title one long word beside its card's name), each count after
// an element or a bracket set below.
export const nameHtml = text => escapeHtml(text).replace(/(?<=[A-Za-z)\]])(\d+(?:\.\d+)?(?:[-+][xyz])?)/g, '<sub>$1</sub>')
  .replace(/<\/sub>(?=[^)\]\s])/g, '</sub><wbr>');  // (a place to break after each count, as formulaHtml's)

// A formula's composition: each element's amount, brackets multiplied out and a hydrate's waters added
// ("NaFe3Al6(BO3)3Si6O18(OH)4", "CuSO4·5H2O", "Na2(Sb,As)8S13·2H2O": a shared site's species each counted once).
export function composition(formula) {
  const amounts = {};
  for (const [i, piece] of String(formula).replace(/\s+/g, '').split(/[·•.](?=\d*[A-Z(\[])/).entries()) {
    const lead = i ? piece.match(/^\d+(?:\.\d+)?/) : null;
    const scale = lead ? Number(lead[0]) : 1;
    const body = lead ? piece.slice(lead[0].length) : piece;
    const stack = [{}];
    const tokens = body.matchAll(/([A-Z][a-z]?|[([]|[)\]]|,)(\d+(?:\.\d+)?)?/g);
    for (const [, token, count] of tokens) {
      const n = count === undefined ? 1 : Number(count);
      if (token === '(' || token === '[') stack.push({});
      else if (token === ')' || token === ']') {
        const inner = stack.pop() ?? {};
        const outer = stack.at(-1) ?? stack[0];
        for (const [e, a] of Object.entries(inner)) outer[e] = (outer[e] ?? 0) + a * n;
      } else if (token !== ',') stack.at(-1)[token] = (stack.at(-1)[token] ?? 0) + n;
    }
    for (const [e, a] of Object.entries(stack[0])) amounts[e] = (amounts[e] ?? 0) + a * scale;
  }
  return amounts;
}
// Two formulas of one composition, whatever their order or scale (SrS2O6·4H2O and "H8 O10 S2 Sr").
export function sameComposition(p, q) {
  const [a, b] = [composition(p), composition(q)];
  const elements = Object.keys(a);
  if (!elements.length || elements.length !== Object.keys(b).length || elements.some(e => !(e in b))) return false;
  const ratio = b[elements[0]] / a[elements[0]];
  return elements.every(e => Math.abs(b[e] / a[e] - ratio) < 1e-3 * ratio);
}

// A formula as the file writes it ("Mn F2", "Gd3 Ru3.8 Rh0.2 Al12"); one without carbon in alphabetical (Hill's)
// order, as databases write them ("O3 Sr Ti", "Cl Na"), electropositive first instead (SrTiO3, NaCl), as pymatgen
// writes formulas. With carbon, Hill's order is the convention, and stays.
export function displayFormula(sum) {
  const tokens = sum.trim().split(/\s+/);
  const parsed = tokens.map(token => token.match(/^([A-Z][a-z]?)(\d*\.?\d*)$/));
  if (parsed.some(m => !m) || parsed.length < 2) return sum.replace(/\s+/g, '');
  const elements = parsed.map(m => m[1]);
  const alphabetical = elements.every((e, i) => i === 0 || elements[i - 1] < e);
  if (elements.includes('C') || !alphabetical) return tokens.join('');
  const order = parsed.map((m, i) => [ELECTRONEGATIVITY[m[1]] ?? 9, i, m[0]]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return order.map(([, , token]) => token).join('');
}

// A file's Hermann–Mauguin symbol as the tables write it ("P 63 2 2", #182 → "P6_322"). Files write a screw axis as
// 6_3 or as 63, and run axes together that are not screws ("R 32" is R32, #155; "P 321" is P321, #150), so each reading
// of its pairs of digits is tried against the symbols of the settings of the group the file numbers; with no number or
// no match, the symbol as written, without its spaces (find-gamma web/render.py, file_space_group).
export function fileSpaceGroup(name, number, moyo) {
  // An origin choice or axes written after a colon (F d -3 m :2, R -3 c :H) stay, after the symbol as the tables have it.
  const setting = name.match(/\s*:\s*(\w+)\s*$/);
  if (setting) return `${fileSpaceGroup(name.slice(0, setting.index), number, moyo)}:${setting[1]}`;
  const written = name.replace(/ /g, '');
  const n = Number(number);
  if (!moyo || !Number.isInteger(n) || n < 1 || n > 230) return written;
  const names = new Set();
  for (const entry of moyo.hall_symbol_entries_from_number(n)) {
    for (const symbol of [entry.hm_short, entry.hm_full]) names.add(symbol.replace(/ /g, ''));
  }
  if (n >= 3 && n <= 15) {  // monoclinic, unique axis b, c or a: P 1 2_1/n 1, P 1 1 2_1/n, P 2_1/n 1 1
    for (const symbol of [...names]) {
      names.add(symbol.replace(/^([A-Z])1(.+)1$/, '$1$2'));
      names.add(symbol.replace(/^([A-Z])11(.+)$/, '$1$2'));
      names.add(symbol.replace(/^([A-Z])(.+)11$/, '$1$2'));
    }
  }
  const readings = token => {  // each pair of digits as written or as a screw: "63" → "63", "6_3"
    let out = [''];
    for (const char of token) {
      out = out.flatMap(r => (/\d/.test(char) && /\d$/.test(r) && r.at(-2) !== '_' ? [r + char, `${r}_${char}`] : [r + char]));
    }
    return out;
  };
  let combos = [''];
  for (const token of name.split(/\s+/).filter(Boolean)) combos = combos.flatMap(c => readings(token).map(r => c + r));
  return combos.find(c => names.has(c)) ?? written;
}

// A symbol's setting, written after a colon (R3m:H, Fd-3m:2), in International Tables' words (the user's): the symbol
// without it, and the words (null for none, or a code without words, which stays on the symbol).
const SETTINGS = { H: 'hexagonal axes', R: 'rhombohedral axes', 1: 'origin choice 1', 2: 'origin choice 2' };
export function settingOf(symbol) {
  const match = String(symbol).match(/^(.*?):(\w+)$/);
  if (!match || !SETTINGS[match[2].toUpperCase()]) return { symbol: String(symbol), words: null };
  return { symbol: match[1], words: SETTINGS[match[2].toUpperCase()] };
}

// The cell: a, b, c in one column and α, β, γ in the next, aligned on their equals signs (find-gamma's _cell).
export function cellHtml(katex, { a, b, c, alpha, beta, gamma, sigma = {} }) {
  const lengths = [], angles = [];
  // (each with its uncertainty, where the file writes one: 5.14770(10), as it does; A12)
  const value = (x, key, decimals) => written(x, sigma[key]) ?? x.toFixed(decimals);
  for (const [edge, length, name, angle, angleKey] of [['a', a, '\\alpha', alpha, 'alpha'], ['b', b, '\\beta', beta, 'beta'], ['c', c, '\\gamma', gamma, 'gamma']]) {
    lengths.push(math(katex, edge), math(katex, `{} = ${value(length, edge, 4)}\\,\\mathring{\\mathrm{A}}`));
    angles.push(math(katex, name), math(katex, `{} = ${value(angle, angleKey, 2)}^\\circ`));
  }
  // The lengths and the angles each a block, the angles beside the lengths, or under them where the panel is too narrow.
  const block = items => `<span class="cell-part">${items.map(item => `<span>${item}</span>`).join('')}</span>`;
  return `<span class="cell">${block(lengths)}${block(angles)}</span>`;
}

// A reference: Journal volume, page (year), linked to its DOI (find-gamma's _reference).
export function referenceHtml({ journal = '', volume, page, year, doi, written }) {  // (written: a reference as a list writes it, whole)
  let text = escapeHtml(journal === journal.toUpperCase() ? journal.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : journal);
  if (volume) text += ` <b>${escapeHtml(volume)}</b>`;
  if (page) text += `, ${escapeHtml(page)}`;
  if (/^\d+$/.test(year ?? '')) text += ` (${year})`;
  if (written) text = escapeHtml(written);
  if (/^10\.[0-9A-Za-z./()_:;-]+$/.test(doi ?? '')) text = `<a href="https://doi.org/${escapeHtml(doi)}" rel="noopener" target="_blank">${text}</a>`;
  return text;
}
