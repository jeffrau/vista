// A site's own representations (N25, the user's): its site group G_s, the operations of the crystal's group that keep
// it, in the site's local axes, and how the representations a single ion there carries split into G_s's irreps.
//   - Site multipoles: the multipoles of rank k = 1 … 6 of the ion's shell, all even under inversion (Γk+), time-odd
//     for odd k (the dipole, octupole, dotriacontapole) and time-even for even k, each split into G_s's irreps
//     (Mulliken's, as the Multipoles section's), the even ranks' totally symmetric part marked: the components the
//     crystal allows, its crystal-field terms (the user's: not the odd ranks', which time reversal forbids there);
//     each part's functions in J_x, J_y, J_z, the local axes' (Stevens's operator equivalents, written as the harmonic
//     polynomials are). With a magnetic group's operations, also the components its site group allows (those every
//     operation keeps, a primed one reversing the time-odd ranks): stashed, the page no longer showing them (the
//     user's, 22 October: what they mean beside the crystal site group's split was not clear).
//   - Levels: the orbitals s, p, d, f (Γ0+, Γ1−, Γ2+, Γ3−, Mulliken's labels) and the angular momenta j = ½ … 3, and an f
//     ion's ground J by Hund's rules where the file gives its charge (spin-like: even under inversion). An integer j
//     splits as Γj+ does (the single group's); a half-integer j into the double group's corepresentations with time
//     reversal (each a Kramers doublet or more), in Koster's notation, its parity g or u (src/groups/koster.js).
// The local axes: the Interactions page's (Sunny's natural axes, carried over the orbit), except where the labels need
// others: C2v's z along its two-fold axis, T's and Th's along the two-fold axes (the cube's), C1's and Ci's the frame's.
import * as d from '../math/dense.js';
import * as la from '../math/linalg.js';
import { PointGroup, mullikenTex, sortLabels } from './pointgroup.js';
import { pointGroup as identify } from '../symmetry/pointgroups.js';
import { exactRotation, naturalAxes } from '../analysis/interactions.js';
import { harmonicMatrices, rowCards, written } from './harmonics.js';
import { counted, irreducibleSubspaces } from './irreps.js';
import { groundTerm } from '../analysis/ions.js';
import { DOUBLE } from './koster.js';
import { doubletsOf } from './spinors.js';

const HEXAGONAL = new Set(['C3', 'S6', 'D3', 'C3v', 'D3d', 'C6', 'C3h', 'C6h', 'D6', 'C6v', 'D3h', 'D6h']);
export const MULTIPOLES = ['Dipole', 'Quadrupole', 'Octupole', 'Hexadecapole', 'Dotriacontapole', 'Hexacontatetrapole'];
const ORBITALS = [['s', 0], ['p', 1], ['d', 2], ['f', 3]];
const SPINS = [0.5, 1, 1.5, 2, 2.5, 3];

const det = W => la.det(W);
const isIdentity = W => W.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-6));
const properPart = W => d.scale(W, Math.sign(det(W)));
// The order n of an operation's proper part (a rotation by 2π/n).
function orderOf(W) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (d.trace(properPart(W)) - 1) / 2)));
  return angle < 1e-6 ? 1 : Math.round(2 * Math.PI / angle);
}
// A half turn's axis, its components' sum positive (or its first, where they sum to 0), as naturalAxes writes axes.
function halfTurnAxis(Q) {
  const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => Q[i][j] + (i === j ? 1 : 0)));
  let n = columns.reduce((p, q) => (d.norm(q) > d.norm(p) ? q : p));
  n = n.map(x => x / d.norm(n));
  const sum = n[0] + n[1] + n[2], first = n.find(x => Math.abs(x) > 1e-6);
  return sum < -1e-6 || (Math.abs(sum) <= 1e-6 && first < 0) ? n.map(x => -x) : n;
}

// The local axes the labels need, for a group the Interactions page's axes do not suit (rows, in the rotations' frame),
// or null where they do.
function ownAxes(rotations, schoenflies) {
  if (schoenflies === 'C1' || schoenflies === 'Ci') return d.identity(3);
  if (schoenflies === 'C2v') return naturalAxes(rotations, halfTurnAxis(rotations.find(W => det(W) > 0 && !isIdentity(W))));
  if (schoenflies === 'T' || schoenflies === 'Th') return naturalAxes(rotations.filter(W => det(W) > 0 && orderOf(W) === 2));
  return null;
}

// The site group in the local axes F (rows): a PointGroup (src/groups/pointgroup.js) on the lattice its operations are
// integer in (hexagonal for a three- or six-fold axis, else the axes), so that its irreps take Mulliken's labels.
function localGroup(rotations, F, schoenflies) {
  const local = rotations.map(W => exactRotation(d.multiply(d.multiply(F, W), d.transpose(F))));
  const hexagonal = HEXAGONAL.has(schoenflies);
  const lattice = hexagonal ? [[1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [0, 0, 1]] : d.identity(3);
  const A = d.transpose(lattice), Ainv = la.inverse(A);
  const integer = local.map(W => {
    const R = d.multiply(d.multiply(Ainv, W), A);
    if (!R.flat().every(x => Math.abs(x - Math.round(x)) < 1e-4)) throw new Error(`${schoenflies}: an operation not in standard form in the local axes`);
    return R.map(row => row.map(x => Math.round(x) + 0));
  });
  return new PointGroup(integer, lattice, schoenflies, { orthogonal: !hexagonal });
}

// A group of rotations (Cartesian, in a frame) in the local axes its labels need: `axes` (rows, that frame's) unless
// they need others, else the natural ones. Returns { group ({ schoenflies, international, number }), axes, pointGroup }.
// (A site group's, and a wavevector's little co-group's: src/kspace/cogroups.js.)
export function localPointGroup(rotations, axes = null) {
  const group = identify(rotations);
  if (!group) throw new Error('not a point group');
  const F = ownAxes(rotations, group.schoenflies) ?? axes ?? naturalAxes(rotations) ?? d.identity(3);
  return { group, axes: F, pointGroup: localGroup(rotations, F, group.schoenflies) };
}

// TeX in x, y, z (and r) as the same polynomial in J_x, J_y, J_z (and J).
export const inJ = tex => tex.replace(/[xyzr]/g, c => (c === 'r' ? 'J' : `J_${c}`));

// The components a magnetic site group allows of the rank-k multipole (time parity (−1)^k): the image of the mean of
// θ^k D(g) over its operations [{ g (an element of pointGroup), theta }]; their functions (TeX), echelon form.
function allowedOf(pointGroup, k, magnetic) {
  const { matrices, functions } = harmonicMatrices(pointGroup, k, 1);
  let mean = d.zeros(2 * k + 1);
  for (const { g, theta } of magnetic) mean = d.add(mean, d.scale(matrices[g], theta ** k / magnetic.length));
  const count = Math.round(d.trace(mean));
  if (count <= 0) return { count: 0, functions: [] };
  const { vectors } = d.eigh(d.multiply(mean, d.transpose(mean)));  // (ascending)
  const basis = d.echelon(vectors.slice(vectors.length - count), 1e-6);
  return { count, functions: basis.map(v => inJ(written(v, functions))) };
}

// A half-integer j's corepresentations (time reversal included): [{ label (TeX), count }], Koster's order.
function doubleParts(pointGroup, j) {
  const table = DOUBLE[pointGroup.schoenflies];
  const keys = pointGroup.elements.map(e => `${e.proper ? 1 : -1},${orderOf(e.cartesian)}`);
  const chi = keys.map(key => {  // D^j on the lift with trace 2 cos(θ/2) ≥ 0, even under inversion
    const n = Number(key.split(',')[1]);
    return n === 1 ? 2 * j + 1 : Math.sin((2 * j + 1) * Math.PI / n) / Math.sin(Math.PI / n);
  });
  const parts = [];
  for (const corep of table) {
    const c = keys.map(key => corep.chi[key]);
    if (c.some(x => x === undefined)) throw new Error(`${pointGroup.schoenflies}: an operation the table lacks`);
    const count = c.reduce((s, x, g) => s + x * chi[g], 0) / c.reduce((s, x) => s + x * x, 0);
    if (Math.abs(count - Math.round(count)) > 1e-6) throw new Error(`${pointGroup.schoenflies}, j = ${j}: ${count} copies of ${corep.label}`);
    if (Math.round(count)) parts.push({ label: corep.label, count: Math.round(count) });
  }
  const dimension = parts.reduce((s, { label, count }) => s + count * table.find(c => c.label === label).dimension, 0);
  if (dimension !== 2 * j + 1) throw new Error(`${pointGroup.schoenflies}, j = ${j}: ${dimension} dimensions`);
  return parts;
}
// An integer j's (or any rank's, even under inversion) split, without the functions: [{ label (TeX), count }].
function singleParts(pointGroup, ell) {
  const { matrices } = harmonicMatrices(pointGroup, ell, 1);
  const labels = irreducibleSubspaces(matrices, { wholeGroup: true }).map(basis => pointGroup.label(matrices.map(m => d.trace(d.restrict(m, basis)))));
  return counted(sortLabels(labels)).map(({ label, count }) => ({ label: mullikenTex(label), count }));
}
const half = j => (Number.isInteger(j) ? `${j}` : `\\tfrac{${2 * j}}{2}`);

// The cards siteRepresentations and multipoleRanks make: the multipoles of rank k = 1 to 6 (even under the inversion),
// the orbitals s, p, d, f, and the rest of Γ_k^−: the odd harmonics of rank 5, and those of even rank times the
// pseudoscalar.
const CARD_ROWS = [
  ...MULTIPOLES.map((name, i) => ({ key: `k${i + 1}`, name, ell: i + 1, parity: 1 })),
  ...ORBITALS.map(([name, ell]) => ({ key: name, name, ell, parity: (-1) ** ell })),
  ...[0, 2, 4, 5, 6].map(k => ({ key: `minus${k}`, name: `minus${k}`, ell: k, parity: -1, withJ: k > 0 && k % 2 === 0 })),
];
// Γ_k^± for k = 0 to 6 from those cards (trivial: the group's trivial irrep, TeX), as siteRepresentations returns them.
function ranksOf(cards, trivial) {
  // Γ_k^− of even k (odd under the inversion, of even rank: the magnetic multipoles) has no polynomial in x, y, z, but
  // mixed ones in x, y, z and J (the user's: MnTe's 3E_u, of Γ_4^−, showed nothing): its card's rank-k harmonics f,
  // each part's, transform as its label times the pseudoscalar irrep (Γ_0^−), and J·∇ (a pseudoscalar operator)
  // takes each to its own partner, written out as Σ J_i ∂f/∂x_i (rowCards' withJ: the user's, mixed polynomials, not
  // gradients); for k = 0 (f = 1, ∇f = 0), r·J.
  const axialOf = (parts, k) => (k ? parts : Object.fromEntries(Object.keys(parts).map(label => [label, [['xJ_x + yJ_y + zJ_z']]])));
  // Γ_k^± for k = 0 to 6 (the user's: the orbitals' card said again what the multipoles' did): Γ_k^+ the multipoles (a
  // J multiplet's) and s, d; Γ_k^− the orbitals p, f, and the rest. A group without the inversion has the same
  // labels in both where it has only rotations; else they differ by its pseudoscalar irrep (Γ_0^−): g and u, A₁ and
  // A₂ (C2v), ′ and ″ (D3h).
  return [0, 1, 2, 3, 4, 5, 6].map(k => {
    const plus = k === 0 ? cards.s : cards[`k${k}`], minus = cards[{ 1: 'p', 3: 'f' }[k] ?? `minus${k}`];
    return {
      k,
      plus: { parts: plus.decomposition.map(({ label, count }) => ({ label, count, symmetric: label === trivial && k % 2 === 0 })),
              functions: k === 0 ? null : Object.fromEntries(Object.entries(plus.parts).map(([label, copies]) => [label, copies.map(copy => copy.map(inJ))])),
              xyz: k === 0 ? null : plus.parts },  // (the same in x, y, z: the group tables' for even k)
      minus: { parts: minus.decomposition.map(({ label, count }) => ({ label, count, symmetric: false })), functions: k % 2 ? minus.parts : axialOf(minus.parts, k) },
    };
  });
}
// The same for any point group (src/groups/pointgroup.js, its elements in its own frame): the group tables' face's
// multipoles, whatever group it shows.
export function multipoleRanks(pointGroup) {
  const trivial = mullikenTex(pointGroup.label(pointGroup.elements.map(() => 1)));
  return ranksOf(rowCards(pointGroup, CARD_ROWS), trivial);
}

// The site's representations. rotations: its site group's operations (Cartesian, in a frame: the Interactions page's,
// the crystal's ideal one); axes: its local axes there (rows; the Interactions page's), used unless the labels need
// others; magnetic: the magnetic group's operations keeping the site, [{ W (the same frame), theta (±1) }], or null;
// ion: { element, charge } (for an f ion's ground term), or null.
// Returns { group ({ schoenflies, international, number }), axes (rows, the frame's), trivial (TeX), multipoles: [{ k,
// name, parts: [{ label, count, symmetric }], functions: {label: copies, each its partners (TeX in J)}, allowed: {
// count, functions } (with a magnetic group) }], ranks: [{ k, plus, minus }] (k = 0 to 6, the harmonics of rank k even
// and odd under the inversion, Γ_k^+ and Γ_k^−: each { parts, functions (TeX: in J for Γ_k^+, the multipoles a J
// multiplet carries; in x, y, z for Γ_k^− of odd k, the orbitals p and f; for Γ_k^− of even k, which no polynomial
// in x, y, z writes, mixed ones in x, y, z and J: J·∇ of one written out, and r·J for k = 0) }), levels: [{ key, tex, parts, functions (the orbitals': in x, y, z), double (a
// half-integer j: the double group's) }] }.
export function siteRepresentations(rotations, { axes = null, magnetic = null, ion = null } = {}) {
  const { group, axes: F, pointGroup } = localPointGroup(rotations, axes);
  const trivial = mullikenTex(pointGroup.label(pointGroup.elements.map(() => 1)));
  const cards = rowCards(pointGroup, CARD_ROWS);
  // The magnetic site group's operations as G_s's elements (each the one its rotation is, in the local axes).
  let inGroup = null;
  if (magnetic?.length) {
    inGroup = magnetic.map(({ W, theta }) => {
      const local = exactRotation(d.multiply(d.multiply(F, W), d.transpose(F)));
      const g = pointGroup.elements.findIndex(e => d.close(e.cartesian, local, 1e-4));
      return g < 0 ? null : { g, theta };
    });
    if (inGroup.some(x => x === null)) inGroup = null;  // (a magnetic operation not the crystal's: none shown)
  }
  const multipoles = MULTIPOLES.map((name, i) => {
    const card = cards[`k${i + 1}`];
    return {
      k: i + 1, name,
      parts: card.decomposition.map(({ label, count }) => ({ label, count, symmetric: label === trivial && (i + 1) % 2 === 0 })),
      functions: Object.fromEntries(Object.entries(card.parts).map(([label, copies]) => [label, copies.map(copy => copy.map(inJ))])),
      allowed: inGroup ? allowedOf(pointGroup, i + 1, inGroup) : null,
    };
  });
  const ranks = ranksOf(cards, trivial);
  const levels = ORBITALS.map(([name]) => ({ key: name, tex: name, parts: cards[name].decomposition, functions: cards[name].parts, double: false }));
  const spinParts = j => (j === 0 ? [{ label: trivial, count: 1 }]  // (a term of J = 0: Eu³⁺'s ⁷F₀)
    : Number.isInteger(j) ? (j <= 6 ? cards[`k${j}`].decomposition : singleParts(pointGroup, j)) : doubleParts(pointGroup, j));
  for (const j of SPINS) levels.push({ key: `j${j}`, tex: `j = ${half(j)}`, parts: spinParts(j), functions: null, double: !Number.isInteger(j) });
  const term = ion ? groundTerm(ion.element, ion.charge) : null;
  if (term) levels.push({ key: 'term', tex: term.tex, parts: spinParts(term.J), functions: null, double: !Number.isInteger(term.J) });
  // The doublets the site allows (N26: src/groups/spinors.js), made when first asked for.
  let doublets = null;
  const doubletsFor = () => {
    if (doublets) return doublets;
    const characters = {};  // each irrep even under inversion (in Γk+, k ≤ 6): its characters
    for (let k = 1; k <= 6; k++) {
      const { matrices } = harmonicMatrices(pointGroup, k, 1);
      for (const basis of irreducibleSubspaces(matrices, { wholeGroup: true })) {
        const chi = matrices.map(m => d.trace(d.restrict(m, basis)));
        const label = mullikenTex(pointGroup.label(chi));
        if (!characters[label]) characters[label] = chi;
      }
    }
    const labelOf = chi => { try { return mullikenTex(pointGroup.label(chi)); } catch { return null; } };
    const J = term?.J ?? null;
    const heldByJ = J !== null && Number.isInteger(J) ? spinParts(J).map(p => p.label) : null;
    doublets = doubletsOf(pointGroup, { multipoles, characters, J, heldByJ, labelOf });
    return doublets;
  };
  return { group, axes: F, trivial, multipoles, ranks, levels, pointGroup, term, doublets: doubletsFor };
}

// The operations of an MCIF's magnetic group that keep a site (its centrings' too), each { W (Cartesian, in the frame M:
// rows, the frame's axes in the file's), theta }, as src/analysis/moments.js finds a site's.
export function magneticSiteOperations(structure, index, M) {
  const lists = structure.magneticLists;
  if (!lists) return null;
  const A = la.transpose(structure.lattice), Ainv = la.inverse(A);
  const x = structure.sites[index].position;
  const isInteger = v => Math.abs(v - Math.round(v)) < 1e-4;
  const found = new Map();
  for (const op of lists.operations) for (const c of lists.centrings) {
    const t = la.add(op.t, c.t), theta = op.theta * c.theta;
    if (!la.sub(la.add(la.apply(op.R, x), t), x).every(isInteger)) continue;
    const W = exactRotation(d.multiply(d.multiply(M, la.mul(la.mul(A, op.R), Ainv)), d.transpose(M)));
    found.set(`${W.flat().map(v => v.toFixed(4)).join()}|${theta}`, { W, theta });
  }
  return [...found.values()];
}

// Each site's representations, from the Interactions page's model (its site groups, local axes and frame): index → the
// result, or null. Each made once for what it depends on (the operations, the axes, the magnetic group's, the ion: the
// Interactions page's axes may be flipped), so that sites alike share it.
export function siteRepresentationsOf(structure, model) {
  const done = new Map();
  const matrices = list => list.map(W => W.flat().map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join()).sort().join(';');
  return index => {
    try {
      const site = structure.sites[index], frame = model.siteFrame(index);
      const rotations = model.siteRotations(index), magnetic = null;  // (the allowed components stashed: magneticSiteOperations)
      const elements = [...site.species.matchAll(/([A-Z][a-z]?)/g)].map(([, e]) => e);
      const ion = elements.length === 1 && site.oxidation > 0 ? { element: elements[0], charge: site.oxidation } : null;
      const axes = frame.natural ? frame.F : null;
      const key = [matrices(rotations), axes ? matrices([axes]) : '', magnetic ? magnetic.map(({ W, theta }) => `${matrices([W])}|${theta}`).sort().join(';') : '', ion ? `${ion.element}${ion.charge}` : ''].join('/');
      if (!done.has(key)) done.set(key, siteRepresentations(rotations, { axes, magnetic, ion }));
      return done.get(key);
    } catch (error) {
      console.error(error);
      return null;
    }
  };
}
