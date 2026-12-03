// A slab's geometry (BRAINSTORMING's A5): the part of a crystal between two planes (hkl), a right prism over a
// parallelogram of the plane's own lattice. A point's height above the plane through the origin, in units of the
// planes' spacing d = 1 / |h a* + k b* + l c*|, is hx + ky + lz (x, y, z its fractions of the cell): the cells' range
// along c from 0 to 1/2 is the slab (001) from 0 to 1/2. Lattices are rows a, b, c (Cartesian, Å). Nothing drawn here.
import * as la from '../math/linalg.js';

const gcd = (m, n) => { [m, n] = [Math.abs(m), Math.abs(n)]; while (n) [m, n] = [n, m % n]; return m; };
const positive = t => (t.find(x => x !== 0) < 0 ? t.map(x => -x || 0) : t.map(x => x || 0));  // (t and −t: one, its first index not zero positive; no −0)

// Miller indices from three numbers as typed: whole, not all zero; else null.
export function millerIndices(values) {
  if (values.length !== 3 || !values.every(Number.isFinite)) return null;
  const whole = values.map(v => Math.round(v) || 0);
  return values.every((v, i) => Math.abs(v - whole[i]) < 1e-9) && whole.some(x => x !== 0) ? whole : null;
}

// p and q with m p + n q = gcd(m, n) (Euclid's, extended).
function bezout(m, n) {
  let [r0, r1, p0, p1, q0, q1] = [Math.abs(m), Math.abs(n), 1, 0, 0, 1];
  while (r1) {
    const t = Math.floor(r0 / r1);
    [r0, r1, p0, p1, q0, q1] = [r1, r0 - t * r1, p1, p0 - t * p1, q1, q0 - t * q1];
  }
  return [Math.sign(m) * p0 || 0, Math.sign(n) * q0 || 0];
}

// The plane's two lattice vectors [uvw] (whole numbers with hu + kv + lw = 0): a basis of the cell's lattice vectors
// that lie in the plane, the shortest there are (Lagrange's reduction, by their lengths in Å), each with its first index
// that is not zero positive, in the order that is right-handed about the normal h a* + k b* + l c*. (001): [100], [010].
export function planeVectors(lattice, hkl) {
  const common = hkl.reduce(gcd, 0);
  const [h, k, l] = hkl.map(x => x / common);
  // A basis of the whole solutions: u = [k, −h, 0] / f and v = [−lp, −lq, f], f = gcd(h, k) = hp + kq (u × v = −(h, k, l)).
  let u = [1, 0, 0], v = [0, 1, 0];
  if (h || k) {
    const f = gcd(h, k), [p, q] = bezout(h, k);
    [u, v] = [[k / f, -h / f, 0], [-l * p, -l * q, f]];
  }
  const A = la.transpose(lattice), length = t => la.norm(la.apply(A, t));
  for (let turn = 0; turn < 100; turn++) {
    if (length(v) < length(u) - 1e-9) [u, v] = [v, u];
    const share = la.dot(la.apply(A, u), la.apply(A, v)) / length(u) ** 2;
    if (Math.abs(share) <= 0.5 + 1e-9) break;  // (v as short as it can be: no nearer a multiple of u)
    v = la.sub(v, la.scale(u, Math.round(share)));
  }
  [u, v] = [positive(u), positive(v)];
  const normal = la.apply(la.inverse(lattice), [h, k, l]);  // h a* + k b* + l c* (a_i · a*_j = δ_ij)
  return la.dot(la.cross(la.apply(A, u), la.apply(A, v)), normal) > 0 ? [u, v] : [v, u];
}

// The slab's frame for a plane: its two lattice vectors (u, v: whole numbers), the planes' spacing d (Å, for the indices
// as given: (002)'s is half (001)'s), how many spacings the crystal repeats in along the normal (period: the indices'
// common factor), and the frame's three edges (Cartesian): u, v, and the normal, d long. A point α u + β v + s × the
// third is s spacings above the plane through the origin.
export function slabFrame(lattice, hkl) {
  const normal = la.apply(la.inverse(lattice), hkl);
  const d = 1 / la.norm(normal);
  const [u, v] = planeVectors(lattice, hkl);
  const A = la.transpose(lattice);
  return { hkl: [...hkl], u, v, d, period: hkl.reduce(gcd, 0), edges: [la.apply(A, u), la.apply(A, v), la.scale(normal, d * d)] };
}

// The planes of atoms along the normal, over one period: each height (in d, from 0 up to the period) where atoms lie,
// with how many of each species there in a cell of the plane (counts: Map, species -> number). Atoms within `apart` Å
// of each other along the normal are one plane, at their mean height. sites: [{ frac, species }], every atom of the cell.
export function atomPlanes(sites, { hkl, d, period }, apart = 0.05) {
  const within = apart / d;
  const heights = sites.map(site => {
    const s = hkl[0] * site.frac[0] + hkl[1] * site.frac[1] + hkl[2] * site.frac[2];
    return { s: s - period * Math.floor(s / period), species: site.species };
  }).sort((p, q) => p.s - q.s);
  const groups = [];
  for (const atom of heights) {
    const last = groups[groups.length - 1];
    if (last && atom.s - last[last.length - 1].s < within) last.push(atom);
    else groups.push([atom]);
  }
  // (the last plane and the first, one across the period's end)
  if (groups.length > 1 && groups[0][0].s + period - groups[groups.length - 1].at(-1).s < within) {
    groups[0] = [...groups.pop().map(atom => ({ ...atom, s: atom.s - period })), ...groups[0]];
  }
  return groups.map(group => {
    const counts = new Map();
    for (const { species } of group) counts.set(species, (counts.get(species) ?? 0) + 1);
    const mean = group.reduce((sum, atom) => sum + atom.s, 0) / group.length;
    return { s: mean - period * Math.floor(mean / period), counts };
  }).sort((p, q) => p.s - q.s);
}

// The gaps between the planes of atoms, over one period: each gap's middle (in d, from 0 up to the period) and its
// width (in d), in order of height. One plane alone: one gap, the whole period wide.
export function gaps(planes, period) {
  return planes.map((plane, n) => {
    const next = n + 1 < planes.length ? planes[n + 1].s : planes[0].s + period;
    const middle = (plane.s + next) / 2;
    return { middle: middle - period * Math.floor(middle / period), width: next - plane.s };
  }).sort((p, q) => p.middle - q.middle);
}

// The plane (hkl) normal to a direction (Cartesian): its indices whole and the least there are, the first that is not
// zero positive; null where none are small (up to `most`). A lattice's symmetry axes all have one.
export function planeNormalTo(lattice, direction, most = 12) {
  const f = lattice.map(row => la.dot(row, direction));  // (h, k, l) ∝ (n · a, n · b, n · c)
  const largest = Math.max(...f.map(Math.abs));
  if (!(largest > 1e-12)) return null;
  for (let k = 1; k <= most; k++) {
    const scaled = f.map(x => (k * x) / largest);
    if (scaled.every(x => Math.abs(x - Math.round(x)) < 2e-3)) {
      const whole = scaled.map(Math.round), common = whole.reduce(gcd, 0);
      return positive(whole.map(x => x / common));
    }
  }
  return null;
}
