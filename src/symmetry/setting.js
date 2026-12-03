// The standard setting of a space group nearest a given cell (SETTINGS.md): the one search that both the crystal's
// setting (crystal.js) and the spin group's (spin-symbol.js) make.
//
// moyo gives one standard description of a group, x = Q0 x_s + s0 (x the file's fractions; in it the group's
// operations are the tables', `standard`: [{ R, t }]). Another, x_s = R (y + u), R whole numbers of determinant 1, is
// standard too where the operations written in y about u are the tables' again: each R⁻¹ W R a rotation of the group,
// and R⁻¹ t − t′ − (1 − W′) u a centring, t′ the tables' translation for W′ = R⁻¹ W R. Then x = Q y + s, Q = Q0 R and
// s = s0 + Q u. Such R are the linear parts of the group's affine normalizer: in a cubic, hexagonal, trigonal or
// tetragonal group they are rotations of the lattice; in an orthorhombic group they also relabel its axes (Pmmm's
// whatever lengths a, b and c have), and in a monoclinic one they also choose another of its cells (P2₁/c's a, b, c − a
// as well as a, b, c), which change the cell's shape. Both are standard settings, the group's symbol and its
// operations' names the same; the search here reaches those next to the file's own cell (it once kept the lattice's
// metric, and could not).
import * as la from '../math/linalg.js';

const ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const GRID = 24;  // (an origin's coordinates, in 24ths: every standard origin is on it)
const keyOf = R => R.flat().map(x => Math.round(x) + 0).join();
const whole = M => M.every(row => row.every(x => Math.abs(x - Math.round(x)) < 1e-6));
const rounded = M => M.map(row => row.map(x => Math.round(x) + 0));

// Every whole-number matrix with entries −1, 0 and 1 and determinant 1: the changes of axes searched, in a fixed order.
let changes = null;
function axesChanges() {
  if (changes) return changes;
  changes = [];
  for (let n = 0; n < 3 ** 9; n++) {
    const R = [0, 1, 2].map(i => [0, 1, 2].map(j => Math.floor(n / 3 ** (3 * i + j)) % 3 - 1));
    if (Math.round(la.det(R)) === 1) changes.push(R);
  }
  return changes;
}

// What a group's standard description allows: whether R carries its rotations onto themselves, and the origins u
// about which the description turned by R is the tables' again (the first on the grid, or all of them).
export function standardTurns(standard) {
  const pointOps = [...new Map(standard.map(({ R }) => [keyOf(R), R])).values()];
  const ownRotations = new Set(pointOps.map(keyOf));
  const centrings = standard.filter(({ R }) => keyOf(R) === keyOf(ONE)).map(({ t }) => t);
  const translationOf = new Map();
  for (const { R, t } of standard) if (!translationOf.has(keyOf(R))) translationOf.set(keyOf(R), t);
  // (the standard axes every rotation keeps: an origin may lie anywhere along them)
  const free = [0, 1, 2].map(k => pointOps.every(R => [0, 1, 2].every(i => Math.round(R[i][k]) === (i === k ? 1 : 0))));
  const normalizes = R => {
    const Rinv = la.inverse(R);
    return pointOps.every(W => { const M = la.mul(la.mul(Rinv, W), R); return whole(M) && ownRotations.has(keyOf(M)); });
  };
  // (in 24ths, whole numbers: a centring's key, and a translation's, modulo the cell)
  const mod24 = x => ((Math.round(x * GRID) % GRID) + GRID) % GRID;
  const isCentring = new Uint8Array(GRID ** 3);
  for (const c of centrings) isCentring[mod24(c[0]) * GRID * GRID + mod24(c[1]) * GRID + mod24(c[2])] = 1;
  const origins = (R, { all = false } = {}) => {
    if (!normalizes(R)) return [];
    const Rinv = la.inverse(R);
    const turned = standard.map(({ R: W, t }) => ({ W: rounded(la.mul(la.mul(Rinv, W), R)), t: la.apply(Rinv, t) }));
    // (each operation's condition, whole numbers: (D − (1 − W′) v) mod 24 a centring, D = 24 (R⁻¹ t − t′), u = v / 24;
    // the centrings' own first, which no origin changes)
    const conditions = turned.map(({ W, t }) => {
      const own = translationOf.get(keyOf(W));
      return { M: W.map((row, a) => row.map((x, b) => (a === b ? 1 : 0) - x)), D: t.map((x, k) => mod24(x - own[k])) };
    }).sort((p, q) => q.M.flat().every(x => x === 0) - p.M.flat().every(x => x === 0));
    const fits = (v0, v1, v2) => conditions.every(({ M, D }) => {
      const x = (((D[0] - M[0][0] * v0 - M[0][1] * v1 - M[0][2] * v2) % GRID) + GRID) % GRID;
      const y = (((D[1] - M[1][0] * v0 - M[1][1] * v1 - M[1][2] * v2) % GRID) + GRID) % GRID;
      const z = (((D[2] - M[2][0] * v0 - M[2][1] * v1 - M[2][2] * v2) % GRID) + GRID) % GRID;
      return isCentring[x * GRID * GRID + y * GRID + z] === 1;
    });
    // (one of the group's own rotations, with its translation t: about R⁻¹ t, the same description)
    if (!all && ownRotations.has(keyOf(R))) {
      const own = standard.find(op => keyOf(op.R) === keyOf(R)), u = la.apply(Rinv, own.t);
      const v = u.map(x => Math.round(x * GRID));
      if (v.every((x, k) => Math.abs(x - u[k] * GRID) < 1e-6) && fits(...v)) return [u];
    }
    const found = [];
    for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) for (let k = 0; k < GRID; k++) {
      if (!fits(i, j, k)) continue;
      found.push([i / GRID, j / GRID, k / GRID]);
      if (!all) return found;
    }
    return found;
  };
  return { pointOps, centrings, free, normalizes, origins };
}

// The turn { R, u } of moyo's description (Q0: its cell's edges in the file's fractions, columns) to the standard
// setting nearest the file's own cell (lattice: the file's edges, rows, Cartesian), or null where none is found:
//   1. the file's own axes, or whole fractions of them (a magnetic supercell's), where they are a standard setting:
//      the file's cell as its authors give it, whatever its shape;
//   2. else, of the standard settings reached from moyo's cell, or from the file's own (or its fractions), by a change
//      of axes with whole numbers −1, 0 and 1 (a rotation of the lattice, axes relabelled or reversed, an edge added to
//      another: a monoclinic group's next cell), the shortest (the edges' lengths summed: no longer than the shortest's
//      by more than 1%, so that cells alike but for a monoclinic angle a hair from 90° count as one length); of those,
//      the ones as near the file's as the nearest (the sum of the cosines of the angles between each edge and the
//      file's, to within 0.01: again cells alike but for an angle a hair from 90°); of those, the ones without an
//      acute angle, where there are any (the International Tables' convention: a monoclinic β obtuse, so that a
//      P2₁/c cell is a, b, c − a at 125° and not a, b, c + a at 55° whichever side of 90° the file's β falls); and of
//      those the nearest (equal: for the crystal the first found, moyo's cell's changes before the file's; for a spin
//      group's own setting, to within 1e-6, moyo's own cell first).
// Shortest first: of a P2₁/n file's cell (12.5, 13.1, 5.5 Å, β 96.7°), the cell a, b, c − a has its edges nearest the
// file's, but is 14.3 Å along c at β 157°; the cell −c, b, a + c (5.5, 13.1, 13.1 Å, β 108°) is the one taken. Of
// cells as short as each other, the nearest: P2₁/c's a, b, c − a for its a, −b, −a − c (b reversed, at β 90.18°, 10.03
// and 10.00 Å along c), an orthorhombic group's axes in the file's order. Every setting has the hand of moyo's cell
// (det R = 1): the file's own, a right-handed one.
export function nearestTurn(standard, Q0, lattice, { ties = 'found' } = {}) {
  const { normalizes, origins } = standardTurns(standard);
  const A = la.transpose(lattice);
  const edgesOf = Q => la.transpose(la.mul(A, Q));
  const cosines = edges => edges.reduce((sum, edge, i) => sum + la.dot(edge, lattice[i]) / (la.norm(edge) * la.norm(lattice[i])), 0);
  const seeds = [ONE];
  const cells = 1 / Math.abs(la.det(Q0)), parts = Math.round(cells);
  if (parts >= 1 && Math.abs(cells - parts) < 1e-6) {
    const Q0inv = la.inverse(Q0), divisors = [...Array(parts).keys()].map(n => n + 1).filter(n => parts % n === 0);
    for (const i of divisors) for (const j of divisors) for (const k of divisors) {
      if (i * j * k !== parts) continue;
      const R = la.mul(Q0inv, [[1 / i, 0, 0], [0, 1 / j, 0], [0, 0, 1 / k]]);
      if (!whole(R) || Math.round(la.det(R)) !== 1) continue;
      const Rw = rounded(R), [u] = origins(Rw);
      if (u) return { R: Rw, u };
      seeds.push(Rw);
    }
  }
  const seen = new Set(), candidates = [];
  for (const S of seeds) for (const E of ties === 'moyo' && S === ONE ? [ONE, ...axesChanges()] : axesChanges()) {
    const R = S === ONE ? E : rounded(la.mul(S, E)), key = keyOf(R);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!normalizes(R)) continue;
    const edges = edgesOf(la.mul(Q0, R));
    // (no acute angle: none under 90° by more than a file's cell may be off its group's, 0.3°)
    const square = [[0, 1], [0, 2], [1, 2]].every(([i, j]) => la.dot(edges[i], edges[j]) / (la.norm(edges[i]) * la.norm(edges[j])) < 5e-3);
    candidates.push({ R, index: candidates.length, length: edges.reduce((sum, edge) => sum + la.norm(edge), 0), score: cosines(edges), square });
  }
  if (!candidates.length) return null;
  // (the shortest that have an origin, to within 1%; the nearest of them, the first found of equally near ones)
  const byLength = [...candidates].sort((p, q) => p.length - q.length || p.index - q.index);
  const shortest = [];
  for (const candidate of byLength) {
    if (shortest.length && candidate.length > shortest[0].length * 1.01) break;
    const [u] = origins(candidate.R);
    if (u) shortest.push({ ...candidate, u });
  }
  if (!shortest.length) return null;
  const near = shortest.filter(c => c.score >= Math.max(...shortest.map(d => d.score)) - 0.01);
  const pool = near.some(c => c.square) ? near.filter(c => c.square) : near;
  const nearest = Math.max(...pool.map(c => c.score));
  const chosen = pool.filter(c => c.score >= nearest - (ties === 'moyo' ? 1e-6 : 0)).reduce((p, q) => (q.index < p.index ? q : p));
  return { R: chosen.R, u: chosen.u };
}

// Of a turned description's origins (us: each u, its own fractions), the one nearest the file's own origin, to within
// the group's translations (whole cells and centrings), and the file's own along a direction the group leaves free:
// as the shift s of x = Q y + s.
export function nearestOrigin(Q, s0, us, { centrings, free }, lattice) {
  const A = la.transpose(lattice), Qinv = la.inverse(Q), length = v => la.norm(la.apply(A, la.apply(Q, v)));
  let best = null;
  for (const u of us) {
    const sigma = la.apply(Qinv, la.add(s0, la.apply(Q, u))).map((x, k) => (free[k] ? 0 : x));
    for (const c of centrings) {
      const v = sigma.map((x, k) => { const w = x - c[k] - Math.round(x - c[k]); return Math.abs(w) < 1e-9 ? 0 : w; });
      if (!best || length(v) < length(best) - 1e-9) best = v;
    }
  }
  return la.apply(Q, best).map(x => (Math.abs(x) < 1e-12 ? 0 : x));
}
