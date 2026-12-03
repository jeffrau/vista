// The spin space group's operations (N12, SPIN-PLAN.md; documented for other users, its checks and its limits, in
// SPINSPG-PORT.md): every operation [U‖R|t] of the crystal's space group G₀ (moyo's,
// from the atoms alone) that carries the moments onto themselves after one turn U ∈ O(3) of spin space, the same for
// every atom. spinspg's method (0.3.2, as Find Γ vendors it: core.get_spin_symmetry, group.get_primitive_spin_symmetry,
// spin.get_spin_only_group and solve_procrustes; Copyright (c) 2022 Kohei Shinohara, BSD 3-Clause: LICENSE-spinspg.txt,
// beside this file), on vista's moyo. Each operation of G₀ in the file's cell is tried as it
// is (crystalOperationsInFile: every translation of the crystal's lattice there), which is the set spinspg gives back in
// its input cell, without its primitive cell or its Hermite normal form.
//
// U is the paper's representative ("Spin Space Symmetry Without Spin Space Groups", eqs. collinear-gamma and
// coplanar-gamma), so that the page shows what Find Γ shows: Γ(g) 1 for collinear order (−1: time reversal; spinspg
// takes the mirror through the axis instead, a spin-only operation away); diag(Γ(g), det Γ(g)) about the plane's normal
// for coplanar order (spinspg's own choice); Γ(g) for non-coplanar order. U is Cartesian, in the file's frame, as the
// moments are; a moment turns as m → U m, whatever R does (spin and space apart).
/*! The spin space group's operations: after spinspg 0.3.2. Copyright (c) 2022, Kohei Shinohara. BSD 3-Clause License: src/symmetry/LICENSE-spinspg.txt */
import * as la from '../math/linalg.js';
import { siteFinder } from './magnetic.js';

export const MOMENT_TOLERANCE = 0.01;  // μB: Find Γ's (its symprec, spinspg's mag_symprec)

const unit = v => la.scale(v, 1 / la.norm(v));
const outer = (u, v) => u.map(x => v.map(y => x * y));
const plus = (P, Q) => P.map((row, i) => row.map((x, j) => x + Q[i][j]));
const ZERO = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
// (a direction's sign fixed: its first component of any size positive, so that its name does not flip)
const oriented = v => { const first = v.find(x => Math.abs(x) > 1e-6) ?? 1; return first < 0 ? la.scale(v, -1) : v; };

// The spin-only group, spinspg's way: nonmagnetic (no moment past the tolerance), collinear (every moment within half
// the tolerance of one line; axis: the line), coplanar (of one plane; axis: its normal), or non-coplanar; the line and
// the plane from the eigenvectors of Σ m mᵀ, its largest and its smallest.
export function spinOnlyGroup(moments, tolerance = MOMENT_TOLERANCE) {
  if (!moments.length || Math.max(...moments.map(m => la.norm(m))) < tolerance) return { kind: 'nonmagnetic', axis: null };
  const S = moments.reduce((sum, m) => plus(sum, outer(m, m)), ZERO);
  const { vectors } = la.symmetricEigen(S);  // (ascending)
  const line = unit(vectors[2]);
  if (moments.every(m => 2 * la.norm(la.sub(m, la.scale(line, la.dot(m, line)))) < tolerance)) return { kind: 'collinear', axis: oriented(line) };
  const normal = unit(vectors[0]);
  if (moments.every(m => 2 * Math.abs(la.dot(m, normal)) < tolerance)) return { kind: 'coplanar', axis: oriented(normal) };
  return { kind: 'noncoplanar', axis: null };
}

// Two directions across n, and n: a right-handed frame (columns e₁, e₂, n), e₁ along the Cartesian axis farthest from n.
function frameAbout(n) {
  const axis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].reduce((p, q) => (Math.abs(la.dot(q, n)) < Math.abs(la.dot(p, n)) ? q : p));
  const e1 = unit(la.sub(axis, la.scale(n, la.dot(axis, n)))), e2 = la.cross(n, e1);
  return [e1, e2, n];
}

// The U ∈ O(3) that takes the moments a onto b best (the orthogonal Procrustes problem, argmin Σ |U aᵢ − bᵢ|²), as the
// order's representative: ±1 (collinear); the best rotation or reflection of the plane, then det of it along the normal
// (coplanar: a 2 × 2 problem, in closed form); the polar factor of M = Σ bᵢ aᵢᵀ, M (MᵀM)^−½ (non-coplanar: M is then of
// full rank).
export function procrustes(only, a, b) {
  if (only.kind === 'collinear') {
    const n = only.axis, sign = a.reduce((sum, m, i) => sum + la.dot(m, n) * la.dot(b[i], n), 0) < 0 ? -1 : 1;
    return ONE.map(row => row.map(x => x * sign));
  }
  if (only.kind === 'coplanar') {
    const [e1, e2, n] = frameAbout(only.axis);
    let [p, q, r, s] = [0, 0, 0, 0];  // M = Σ b aᵀ in the plane's frame: [[p, q], [r, s]]
    a.forEach((m, i) => {
      const [x, y] = [la.dot(m, e1), la.dot(m, e2)], [u, v] = [la.dot(b[i], e1), la.dot(b[i], e2)];
      p += u * x; q += u * y; r += v * x; s += v * y;
    });
    // (the nearest rotation, by θ, and the nearest reflection, across the line at φ/2: whichever lies nearer M)
    const turn = Math.hypot(p + s, r - q), across = Math.hypot(p - s, q + r);
    const G = turn >= across
      ? (() => { const t = Math.atan2(r - q, p + s); return [[Math.cos(t), -Math.sin(t)], [Math.sin(t), Math.cos(t)]]; })()
      : (() => { const f = Math.atan2(q + r, p - s); return [[Math.cos(f), Math.sin(f)], [Math.sin(f), -Math.cos(f)]]; })();
    const det = G[0][0] * G[1][1] - G[0][1] * G[1][0];
    const E = la.transpose([e1, e2, n]);  // (columns e₁, e₂, n)
    return la.mul(la.mul(E, [[G[0][0], G[0][1], 0], [G[1][0], G[1][1], 0], [0, 0, Math.sign(det)]]), la.transpose(E));
  }
  const M = a.reduce((sum, m, i) => plus(sum, outer(b[i], m)), ZERO);
  return la.mul(M, la.symmetricPower(la.mul(la.transpose(M), M), -0.5));
}

// The spin group of `structure` ({ lattice, sites [{ position, species, occupancy, moment }] }: the file's fractions,
// Cartesian μB) among `candidates` ({ R, t }, the file's fractions: crystalOperationsInFile's, with `all`): { spinOnly,
// operations [{ R, t, U }] }; null where it has no moments.
//   - The translations first (R = 1): the spin translations τ, each with its U_τ.
//   - Then each rotation R once: its candidates tried until one, (R, t₀), is an operation with U₀; then every
//     (R, t₀ + τ) is, with U_τ U₀, and no other (G's translations are a normal subgroup): one full check to a rotation.
//   - A candidate's U is found from a few atoms whose moments span the order's (the largest, then the most across it,
//     then the most across those two, as many as the order spans), then every atom checked against it, the largest
//     moments first, the first that fails ending the candidate (an atom without a moment never fails: a crystal's
//     operation takes it to a like atom); U then the best for all (procrustes). Where those few are only weakly across one another
//     (a canted order's: NiF₂'s moments 0.03 μB from antiparallel), U is found from every atom at once instead.
//   - A candidate whose R does not keep the file's lattice (a cell of less symmetry than the crystal's: a monoclinic
//     magnetic cell of a hexagonal crystal) is checked on one cell only where it takes the cell's edges to translations
//     that keep every moment (U = 1), so that the cells beyond fare as this one does: the rest need not.
export function spinSymmetry(structure, candidates, { symprec = 0.01, tolerance = MOMENT_TOLERANCE } = {}) {
  const { sites } = structure;
  const moments = sites.map(site => site.moment ?? [0, 0, 0]);
  const only = spinOnlyGroup(moments, tolerance);
  if (only.kind === 'nonmagnetic') return null;
  const find = siteFinder(structure, symprec);
  // (the atoms that fix U, and how far across one another their moments are, at least)
  const span = { collinear: 1, coplanar: 2, noncoplanar: 3 }[only.kind];
  const indices = moments.map((_, i) => i);
  const most = score => indices.reduce((best, i) => (score(i) > score(best) ? i : best), 0);
  const keys = [most(i => la.norm(moments[i]))];
  const first = moments[keys[0]];
  let across = la.norm(first);
  if (span >= 2) {
    const off = i => la.norm(la.cross(first, moments[i])) / la.norm(first);
    keys.push(most(off));
    across = Math.min(across, off(keys[1]));
  }
  if (span === 3) {
    const plane = la.cross(first, moments[keys[1]]), off = i => Math.abs(la.dot(plane, moments[i])) / la.norm(plane);
    keys.push(most(off));
    across = Math.min(across, off(keys[2]));
  }
  const weak = across < 10 * tolerance;
  const order = [...indices].sort((p, q) => la.norm(moments[q]) - la.norm(moments[p]));  // (the largest moments first)
  const carrying = order.filter(i => la.norm(moments[i]) > 0), bare = order.filter(i => !(la.norm(moments[i]) > 0));
  const isWhole = R => R.every(row => row.every(x => Math.abs(x - Math.round(x)) < 1e-6));
  const wrapKey = v => v.map(x => { const w = x - Math.floor(x); return Math.round((w > 1 - 1e-6 ? 0 : w) * 1e4) % 1e4; }).join();
  const isOne = U => U.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-6));
  const test = ({ R, t }) => {
    const image = i => find(sites[i], la.add(la.apply(R, sites[i].position), t));
    let U = null;
    if (!weak) {
      const fixed = keys.map(image);
      if (fixed.some(j => j < 0)) return null;
      U = procrustes(only, keys.map(i => moments[i]), fixed.map(j => moments[j]));
    }
    // (the atoms with moments first, then U from them all; those without last, their images' moments within the
    // tolerance of none)
    const images = [];
    for (const i of carrying) {
      const j = image(i);
      if (j < 0 || (U && la.norm(la.sub(la.apply(U, moments[i]), moments[j])) > tolerance)) return null;
      images[i] = j;
    }
    const best = procrustes(only, carrying.map(i => moments[i]), carrying.map(i => moments[images[i]]));
    if (!carrying.every(i => la.norm(la.sub(la.apply(best, moments[i]), moments[images[i]])) < tolerance)) return null;
    for (const i of bare) {
      const j = image(i);
      if (j < 0 || la.norm(moments[j]) > tolerance) return null;
    }
    return best;
  };
  const operations = [];
  // (the translations first: the spin translations, and those that keep every moment, U = 1, the magnetic lattice's)
  const spinTranslations = [], magnetic = new Set();
  for (const op of candidates.filter(({ R }) => isOne(R))) {
    const U = test(op);
    if (!U) continue;
    spinTranslations.push({ t: op.t, U });
    operations.push({ ...op, U });
    if (isOne(U)) magnetic.add(wrapKey(op.t));
  }
  const byRotation = new Map();
  for (const op of candidates) {
    if (isOne(op.R)) continue;
    const key = op.R.flat().map(x => Math.round(x * 1e6)).join();
    if (!byRotation.has(key)) byRotation.set(key, []);
    byRotation.get(key).push(op);
  }
  for (const list of byRotation.values()) {
    const R = list[0].R;
    if (!isWhole(R) && ![0, 1, 2].every(j => {
      const edge = R.map(row => row[j]);
      return edge.every(x => Math.abs(x - Math.round(x)) < 1e-6) || magnetic.has(wrapKey(edge));
    })) continue;
    for (const op of list) {
      const U = test(op);
      if (!U) continue;
      // (its coset: (R, t₀ + τ), U_τ U₀, for every spin translation τ)
      for (const tau of spinTranslations) operations.push({ R, t: la.add(op.t, tau.t).map(x => { const w = x - Math.floor(x); return w > 1 - 1e-9 ? 0 : w; }), U: la.mul(tau.U, U) });
      break;
    }
  }
  return { spinOnly: only, operations };
}

// The spin-only operation the page shows for collinear and coplanar order (Find Γ's web/viewer3d.py, spin_only): a half
// turn of spin space about an axis across the order, then time reversal, R(π)T, with g the identity; as U writes it
// (time reversal −1), −R(π) = 1 − 2 n nᵀ, which fixes every moment. About the coplanar plane's normal; for collinear
// order about the Cartesian axis farthest from the moments' line, made perpendicular to it (written ⊥). null otherwise.
export function spinOnlyOperation(only) {
  if (only?.kind !== 'collinear' && only?.kind !== 'coplanar') return null;
  const n = only.kind === 'coplanar' ? only.axis : frameAbout(only.axis)[0];
  return { axis: n, U: ONE.map((row, i) => row.map((x, j) => x - 2 * n[i] * n[j])), across: only.kind === 'collinear' };
}

// U named as an operation of spin space, as the point operations are named, by the frame's Cartesian axes (Find Γ's
// web/viewer3d.py, spin_name, and its notation.point_latex for the international form): 1, \bar{1} (−1: time
// reversal), C_{nα} (with its sense for n > 2), σ_α, S_{nα}; international 1, \bar{1}, n^{±}_{α}, m_{α}, \bar{n}^{±}_{α};
// the axis α (x, y, z, or [uvw] in the frame's axes) left out where it is no simple direction. A turn by a multiple of
// 2π/n other than ±1 is written C_{n}^{k} (Schoenflies' power). frame: the axes it is named by (rows), Cartesian.
// The page names U on the axes of the cell its list is written in instead (spin-symbol.js's spinPartNames, since 11
// November: SETTINGS.md); this stays for a frame given outright (SPIN-PLAN.md: Find Γ's N̂ᵢ).
const ROTOINVERSION = { 6: 3, 4: 4, 3: 6 };
const OPPOSITE = { '+': '-', '-': '+' };
function simpleDirection(v) {  // (as small whole numbers, first nonzero positive: Find Γ's _simple_direction)
  const largest = Math.max(...v.map(Math.abs));
  const w = v.map(x => x / largest);
  for (let k = 1; k <= 6; k++) {
    const n = w.map(x => x * k);
    if (n.every(x => Math.abs(x - Math.round(x)) < 3e-3)) {
      const r = n.map(Math.round);
      const g = r.reduce((p, x) => { let [a, b] = [Math.abs(p), Math.abs(x)]; while (b) [a, b] = [b, a % b]; return a; }, 0);
      const reduced = r.map(x => x / g);
      return reduced.find(x => x !== 0) < 0 ? reduced.map(x => -x + 0) : reduced;
    }
  }
  return null;
}
const axisName = d => {
  const key = d.join();
  if (key === '0,0,1') return 'z';
  if (key === '1,0,0') return 'x';
  if (key === '0,1,0') return 'y';
  return `[${d.map(x => (x < 0 ? `\\bar{${-x}}` : `${x}`)).join('')}]`;
};
const axial = w => [w[2][1] - w[1][2], w[0][2] - w[2][0], w[1][0] - w[0][1]];
// (a rotation's axis and angle: its axis the eigenvector of eigenvalue 1, its sense the axial vector's)
function axisAngle(W) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (W[0][0] + W[1][1] + W[2][2] - 1) / 2)));
  const { vectors, values } = la.symmetricEigen(plus(W, la.transpose(W)).map(row => row.map(x => x / 2)));
  let n = vectors[values.reduce((best, x, i) => (Math.abs(x - 1) < Math.abs(values[best] - 1) ? i : best), 0)];
  const ax = axial(W);
  if (la.norm(ax) > 1e-9 && la.dot(ax, n) < 0) n = la.scale(n, -1);
  return [unit(n), angle];
}
export function spinNames(U, frame = ONE) {
  const W = la.mul(la.mul(frame, U), la.transpose(frame));
  const det = la.det(W) > 0 ? 1 : -1;
  const proper = W.map(row => row.map(x => x * det));
  const [n, angle] = axisAngle(proper);
  if (angle < 0.02) return det > 0 ? { schoenflies: '1', international: '1' } : { schoenflies: '\\bar{1}', international: '\\bar{1}' };
  // (a rotation, or an improper one: σ_n R_n(α), a mirror where α = 0)
  let kind = 'C', alpha = angle, w = proper, axis = n;
  if (det < 0) {
    const reflection = ONE.map((row, i) => row.map((x, j) => x - 2 * n[i] * n[j]));
    const inPlane = la.mul(reflection, W);
    [axis, alpha] = axisAngle(inPlane);
    if (alpha < 0.05) { kind = 'σ'; axis = n; } else { kind = 'S'; w = inPlane; }
  }
  const simple = simpleDirection(axis);
  const along = simple ? unit(simple) : oriented(axis);
  const a = simple ? axisName(simple) : '';
  if (kind === 'σ') return { schoenflies: a ? `\\sigma_{${a}}` : '\\sigma', international: a ? `m_{${a}}` : 'm' };
  // (its order n, and its power k: the least n ≤ 24 with n α a whole number k of turns)
  const turns = alpha / (2 * Math.PI);
  let order = Math.round(1 / turns), power = 1;
  for (let m = 2; m <= 24; m++) {
    const k = Math.round(m * turns);
    if (k && Math.abs(m * turns - k) < 2e-3) { order = m; power = k; break; }
  }
  const sense = order > 2 ? (la.dot(axial(w), along) > 0 ? '+' : '-') : '';
  const sub = a ? `_{${a}}` : '';
  if (kind === 'C') {
    if (power > 1) return { schoenflies: `C_{${order}${a}}^{${power}}`, international: `${order}^{${power}}${sub}` };
    return { schoenflies: `C_{${order}${a}}${sense ? `^{${sense}}` : ''}`, international: `${order}${sense ? `^{${sense}}` : ''}${sub}` };
  }
  const schoenflies = `S_{${order}${a}}${sense ? `^{${sense}}` : ''}`;
  return { schoenflies, international: ROTOINVERSION[order] ? `\\bar{${ROTOINVERSION[order]}}^{${OPPOSITE[sense] ?? ''}}${sub}` : schoenflies };
}
