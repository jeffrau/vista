// The propagation vectors Q of a magnetic structure (find-gamma's crystal_wavevectors and _weights, spinrep/content.py
// and web/kspace.py): the wavevectors of the crystal's lattice at which the moments have Fourier weight, each star of
// them under the crystal's point group, and the structure's weight on each arm.
//
// The crystal's translations in the file's cell (a magnetic cell holds several) permute the sites; each character
// e^{−2πi k·t} of that finite group of translations is a k, and the moments' Fourier component there is
// m_i(k) = (1/N) Σ_t e^{−2πi k·t} m_{p_t(i)}. Over all k the weights Σ_i |m_i(k)|² add up to Σ_i |m_i|² (Parseval):
// each Q's share of the order, and the size of a moment at Q, √(its weight / the sites with a moment), in μB.
import * as la from '../math/linalg.js';
import { snapped } from './zone.js';

export const MOMENT_TOLERANCE = 0.01;  // μB, find-gamma's mag_symprec (its default, the tolerance in Å)

const wrap = x => x - Math.floor(x + 1e-9) + 0;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const denominator = x => {
  for (let q = 1; q <= 96; q++) if (Math.abs(Math.round(x * q) - x * q) < 1e-6 * q) return q;
  return 96;
};

// The crystal's translations within the file's cell (fractional, modulo the cell): the closure of the conventional
// cell's edges and centrings (P: the file's coordinates of the conventional edges, as columns).
export function cellTranslations(P, centrings) {
  const generators = [[1, 0, 0], [0, 1, 0], [0, 0, 1], ...centrings].map(v => la.apply(P, v).map(wrap));
  const key = t => t.map(x => Math.round(x * 96) % 96).join();
  const found = new Map([[key([0, 0, 0]), [0, 0, 0]]]);
  const queue = [[0, 0, 0]];
  while (queue.length) {
    const t = queue.shift();
    for (const g of generators) {
      const u = la.add(t, g).map(wrap);
      if (!found.has(key(u))) { found.set(key(u), u); queue.push(u); }
    }
  }
  return [...found.values()];
}

// The permutation t makes of the sites (x_i + t = x_p(i), the same species), within tol Å; null if there is none.
function permutation(structure, t, tol) {
  const A = la.transpose(structure.lattice);
  return structure.sites.map(site => {
    const x = la.add(site.position, t);
    let best = -1, bestDistance = Infinity;
    structure.sites.forEach((other, j) => {
      if (other.species !== site.species) return;
      const d = la.norm(la.apply(A, la.sub(x, other.position).map(v => v - Math.round(v))));
      if (d < bestDistance) [best, bestDistance] = [j, d];
    });
    return bestDistance <= tol ? best : -1;
  });
}

// The structure's wavevectors. zone: the crystal's Brillouin zone (src/kspace/zone.js); P: the file's coordinates of
// the zone's conventional edges (columns); centrings: the zone's, fractional. Returns null where a translation of the
// crystal does not map the sites onto themselves, else { weights: every k with its weight, stars: each star the
// structure has weight on, its arms in order, each { conventional, at (the image nearest Γ), images, label, present,
// weight, share } }.
export function propagationVectors(structure, zone, P, centrings, { symprec = 1e-2, momentTolerance = MOMENT_TOLERANCE } = {}) {
  if (!structure.sites.some(site => site.moment && la.norm(site.moment) > 0)) return null;
  const translations = cellTranslations(P, centrings);
  const permutations = translations.map(t => permutation(structure, t, 2 * symprec));
  if (permutations.some(p => p.includes(-1) || new Set(p).size !== p.length)) return null;
  const moments = structure.sites.map(site => site.moment ?? [0, 0, 0]);

  // Each character of the translations once: k in n³ (n the translations' common denominator), by its phases.
  const n = translations.flat().map(denominator).reduce((a, b) => a * b / gcd(a, b), 1);
  const characters = new Map();
  for (let h = 0; h < n; h++) for (let k = 0; k < n; k++) for (let l = 0; l < n; l++) {
    const phases = translations.map(t => (((Math.round((h * t[0] + k * t[1] + l * t[2]) * n) % n) + n) % n)).join();
    if (!characters.has(phases)) characters.set(phases, [h, k, l]);
  }
  const toConventional = k => la.apply(la.transpose(P), k);  // k · x_file = (Pᵀ k) · x
  const weights = [];
  for (const k of characters.values()) {
    const fourier = moments.map((_, i) => {
      const re = [0, 0, 0], im = [0, 0, 0];
      translations.forEach((t, a) => {
        const phase = -2 * Math.PI * la.dot(k, t);
        const m = moments[permutations[a][i]];
        for (let c = 0; c < 3; c++) { re[c] += Math.cos(phase) * m[c] / translations.length; im[c] += Math.sin(phase) * m[c] / translations.length; }
      });
      return la.dot(re, re) + la.dot(im, im);
    });
    weights.push({ conventional: reduce(zone, snapped(toConventional(k))), strongest: Math.sqrt(Math.max(...fourier)), weight: fourier.reduce((a, b) => a + b, 0) });
  }

  // The stars the structure has weight on (each first found in the characters' order), each arm reduced.
  const found = weights.filter(w => w.strongest > 0.5 * momentTolerance);
  const equivalent = (p, q) => zone.contains(zone.cartesian(la.sub(p, q)));
  const carrying = moments.filter(m => la.norm(m) > 0).length;
  const total = moments.reduce((sum, m) => sum + la.dot(m, m), 0);
  const stars = [];
  for (const k of found) {
    if (stars.some(star => star.some(arm => equivalent(arm.conventional, k.conventional)))) continue;
    const arms = [];
    for (const r of zone.rotations) {
      const image = snapped(zone.conventionalOf(la.apply(r, zone.cartesian(k.conventional))));
      if (!arms.some(arm => equivalent(arm, image))) arms.push(reduce(zone, image));
    }
    stars.push(arms.map(conventional => {
      const atGamma = zone.contains(zone.cartesian(conventional));
      const vector = atGamma ? [0, 0, 0] : conventional;
      const share = weights.filter(w => equivalent(w.conventional, vector)).reduce((sum, w) => sum + w.weight, 0);
      const present = found.some(w => equivalent(w.conventional, vector));
      return {
        conventional: vector, label: atGamma ? '' : zone.letter(vector) ?? '', at: zone.fold(vector), images: zone.images(vector), present,
        ...(present && carrying && total > 0 ? { weight: Math.sqrt(share / carrying), share: share / total } : {}),
      };
    }));
  }
  // Where the moments repeat with the crystal's lattice (Q = 0 alone), no Q is shown (as find-gamma).
  return { weights, stars: stars.every(star => star.every(arm => !arm.label && arm.conventional.every(x => x === 0))) ? [] : stars };
}

// The shortest representative of k (conventional) modulo the reciprocal lattice, ties to the lexicographically largest
// (find-gamma's reduce_kvector, here in the zone's ideal metric).
function reduce(zone, k) {
  const base = k.map(Math.round);
  const before = (p, q) => {  // the keys compared in order: the first that differs decides
    const n = p.findIndex((x, i) => x !== q[i]);
    return n >= 0 && p[n] < q[n];
  };
  let best = null, bestKey = null;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) {
    const shift = la.add(base, [i, j, l]);
    if (!zone.contains(zone.cartesian(shift))) continue;
    const candidate = la.sub(k, shift);
    const g = zone.cartesian(candidate);
    const key = [Math.round(la.dot(g, g) * 1e8) / 1e8, ...candidate.map(x => -Math.round(x * 1e8) / 1e8)];
    if (!bestKey || before(key, bestKey)) [best, bestKey] = [candidate, key];
  }
  return best.map(x => (Math.abs(x) < 1e-9 ? 0 : x));
}
