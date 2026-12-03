// VESTA's own files (.vesta: Momma and Izumi's VESTA, J. Appl. Cryst. 44, 1272–1276, 2011), read for the crystal they
// hold as vista reads a CIF: their cell, operations and sites written out as a CIF and read by src/io/structure.js,
// with all of its fixes; and what VESTA drew them with (colours, radii, bonds, polyhedra, boundary) kept apart, as
// `look`, for the viewer's VESTA's Look, which is off unless chosen (the user's: "that won't necessarily be wanted").
//
// The format has no published description. What each section holds is from VESTA's manual (Momma and Izumi, VESTA 3
// manual: Edit Data's structure parameters, §6; the Bonds dialog, §8.1; the Boundary dialog, §10.1; Vectors, §9.1) and
// from VESTA's files themselves (the user's, 204 of them, format versions 2 to 3.5.4):
//   - CRYSTAL or MAGNETIC_CRYSTAL begins a phase (MOLECULE, not a crystal, is refused); of several phases, the first.
//   - TITLE: the next line.  GROUP: the group's number, VESTA's setting, its symbol.
//   - SYMOP: every operation, in the file's own cell (its centrings among them; a cell VESTA transformed, its own), one
//     to a line: t₁ t₂ t₃, R by rows, and from version 3.1 a 13th column, time reversal (±1); ended by a line of -1.0's.
//   - CELLP: a, b, c, α, β, γ; then their uncertainties.
//   - STRUC: two lines a site: its number, element, label, occupancy, x, y, z, Wyckoff letter, site symmetry; then
//     the uncertainties of x, y, z and its formal charge (§6: "{Charge}: Formal charge (oxidation number)").
//   - THERI f: each site's number, label and isotropic B (f = 0) or U (f = 1), §6's {Isotropic} list box.
//   - THERT f, THERM: each site's number, label and U₁₁ U₂₂ U₃₃ U₁₂ U₁₃ U₂₃ (f = 0) or the β's (f = 1): §6's
//     {Anisotropic} list box, and its order.
//   - SITET: each site's number, label, radius (Å), its colour (R G B), its polyhedron's colour and opacity (0–255:
//     the opacity VESTA draws a polyhedron with, its centre's, as VESTA itself shows; POLYP's first number, which
//     looks like one, changes nothing it draws).
//   - SBOND: each bond rule's number, A1, A2, shortest and longest (Å), then §8.1's switches: search mode (0: A2 bonded
//     to A1; 1: any atom bonded to A1; 2: molecules), boundary mode (0: none beyond the boundary; 1: A1's bonds
//     beyond it; 2: recursively), show polyhedra (A1 their centre), search by label (A1 and A2 sites' labels, not
//     elements); then its drawing (style, radius, width, colour).
//   - BOUND: the fractional ranges x₀ x₁ y₀ y₁ z₀ z₁; then the cutoff planes (§10.1.2), not drawn by vista.
//   - BKGRC: the background's colour.
//   - VECTR: each vector, its number and components (moments along a, b and c's unit vectors, as an MCIF has them:
//     VESTA, given (1, 0, 0) on an atom of a 4.87 Å cell, draws an arrow 1 long), then what it is on, one to a line,
//     to a line of zeros: "site 0 0 0 0", a site and every atom of it, the vector turned by the operation that made
//     each (with its time reversal, in a magnetic crystal: §9.1); or "site n t₁ t₂ t₃", one atom, the n-th operation's
//     image of the site moved by t (the user's Ba₃Yb₂Zn₅O₁₁: copies 1 to 4 of its Yb, one tetrahedron of 6.24 Å).
//   - PSPGR (a magnetic crystal's): its parent space group; its GROUP is its magnetic group, BNS number (two parts)
//     and symbol.
//   - VECTT: each vector's radius (its arrow's shaft drawn at 40 % of it, as bonds are: VESTA, given 0.3, draws one
//     0.22 Å across) and colour; VECTS (in the style's section): the arrows' length to the moment, each drawn through
//     its atom, 2 |m| VECTS long (VESTA draws (1, 0, 0) at 1.0 1.98 Å long).
//   - MODEL: VESTA's model (ball-and-stick, space-filling, polyhedral, wireframe, stick: its manual's §5.1, in that
//     order). POLYS: its polyhedral style (§12.1.4: atoms and bonds without polyhedra; with them; atoms and polyhedra,
//     their own bonds not drawn (VESTA shows so: another rule's bonds are); central atoms and polyhedra; polyhedra
//     alone; bonds alone). BONDS: its bond style (§12.1.3: unicolor cylinder, in each rule's colour; bicolor
//     cylinder; color line; gradient line; dotted; dashed), the cylinders drawn at 40 % of a rule's radius.
//   - ATOMS (in the style's section): its second number the atoms' style, 1 displacement ellipsoids (spheres where the
//     file gives U_iso alone), drawn at ATOMP's probability, its fourth number (%): found by trial in VESTA itself, the
//     user's K₂IrCl₆ (U_iso 0.05 Å² for all: K drawn as small as Cl; grown with K's U_iso at 0.2, and all of them at
//     90 %).
//   - ATOMM, BONDM: the atoms' and the bonds' finish, a specular colour (RGBA) and shininess (to 128, OpenGL's);
//     LIGHT0: the first light, its matrix (turning the light: it comes from the matrix's third column, in the view's
//     frame), place and direction, then its ambient, diffuse and specular colours (RGBA): their greys the light's share
//     from all round and its strength (VESTA's own 0.1 and 0.7), their hues the two lights' colours (the user's 204
//     files all grey: 130 VESTA's own, some brighter or dimmer, 165 and 237, 63 and 127).
//     Older files write fractions of 1 (and a finish's second line as four of them: not read).
//   - DPTHQ: depth-cueing, on (1) or off, its starting and ending depths: a fog, linear between them, the scene's middle
//     at 0 and its bounding sphere of radius 0.9 (VESTA's manual, §13.4).
//   - POLYP: an opacity (drawn from each site's SITET: VESTA's dialog sets it on all of them), whether the polyhedra's
//     edges are drawn (1), their width (px) and colour. UCOLP: the cells' line style (0 solid, 1 dotted, 2 dashed),
//     which cells (0 none, 1 one, 2 every one in the boundary), width (px) and colour; never dashed behind. LABEL: the
//     element's symbol (0) or the site's label (1), the size (px), an offset toward the eye (Å), and whether sites made
//     by improper operations are marked; the text always black. LBLAT: the atoms labelled, by VESTA's own count; LBLSP,
//     a crystal shape's faces'. VECTT's last number: bits, 1 Penetrate Atoms (through the atom), 2 the atom's radius
//     added to the length. All found by trial in VESTA itself (25 October: each number changed alone, the drawings
//     compared, and VESTA's own dialogs saved).
//   - DLATM, DLPLY: the atoms and polyhedra deleted by hand, by their place in VESTA's own count of what it draws, to a
//     −1: atoms site by site in STRUC's order, each site's images within the boundary (the user's Ba₃Yb₂Zn₅O₁₁, its
//     Yb atoms 158 to 173 of 217, the only ones kept).
//   - SCENE: the view, its first three rows the screen's right, up and out (toward the eye) in VESTA's Cartesian axes,
//     a along x and b in the xy plane (each found so by opening the user's files in VESTA itself: a cubic one, a
//     hexagonal one).
//   VESTA itself (run in a virtual display) also shows that a site's first colour is its atom's and the second its
//   polyhedron's, and that a species that is another's polyhedra's ligand is never a centre (src/viewer/viewer.js).
import { latticeFromParameters, readStructure, ReadError } from './structure.js';
import * as la from '../math/linalg.js';

export const isVesta = text => /^\s*#VESTA_FORMAT_VERSION/.test(text);

// The file's sections: each keyword (in capitals, at a line's start) with its line's rest and the lines up to the next.
// The phase's own sections are the first phase's; the style's (after STYLE), the file's.
const KEYWORD = /^([A-Z][A-Z0-9_]{2,})(?:\s+(.*))?$/;
function sections(text) {
  const lines = text.split(/\r?\n/);
  const found = new Map();
  let phases = 0, current = null;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // (a title's line is the title, whatever it looks like)
    if (current?.name === 'TITLE' && !current.taken) { current.taken = true; current.lines.push(line); continue; }
    const match = /^\S/.test(line) ? line.match(KEYWORD) : null;
    if (!match) {
      if (current && line.trim()) current.lines.push(line);
      continue;
    }
    const name = match[1];
    if (['CRYSTAL', 'MAGNETIC_CRYSTAL', 'MOLECULE'].includes(name)) {
      if (++phases === 1) found.set('KIND', { name: 'KIND', rest: name, lines: [] });
      current = null;
      continue;
    }
    if (name === 'STYLE') phases = 1;  // (the file's own, after its phases)
    current = phases > 1 ? null : { name, rest: (match[2] ?? '').trim(), lines: [] };
    if (current && !found.has(name)) found.set(name, current);
  }
  return found;
}

const words = line => line.trim().split(/\s+/);
const numbers = line => words(line).map(Number);
// (a translation as a fraction where it is one: 0.333333 is 1/3)
function fraction(x) {
  const wrapped = x - Math.floor(x + 1e-9);
  for (const q of [1, 2, 3, 4, 6, 8, 12, 24]) {
    const p = Math.round(wrapped * q);
    if (Math.abs(wrapped * q - p) < 1e-4 * q) return p === 0 ? '' : p === q ? '+1' : `+${p}/${q}`;
  }
  return `+${wrapped}`;
}
// An operation (t, R by rows) as a CIF writes it: x-y,x,z+1/2.
function xyz(t, R) {
  return [0, 1, 2].map(i => {
    let term = '';
    for (const [k, axis] of ['x', 'y', 'z'].entries()) {
      const c = R[3 * i + k];
      if (!c) continue;
      const size = Math.abs(c) === 1 ? '' : `${Math.abs(c)}*`;
      term += `${c < 0 ? '-' : term ? '+' : ''}${size}${axis}`;
    }
    return (term || '0') + fraction(t[i]);
  }).join(',');
}
// A value and its uncertainty as a CIF writes them, the value's digits all kept: 12.321000(9000); without one, the value.
function withSu(value, su) {
  if (!(su > 0)) return String(value);
  const digits = Math.max(6, -Math.floor(Math.log10(su)) + 1);
  return `${value.toFixed(digits)}(${Math.round(su * 10 ** digits)})`;
}
// (a CIF value: quoted where it must be)
const quote = text => (/^[^\s'"#_$;[\]][^\s]*$/.test(text) ? text : `'${text.replace(/'/g, '')}'`);

// The cell as VESTA takes it: "constrained on the basis of a crystal system" (its manual, §6.2.3), the parameters that
// depend on others following them, so that where a file's cell does not fit its own operations (the user's FeCrAs,
// b = 6.0675 Å against a = 6.60675 Å in P-62m), its group's axes are made (b = a there), and the change told. A cell
// the operations still do not fit (a transformed setting's) is left as it is, and that told.
const fits = (cell, operations) => {
  const L = latticeFromParameters(...cell);
  const G = [0, 1, 2].map(i => [0, 1, 2].map(j => L[i][0] * L[j][0] + L[i][1] * L[j][1] + L[i][2] * L[j][2]));
  return operations.every(({ R }) => [0, 1, 2].every(i => [0, 1, 2].every(j => {
    let sum = 0;
    for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) sum += R[3 * k + i] * G[k][l] * R[3 * l + j];
    return Math.abs(sum - G[i][j]) <= 1e-5 * Math.sqrt(G[i][i] * G[j][j]);
  })));
};
function constrained(cell, operations, number, symbol, notes) {
  if (fits(cell, operations)) return cell;
  const [a, b, c, alpha, , gamma] = cell;
  const rhombohedral = [146, 148, 155, 160, 161, 166, 167].includes(number) && Math.abs(gamma - 120) > 1;
  const made = number >= 195 ? [a, a, a, 90, 90, 90]
    : rhombohedral ? [a, a, a, alpha, alpha, alpha]
      : number >= 143 ? [a, a, c, 90, 90, 120]
        : number >= 75 ? [a, a, c, 90, 90, 90]
          : number >= 16 ? [a, b, c, 90, 90, 90] : cell;
  if (!fits(made, operations)) {
    notes.push('the cell does not fit its operations');
    return cell;
  }
  const names = ['a', 'b', 'c', 'α', 'β', 'γ'];
  const changed = names.flatMap((name, i) => (Math.abs(made[i] - cell[i]) > 1e-9 ? [`${name} ${cell[i]} → ${made[i]}${i < 3 ? ' Å' : '°'}`] : []));
  notes.push(`the cell made to fit ${symbol || `group ${number}`}, as VESTA does: ${changed.join(', ')}`);
  return made;
}

// The file read: its phase's crystal as a CIF (text), and its look; throws a ReadError where it holds no crystal.
export function parseVesta(text) {
  if (!isVesta(text)) throw new ReadError('not a VESTA file');
  const found = sections(text);
  const kind = found.get('KIND')?.rest ?? 'CRYSTAL';  // (version 2: no keyword, a crystal)
  if (kind === 'MOLECULE') throw new ReadError('a molecule, not a crystal');
  const notes = [];
  const lines = name => found.get(name)?.lines ?? [];

  const cell = lines('CELLP').map(numbers);
  if (cell[0]?.length < 6 || cell[0].slice(0, 6).some(x => !Number.isFinite(x))) throw new ReadError('no cell (CELLP)');
  const sigma = cell[1]?.length >= 6 ? cell[1] : [0, 0, 0, 0, 0, 0];

  const operations = [];
  let timed = false;
  for (const line of lines('SYMOP')) {
    const v = numbers(line);
    if (v.length < 12 || v.slice(0, 3).every(x => x === -1)) break;
    // (a rotation's entries whole: a transformed cell's are written as -3.09448e-7)
    const R = v.slice(3, 12).map(x => (Math.abs(x - Math.round(x)) < 1e-3 ? Math.round(x) : x));
    operations.push({ t: v.slice(0, 3), R, theta: v.length > 12 ? v[12] : 1 });
    if (v.length > 12 && v[12] === -1) timed = true;
  }
  if (!operations.length) operations.push({ t: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], theta: 1 });

  const group = words(lines('GROUP')[0] ?? '');
  const [a, b, c, alpha, beta, gamma] = constrained(cell[0].slice(0, 6), operations, Number(group[0]), group.slice(2).join(' '), notes);

  // The sites: their two lines each, to the line of zeros.
  // (a label may have spaces, "Long bond", as may a site symmetry, "2.m m": the label runs to the four numbers that are
  // the occupancy and x, y, z, followed by a Wyckoff position, 24f, or by nothing)
  const struc = lines('STRUC'), sites = [];
  const numeric = word => /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(word);
  for (let i = 0; i < struc.length; i++) {
    const w = words(struc[i]);
    if (w.length < 7 || w[0] === '0') break;
    let at = 3;
    while (at + 3 < w.length && !(w.slice(at, at + 4).every(numeric) && (at + 4 === w.length || /^\d+[A-Za-z]$/.test(w[at + 4])))) at++;
    if (at + 3 >= w.length) at = 3;
    const next = struc[i + 1] && words(struc[i + 1]).length <= 5 ? numbers(struc[++i]) : [0, 0, 0, 0];
    // (an uncertainty of half the cell or more is none: some files give 1)
    sites.push({ number: Number(w[0]), element: w[1], label: w.slice(2, at).join(' '), occupancy: Number(w[at]), position: w.slice(at + 1, at + 4).map(Number),
      sigma: next.slice(0, 3).map(x => (x < 0.5 ? x : 0)), charge: next[3] ?? 0 });
  }
  if (!sites.length) throw new ReadError('no sites (STRUC)');
  // (a label the file gives two sites made each its own, so that each row is its own: the labels are not shown)
  const seen = new Map();
  for (const site of sites) seen.set(site.label, (seen.get(site.label) ?? 0) + 1);
  for (const site of sites) site.key = seen.get(site.label) > 1 ? `${site.label}_${site.number}` : site.label;
  const byNumber = new Map(sites.map(site => [site.number, site]));

  // Displacements: isotropic B or U; anisotropic U or β.
  const isotropic = found.get('THERI')?.rest === '1' ? 'U' : 'B';
  for (const line of lines('THERI')) {  // (number, label, value: the label's spaces, if any, before the last)
    const w = words(line);
    if (w.length < 3 || w[0] === '0') break;
    const site = byNumber.get(Number(w[0]));
    if (site) site.iso = Number(w.at(-1));
  }
  const anisotropic = found.get('THERT')?.rest === '1' ? 'beta' : 'U';
  for (const line of lines('THERM')) {
    const w = words(line);
    if (w.length < 8 || w[0] === '0') break;
    const site = byNumber.get(Number(w[0])), values = w.slice(-6).map(Number);
    if (site && values.some(x => x !== 0)) site.aniso = values;  // (zeros: none given)
  }

  const out = ['data_vesta', `_cell_length_a ${withSu(a, sigma[0])}`, `_cell_length_b ${withSu(b, sigma[1])}`, `_cell_length_c ${withSu(c, sigma[2])}`,
    `_cell_angle_alpha ${withSu(alpha, sigma[3])}`, `_cell_angle_beta ${withSu(beta, sigma[4])}`, `_cell_angle_gamma ${withSu(gamma, sigma[5])}`];
  if (kind !== 'MAGNETIC_CRYSTAL' && Number(group[0]) >= 1 && Number(group[0]) <= 230) {
    out.push(`_space_group_IT_number ${Number(group[0])}`, `_space_group_name_H-M_alt ${quote(group.slice(2).join(' '))}`);
  }
  out.push('loop_', '_space_group_symop_operation_xyz', ...operations.map(op => quote(xyz(op.t, op.R))));
  const oxidation = site => (Number.isInteger(site.charge) && site.charge ? `${site.element}${Math.abs(site.charge)}${site.charge > 0 ? '+' : '-'}` : site.element);
  out.push('loop_', '_atom_site_label', '_atom_site_type_symbol', '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z', '_atom_site_occupancy',
    `_atom_site_${isotropic}_iso_or_equiv`);
  for (const site of sites) {
    out.push([quote(site.key), quote(oxidation(site)), ...site.position.map((x, k) => withSu(x, site.sigma[k])), site.occupancy,
      site.iso > 0 ? site.iso : '?'].join(' '));
  }
  const aniso = sites.filter(site => site.aniso);
  if (aniso.length) {
    const kind_ = anisotropic === 'beta' ? 'beta' : 'U';
    out.push('loop_', '_atom_site_aniso_label', ...['11', '22', '33', '12', '13', '23'].map(ij => `_atom_site_aniso_${kind_}_${ij}`));
    for (const site of aniso) out.push([quote(site.key), ...site.aniso].join(' '));
  }
  // The vectors: each its components and what it is on.
  const vectors = [];
  const vectr = lines('VECTR');
  for (let i = 0; i < vectr.length; i++) {
    const w = words(vectr[i]);
    if (w.length < 4 || w.every(x => Number(x) === 0)) break;
    const vector = { number: Number(w[0]), components: w.slice(1, 4).map(Number), on: [] };
    for (i++; i < vectr.length; i++) {
      const v = numbers(vectr[i]);
      if (v.every(x => x === 0)) break;
      if (v.length >= 5) vector.on.push({ site: v[0], copy: v[1], shift: v.slice(2, 5) });
    }
    if (vector.on.length && vector.components.some(x => x !== 0)) vectors.push(vector);
  }
  const look = lookOf(found, sites, vectors);
  look.view = viewOf(found, [a, b, c, alpha, beta, gamma]);
  const parent = words(lines('PSPGR')[0] ?? '');
  const head = out.slice(0, 7), plainCif = `${out.join('\n')}\n`;
  // The crystal as an MCIF: its rows (label, element, x, y, z, occupancy, B or U; a moment for some), its magnetic
  // operations (each θ), its magnetic group's BNS number and symbol where known.
  const mcif = ({ rows, operations: magnetic, bns = null }) => {
    const text = [...head];
    if (bns?.number) text.push(`_space_group_magn.number_BNS ${bns.number}`, `_space_group_magn.name_BNS ${quote(bns.name)}`);
    if (kind === 'MAGNETIC_CRYSTAL' && Number(parent[0]) >= 1 && Number(parent[0]) <= 230) {
      text.push(`_parent_space_group.IT_number ${Number(parent[0])}`, `_parent_space_group.name_H-M_alt ${quote(parent.slice(2).join(' ').replace(/_/g, ''))}`);
    } else if (Number(group[0]) >= 1 && Number(group[0]) <= 230) {
      text.push(`_space_group_IT_number ${Number(group[0])}`, `_space_group_name_H-M_alt ${quote(group.slice(2).join(' '))}`);
    }
    text.push('loop_', '_space_group_symop_magn_operation.id', '_space_group_symop_magn_operation.xyz',
      ...magnetic.map((op, n) => `${n + 1} ${quote(`${xyz(op.t, op.R.flat())},${op.theta < 0 ? '-1' : '+1'}`)}`),  // (R by rows, or flat)
      'loop_', '_space_group_symop_magn_centering.id', '_space_group_symop_magn_centering.xyz', '1 x,y,z,+1');
    text.push('loop_', '_atom_site_label', '_atom_site_type_symbol', '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z', '_atom_site_occupancy',
      `_atom_site_${isotropic}_iso_or_equiv`);
    for (const row of rows) text.push([quote(row.label), quote(row.symbol), ...row.position, row.occupancy, row.iso > 0 ? row.iso : '?'].join(' '));
    const turned = rows.filter(row => row.aniso);
    if (turned.length) {
      text.push('loop_', '_atom_site_aniso_label', ...['11', '22', '33', '12', '13', '23'].map(ij => `_atom_site_aniso_${anisotropic === 'beta' ? 'beta' : 'U'}_${ij}`));
      for (const row of turned) text.push([quote(row.label), ...row.aniso].join(' '));
    }
    const moved = rows.filter(row => row.moment);
    if (moved.length) {
      text.push('loop_', '_atom_site_moment.label', '_atom_site_moment.crystalaxis_x', '_atom_site_moment.crystalaxis_y', '_atom_site_moment.crystalaxis_z');
      for (const row of moved) text.push([quote(row.label), ...row.moment.map(x => Number(x.toFixed(6)))].join(' '));
    }
    return `${text.join('\n')}\n`;
  };
  return { cif: plainCif, mcif, kind, sites, operations, cell: [a, b, c, alpha, beta, gamma], group, notes, look, vectors,
    rowOf: site => ({ label: site.key, symbol: oxidation(site), position: site.position.map(String), occupancy: site.occupancy, iso: site.iso, aniso: site.aniso }) };
}

// What VESTA drew the crystal with: each site's radius and colour (and its polyhedron's), the bond rules, the
// boundary, the polyhedra's opacity, the background (each null where the file has none).
function lookOf(found, sites, vectors = []) {
  const lines = name => found.get(name)?.lines ?? [];
  const byNumber = new Map(sites.map(site => [site.number, site]));
  const colour = (r, g, b) => `#${[r, g, b].map(x => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;
  const look = { sites: [], bonds: [], bounds: null, cutoffs: 0, background: null, style: null };
  for (const line of lines('SITET')) {
    const v = words(line);
    if (v.length < 10 || v[0] === '0') break;
    const site = byNumber.get(Number(v[0]));
    const n = v.slice(-9).map(Number);  // (radius, colour, the polyhedron's colour and opacity, a switch)
    if (site) look.sites.push({ element: site.element, label: site.key, radius: n[0], colour: colour(n[1], n[2], n[3]), polyhedron: colour(n[4], n[5], n[6]), opacity: n[7] / 255 });
  }
  for (const line of lines('SBOND')) {
    const v = words(line);
    if (v.length < 10 || v[0] === '0') break;
    const n = v.slice(3).map(Number);
    // (version 2's rules: A1, A2, longest, three switches, shortest, one more: their order not known, left out)
    if (v.length < 13) continue;
    look.bonds.push({ a: v[1], b: v[2], min: n[0], max: n[1], search: n[2], boundary: n[3], polyhedra: n[4] === 1, byLabel: n[5] === 1,
      radius: n[7], colour: colour(n[9], n[10], n[11]) });
  }
  const bound = lines('BOUND');
  const ranges = bound[0] ? numbers(bound[0]) : [];
  if (ranges.length === 6 && ranges.every(Number.isFinite)) look.bounds = [[ranges[0], ranges[1]], [ranges[2], ranges[3]], [ranges[4], ranges[5]]];
  look.cutoffs = bound.slice(1).filter(line => words(line)[0] !== '0' && words(line).length >= 5).length;
  const background = numbers(lines('BKGRC')[0] ?? '');
  if (background.length >= 3) look.background = background.every(x => x <= 1) && background.some(x => x % 1) ? colour(...background.map(x => 255 * x)) : colour(...background);
  // (deleted by hand: atoms by their numbers, polyhedra by how many)
  const listed = name => { const all = lines(name).join(' ').split(/\s+/).filter(Boolean).map(Number); const end = all.indexOf(-1); return (end < 0 ? all : all.slice(0, end)).filter(Number.isInteger); };  // (none: [], not [0])
  look.deletedAtoms = listed('DLATM');
  look.deletedPolyhedra = listed('DLPLY').length;
  // (the arrows: the most usual radius and colour among the vectors', and the length to the moment)
  const vectt = lines('VECTT').map(words).filter(w => w.length >= 5 && w[0] !== '0');
  const usual = list => { const count = new Map(); for (const x of list) count.set(x, (count.get(x) ?? 0) + 1); return [...count].sort((p, q) => q[1] - p[1])[0]?.[0]; };
  const scale = Number(found.get('VECTS')?.rest ?? found.get('VECTS')?.lines[0]);
  // (its flags' first bit, Penetrate Atoms: through its atom, else from it)
  const through = w => w.length < 6 || (Number(w[5]) & 1) === 1;
  look.arrows = vectt.length ? { radius: Number(usual(vectt.map(w => w[1]))), colour: usual(vectt.map(w => colour(Number(w[2]), Number(w[3]), Number(w[4])))),
    scale: Number.isFinite(scale) && scale > 0 ? scale : 1, through: usual(vectt.map(through)) } : null;
  // (each vector's own arrow, VECTT's line of its number, and the sites it is on)
  const types = new Map(vectt.map(w => [Number(w[0]), w]));
  look.vectors = vectors.flatMap(vector => {
    const w = types.get(vector.number);
    return w ? [{ sites: [...new Set(vector.on.map(on => on.site))], radius: Number(w[1]), colour: colour(Number(w[2]), Number(w[3]), Number(w[4])) }] : [];
  });
  // (the polyhedra's edges, POLYP: shown, their width (px) and colour; its first number, an opacity, VESTA's dialog sets
  // on every site's SITET, drawn from there; an older file's fractions not read)
  const polyp = words(lines('POLYP')[0] ?? '');
  look.edges = polyp.length >= 6 && polyp.slice(3, 6).every(x => /^\d+$/.test(x))
    ? { on: polyp[1] === '1', width: Math.max(1, Number(polyp[2])), colour: colour(...polyp.slice(3, 6).map(Number)) } : null;
  // (the cells' lines, UCOLP: their style (solid, dotted, dashed), which cells (none, one, every one in the boundary),
  // width (px) and colour; an older file's without the style)
  const ucolp = numbers(lines('UCOLP')[0] ?? ''), cellLine = ucolp.length >= 6 ? ucolp : ucolp.length === 5 ? [0, ...ucolp] : null;
  look.cell = cellLine && cellLine.every(Number.isFinite)
    ? { style: cellLine[0], show: cellLine[1], width: Math.max(1, cellLine[2]), colour: colour(...cellLine.slice(3, 6)) } : null;
  // (the labels, LABEL: the element's (0) or the site's (1), their size (px); LBLAT, the atoms labelled, by VESTA's own
  // count: any, labels on)
  const label = numbers(found.get('LABEL')?.rest ?? '');
  look.label = label.length >= 2 ? { site: label[0] === 1, size: label[1] } : null;
  look.labelled = listed('LBLAT').length > 0;
  const polys = Number(found.get('POLYS')?.rest), bondStyle = Number(found.get('BONDS')?.rest);
  look.polyhedraStyle = Number.isInteger(polys) ? polys : 1;
  look.bondStyle = Number.isInteger(bondStyle) ? bondStyle : 1;
  const model = numbers(found.get('MODEL')?.rest ?? '');
  if (Number.isInteger(model[0])) look.style = model[0];
  const atoms = numbers(found.get('ATOMS')?.rest ?? ''), atomp = numbers(lines('ATOMP')[0] ?? '');
  look.ellipsoids = atoms[1] === 1;
  look.probability = atomp[3] > 0 && atomp[3] < 100 ? atomp[3] / 100 : null;
  // (a colour's grey, as a fraction: 0 to 255, or a fraction already where written with decimals)
  const grey = line => { const v = numbers(line ?? '').slice(0, 3); return v.length === 3 && v.every(Number.isFinite) ? v.reduce((x, y) => x + y) / 3 / (line.includes('.') ? 1 : 255) : null; };
  const finish = name => {
    const [specular, shininess] = lines(name), sharp = numbers(shininess ?? '');
    return grey(specular) !== null && sharp.length === 1 && sharp[0] >= 0 && sharp[0] <= 128 ? { specular: grey(specular), shininess: sharp[0] / 128 } : null;
  };
  look.finish = finish('ATOMM');
  look.bondFinish = finish('BONDM');
  const light = lines('LIGHT0'), [ambient, diffuse] = [grey(light[6]), grey(light[7])];
  // (and where it comes from, in the view's frame: its matrix's third column, head-on at first; found in VESTA itself, 26
  // October: turned about y, MnF₂'s highlights went right, about x, up)
  const turn = light.slice(0, 3).map(line => numbers(line));
  const toward = turn.length === 3 && turn.every(row => row.length >= 3 && row.slice(0, 3).every(Number.isFinite)) ? turn.map(row => row[2]) : null;
  // (and its ambient and diffuse colours, each its hue at full strength: grey ones white; their strength is in
  // ambient and diffuse)
  const hue = line => {
    const v = numbers(line ?? '').slice(0, 3), top = Math.max(...v);
    return v.length === 3 && v.every(Number.isFinite) && top > 0 ? colour(...v.map(x => 255 * x / top)) : '#ffffff';
  };
  look.light = ambient !== null && diffuse !== null && ambient + diffuse > 0
    ? { ambient, diffuse, ambientColour: hue(light[6]), diffuseColour: hue(light[7]), ...(toward && Math.hypot(...toward) > 0.1 ? { toward } : {}) } : null;
  const depth = numbers(found.get('DPTHQ')?.rest ?? '');
  look.depth = depth.length >= 3 && depth.every(Number.isFinite) ? { on: depth[0] === 1, start: depth[1], end: depth[2] } : null;
  return look;
}

// The look by vista's species (a species' name: its sites' element, or a shared site's elements): each one's colour
// and radius (its first site's), and each bond rule's two lists of species (A1's and A2's: by element, or by label
// with "search by label"; any atom, for A2 in "atoms bonded to A1", and for both in "molecules").
function speciesLook(structure, look, sites, operations) {
  const speciesOf = new Map();  // the file's label -> the species its row became
  for (const row of structure.rows) {
    const name = structure.sites.find(site => site.label === row.label)?.species;
    for (const label of row.labels ?? [row.label]) if (name) speciesOf.set(label, name);
  }
  const all = [...new Set(structure.sites.map(site => site.species))];
  const elements = name => [...name.matchAll(/[A-Z][a-z]?/g)].map(([element]) => element);
  const species = {};
  for (const site of look.sites) {
    const name = speciesOf.get(site.label);
    if (name && !species[name]) species[name] = { colour: site.colour, radius: site.radius, opacity: site.opacity, polyhedron: site.polyhedron };
  }
  const byLabel = new Map(sites.map(site => [site.label, site.key]));
  const match = (rule, which) => (rule.byLabel
    ? [speciesOf.get(byLabel.get(which) ?? which)].filter(Boolean)
    : all.filter(name => elements(name).includes(which)));
  const rules = look.bonds.map(rule => ({ ...rule, a: rule.search === 2 ? all : match(rule, rule.a), b: rule.search === 0 ? match(rule, rule.b) : all }));
  // The species whose every atom VESTA was told to leave out (DLATM): each site's images within the boundary counted
  // as VESTA counts them, site by site, its own images found from the file's operations; a site wholly deleted, and a
  // species of such sites alone, hidden (a site partly deleted is drawn: the order within it is VESTA's own).
  const hidden = [];
  if (look.deletedAtoms.length) {
    const deleted = new Set(look.deletedAtoms), bounds = look.bounds ?? [[0, 1], [0, 1], [0, 1]];
    const gone = new Map();  // species -> [every site gone]
    let start = 0;
    for (const site of sites) {
      const images = new Map();
      for (const { R, t } of operations) {
        const p = [0, 1, 2].map(i => R[3 * i] * site.position[0] + R[3 * i + 1] * site.position[1] + R[3 * i + 2] * site.position[2] + t[i]).map(x => x - Math.floor(x + 1e-6) + 0);
        images.set(p.map(x => Math.round(x * 1e4) % 1e4).join(), p);
      }
      let count = 0;
      for (const p of images.values()) {
        count += p.map((x, k) => {
          let n = 0;
          for (let i = Math.floor(bounds[k][0]) - 1; i <= Math.ceil(bounds[k][1]) + 1; i++) if (x + i >= bounds[k][0] - 1e-5 && x + i <= bounds[k][1] + 1e-5) n++;
          return n;
        }).reduce((x, y) => x * y, 1);
      }
      const name = speciesOf.get(site.key);
      let all = count > 0;
      for (let n = start; n < start + count && all; n++) if (!deleted.has(n)) all = false;
      start += count;
      if (name) gone.set(name, [...(gone.get(name) ?? []), all]);
    }
    for (const [name, each] of gone) if (each.every(Boolean)) hidden.push(name);
  }
  // Each species' arrows (the vectors on its sites): their most usual radius and colour.
  const siteKey = new Map(sites.map(site => [site.number, site.key])), arrowsOf = new Map();
  for (const vector of look.vectors ?? []) {
    for (const number of vector.sites) {
      const name = speciesOf.get(siteKey.get(number));
      if (name) arrowsOf.set(name, [...(arrowsOf.get(name) ?? []), vector]);
    }
  }
  const usual = list => { const count = new Map(); for (const x of list) count.set(x, (count.get(x) ?? 0) + 1); return [...count].sort((p, q) => q[1] - p[1])[0]?.[0]; };
  const arrows = Object.fromEntries([...arrowsOf].map(([name, list]) => [name, { radius: Number(usual(list.map(v => v.radius))), colour: usual(list.map(v => v.colour)) }]));
  return { ...look, species, rules, hidden, arrows: look.arrows && { ...look.arrows, species: arrows } };
}

// The view saved with the file (SCENE): its up and out directions in the cell's own coordinates (fractions of a, b, c,
// so that any frame can draw them), or null.
function viewOf(found, [a, b, c, alpha, beta, gamma]) {
  const rows = (found.get('SCENE')?.lines ?? []).slice(0, 3).map(numbers);
  if (rows.length < 3 || rows.some(row => row.length < 3 || row.slice(0, 3).some(x => !Number.isFinite(x)))) return null;
  const rad = Math.PI / 180, [ca, cb, cg, sg] = [Math.cos(alpha * rad), Math.cos(beta * rad), Math.cos(gamma * rad), Math.sin(gamma * rad)];
  const cy = (ca - cb * cg) / sg;
  const A = [[a, b * cg, c * cb], [0, b * sg, c * cy], [0, 0, c * Math.sqrt(Math.max(0, 1 - cb * cb - cy * cy))]];  // (columns a, b, c)
  const solve = v => {  // A f = v, A upper triangular
    const f2 = v[2] / A[2][2], f1 = (v[1] - A[1][2] * f2) / A[1][1];
    return [(v[0] - A[0][1] * f1 - A[0][2] * f2) / A[0][0], f1, f2];
  };
  const [, up, out] = rows.map(row => solve(row.slice(0, 3)));
  return [...up, ...out].every(Number.isFinite) ? { up, out } : null;
}

// The structure in a .vesta file, as readStructure gives one, with its look and its kind ('vesta'); its moments, where
// it has vectors:
//   - a magnetic crystal's on its sites: as its MCIF, its operations' time reversals and its BNS group its own;
//   - else (vectors on single atoms, or a crystal's): each atom's moment (a site's vector turned by the operation that
//     made the atom, det(R) R m; a single atom's as it is), its group the crystal's operations that keep them, found
//     and named (src/symmetry/magnetic.js: with options.moyo), and the crystal written as that group's MCIF, an atom
//     of each orbit. Should its group not be named, the moments are drawn, and no magnetic group is offered.
export async function readVesta(text, options = {}) {
  const parsed = parseVesta(text);
  const { kind, look, notes, sites, vectors } = parsed;
  const read = cif => readStructure(cif, { ...options, operationsFromSymbol: undefined });
  const done = (structure, extra = []) => {
    structure.block = null;
    structure.source = { format: 'vesta', kind, look: speciesLook(structure, look, sites, parsed.operations) };
    structure.warnings.push(...notes, ...extra);
    return structure;
  };
  if (!vectors.length) return done(read(parsed.cif));
  const byNumber = new Map(sites.map(site => [site.number, site]));
  const onSites = new Map(), pinned = [];
  for (const vector of vectors) {
    for (const on of vector.on) {
      if (on.copy === 0) { if (!onSites.has(on.site)) onSites.set(on.site, vector.components); }
      else pinned.push({ ...on, components: vector.components });
    }
  }
  if (kind === 'MAGNETIC_CRYSTAL' && !pinned.length) {
    const group = parsed.group;
    const bns = { number: group.slice(0, 2).join('.'), name: group.slice(2).join('') };
    const rows = sites.map(site => ({ ...parsed.rowOf(site), moment: onSites.get(site.number) ?? null }));
    const magnetic = parsed.operations.map(op => ({ R: op.R, t: op.t, theta: op.theta }));
    return done(read(parsed.mcif({ rows, operations: magnetic, bns })));
  }
  // Each atom's moment, Cartesian.
  const plain = read(parsed.cif);
  const { lattice } = plain;
  const A = la.transpose(lattice), Ainv = la.inverse(A);
  const units = lattice.map(v => la.scale(v, 1 / la.norm(v)));
  const cartesian = c => la.add(la.add(la.scale(units[0], c[0]), la.scale(units[1], c[1])), la.scale(units[2], c[2]));
  const toAxes = la.inverse(la.transpose(units));  // (Cartesian to components along the unit vectors)
  const atoms = plain.sites.map(site => ({ ...site, moment: [0, 0, 0] }));
  const keyOf = new Map(sites.map(site => [site.key, site]));
  for (const atom of atoms) {
    const own = keyOf.get(atom.label), c = own && onSites.get(own.number);
    if (!c) continue;
    const R = atom.R ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    atom.moment = la.scale(la.apply(la.mul(la.mul(A, R), Ainv), cartesian(c)), Math.sign(la.det(R)));
  }
  const close = (p, q) => la.norm(la.apply(A, la.sub(p, q).map(d => d - Math.round(d)))) < 0.02;
  let lost = 0;
  for (const { site: number, copy, shift, components } of pinned) {
    const site = byNumber.get(number), op = parsed.operations[copy - 1];
    if (!site || !op) { lost++; continue; }
    const R = [op.R.slice(0, 3), op.R.slice(3, 6), op.R.slice(6, 9)];
    const x = la.add(la.add(la.apply(R, site.position), op.t), shift);
    const atom = atoms.find(each => each.label === site.key && close(each.position, x)) ?? atoms.find(each => each.species && close(each.position, x));
    if (atom) atom.moment = cartesian(components); else lost++;
  }
  const extra = lost ? [`${lost} of its vectors on no atom; left out`] : [];
  // Its group: the crystal's operations that keep the moments, and its name.
  let magnetic = null, id = null;
  if (options.moyo) {
    const { crystalSymmetry } = await import('../symmetry/crystal.js');
    const { crystalOperationsInFile, keepingOperations, identifyMagnetic } = await import('../symmetry/magnetic.js');
    const symmetry = crystalSymmetry(options.moyo, plain);
    if (symmetry) {
      magnetic = keepingOperations({ lattice, sites: atoms }, crystalOperationsInFile(symmetry));
      id = magnetic.length ? identifyMagnetic(options.moyo, { lattice, sites: atoms }, magnetic) : null;
    }
  }
  if (!magnetic?.length) magnetic = [{ R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0], theta: 1 }];
  // An atom of each orbit, as the MCIF's rows (each row's first its own label; its anisotropic U only where unturned).
  const taken = new Array(atoms.length).fill(false), rows = [], count = new Map();
  atoms.forEach((atom, i) => {
    if (taken[i]) return;
    for (const { R, t } of magnetic) {
      const p = la.add(la.apply(R, atom.position), t);
      atoms.forEach((other, j) => { if (!taken[j] && other.species === atom.species && close(other.position, p)) taken[j] = true; });
    }
    taken[i] = true;
    const own = keyOf.get(atom.label);
    const n = (count.get(atom.label) ?? 0) + 1;
    count.set(atom.label, n);
    const unturned = own && atom.position.every((x, k) => Math.abs(x - own.position[k]) < 1e-6);
    rows.push({ ...(own ? parsed.rowOf(own) : {}), label: n === 1 ? atom.label : `${atom.label}_${n}`, symbol: own ? parsed.rowOf(own).symbol : atom.species,
      position: atom.position.map(x => String(Number(x.toFixed(6)))), occupancy: atom.occupancy, aniso: unturned ? own?.aniso : undefined,
      moment: la.norm(atom.moment) > 1e-6 ? la.apply(toAxes, atom.moment) : null });
  });
  const structure = read(parsed.mcif({ rows, operations: magnetic, bns: id?.name ? { number: id.bns, name: id.name } : null }));
  if (!id?.name) structure.magneticLists = null;  // (no name for it: no magnetic group offered)
  return done(structure, extra);
}
