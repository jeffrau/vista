// Γ_perm of each orbit of the crystal's space group (find-gamma's web/viewer3d.py, _permutation_representations and
// _standard_copies): its point operations permuting the orbit's sites in the conventional cell (up to its centrings), a
// representation at k = 0, split into the irreps of the point group (Mulliken labels, in the standard setting, as the
// paper's are). Each part with its copies, each copy a basis of its subspace given site by site; where the irrep has
// more than one dimension, on the irrep's standard basis (the functions of a polar vector, an axial one or a quadrupole),
// with `axes`, the directions in the file's Cartesian frame of the setting's idealized x, y, z, along which the rows'
// components are drawn (the viewer's pictures of each part).
import * as la from '../math/linalg.js';
import * as d from '../math/dense.js';
import { PointGroup, POLAR, AXIAL, QUADRUPOLE, sortLabels, mullikenHtml } from './pointgroup.js';
import { alignedBasis, irreducibleSubspaces } from './irreps.js';

const ORTHOGONAL = new Set(['Cubic', 'Tetragonal', 'Orthorhombic']);
const QUADRUPOLE_ORDER = [0, 1, 4, 3, 2];  // the point group's quadrupole functions as 3z² − r², x² − y², yz, zx, xy
const MAGNETIC_MOST = 100;  // sites of an orbit, for Γ_mag
const kron = (P, A) => {  // P ⊗ A: rows and columns (site, component)
  const n = P.length, m = A.length, out = d.zeros(n * m);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (P[i][j]) for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) out[i * m + a][j * m + b] = P[i][j] * A[a][b];
  return out;
};

// The point group of the crystal (symmetry: src/symmetry/crystal.js) in the crystal's own setting (the one its
// operations, its Wyckoff letters and its zone are written in: SETTINGS.md; it turned the setting itself before, by
// the group's operation that brought its axes nearest the file's), with the ideal lattice in the standard frame (a
// along x, b in the xy plane) and `axes`, that frame's x, y, z in the file's. Also each site's standard coordinates.
export function crystalPointGroup(structure, symmetry) {
  const A = la.transpose(structure.lattice);
  const Q = symmetry.Q, Qinv = la.inverse(Q);
  const positions = structure.sites.map(site => la.apply(Qinv, la.sub(site.position, symmetry.shift)));
  const pointOps = [...new Map(symmetry.standard.map(({ R }) => [R.flat().join(), R])).values()];
  const L = la.transpose(la.mul(A, Q));  // rows: the conventional cell, the file's frame
  const G0 = la.mul(L, la.transpose(L));
  const G = pointOps.reduce((sum, R) => sum.map((row, i) => row.map((x, j) => x + la.mul(la.mul(la.transpose(R), G0), R)[i][j] / pointOps.length)),
    [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  const ideal = la.mul(la.mul(la.symmetricPower(G, 0.5), la.symmetricPower(G0, -0.5)), L);
  // The ideal cell in the standard frame: a along x, b in the xy plane (Cholesky of the metric).
  const a = Math.sqrt(G[0][0]);
  const bx = G[0][1] / a, by = Math.sqrt(G[1][1] - bx * bx);
  const cx = G[0][2] / a, cy = (G[1][2] - bx * cx) / by, cz = Math.sqrt(G[2][2] - cx * cx - cy * cy);
  const standardFrame = [[a, 0, 0], [bx, by, 0], [cx, cy, cz]];
  const axes = la.mul(la.inverse(standardFrame), ideal);  // row i: the standard frame's axis i in the file's frame
  const pointGroup = new PointGroup(pointOps, standardFrame, symmetry.pointGroup.schoenflies, { orthogonal: ORTHOGONAL.has(symmetry.crystalSystem) });
  return { pointGroup, positions, lattice: L, axes, operations: symmetry.standard, centrings: symmetry.centrings };
}

// Γ_perm of each orbit (symmetry.orbits: each site's orbit, by its first site). Returns { html: {orbit: HTML}, parts:
// {orbit: [{label (HTML), dimension, copies, axes?}]}, places: each site's place in its orbit's list (sites a lattice
// vector or a centring apart share one), magnetic, axes }. Empty where the point group cannot be found or an orbit's
// sites are not permuted.
//   magnetic (N8): Γ_mag = Γ_perm ⊗ the axial vector, { html, parts } as Γ_perm's, each part's copies a basis of its
// subspace, a row per site and component (site j's x, y, z: rows 3j, 3j + 1, 3j + 2, on the setting's idealized
// axes, `axes`, the file's frame's directions of x, y, z); each column a pattern of moments. For orbits of at most
// MAGNETIC_MOST sites (the split's cost grows as the cube of three times their number).
//   displacement (the user's): Γ_disp = Γ_perm ⊗ the polar vector, as Γ_mag's, each column a pattern of displacements.
export function permutationRepresentations(structure, symmetry, { symprec = 1e-2 } = {}) {
  const places = structure.sites.map(() => null);
  let setting;
  try { setting = crystalPointGroup(structure, symmetry); } catch { return { html: {}, parts: {}, places, magnetic: { html: {}, parts: {} }, displacement: { html: {}, parts: {} }, axes: null }; }
  const { pointGroup, positions, lattice, axes, operations, centrings } = setting;
  const representative = pointGroup.elements.map(e => operations.find(op => op.R.flat().join() === e.rotation.flat().join()));
  const same = (p, q) => centrings.some(c => {
    const delta = la.sub(la.sub(p, q), c).map(x => x - Math.round(x));
    return la.norm(la.apply(la.transpose(lattice), delta)) < 2 * symprec;
  });
  const html = {}, partsOf = {};
  const vectorial = [['magnetic', pointGroup.standardMatrices()[AXIAL]], ['displacement', pointGroup.standardMatrices()[POLAR]]];
  const vectorParts = Object.fromEntries(vectorial.map(([name]) => [name, { html: {}, parts: {} }]));
  const rounded = basis => basis.map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0));
  // The point group's real irreps: each its characters (one per element), label, dimension and Σ χ² (|G|, or twice it
  // for a complex pair); from its regular representation, where every one of them is, made when first wanted.
  let realIrreps = null;
  const irreps = () => (realIrreps ??= (() => {
    const elements = pointGroup.elements.map(e => e.rotation);
    const index = new Map(elements.map((R, i) => [R.flat().join(), i]));
    const regular = elements.map(R => {
      const P = d.zeros(elements.length);
      elements.forEach((S, h) => { P[index.get(la.mul(R, S).flat().join())][h] = 1; });
      return P;
    });
    const found = new Map();
    for (const basis of irreducibleSubspaces(regular, { wholeGroup: true })) {
      const chi = regular.map(m => d.trace(d.restrict(m, basis)));
      const label = pointGroup.label(chi);
      if (!found.has(label)) found.set(label, { label, chi, dimension: Math.round(chi[pointGroup.identity]), norm: chi.reduce((sum, x) => sum + x * x, 0) });
    }
    return [...found.values()];
  })());
  for (const orbit of [...new Set(symmetry.orbits)].sort((p, q) => p - q)) {
    const sites = [];
    structure.sites.forEach((_, atom) => {
      if (symmetry.orbits[atom] !== orbit) return;
      let place = sites.findIndex(y => same(positions[atom], y));
      if (place < 0) { sites.push(positions[atom]); place = sites.length - 1; }
      places[atom] = place;
    });
    let matrices, found;
    try {
      matrices = representative.map(({ R, t }) => {
        const permutation = d.zeros(sites.length);
        sites.forEach((x, j) => {
          const image = la.add(la.apply(R, x), t);
          const i = sites.findIndex(y => same(image, y));
          if (i < 0) throw new Error('an operation does not permute the orbit');
          permutation[i][j] = 1;
        });
        return permutation;
      });
      found = irreducibleSubspaces(matrices, { wholeGroup: true }).map(basis => ({
        label: pointGroup.label(matrices.map(m => d.trace(d.restrict(m, basis)))), basis,
      }));
    } catch {
      continue;
    }
    const parts = [];
    for (const label of sortLabels([...new Set(found.map(f => f.label))])) {
      let copies = found.filter(f => f.label === label).map(f => f.basis);
      const part = { label: mullikenHtml(label), tex: label, dimension: copies[0][0].length };
      if (part.dimension > 1) {
        copies = standardCopies(copies, matrices, pointGroup);
        part.axes = axes.slice(0, part.dimension).map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0));
      }
      parts.push({ ...part, copies: copies.map(basis => basis.map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0))) });
    }
    html[orbit] = parts.map(part => (part.copies.length > 1 ? String(part.copies.length) : '') + part.label).join(' ⊕ ');
    partsOf[orbit] = parts;
    // Γ_mag and Γ_disp: the operations on a moment (an axial vector, A(g)) or a displacement (a polar one, the rotation
    // itself) at each site, P(g) ⊗ A(g). Each part counted from the characters, χ_P(g) tr A(g), against the group's real
    // irreps; its copies (the subspaces: the 3n × 3n split, as Γ_perm's) made only when one is first asked for (a part
    // pictured), the orbit's split once and kept. (Split at once for every orbit, they cost seconds where there are
    // dozens of orbits of a few dozen sites: the 230's #207, #211, #226, #228.)
    if (sites.length > MAGNETIC_MOST) continue;
    for (const [name, vector] of vectorial) {
      const chi = matrices.map((P, g) => d.trace(P) * d.trace(vector[g]));
      const counted = irreps().map(irrep => ({ ...irrep, count: Math.round(chi.reduce((sum, x, g) => sum + x * irrep.chi[g], 0) / irrep.norm) }))
        .filter(irrep => irrep.count > 0);
      if (!counted.length) continue;
      let split = null;
      const splitOf = () => (split ??= (() => {
        try {
          const big = matrices.map((P, g) => kron(P, vector[g]));
          return irreducibleSubspaces(big, { wholeGroup: true }).map(basis => ({ label: pointGroup.label(big.map(m => d.trace(d.restrict(m, basis)))), basis: rounded(basis) }));
        } catch { return []; }  // (no copies to picture)
      })());
      const parts = sortLabels(counted.map(irrep => irrep.label)).map(label => {
        const { count, dimension } = counted.find(irrep => irrep.label === label);
        const copies = new Array(count);
        for (let k = 0; k < count; k++) Object.defineProperty(copies, k, { enumerable: true, get: () => splitOf().filter(f => f.label === label)[k]?.basis });
        return { label: mullikenHtml(label), tex: label, dimension, copies };
      });
      vectorParts[name].html[orbit] = parts.map(part => (part.copies.length > 1 ? String(part.copies.length) : '') + part.label).join(' ⊕ ');
      vectorParts[name].parts[orbit] = parts;
    }
  }
  const frame = axes.map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0));
  return { html, parts: partsOf, places, ...vectorParts, axes: frame };
}

// One irrep's copies (each an orthonormal basis, site by site) on the irrep's standard basis: the functions of the
// first of a polar vector (x, y, z), an axial one, a quadrupole (3z² − r², x² − y², yz, zx, xy) and a quadrupole odd under
// inversion to hold it once, in the idealized frame, so that each element acts on every copy by those functions'
// matrices (the arrows of a polar irrep are a field of polar vectors the group leaves alone). A copy is fixed by its
// first site's vector, which that site's group leaves alone: the copies are the orbit's pictures of the first site's
// invariant directions, as near the axes as can be. The copies as they were where none of the four holds the irrep
// once, or the result is not theirs.
function standardCopies(copies, matrices, pointGroup) {
  const n = copies[0].length, dimension = copies[0][0].length;
  const chi = matrices.map(m => d.trace(d.restrict(m, copies[0])));
  const kind = Math.round(chi.reduce((sum, x) => sum + x * x, 0) / chi.length);  // 1: real type; 2: a complex pair
  const standard = pointGroup.standardMatrices();
  const quadrupole = standard[QUADRUPOLE].map(m => QUADRUPOLE_ORDER.map(i => QUADRUPOLE_ORDER.map(j => m[i][j])));
  const odd = quadrupole.map((m, g) => d.scale(m, Math.sign(la.det(pointGroup.elements[g].cartesian))));
  for (const rho of [standard[POLAR], standard[AXIAL], quadrupole, odd]) {
    const size = rho[0].length;
    let projector = d.zeros(size);
    rho.forEach((m, g) => { projector = d.add(projector, d.scale(m, chi[g])); });
    projector = d.scale(projector, dimension / kind / chi.length);  // onto the irrep's part of rho
    if (Math.round(d.trace(projector)) !== dimension) continue;  // not there, or more than once
    const symmetric = d.scale(d.add(projector, d.transpose(projector)), 0.5);
    const { values, vectors } = d.eigh(symmetric);
    const functions = alignedBasis(d.transpose(vectors.filter((_, i) => values[i] > 0.5)));
    const reference = rho.map(m => d.restrict(m, functions));
    const stabiliser = reference.filter((_, g) => matrices[g][0][0] === 1);
    const fixed = d.scale(stabiliser.reduce((sum, m) => d.add(sum, m), d.zeros(dimension)), 1 / stabiliser.length);
    const own = d.eigh(d.scale(d.add(fixed, d.transpose(fixed)), 0.5));
    const kept = own.vectors.filter((_, i) => own.values[i] > 0.5);
    if (kept.length !== kind * copies.length) break;
    const directions = d.transpose(alignedBasis(d.transpose(kept))).slice(0, copies.length);
    const mover = Array.from({ length: n }, (_, s) => matrices.findIndex(p => p[s][0] === 1));  // the first site to each
    const out = directions.map(v => mover.map(g => d.apply(reference[g], v).map(x => x * Math.sqrt(dimension / n))));
    const acts = out.every(b => matrices.every((m, g) => d.close(d.restrict(m, b), reference[g], 1e-6)));
    const span = list => list.reduce((sum, b) => d.add(sum, d.multiply(b, d.transpose(b))), d.zeros(n));
    if (acts && d.close(span(out), span(copies), 1e-6)) return out;
    break;
  }
  return copies;
}
