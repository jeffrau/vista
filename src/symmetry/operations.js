// The groups whose operations the Symmetry page shows and plays: the crystal's space group (from moyo, in the ITA
// standard setting), an MCIF's magnetic space group (the file's own operations, in the BNS setting), and the spin space
// group (src/symmetry/spin.js, in the crystal's setting: SPIN-PLAN.md). For each, what find-gamma's page read
// (web/viewer3d.py, symmetry_actions), made directly:
//   operations  per operation [W, tau, U, t]: W and tau Cartesian (x -> W x + tau in the file's frame), U what it does
//               to a moment (det(W) W, an axial vector's transformation; times -1 if time-reversed), t its Seitz
//               translation, Cartesian, so that x -> W (x - origin) + origin + t
//   names       per operation { r: {s, i}, t, primed, triplet, proper, shift }: its point part named (TeX, Schoenflies
//               and international), its translation (TeX), and its coordinate triplet; the spin group's with u: {s, i},
//               U named on the setting's own axes, as R is (spinPartNames), and spun, U ≠ 1 (its parts and its filter,
//               as a magnetic group's primed)
//   translations, points  indices into operations: the lattice's and the centrings' translations; the point operations,
//               as find-gamma orders them (parts: unprimed then primed; each by class, 1, the rotations from the highest
//               order down, 1̄, S_n, the mirrors; each class by its axes, z first)
//   origin, lattice, centerings  the setting's origin, cell edges (rows) and centring translations, Cartesian (Å)
import * as la from '../math/linalg.js';
import { parseOperation } from '../io/symop.js';
import { element, fraction, names as elementNames, triplet } from './elements.js';
import { crystalOperationsInFile, spaceGroupOf } from './magnetic.js';
import { rows } from './groups.js';
import { spinOnlyOperation, spinSymmetry } from './spin.js';
import { spinGroupSymbol, spinPartNames } from './spin-symbol.js';

const wrap = x => { const w = x - Math.floor(x); return w > 1 - 1e-9 ? 0 : w; };
const isIdentity = R => R.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-9));
const roundMatrix = m => m.map(row => row.map(x => Math.round(x)));

// Whether a crystal family's axes are orthogonal (Schoenflies then names [100] and [010] x and y).
const orthogonalAxes = lattice => {
  const [a, b, c] = lattice;
  const cos = (u, v) => Math.abs(la.dot(u, v)) / la.norm(u) / la.norm(v);
  return cos(a, b) < 1e-3 && cos(a, c) < 1e-3 && cos(b, c) < 1e-3;
};

// A translation as a Seitz symbol writes it: 0, or its components as fractions.
const shiftTex = (t, international) => (t.every(x => Math.abs(x) < 1e-9) ? (international ? '0' : '\\vec{0}') : t.map(fraction).join(',\\,'));

// The point operations' order on the page (find-gamma's _point_order).
function order(entries) {
  const kindKey = e => ({ 1: [0, 0], C: [1, -e.order], I: [2, 0], S: [3, e.order], σ: [4, 0] }[e.kind]);
  const axisKey = e => {
    const uvw = e.axis ?? [0, 0, 0];
    return [uvw.join() !== '0,0,1' ? 1 : 0, uvw.reduce((s, x) => s + Math.abs(x), 0), ...uvw.map(x => -Math.abs(x)), ...uvw.map(x => -x), e.sense === '-' ? 1 : 0];
  };
  const compare = (p, q) => {
    const [a, b] = [[...kindKey(p.element), ...axisKey(p.element)], [...kindKey(q.element), ...axisKey(q.element)]];
    const n = a.findIndex((x, i) => x !== b[i]);
    return n < 0 ? 0 : a[n] - b[n];
  };
  // Classes: conjugate by the group's own rotations (Cartesian, orthogonal: inverse = transpose).
  const classes = [];
  const seen = new Set();
  entries.forEach((entry, i) => {
    if (seen.has(i)) return;
    const members = entries.map((other, j) => [other, j]).filter(([other]) => entries.some(g => {
      const conjugate = la.mul(la.mul(g.W, entry.W), la.transpose(g.W));
      return conjugate.every((row, r) => row.every((x, c) => Math.abs(x - other.W[r][c]) < 1e-4));
    }) && other.primed === entry.primed).map(([, j]) => j);
    members.forEach(j => seen.add(j));
    classes.push(members.sort((p, q) => compare(entries[p], entries[q])));
  });
  const parts = [false, true].map(primed => classes.filter(members => entries[members[0]].primed === primed)
    .sort((p, q) => compare(entries[p[0]], entries[q[0]]))).filter(part => part.length);
  return parts.map(part => part.map(members => members.map(j => entries[j].index)));
}

// A group's operations, from its coset representatives and centrings in a setting: setting = { lattice (conventional
// edges, rows, Cartesian), toFile (R, t) -> the operation in the file's fractional coordinates, origin (Cartesian) }.
// moments: whether the structure has any; without them an operation has no part U (the identity: nothing to play).
// (A spin group's operations carry their own U, Cartesian in the file's frame, and its translations are listed: each
// with its U, the conventional cell's edges among them only where they are in the group.)
function build({ key, title, representatives, centrings, setting, fileLattice, moments = true, translations: listed = null }) {
  const A = la.transpose(fileLattice);
  const Ainv = la.inverse(A);
  const orthogonal = orthogonalAxes(setting.lattice);
  const conventionalT = la.transpose(setting.lattice);  // columns: the conventional edges
  const all = [];
  const add = ({ R, t, theta = 1, U: own = null }, kind) => {
    const { R: Rf, t: tf } = setting.toFile(R, t);
    const W = la.mul(la.mul(A, Rf), Ainv);
    const k = theta * Math.sign(la.det(W));
    const U = own ?? (moments ? W.map(row => row.map(x => x * k)) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);  // an axial vector's, reversed by time reversal
    const spun = Boolean(own) && !isIdentity(own);
    const e = element(roundMatrix(R), setting.lattice);
    const n = elementNames(e, { orthogonal, primed: theta === -1 });
    const u = own ? spinPartNames(own, conventionalT, { orthogonal }) : null;  // (on the setting's axes, as R is)
    all.push({
      index: all.length, kind, element: e, W, primed: theta === -1 || spun,  // (its part: a spin group's by U ≠ 1)
      action: [W, la.apply(A, tf), U, la.apply(conventionalT, t)],
      name: { r: { s: n.schoenflies, i: n.international }, t: { s: shiftTex(t, false), i: shiftTex(t, true) }, primed: theta === -1,
        ...(u ? { u: { s: u.schoenflies, i: u.international }, spun } : {}),
        triplet: triplet(roundMatrix(R), t, theta === -1 || key === 'magnetic' ? theta : undefined), proper: e.proper,
        shift: !t.every(x => Math.abs(x) < 1e-9) },
    });
  };
  // The translations: the cell's edges, then the centrings (an anti-centring time-reversed); or those listed.
  if (listed) for (const op of listed) add(op, 'translation');
  else {
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(v => add({ R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: v, theta: 1 }, 'translation'));
    for (const c of centrings) if (!(c.t.every(x => Math.abs(x) < 1e-9) && c.theta === 1)) add(c, 'translation');
  }
  const translations = all.map(entry => entry.index);
  for (const op of representatives) add(op, 'point');
  const points = all.filter(entry => entry.kind === 'point');
  const centringsCartesian = [[0, 0, 0], ...centrings.filter(c => c.theta === 1 && !c.t.every(x => Math.abs(x) < 1e-9))
    .map(c => la.apply(conventionalT, c.t))];
  return {
    key, title, orthogonal,
    operations: all.map(entry => entry.action.map(x => (Array.isArray(x[0]) ? x.map(row => row.map(v => Math.round(v * 1e6) / 1e6 + 0)) : x.map(v => Math.round(v * 1e6) / 1e6 + 0)))),
    names: all.map(entry => entry.name),
    translations, order: order(points),
    origin: setting.origin, lattice: setting.lattice, centerings: centringsCartesian,
  };
}

// One representative per rotation, its translation the least modulo the (unprimed) centrings.
function representativesOf(operations, centrings) {
  const unprimed = centrings.filter(c => c.theta === 1).map(c => c.t);
  const byRotation = new Map();
  for (const op of operations) {
    const key = roundMatrix(op.R).flat().join();
    if (byRotation.has(key)) continue;
    const candidates = unprimed.map(c => op.t.map((x, k) => wrap(x + c[k])));
    candidates.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
    byRotation.set(key, { R: roundMatrix(op.R), t: candidates[0], theta: op.theta ?? 1 });
  }
  return [...byRotation.values()];
}

// The crystal's space group (crystal: src/symmetry/crystal.js).
export function crystalOperations(structure, crystal, title) {
  const { Q, shift } = crystal;
  const Qinv = la.inverse(Q);
  const centrings = crystal.centrings.map(t => ({ R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: t.map(wrap), theta: 1 }));
  const unique = centrings.filter((c, i) => centrings.findIndex(d => d.t.every((x, k) => Math.abs(x - c.t[k]) < 1e-9)) === i);
  return build({
    key: 'crystal', title,
    representatives: representativesOf(crystal.standard.map(op => ({ ...op, theta: 1 })), unique),
    centrings: unique,
    fileLattice: structure.lattice,
    moments: structure.sites.some(site => site.moment && la.norm(site.moment) > 1e-8),  // (a plain CIF has none)
    setting: {
      lattice: crystal.conventional,
      toFile: (R, t) => {
        const r = la.mul(la.mul(Q, R), Qinv);
        return { R: r, t: la.sub(la.add(la.apply(Q, t), shift), la.apply(r, shift)) };
      },
      origin: la.apply(la.transpose(structure.lattice), shift),
    },
  });
}

// A transformation as magnetic CIFs write it, '(a,b,c) -> (a',b',c'); origin': 'a,a+2b,c;0,0,0',
// '-1/4a-1/4b+1/2c,1/4a-1/4b,1/2a+1/2b;0,0,0' (a CIF's Pp_abc): P (columns: the new edges in the old) and p.
export function parseTransform(text) {
  const [basis, origin = '0,0,0'] = text.replace(/\s+/g, '').split(';');
  const columns = basis.split(',').map(part => {
    // a linear combination of a, b and c, as an operation's coordinate is of x, y and z
    const { R } = parseOperation(`${part.replace(/a/g, 'x').replace(/b/g, 'y').replace(/c/g, 'z')},0,0`);
    return R[0];
  });
  if (columns.length !== 3) throw new Error(`not a transformation: ${text}`);
  const P = la.transpose(columns);
  const p = origin.split(',').map(x => parseOperation(`${x},0,0`).t[0]);
  return { P, p };
}

// An MCIF's magnetic space group, in the BNS setting the file names (its _space_group_magn.transform_BNS_Pp_abc):
// x' = P⁻¹ (x − p), an operation (R, t) becoming (P⁻¹ R P, P⁻¹ (t + R p − p)). Files list a group's operations in
// their own cell (MnO's C_c2/c in a cubic supercell; FeF3's F centring among the operations), so the group is made in
// full (each operation with each centring and each translation of the file's lattice that is a fraction of the BNS
// cell's), then sorted into the BNS cell's centrings (R = 1, an anti-centring time-reversed) and one operation per
// rotation: unprimed where the group has it so (as BCS's files list them), its translation the least.
export function magneticOperations(structure, title) {
  const lists = structure.magneticLists;
  if (!lists) return null;
  let P = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], p = [0, 0, 0];
  const written = structure.metadata.transformBNS;
  if (written) {
    try { ({ P, p } = parseTransform(written)); } catch { /* (the file's own setting, then) */ }
  }
  const Pinv = la.inverse(P);
  const toBNS = ({ R, t, theta }) => ({
    R: roundMatrix(la.mul(la.mul(Pinv, R), P)),
    t: la.apply(Pinv, la.sub(la.add(t, la.apply(R, p)), p)),
    theta,
  });
  // The file's translations that are fractions of the BNS cell: those within its volume, and at least the file cell's
  // edges (a BNS cell smaller than the file's, Fe3O4's R-3m' of its cubic F cell, has them as centrings: (1, 0, 0) its
  // (2/3, 1/3, 1/3)).
  const reach = Math.max(1, Math.ceil(Math.abs(la.det(P)) - 1e-9) - 1);
  const elements = new Map();
  for (const op of lists.operations) for (const c of lists.centrings) {
    const g = toBNS({ R: op.R, t: la.add(op.t, c.t), theta: op.theta * c.theta });
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) {
      const t = la.add(g.t, la.apply(Pinv, [i, j, k])).map(wrap).map(x => Math.round(x * 1e6) / 1e6 % 1);
      const key = `${g.R.flat().join()}|${t.join()}|${g.theta}`;
      if (!elements.has(key)) elements.set(key, { R: g.R, t, theta: g.theta });
    }
  }
  const all = [...elements.values()];
  const centrings = all.filter(g => isIdentity(g.R))
    .sort((x, y) => y.theta - x.theta || x.t[0] - y.t[0] || x.t[1] - y.t[1] || x.t[2] - y.t[2]);
  const byRotation = new Map();
  for (const g of all) {
    const key = g.R.flat().join();
    const best = byRotation.get(key);
    const better = !best || g.theta > best.theta
      || (g.theta === best.theta && (g.t[0] - best.t[0] || g.t[1] - best.t[1] || g.t[2] - best.t[2]) < 0);
    if (better) byRotation.set(key, g);
  }
  const A = la.transpose(structure.lattice);
  return build({
    key: 'magnetic', title, representatives: [...byRotation.values()], centrings,
    fileLattice: structure.lattice,
    setting: {
      lattice: la.transpose(la.mul(A, P)),
      toFile: (R, t) => {
        const r = la.mul(la.mul(P, R), Pinv);
        return { R: r, t: la.sub(la.add(la.apply(P, t), p), la.apply(r, p)) };
      },
      origin: la.apply(A, p),
    },
  });
}

// The spin space group (src/symmetry/spin.js's spinSymmetry: its operations { R, t, U } in the file's fractions), in
// `setting` ({ Q, shift, conventional, centrings }: x_file = Q x_s + shift, its cell's edges (rows, Cartesian) and its
// centrings): the setting its symbol is written in (symmetryGroups: its parent group's, or for a k-type symbol its
// unitary subgroup's; the crystal's own where that group is the crystal's), so that the symbol and the list read
// alike, R and U named on one cell's axes (SETTINGS.md; it was the crystal's setting before, whatever the symbol's).
// Its translations listed as generators: the conventional cell's edges and
// centrings that are in it, each with its U (an antiferromagnet's edge carries 1̄), then any of its translations they do
// not make (a cell's edge that is not in it, where twice it is); one representative to a rotation, its translation in
// the conventional cell where one is (its U with it). The spin-only operation (spinOnlyOperation) after the rest:
// spinOnly { index, axis, across }, its name R_⊥(π)T or R_{N̂₃}(π)T, as Find Γ's (web/viewer3d.py, spin_only).
export function spinOperations(structure, setting, spin, title) {
  const crystal = setting;  // (named so below: the cell the list is written in)
  const { Q, shift } = crystal;
  const Qinv = la.inverse(Q);
  const one = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // (an operation of the file's fractions in the standard setting: x_s = Q⁻¹ (x − s))
  const toStandard = ({ R, t, U }) => {
    const r = la.mul(la.mul(Qinv, R), Q);
    return { R: roundMatrix(r), t: la.apply(Qinv, la.add(la.sub(t, shift), la.apply(R, shift))), U };
  };
  // (the file's lattice in the setting: translations every operation repeats with, U = 1)
  const fileEdges = [0, 1, 2].map(j => la.apply(Qinv, one.map(row => row[j])));
  const fromFile = la.inverse(la.transpose(fileEdges));
  const sameModFile = (p, q) => la.apply(fromFile, la.sub(p, q)).every(x => Math.abs(x - Math.round(x)) < 1e-6);
  // Every operation with each of its translations that lies in the setting's cell (0 ≤ x < 1), exactly: its own moved
  // by the file's lattice (the setting's cell may be larger than the file's, or askew to it: MnO's R-3m cell along the
  // cubic file's diagonal), its U with it.
  const all = [], seen = new Set();
  for (const op of spin.operations.map(toStandard)) {
    // (the file's cells that reach the setting's: Q (cube − t), boxed)
    const box = [0, 1, 2].map(i => {
      const ends = [0, 1].flatMap(a => [0, 1].flatMap(b => [0, 1].map(c => la.apply(Q, la.sub([a, b, c], op.t))[i])));
      return [Math.floor(Math.min(...ends) - 1e-9), Math.ceil(Math.max(...ends) + 1e-9)];
    });
    for (let i = box[0][0]; i <= box[0][1]; i++) for (let j = box[1][0]; j <= box[1][1]; j++) for (let k = box[2][0]; k <= box[2][1]; k++) {
      const v = la.add(op.t, la.add(la.add(la.scale(fileEdges[0], i), la.scale(fileEdges[1], j)), la.scale(fileEdges[2], k)))
        .map(x => Math.round(x * 1e9) / 1e9 + 0);
      // (a translation's at the cell's far faces too: its edges are among them)
      if (!v.every(x => x > -1e-9 && x < 1 + (isIdentity(op.R) ? 1e-9 : -1e-9))) continue;
      const key = `${op.R.flat().join()}|${v.map(x => Math.round(x * 1e6)).join()}`;
      if (!seen.has(key)) { seen.add(key); all.push({ R: op.R, t: v.map(x => (Math.abs(x) < 1e-9 ? 0 : x)), U: op.U }); }
    }
  }
  // Its translations: those in the cell, each once, with its U.
  const translations = all.filter(op => isIdentity(op.R));
  const inGroup = t => translations.find(op => sameModFile(op.t, t)) ?? null;
  // (generators: the cell's edges and centrings that are in it, then what they do not make)
  const listed = [];
  const made = [[0, 0, 0]];
  const close = () => {
    for (let n = 0; n < made.length && made.length < 5000; n++) for (const g of listed) {
      const sum = la.add(made[n], g.t);
      if (!made.some(t => sameModFile(t, sum))) made.push(sum);
    }
  };
  const consider = (t, always = false) => {  // (always: the cell's edges and centrings, listed where they are in it, as the other groups' are)
    const op = inGroup(t);
    if (!op || (!always && made.some(m => sameModFile(m, t)))) return;
    listed.push({ R: one, t, U: op.U });
    close();
  };
  for (const v of one) consider(v, true);
  for (const c of crystal.centrings) if (!c.every(x => Math.abs(x) < 1e-9)) consider(c.map(wrap), true);
  // (the rest: along one edge first, then the shorter, as the symbol writes its spin translations: -1|(0,0,1/2))
  const edges = la.transpose(crystal.conventional), length = t => la.norm(la.apply(edges, t));
  const along = t => t.filter(x => Math.abs(x) > 1e-9).length;
  for (const op of [...translations].sort((p, q) => along(p.t) - along(q.t) || length(p.t) - length(q.t) || p.t[0] - q.t[0] || p.t[1] - q.t[1] || p.t[2] - q.t[2])) consider(op.t);
  // One representative to a rotation: its least translation in the cell (as the crystal's list takes its own).
  const byRotation = new Map();
  for (const op of all) {
    const key = op.R.flat().join();
    if (!byRotation.has(key)) byRotation.set(key, []);
    byRotation.get(key).push(op);
  }
  const representatives = [...byRotation.values()].map(list => list.reduce((best, op) =>
    ((op.t[0] - best.t[0] || op.t[1] - best.t[1] || op.t[2] - best.t[2]) < 0 ? op : best)));
  // (the identity's U is 1, and its translation 0)
  const identity = representatives.find(op => isIdentity(op.R));
  if (identity) Object.assign(identity, { t: [0, 0, 0], U: one });
  const group = build({
    key: 'spin', title, representatives, centrings: [], translations: listed,
    fileLattice: structure.lattice,
    setting: {
      lattice: crystal.conventional,
      toFile: (R, t) => {
        const r = la.mul(la.mul(Q, R), Qinv);
        return { R: r, t: la.sub(la.add(la.apply(Q, t), shift), la.apply(r, shift)) };
      },
      origin: la.apply(la.transpose(structure.lattice), shift),
    },
  });
  group.centerings = [[0, 0, 0], ...crystal.centrings.filter(c => !c.every(x => Math.abs(x) < 1e-9))
    .map(c => la.apply(la.transpose(crystal.conventional), c.map(wrap)))];
  group.spinOnly = { kind: spin.spinOnly.kind, axis: spin.spinOnly.axis };
  // The spin-only operation, after the rest, as they are written.
  const only = spinOnlyOperation(spin.spinOnly);
  if (only) {
    const index = group.operations.length;
    const sub = spin.spinOnly.kind === 'collinear' ? '\\perp' : '\\hat{\\boldsymbol{N}}_{3}';
    const name = `\\mathbf{R}_{${sub}}(\\pi)T`;
    group.operations.push([one, [0, 0, 0], only.U.map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0)), [0, 0, 0]]);
    group.names.push({ r: { s: '1', i: '1' }, t: { s: shiftTex([0, 0, 0], false), i: shiftTex([0, 0, 0], true) }, primed: false,
      u: { s: name, i: name }, spun: true, only: true, triplet: triplet(one, [0, 0, 0]), proper: true, shift: false });
    group.spinOnly = { ...group.spinOnly, index, axis: only.axis };
  }
  return group;
}

// The groups the Symmetry page works in (its regimes; src/main.js), each written in one setting of its own
// (SETTINGS.md): { crystal, magnetic, spin }, each as above or null.
//   - crystal: the crystal's space group, in the crystal's setting (symmetry: src/symmetry/crystal.js).
//   - magnetic: an MCIF's magnetic group, in the BNS setting the file states.
//   - spin: where there are moments, the spin space group, in its symbol's setting (spinGroupSymbol's: its parent
//     group's standard setting nearest the file's cell, or its unitary subgroup's for a k-type symbol; the crystal's
//     own setting where that group is the crystal's whole), with `symbols` (the symbol and its settings).
export function symmetryGroups(moyo, structure, symmetry) {
  const attempt = make => { try { return make(); } catch (error) { console.error(error); return null; } };
  const moments = structure.sites.some(site => site.moment && Math.hypot(...site.moment) > 1e-8);
  return {
    crystal: symmetry ? attempt(() => crystalOperations(structure, symmetry, symmetry.symbol.replace(/ /g, ''))) : null,
    magnetic: attempt(() => magneticOperations(structure, structure.metadata.magneticGroup.bns ?? 'magnetic')),
    spin: symmetry && moments ? attempt(() => {
      const candidates = crystalOperationsInFile(symmetry, { all: true });
      const found = spinSymmetry(structure, candidates);
      if (!found) return null;
      // (its names: its international symbol and its spin point group's, as FINDSPINGROUP writes them; its parent group)
      const names = attempt(() => spinGroupSymbol(moyo, structure, found,
        { crystal: { number: symmetry.number, hall: symmetry.hallNumber, Q: symmetry.Q, s: symmetry.shift, order: candidates.length } }));
      const parent = names?.parent ?? spaceGroupOf(moyo, structure.lattice, found.operations);
      const chosen = names ? (names.type === 'k' ? names.settings.L : names.settings.G) : null;
      const setting = chosen ? {
        Q: chosen.Q, shift: chosen.s, conventional: la.transpose(la.mul(la.transpose(structure.lattice), chosen.Q)),
        centrings: moyo.operations_from_number(chosen.number, { type: 'HallNumber', value: chosen.hall }, false)
          .filter(op => isIdentity(rows(op.rotation))).map(op => op.translation),
      } : symmetry;
      return Object.assign(spinOperations(structure, setting, found, parent?.symbol.replace(/ /g, '') ?? ''), { symbols: names });
    }) : null,
  };
}
