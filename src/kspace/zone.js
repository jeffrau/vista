// The first Brillouin zone of a crystal's lattice, with CDML's points and lines of symmetry (find-gamma's _Zone,
// web/kspace.py). The zone is the Wigner–Seitz cell of the reciprocal lattice of the (centred) lattice, given by the
// conventional cell of the group's ITA standard setting (rows, Cartesian, the file's frame and real metric) and its
// centrings (fractional). Every k is Cartesian in Å⁻¹ without the 2π, or in conventional reciprocal coordinates
// ("conventional"), as the table writes it; a point of symmetry is drawn at its image nearest Γ. (Kept unrounded:
// a point rounded to 1e-6 Å⁻¹ is off the lattice by up to 1.2e-5 along Cr2O3's 13.6 Å axis, past the test's 1e-5.)
//
// In place of Qhull: the zone is where k·g ≤ |g|²/2 for the Voronoi-relevant g (at most 14), those that are, with −g,
// the only shortest vectors of their class modulo 2L; its corners are where three of those planes meet.
import * as la from '../math/linalg.js';
import { pointGroup } from '../symmetry/pointgroups.js';
import { LATTICE, SETS } from './cdml.js';

export const GREEK = { GM: 'Γ', DT: 'Δ', LD: 'Λ', SM: 'Σ' };
export const R_GROUPS = new Set([146, 148, 155, 160, 161, 166, 167]);  // (their zones on rhombohedral axes too)

const parse = text => {
  const [p, q = '1'] = String(text).split('/');
  return Number(p) / Number(q);
};
const round = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits + 0;
const times = (row, M) => [0, 1, 2].map(j => row[0] * M[0][j] + row[1] * M[1][j] + row[2] * M[2][j]);  // row · M

// A coordinate as the nearest fraction up to 48ths where it is within 1e-4 of one, as the reports write them.
export function snapped(conventional) {
  return conventional.map(x => {
    let best = x, error = Infinity;
    for (let q = 1; q <= 48; q++) {
      const p = Math.round(x * q);
      if (Math.abs(p / q - x) < error - 1e-12) [best, error] = [p / q, Math.abs(p / q - x)];
    }
    return error < 1e-4 ? best : x;
  });
}

// A standard primitive cell for each centring (rows: fractional coordinates of the conventional cell), as the
// International Tables choose them; R in hexagonal axes, obverse or reverse.
const PRIMITIVE = [
  [[1, 0, 0], [0, 1 / 2, 1 / 2], [0, -1 / 2, 1 / 2]],
  [[1 / 2, 0, 1 / 2], [0, 1, 0], [-1 / 2, 0, 1 / 2]],
  [[1 / 2, 1 / 2, 0], [-1 / 2, 1 / 2, 0], [0, 0, 1]],
  [[-1 / 2, 1 / 2, 1 / 2], [1 / 2, -1 / 2, 1 / 2], [1 / 2, 1 / 2, -1 / 2]],
  [[0, 1 / 2, 1 / 2], [1 / 2, 0, 1 / 2], [1 / 2, 1 / 2, 0]],
  [[2 / 3, 1 / 3, 1 / 3], [-1 / 3, 1 / 3, 1 / 3], [-1 / 3, -2 / 3, 1 / 3]],
  [[1 / 3, 2 / 3, 1 / 3], [1 / 3, -1 / 3, 1 / 3], [-2 / 3, -1 / 3, 1 / 3]],
];

// The zone of a lattice: lattice (conventional cell, rows, Cartesian), centrings (fractional, 0 included or not),
// number (the space group's, for its CDML set), rotations (the group's point operations, Cartesian, each once).
export function brillouinZone({ lattice, centrings = [[0, 0, 0]], number = null, rotations = null }) {
  const reciprocal = la.transpose(la.inverse(lattice));  // rows b_j with a_i · b_j = δ_ij (no 2π)
  const toConventional = la.transpose(lattice);  // k · L^T: conventional reciprocal coordinates (h_i = k · a_i)
  const cartesian = conventional => times(conventional, reciprocal);
  const conventionalOf = k => times(k, toConventional);
  const turns = rotations?.length ? rotations : [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];

  const integral = x => Math.abs(x - Math.round(x)) < 1e-5;
  const contains = k => {  // a Cartesian vector of the reciprocal lattice: integer coordinates, integer on each centring
    const h = conventionalOf(k);
    return h.every(integral) && centrings.every(c => integral(la.dot(h, c)));
  };

  // The reciprocal lattice within twice its longest conventional vector of Γ, which holds every neighbour whose plane
  // bounds the zone (h_i = g · a_i, so |h_i| ≤ r |a_i|), however elongated the cell.
  const radius = 2 * Math.max(...reciprocal.map(la.norm));
  const ranges = lattice.map(a => Math.ceil(radius * la.norm(a)));
  const points = [];
  for (let h = -ranges[0]; h <= ranges[0]; h++) for (let k = -ranges[1]; k <= ranges[1]; k++) for (let l = -ranges[2]; l <= ranges[2]; l++) {
    if (!centrings.every(c => integral(h * c[0] + k * c[1] + l * c[2]))) continue;
    const g = cartesian([h, k, l]);
    if (la.norm(g) <= radius + 1e-9) points.push(g);
  }
  const scale = radius * radius;

  // The faces: the Voronoi-relevant g (strictly the shortest of their class modulo 2L, with −g).
  const nonzero = points.filter(g => la.norm(g) > 1e-9);
  const relevant = nonzero.filter(g => {
    const n = la.dot(g, g);
    return !nonzero.some(h => la.norm(la.sub(h, g)) > 1e-9 && la.norm(la.add(h, g)) > 1e-9
      && la.dot(h, h) <= n + 1e-9 * scale && contains(la.scale(la.sub(h, g), 0.5)));
  });
  const onFace = (v, g) => Math.abs(la.dot(v, g) - la.dot(g, g) / 2) < 1e-9 * scale;
  const vertices = [];
  for (let i = 0; i < relevant.length; i++) for (let j = i + 1; j < relevant.length; j++) for (let k = j + 1; k < relevant.length; k++) {
    const M = [relevant[i], relevant[j], relevant[k]];
    if (Math.abs(la.det(M)) < 1e-12 * scale ** 1.5) continue;
    const v = la.apply(la.inverse(M), M.map(g => la.dot(g, g) / 2));
    if (relevant.every(g => la.dot(v, g) <= la.dot(g, g) / 2 + 1e-9 * scale) && !vertices.some(w => la.norm(la.sub(v, w)) < 1e-7 * radius)) vertices.push(v);
  }
  // Each edge: its two ends and the outward normals of its two faces (the lattice points they bisect toward), so that
  // the drawing can tell an edge at the back (both faces turned away) from one in front.
  const edges = [];
  for (let i = 0; i < relevant.length; i++) for (let j = i + 1; j < relevant.length; j++) {
    const shared = vertices.filter(v => onFace(v, relevant[i]) && onFace(v, relevant[j]));
    if (shared.length === 2) edges.push([shared[0], shared[1], relevant[i], relevant[j]]);
  }

  // A point (conventional coordinates) at its image nearest Γ (ties to the lexicographically largest image), and
  // every image that near (one inside the zone, several on its surface: L and −L on opposite faces).
  const imagesOf = conventional => {
    const k = cartesian(conventional);
    return points.map(g => la.sub(k, g));
  };
  const fold = conventional => {
    let best = null, bestNorm = Infinity;
    for (const image of imagesOf(conventional)) {
      const n = round(la.norm(image), 9);
      if (n < bestNorm || (n === bestNorm && larger(image, best))) [best, bestNorm] = [image, n];
    }
    return best;
  };
  const images = conventional => {
    const all = imagesOf(conventional);
    const norms = all.map(la.norm);
    const nearest = Math.min(...norms);
    return all.filter((_, i) => norms[i] < nearest + 1e-6 * Math.max(1, nearest) + 1e-9);
  };

  const set = number ? SETS[LATTICE[number]] ?? [] : [];
  const name = label => GREEK[label] ?? label;

  // The points of symmetry (no free parameter), each at its image nearest Γ.
  const symmetryPoints = set.filter(entry => entry.length === 2).map(([label, k]) => {
    const vector = k.map(parse);
    return { label: name(label), at: fold(vector), conventional: vector };
  });

  // The letter of the point of symmetry a vector (conventional) is on, up to the group's rotations and the reciprocal
  // lattice; null off them, and at Γ.
  const letter = conventional => {
    const k = cartesian(conventional);
    for (const point of symmetryPoints) {
      if (turns.some(r => contains(la.sub(la.apply(r, point.at), k)))) return point.label === 'Γ' ? null : point.label;
    }
    return null;
  };

  // A wavevector's little co-group (the rotations that keep it, up to the reciprocal lattice: fixed, and the group
  // they make), its star (each arm at its images nearest Γ) and the size of the star.
  const describe = image => {
    const k = image;
    const fixed = turns.filter(r => contains(la.sub(la.apply(r, k), k)));
    const arms = [];
    for (const r of turns) {
      const arm = la.apply(r, k);
      if (!arms.some(other => contains(la.sub(arm, other)))) arms.push(arm);
    }
    const star = arms.map(arm => {
      const found = images(snapped(conventionalOf(arm)));  // (the rotations are rounded: snapped, its images tie again)
      return { conventional: snapped(conventionalOf(found[0])), images: found };
    });
    return { arms: arms.length, cogroup: pointGroup(fixed), fixed, star };
  };
  for (const point of symmetryPoints) Object.assign(point, describe(point.at));

  // The lines of symmetry (one free parameter), each its segment in the zone: from its point, moved into the zone,
  // along its direction to the zone's surface, or against it where that leaves the zone at once; then ended at the
  // first point of symmetry it meets (any image of any point's star: Q, which ISO-IR starts at a W, would otherwise
  // cross the hexagonal face through its centre L to the other W). Δ runs from Γ to X; a line on a face along it.
  const lines = [];
  for (const entry of set.filter(e => e.length === 4)) {
    const [label, k0, direction, parameter] = entry;
    const along = direction.map(parse);
    const d0 = cartesian(along);
    const start = fold(k0.map(parse));
    for (const sign of [1, -1]) {
      const d = la.scale(d0, sign);
      const reach = nonzero.filter(g => la.dot(d, g) > 1e-9).map(g => (la.dot(g, g) / 2 - la.dot(start, g)) / la.dot(d, g));
      const t = reach.length ? Math.min(...reach) : 0;
      if (t <= 1e-6) continue;
      let end = la.add(start, la.scale(d, t));
      const span = la.sub(end, start), length = la.dot(span, span);
      let cut = 1;
      for (const point of symmetryPoints) for (const star of point.star) for (const image of star.images) {
        const offset = la.sub(image, start);
        const u = la.dot(offset, span) / length;
        if (u > 1e-6 && u < cut - 1e-6 && la.norm(la.sub(offset, la.scale(span, u))) < 1e-6 * Math.max(1, Math.sqrt(length))) cut = u;
      }
      end = la.add(start, la.scale(span, cut));
      const middle = la.scale(la.add(start, end), 0.5);
      const fixed = turns.filter(r => contains(la.sub(la.apply(r, middle), middle)));
      lines.push({
        label: name(label), parameter, ends: [start, end], extent: t * cut,
        origin: snapped(conventionalOf(start)), direction: along.map(x => sign * x + 0), cogroup: pointGroup(fixed), fixed,
      });
      break;
    }
  }

  // The zone's corners: each with its card, and the letter of the point of symmetry it is (up to the group's
  // rotations and the reciprocal lattice), and whether it is another arm of that point's star than the one listed.
  const ends = [];
  for (const edge of edges) for (const end of edge.slice(0, 2)) if (!ends.some(e => la.norm(la.sub(e, end)) < 1e-6)) ends.push(end);
  const corners = ends.map(at => {
    const label = letter(snapped(conventionalOf(at))) ?? '';
    const listed = symmetryPoints.find(point => point.label === label);
    return { at, label, arm: Boolean(listed) && !contains(la.sub(at, listed.at)), ...describe(at) };
  });

  // A primitive basis of the reciprocal lattice, as rows of integer conventional coordinates: the reciprocal of the
  // standard primitive cell of the lattice's centring (the identity for a primitive lattice).
  const primitive = (() => {
    const others = centrings.filter(c => c.some(x => Math.abs(x - Math.round(x)) > 1e-4));
    for (const cell of PRIMITIVE) {
      if (Math.abs(Math.abs(la.det(cell)) - 1 / (others.length + 1)) > 1e-6) continue;
      const inverse = la.inverse(cell);
      if (others.every(c => times(c, inverse).every(x => Math.abs(x - Math.round(x)) < 1e-4))) return la.transpose(inverse).map(row => row.map(Math.round));
    }
    return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  })();

  return {
    reciprocal, centrings, number, rhombohedral: R_GROUPS.has(number), edges, points: symmetryPoints, lines, corners,
    primitive, cartesian, conventionalOf, contains, fold, images, letter, describe, lattice: points, rotations: turns,
  };
}

function larger(p, q) {  // lexicographically, at 1e-9
  for (let i = 0; i < 3; i++) {
    const [a, b] = [round(p[i], 9), round(q[i], 9)];
    if (a !== b) return a > b;
  }
  return false;
}
