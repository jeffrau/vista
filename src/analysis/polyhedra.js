// A coordination polyhedron's size and distortion, and its centre's bond-valence sum, as VESTA reports them (Momma and
// Izumi, 2011; its manual's §11.2):
//   volume      of the ligands' convex hull (Å³);
//   distortion  Baur's (1974) index, (1/n) Σ |lᵢ − l_av| / l_av, with lᵢ the bond lengths;
//   elongation  Robinson, Gibbs and Ribbe's (1971) quadratic elongation, (1/n) Σ (lᵢ / l₀)², with l₀ the centre-to-vertex
//               distance of the regular polyhedron of the same volume: for tetrahedra and octahedra only;
//   variance    their bond-angle variance, Σ (θᵢ − θ₀)² / (m − 1) (degrees²), over the 6 angles of a tetrahedron (θ₀ =
//               109.47°) or the 12 between neighbouring ligands of an octahedron (θ₀ = 90°);
//   econ        Hoppe's (1979) effective coordination number, Σ exp(1 − (lᵢ / l_av)⁶), with l_av his weighted mean
//               length, l_av = Σ lᵢ wᵢ / Σ wᵢ, wᵢ = exp(1 − (lᵢ / l_av)⁶), found by iteration from the shortest.
import * as la from '../math/linalg.js';
import { BVPARM } from './bvparm.js';

const TOLERANCE = 1e-6;  // Å: points this close to a face's plane are on it

// The volume of the convex hull of `points` (Å³), 0 when they are flat: each face (a plane every point is on one side
// of) as a polygon, its area times its height above the points' centroid over three.
export function hullVolume(points) {
  const n = points.length;
  if (n < 4) return 0;
  const centroid = la.scale(points.reduce((sum, p) => la.add(sum, p), [0, 0, 0]), 1 / n);
  const faces = [];
  let volume = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let normal = la.cross(la.sub(points[j], points[i]), la.sub(points[k], points[i]));
    const size = la.norm(normal);
    if (size < 1e-9) continue;
    normal = la.scale(normal, 1 / size);
    const offset = la.dot(normal, points[i]);
    const sides = points.map(p => la.dot(normal, p) - offset);
    if (sides.every(d => d <= TOLERANCE)) { /* outward already */ } else if (sides.every(d => d >= -TOLERANCE)) {
      normal = la.scale(normal, -1);
    } else continue;
    const on = points.filter(p => Math.abs(la.dot(normal, p) - la.dot(normal, points[i])) <= TOLERANCE);
    const key = on.map(p => points.indexOf(p)).sort((x, y) => x - y).join();
    if (faces.includes(key)) continue;
    faces.push(key);
    // The polygon's area: its points in order round their middle, as a fan of triangles.
    const middle = la.scale(on.reduce((sum, p) => la.add(sum, p), [0, 0, 0]), 1 / on.length);
    const u = la.sub(on[0], middle), v = la.cross(normal, u);
    const around = [...on].sort((p, q) => Math.atan2(la.dot(la.sub(p, middle), v), la.dot(la.sub(p, middle), u))
      - Math.atan2(la.dot(la.sub(q, middle), v), la.dot(la.sub(q, middle), u)));
    let area = 0;
    for (let m = 1; m + 1 < around.length; m++) area += la.norm(la.cross(la.sub(around[m], around[0]), la.sub(around[m + 1], around[0]))) / 2;
    volume += area * Math.abs(la.dot(normal, points[i]) - la.dot(normal, centroid)) / 3;
  }
  return volume;
}

const REGULAR = {  // the regular polyhedron's volume over l₀³, and its ideal bond angle (degrees), by coordination
  4: { volume: 8 / (9 * Math.sqrt(3)), angle: Math.acos(-1 / 3) * 180 / Math.PI, angles: 6 },
  6: { volume: 4 / 3, angle: 90, angles: 12 },
};

// offsets: the ligands' positions from the centre (Cartesian, Å). Null for fewer than two ligands.
export function polyhedronMeasures(offsets) {
  const n = offsets.length;
  if (n < 2) return null;
  const lengths = offsets.map(la.norm);
  const mean = lengths.reduce((sum, l) => sum + l, 0) / n;
  const volume = hullVolume(offsets);
  const result = { count: n, volume: volume > 1e-6 ? volume : null, distortion: lengths.reduce((sum, l) => sum + Math.abs(l - mean), 0) / (n * mean) };
  const regular = REGULAR[n];
  if (regular && result.volume) {
    const l0 = Math.cbrt(result.volume / regular.volume);
    result.elongation = lengths.reduce((sum, l) => sum + (l / l0) ** 2, 0) / n;
    // The angles between ligands: all six of a tetrahedron's; the twelve smallest of an octahedron's fifteen (its three
    // across, near 180°, left out).
    const angles = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      angles.push(Math.acos(Math.max(-1, Math.min(1, la.dot(offsets[i], offsets[j]) / (lengths[i] * lengths[j])))) * 180 / Math.PI);
    }
    angles.sort((x, y) => x - y);
    const used = angles.slice(0, regular.angles);
    result.variance = used.reduce((sum, a) => sum + (a - regular.angle) ** 2, 0) / (used.length - 1);
  }
  let weighted = Math.min(...lengths);
  for (let step = 0; step < 100; step++) {
    const weights = lengths.map(l => Math.exp(1 - (l / weighted) ** 6));
    const next = lengths.reduce((sum, l, i) => sum + l * weights[i], 0) / weights.reduce((sum, w) => sum + w, 0);
    if (Math.abs(next - weighted) < 1e-10) { weighted = next; break; }
    weighted = next;
  }
  result.econ = lengths.reduce((sum, l) => sum + Math.exp(1 - (l / weighted) ** 6), 0);
  return result;
}

// The elements of ligands, and how far from its centre a ligand may be (Å): the viewer's defaults (its Ligands and
// Cutoff), and the bonds of a valence inferred where the file gives none.
export const LIGANDS = new Set(['N', 'P', 'As', 'O', 'S', 'Se', 'Te', 'F', 'Cl', 'Br', 'I']);
export const REACH = 3.3;

// The usual valence of an anion, where the file gives none.
export const ANION_VALENCE = { O: -2, S: -2, Se: -2, Te: -2, F: -1, Cl: -1, Br: -1, I: -1, N: -3, P: -3, As: -3, Sb: -3, C: -4, H: -1 };

// The table's first (most reliable) R0 and B for a cation of `element` and valence v (9: the table's "not given")
// bonded to an anion of `anion` and valence a; null if it has none.
export function bondParameters(element, v, anion, a = ANION_VALENCE[anion]) {
  const row = BVPARM.find(r => r[0] === element && r[1] === v && r[2] === anion && (a === undefined || r[3] === a));
  return row ? { R0: row[4], B: row[5], reference: row[6] } : null;
}

// A cation's bond-valence sum, Σ exp((R0 − R)/B), over bonds [{element, valence (or null), distance}]. With its
// valence known (from the file), that valence's parameters; else, of the valences the table has for every bond, the
// one whose sum comes nearest to it. Null when the table has no valence for all its bonds.
export function bondValenceSum(element, valence, bonds) {
  if (!bonds.length) return null;
  const candidates = valence ? [valence]
    : [...new Set(BVPARM.filter(r => r[0] === element && r[1] > 0 && r[1] !== 9).map(r => r[1]))].sort((x, y) => x - y);
  let best = null;
  for (const v of candidates) {
    let sum = 0;
    for (const bond of bonds) {
      const p = bondParameters(element, v, bond.element, bond.valence ?? undefined) ?? bondParameters(element, v, bond.element);
      if (!p) { sum = NaN; break; }
      sum += Math.exp((p.R0 - bond.distance) / p.B);
    }
    if (!Number.isFinite(sum)) continue;
    if (!best || Math.abs(sum - v) < Math.abs(best.sum - best.valence)) best = { sum, valence: v, inferred: !valence };
  }
  return best;
}

// Each site's valence where the file gives none, as the atom card infers it (bondValenceSum's nearest): a site of one
// element, not a ligand's, over its bonds to the ligands within REACH (sites of one LIGANDS element, without a moment);
// null where the file gives one, or nothing is found (no ligands, no parameters). Sites as src/io/structure.js has them.
export function inferredValences({ lattice, sites }, reach = REACH) {
  const cartesian = x => la.add(la.add(la.scale(lattice[0], x[0]), la.scale(lattice[1], x[1])), la.scale(lattice[2], x[2]));
  const reciprocal = la.transpose(la.inverse(lattice));
  const span = reciprocal.map(b => Math.max(1, Math.ceil(reach * la.norm(b))));
  const shifts = [];
  for (let i = -span[0]; i <= span[0]; i++) for (let j = -span[1]; j <= span[1]; j++) for (let k = -span[2]; k <= span[2]; k++) shifts.push(cartesian([i, j, k]));
  const single = site => (site.elements.length === 1 ? site.elements[0].element : null);
  const ligands = sites.filter(site => LIGANDS.has(single(site)) && !(site.moment && la.norm(site.moment) > 1e-8))
    .map(site => ({ element: single(site), valence: site.oxidation ?? null, at: cartesian(site.position) }));
  return sites.map(site => {
    const element = single(site);
    if (site.oxidation || !element || LIGANDS.has(element) || !ligands.length) return null;
    const at = cartesian(site.position), bonds = [];
    for (const ligand of ligands) for (const shift of shifts) {
      const distance = la.norm(la.sub(la.add(ligand.at, shift), at));
      if (distance > 0.3 && distance < reach) bonds.push({ element: ligand.element, valence: ligand.valence, distance });
    }
    return bondValenceSum(element, null, bonds)?.valence ?? null;
  });
}
