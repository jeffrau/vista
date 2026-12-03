// Wyckoff positions, assigned by vista itself, and its rule for the letters among equivalent descriptions.
//
// A structure's Wyckoff letters are defined only up to the group's normalizer: an origin shift t that maps the group
// onto itself ({R|τ} → {R|τ + (1 − R) t}, again an operation of the group) describes the same structure with other
// letters (16c and 16d in Fd-3m; 2c and 2d in P6_3/mmc). Libraries choose among them arbitrarily (moyo's and spglib's
// differ in 130 of 2,306 MAGNDATA structures). vista's rule (crystal.js; SETTINGS.md): in the crystal's setting, its
// standard one nearest the file's own cell, the file's own origin, where it is one the normalizer allows (the
// structure as its authors describe it; to within the crystal's translations, its centrings too); otherwise, of the
// origins the normalizer's translations allow, the one whose letters, sorted, come first in the alphabet. Over MAGNDATA
// (tools/sweep-symmetry.mjs) it changes moyo's letters in 150 of 2,309 structures and agrees with spglib's in 2,163 of
// 2,306 (the earliest letters alone: 523 and 1,778).
import * as la from '../math/linalg.js';
import { parseOperation } from '../io/symop.js';

const wrap = x => x - Math.floor(x);

// A Wyckoff position's coordinate triplet ("x,-x+1/2,1/4", "2x,x,0") as x = M p + c, p its free parameters.
export function parseTriplet(text) {
  const { R, t } = parseOperation(text);
  return { M: R, c: t };
}

// The translations of the normalizer, modulo the centrings: shifts t (on a grid of 1/24, which holds them all) with
// (1 − R) t a centring translation, modulo the lattice, for every operation. Along a direction the normalizer holds
// whole (a polar axis, or any in P1), shifts change no letter, and only the zero shift is kept.
export function normalizerTranslations(operations, centrings) {
  const rotations = [...new Map(operations.map(op => [op.R.flat().join(), op.R])).values()];
  const isCentring = v => centrings.some(c => v.every((x, k) => Math.abs(wrap(x - c[k] + 1e-9) - 1e-9) < 1e-6));
  const inNormalizer = t => rotations.every(R => isCentring(la.sub(t, la.apply(R, t))));
  const N = 24;
  const free = [0, 1, 2].map(k => inNormalizer([0, 1, 2].map(j => (j === k ? 1 / (5 * N) : 0))));  // (off the grid: continuous)
  const steps = free.map(f => (f ? [0] : [...Array(N).keys()]));
  const found = [];
  for (const i of steps[0]) for (const j of steps[1]) for (const k of steps[2]) {
    const t = [i / N, j / N, k / N];
    if (!inNormalizer(t)) continue;
    if (found.some(u => isCentring(la.sub(t, u)))) continue;  // the same shift, a centring apart
    found.push(t);
  }
  return found;
}

// The Wyckoff position of a point of the standard setting, among those of the given multiplicity (the point's orbit's,
// in the conventional cell; all if none is given), the one of least multiplicity whose coordinates reach some image of
// the point, to within `tol` (Å, in the conventional cell `lattice`, rows).
export function wyckoffOf(xs, operations, positions, lattice, tol, multiplicity = null) {
  const L = la.transpose(lattice);  // columns: the conventional edges
  const images = operations.map(({ R, t }) => la.add(la.apply(R, xs), t));
  const candidates = positions.filter(p => multiplicity === null || p.multiplicity === multiplicity)
    .sort((p, q) => p.multiplicity - q.multiplicity);
  // The nearest of the positions of least multiplicity that reach it (a site within the tolerance of two mirrors' planes
  // at once is on the nearer).
  let found = null;
  for (const position of candidates) {
    if (found && position.multiplicity > found.position.multiplicity) break;
    const { M, c } = position.triplet;
    const LM = la.mul(L, M);  // the free directions, Cartesian
    // Least squares in the free parameters: (LM)ᵀ LM p = (LM)ᵀ L d, by the eigenvectors of the Gram matrix.
    const { values, vectors } = la.symmetricEigen(la.mul(la.transpose(LM), LM));
    const largest = Math.max(...values, 1e-12);
    const solve = b => vectors.reduce((p, v, n) => (values[n] > 1e-9 * largest && values[n] > 1e-12
      ? la.add(p, la.scale(v, la.dot(v, b) / values[n])) : p), [0, 0, 0]);
    for (const y of images) {
      const d0 = la.sub(y, c).map(x => x - Math.round(x));  // (the free parameters take up whole cells along them)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
        const target = la.apply(L, la.sub(d0, [a, b, e]));
        const p = solve(la.apply(la.transpose(LM), target));
        const residual = la.norm(la.sub(target, la.apply(LM, p)));
        if (residual < tol && (!found || residual < found.residual)) found = { position, residual };
      }
    }
  }
  return found?.position ?? null;
}

// The shift vista's rule chooses for a set of orbits' representatives (standard coordinates, each with its orbit's
// multiplicity), and the letters it gives them: { shift, letters }. The letters sorted, earliest first; a tie, the
// origin nearest the file's own (`distance(t)`, Å), so a file already in the standard setting keeps its description;
// then the letters in the file's order. A representative no position reaches (not to happen) counts as last.
export function earliestLetters(representatives, operations, positions, lattice, translations, tol, distance = () => 0) {
  let best = null;
  for (const t of translations) {
    const letters = representatives.map(({ xs, multiplicity }) =>
      wyckoffOf(la.add(xs, t), operations, positions, lattice, tol, multiplicity)?.letter ?? '~');
    const candidate = { shift: t, letters, sorted: [...letters].sort().join(''), away: distance(t), order: letters.join('') };
    if (!best || candidate.sorted < best.sorted || (candidate.sorted === best.sorted
      && (candidate.away < best.away - 1e-6 || (Math.abs(candidate.away - best.away) <= 1e-6 && candidate.order < best.order)))) {
      best = candidate;
    }
  }
  return best;
}
