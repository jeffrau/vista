// A crystal structure read from a CIF or magnetic CIF: its cell, its symmetry operations, and every site of the cell
// with its species, occupancy and magnetic moment.
//
// The cell and the moments follow pymatgen's conventions, as find-gamma does (so the two can be compared):
//   - the cell's edges a, b, c in Cartesian coordinates (Å) with c along z and a in the xz plane;
//   - a moment's components in the file are along the unit vectors of a, b, c; here moments are Cartesian (μB);
//   - an operation (R, t, θ) sends a moment m to θ det(R) R m (R in Cartesian coordinates).
// Each row of the atom-site loop is expanded by the operations (and centrings) into its orbit in the cell, in the
// file's order, each row's images in the order of the operations.
//
// Find-gamma's fixes for malformed files are part of the reading (spinrep/io/mcif.py):
//   - a minus written as a typographic sign is a minus (cif.number);
//   - rows of different elements at one place (by the file's symmetry) are one shared site, e.g. Cr0.5Mn0.5, with the
//     occupancy-weighted sum of their moments;
//   - a row that repeats an earlier one (same element, same place, a whole site each) is left out;
//   - a row's images that nearly coincide (coordinates written with too few digits) are one site;
//   - an occupancy a little over 1 is 1.
import { MISSING, number, parseCif, uncertainty } from './cif.js';
import { parseSpecies } from './elements.js';
import { readMetadata } from './metadata.js';
import { apply as applyOp, parseOperation, wrap } from './symop.js';
import * as la from '../math/linalg.js';

export const REPEAT_DISTANCE = 0.01;  // Å: closer copies of an atom are one atom (find-gamma's tolerance)
export const SAME_FRACTION = 1e-4;  // as pymatgen: images this close in fractional coordinates are one
export const SAME_MOMENT = 0.05;  // μB
export const OCCUPANCY_TOLERANCE = 1.25;  // a total occupancy up to this is a full site

export class ReadError extends Error {}

const TAGS = {
  operations: ['_space_group_symop_operation_xyz', '_symmetry_equiv_pos_as_xyz', '_space_group_symop_operation_xyz_',
    '_symmetry_equiv_pos_as_xyz_'],
  magneticOperations: ['_space_group_symop_magn_operation.xyz'],
  magneticCentrings: ['_space_group_symop_magn_centering.xyz'],
  momentLabel: ['_atom_site_moment.label', '_atom_site_moment_label'],
  moment: ['x', 'y', 'z'].map(a => [`_atom_site_moment.crystalaxis_${a}`, `_atom_site_moment_crystalaxis_${a}`]),
};

// pymatgen's cell from its parameters: c along z, a in the xz plane.
export function latticeFromParameters(a, b, c, alpha, beta, gamma) {
  const rad = Math.PI / 180;
  const [ca, cb, cg] = [alpha, beta, gamma].map(x => Math.cos(x * rad));
  const [sa, sb] = [alpha, beta].map(x => Math.sin(x * rad));
  const cosStar = Math.min(1, Math.max(-1, (ca * cb - cg) / (sa * sb)));
  const gammaStar = Math.acos(cosStar);
  return [
    [a * sb, 0, a * cb],
    [-b * sa * Math.cos(gammaStar), b * sa * Math.sin(gammaStar), b * ca],
    [0, 0, c],
  ];
}

const CRYSTAL_SYSTEMS = {  // the parameters a file may leave out, by crystal system
  cubic: p => ({ b: p.a, c: p.a, alpha: 90, beta: 90, gamma: 90 }),
  tetragonal: p => ({ b: p.a, alpha: 90, beta: 90, gamma: 90 }),
  orthorhombic: () => ({ alpha: 90, beta: 90, gamma: 90 }),
  hexagonal: p => ({ b: p.a, alpha: 90, beta: 90, gamma: 120 }),
  trigonal: p => ({ b: p.a, alpha: 90, beta: 90, gamma: 120 }),
  rhombohedral: p => ({ b: p.a, c: p.a, beta: p.alpha, gamma: p.alpha }),
  monoclinic: () => ({ alpha: 90, gamma: 90 }),
};

function readCell(block, warnings) {
  const p = {}, sigma = {};  // (sigma: each parameter's standard uncertainty as written, 0 where none is: A12)
  for (const key of ['a', 'b', 'c']) [p[key], sigma[key]] = [number, uncertainty].map(read => read(block.value(`_cell_length_${key}`)));
  for (const key of ['alpha', 'beta', 'gamma']) [p[key], sigma[key]] = [number, uncertainty].map(read => read(block.value(`_cell_angle_${key}`)));
  const missing = Object.keys(p).filter(key => p[key] === undefined);
  if (missing.length) {
    const system = (block.value('_space_group_crystal_system', '_symmetry_cell_setting') ?? '').toLowerCase();
    const fill = CRYSTAL_SYSTEMS[system]?.(p) ?? {};
    for (const key of missing) if (fill[key] !== undefined) p[key] = fill[key];
    const still = Object.keys(p).filter(key => p[key] === undefined);
    if (still.length) throw new ReadError(`the cell is incomplete: no ${still.join(', ')}`);
    warnings.push(`${missing.join(', ')} taken from the crystal system (${system})`);
  }
  const lattice = latticeFromParameters(p.a, p.b, p.c, p.alpha, p.beta, p.gamma);
  // A cell thinner than this along any axis is a mistake in the file (as pymatgen checks).
  const volume = Math.abs(la.det(lattice));
  const thinnest = Math.min(...[0, 1, 2].map(i => volume / la.norm(la.cross(lattice[(i + 1) % 3], lattice[(i + 2) % 3]))));
  if (!(thinnest >= 0.01)) throw new ReadError(`the cell is too thin (${thinnest.toPrecision(3)} Å)`);
  for (const key of Object.keys(p)) sigma[key] ??= 0;  // (taken from the crystal system: exact)
  return { lattice, parameters: { ...p, sigma } };
}

function readOperations(block, magnetic, warnings, options) {
  const parse = (texts, what) => texts.map(text => {
    try {
      return parseOperation(text);
    } catch (error) {
      throw new ReadError(`${what}: ${error.message}`);
    }
  });
  if (magnetic) {
    const texts = block.column(...TAGS.magneticOperations);
    if (texts) {
      const operations = parse(texts, 'a magnetic operation');
      const centrings = parse(block.column(...TAGS.magneticCentrings) ?? ['x,y,z,+1'], 'a magnetic centring');
      options.lists = { operations, centrings };  // (the file's own lists, for the Symmetry page)
      return operations.flatMap(op => centrings.map(c => ({
        R: op.R, t: op.t.map((x, i) => wrap(x + c.t[i])), theta: op.theta * c.theta,
      })));
    }
    warnings.push('a magnetic CIF without its operations: only the sites as listed are shown');
    return [parseOperation('x,y,z,+1')];
  }
  const texts = block.column(...TAGS.operations);
  if (texts) {
    // An operation's time reversal is a magnetic CIF's; any written here is ignored.
    return parse(texts, 'an operation').map(op => ({ ...op, theta: 1 }));
  }
  const fromSymbol = options.operationsFromSymbol?.(block);
  if (fromSymbol) {
    warnings.push(`no operations listed: those of ${fromSymbol.name}`);
    return fromSymbol.operations;
  }
  warnings.push('no operations listed: the sites as listed (P1)');
  return [parseOperation('x,y,z')];
}

// The moments by label, as components along the unit vectors of a, b, c.
function readMoments(block, warnings) {
  const table = block.table(TAGS.momentLabel[0]) ?? block.table(TAGS.momentLabel[1]);
  if (!table) return new Map();
  const moments = new Map();
  for (const row of table.rows) {
    const label = table.get(row, ...TAGS.momentLabel);
    const m = TAGS.moment.map(names => number(table.get(row, ...names)));
    if (m.some(x => x === undefined)) {
      warnings.push(`the moment of ${label} cannot be read`);
      continue;
    }
    moments.set(label, m);
  }
  return moments;
}

// Displacement parameters by label: each atom's U as a Cartesian matrix (Å²). From its anisotropic U_ij, B_ij or
// β_ij, in the CIF's basis (the cell's edges over the reciprocal cell's lengths: U = A N U_cif N Aᵀ, with A the edges as
// columns and N the reciprocal lengths; Grosse-Kunstleve and Adams, 2002); without them, from its U_iso or B_iso
// (B = 8π² U). One that is not positive definite is left out, with a warning.
const ANISO = ['11', '22', '33', '12', '13', '23'];
function readDisplacements(block, lattice, warnings) {
  const found = new Map();
  const A = la.transpose(lattice);
  const volume = Math.abs(la.det(lattice));
  const N = [0, 1, 2].map(i => la.norm(la.cross(lattice[(i + 1) % 3], lattice[(i + 2) % 3])) / volume);
  const B = 1 / (8 * Math.PI ** 2);
  const sites = block.table('_atom_site_fract_x');
  for (const row of sites?.rows ?? []) {
    const u = number(sites.get(row, '_atom_site_U_iso_or_equiv'));
    const b = number(sites.get(row, '_atom_site_B_iso_or_equiv'));
    const iso = u ?? (b === undefined ? undefined : b * B);
    if (iso > 0) found.set(sites.get(row, '_atom_site_label'), { U: [[iso, 0, 0], [0, iso, 0], [0, 0, iso]], isotropic: true });
  }
  const table = block.table('_atom_site_aniso_label');
  for (const row of table?.rows ?? []) {
    const label = table.get(row, '_atom_site_aniso_label');
    for (const [kind, factor] of [['U', () => 1], ['B', () => B], ['beta', (i, j) => 1 / (2 * Math.PI ** 2 * N[i] * N[j])]]) {
      const values = ANISO.map(ij => number(table.get(row, `_atom_site_aniso_${kind}_${ij}`)));
      if (values.some(v => v === undefined)) continue;
      const [u11, u22, u33, u12, u13, u23] = values;
      const own = [[u11, u12, u13], [u12, u22, u23], [u13, u23, u33]].map((r, i) => r.map((x, j) => x * factor(i, j) * N[i] * N[j]));
      const U = la.mul(la.mul(A, own), la.transpose(A));
      if (la.symmetricEigen(U).values[0] <= 0) warnings.push(`${label}: its displacement parameters are not positive definite; left out`);
      else found.set(label, { U, isotropic: false });
      break;
    }
  }
  return found;
}

// An oxidation state as a type symbol writes it: Fe3+, O2-, Ti+4, O-2, Cl- (null if it writes none).
export function chargeOf(symbol) {
  const found = symbol?.trim().match(/^[A-Za-z]+(?:(\d*)([+-])|([+-])(\d*))$/);
  if (!found) return null;
  const size = Number(found[1] || found[4] || 1);
  return (found[2] ?? found[3]) === '-' ? -size : size;
}

// The oxidation states the file gives by type symbol (_atom_type_oxidation_number).
function readOxidations(block) {
  const table = block.table('_atom_type_oxidation_number');
  const found = new Map();
  for (const row of table?.rows ?? []) {
    const value = number(table.get(row, '_atom_type_oxidation_number'));
    if (value !== undefined && Number.isInteger(value) && value !== 0) found.set(table.get(row, '_atom_type_symbol'), value);
  }
  return found;
}

// A coordinate within 1e-4 (relative) of 1/3 or 2/3 is that third (as pymatgen: files write 0.3333 or 0.66667).
const snapThird = x => {
  for (const third of [1 / 3, 2 / 3]) if (Math.abs(x / third - 1) <= SAME_FRACTION) return third;
  return x;
};

function readRows(block, moments, displacements, oxidations, warnings) {
  const table = block.table('_atom_site_fract_x');
  if (!table) throw new ReadError('no atom sites (_atom_site_fract_x)');
  const rows = [];
  for (const row of table.rows) {
    const label = table.get(row, '_atom_site_label') ?? `${rows.length + 1}`;
    const symbol = table.get(row, '_atom_site_type_symbol');
    const element = parseSpecies(symbol && !MISSING.has(symbol) ? symbol : label);
    if (!element) {
      warnings.push(`${label}: no element in "${symbol ?? label}"; left out`);
      continue;
    }
    const position = ['x', 'y', 'z'].map(a => number(table.get(row, `_atom_site_fract_${a}`)));
    const sigma = ['x', 'y', 'z'].map(a => uncertainty(table.get(row, `_atom_site_fract_${a}`)) ?? 0);  // (A12)
    if (position.some(x => x === undefined)) {
      warnings.push(`${label}: its position cannot be read; left out`);
      continue;
    }
    const written = table.get(row, '_atom_site_occupancy');
    const occupancy = written === undefined || MISSING.has(written) ? 1 : number(written);
    if (occupancy === undefined) {
      warnings.push(`${label}: its occupancy "${written}" cannot be read; taken as 1`);
    } else if (occupancy <= 0) {
      warnings.push(`${label}: occupancy ${written}; left out`);
      continue;
    }
    const oxidation = chargeOf(symbol) ?? oxidations.get(symbol) ?? null;
    // A disordered part's group (and its assembly), as written: its alternatives are never bonded (A9's bonds).
    const code = tag => { const text = table.get(row, tag); return text === undefined || MISSING.has(text) || text === '0' ? null : text; };
    const disorder = code('_atom_site_disorder_group') ? { group: code('_atom_site_disorder_group'), assembly: code('_atom_site_disorder_assembly') } : null;
    rows.push({ label, element, position: position.map(snapThird), sigma, occupancy: occupancy ?? 1, moment: moments.get(label) ?? null,
      displacement: displacements.get(label) ?? null, oxidation, disorder });
  }
  if (!rows.length) throw new ReadError('no atom sites could be read');
  return rows;
}

// The structure's geometry: fractional and Cartesian coordinates, and operations and moments in Cartesian form.
function geometry(lattice) {
  const A = la.transpose(lattice);  // columns a, b, c
  const Ainv = la.inverse(A);
  const units = lattice.map(v => la.scale(v, 1 / la.norm(v)));
  return {
    cartesian: x => la.apply(A, x),
    // The shortest Cartesian vector of a fractional difference, to within a lattice vector (exact for the small
    // distances it is used to compare).
    separation: d => la.norm(la.apply(A, d.map(x => x - Math.round(x)))),
    rotation: R => la.mul(la.mul(A, R), Ainv),
    momentFromAxes: m => la.add(la.add(la.scale(units[0], m[0]), la.scale(units[1], m[1])), la.scale(units[2], m[2])),
  };
}

const moved = (op, rotation, m) => la.scale(la.apply(rotation, m), op.theta * Math.sign(la.det(rotation)));

const formatAmount = x => String(Number(x.toPrecision(6)));

// The cell's formula from its atoms, where the file gives none (the user's: #171's AFLOW file named by its file's name),
// as a file writes a sum ("O10 S2 Sr", alphabetical): each element's atoms counted by their occupancies, over their
// greatest common divisor where the counts are whole, else to two decimals; null with no atoms.
export function cellFormula(sites) {
  const counts = new Map();
  for (const site of sites) for (const { element, amount } of site.elements ?? []) counts.set(element, (counts.get(element) ?? 0) + (amount ?? 1));
  if (!counts.size) return null;
  const whole = [...counts.values()].every(n => Math.abs(n - Math.round(n)) < 0.01);
  const gcd = (x, y) => (y ? gcd(y, x % y) : x);
  const divisor = whole ? [...counts.values()].map(Math.round).reduce(gcd) : 1;
  const amount = n => { const x = whole ? Math.round(n) / divisor : Math.round(n * 100) / 100; return x === 1 ? '' : String(x); };
  return [...counts].sort(([p], [q]) => (p < q ? -1 : 1)).map(([element, n]) => element + amount(n)).join(' ');
}

export function readStructure(text, options = {}) {
  const { blocks, warnings } = parseCif(text);
  const block = blocks.find(b => b.has('_atom_site_fract_x'));
  if (!block) throw new ReadError(blocks.length ? 'no atom sites (_atom_site_fract_x)' : 'not a CIF file');
  if (block.has('_cell_modulation_dimension', '_cell_wave_vector_seq_id', '_space_group_symop_magn_ssg_operation.algebraic')) {
    throw new ReadError('an incommensurate structure (superspace): not supported');
  }
  const magnetic = [...block.items.keys(), ...block.loops.flatMap(loop => loop.keys)]
    .some(key => /_space_group_magn|_atom_site_moment|_space_group_symop_magn/.test(key));

  const { lattice, parameters } = readCell(block, warnings);
  const found = {};
  const operations = readOperations(block, magnetic, warnings, { ...options, set lists(value) { found.lists = value; } });
  const moments = readMoments(block, warnings);
  const rows = readRows(block, moments, readDisplacements(block, lattice, warnings), readOxidations(block), warnings);
  const g = geometry(lattice);
  const rotations = operations.map(op => g.rotation(op.R));

  // Rows at one place, by the file's symmetry, are one site: a shared site if their elements differ.
  const groups = [];
  for (const row of rows) {
    const cartesianMoment = row.moment ? g.momentFromAxes(row.moment) : [0, 0, 0];
    let match = null;
    for (const group of groups) {
      const k = operations.findIndex(op => g.separation(la.sub(applyOp(op, group.position), row.position)) < REPEAT_DISTANCE);
      if (k >= 0) { match = { group, k }; break; }
    }
    if (!match) {
      groups.push({ label: row.label, labels: [row.label], position: row.position, sigma: row.sigma, disorder: row.disorder, parts: new Map([[row.element, row.occupancy]]),
        weighted: la.scale(cartesianMoment, row.occupancy), moment: cartesianMoment, displacement: row.displacement, oxidation: row.oxidation });
      continue;
    }
    const { group, k } = match;
    // The row's moment as it is at the group's own place: by the inverse of the operation taking one to the other.
    const op = operations[k];
    const back = la.inverse(rotations[k]);
    const here = la.scale(la.apply(back, cartesianMoment), op.theta * Math.sign(la.det(back)));
    // The same element at a place the symmetry already fills, with the moment the symmetry gives it: the same atoms
    // listed twice (MAGNDATA 0.251, 0.256: H6 an image of H5, each half occupied), whatever the occupancies. With
    // another moment it is a site shared by two magnetic states: their occupancies add, their moments are weighted.
    if (group.parts.has(row.element) && la.norm(la.sub(here, group.moment)) < SAME_MOMENT) {
      warnings.push(`${row.label} repeats ${group.label}; left out`);
      continue;
    }
    group.parts.set(row.element, (group.parts.get(row.element) ?? 0) + row.occupancy);
    group.weighted = la.add(group.weighted, la.scale(here, row.occupancy));
    group.labels.push(row.label);
  }

  const sites = [];
  let closeImages = 0;
  groups.forEach((group, index) => {
    const elements = [...group.parts.keys()].sort();
    const shared = elements.length > 1;
    const total = [...group.parts.values()].reduce((s, x) => s + x, 0);
    const species = shared ? elements.map(e => `${e}${formatAmount(group.parts.get(e))}`).join('') : elements[0];
    let occupancy = total;
    if (occupancy > 1) {
      if (occupancy > OCCUPANCY_TOLERANCE) warnings.push(`${group.label}: occupancy ${formatAmount(occupancy)} taken as 1`);
      occupancy = 1;
    }
    // A single row's moment as written; a site shared by several rows, the occupancy-weighted sum of theirs.
    const moment = group.labels.length > 1 ? group.weighted : group.moment;
    const images = [];
    operations.forEach((op, k) => {
      const position = applyOp(op, group.position).map(wrap);
      const m = moved(op, rotations[k], moment);
      const r = rotations[k];  // (a shared site's U is its first row's)
      const U = group.displacement && (group.displacement.isotropic ? group.displacement.U : la.mul(la.mul(r, group.displacement.U), la.transpose(r)));
      const same = images.find(image => {
        const d = la.sub(image.position, position).map(x => x - Math.round(x));
        if (d.every(x => Math.abs(x) < SAME_FRACTION)) return true;
        if (g.separation(d) >= REPEAT_DISTANCE) return false;
        const coincide = la.norm(la.sub(image.moment, m)) < SAME_MOMENT;
        if (coincide) closeImages++;
        return coincide;
      });
      if (!same) images.push({ position, moment: m, U, R: op.R, op: k });
    });
    for (const image of images) {
      sites.push({
        label: group.label, row: index, species, elements: elements.map(e => ({ element: e, amount: group.parts.get(e) })),
        position: image.position, R: image.R,  // (its row's position turned by R, then moved: the uncertainties', A12)
        op: image.op, disorder: group.disorder,  // (the operation that made it, and its row's disorder group: A9's bonds)
        moment: image.moment.map(x => (Math.abs(x) < 1e-8 ? 0 : x)), occupancy,
        displacement: image.U ? { U: image.U, isotropic: group.displacement.isotropic } : null,
        oxidation: shared ? null : group.oxidation,  // (as the file gives it)
      });
    }
  });
  if (closeImages) warnings.push(`${closeImages} images that nearly coincide taken as one`);

  return {
    name: options.name ?? block.name,
    block: block.name,
    magnetic,
    lattice,
    parameters,
    operations,
    magneticLists: found.lists ?? null,  // the MCIF's own operations and centrings, apart
    rows: groups.map(group => ({ label: group.label, labels: group.labels, position: group.position, sigma: group.sigma })),
    sites,
    metadata: readMetadata(block, text, options),
    warnings,
  };
}
