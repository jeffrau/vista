// A point group's character table (src/groups/tables.js: Bilbao's single-valued irreps, Koster's double-valued, his
// labels; the real single-valued ones named as the rest of vista names them, PointGroup.label), its direct products and
// symmetric and antisymmetric squares, and the irreps of a group restricted to a subgroup (a crystal's to a site's).
// A group is found among the tables' 37 settings as it is, or turned onto one (a site group in its local axes: C2 about
// z, Bilbao's about y), its principal axis onto the setting's, as ITA writes both. Each operation's lift to SU(2) is
// vista's: cos(θ/2) − i sin(θ/2) n·σ, its proper part a rotation through θ in (−π, π] about n, the axis as ITA writes
// it (the first nonzero lattice index positive; the inversion acting as 1), so that a twofold rotation is lifted
// through +π; the double-valued characters are Koster's, on his unbarred lift of each operation, which the tables say
// for each (koster: +1 vista's lift, −1 the other).
import { TABLES } from './tables.js';
import { PointGroup, mullikenTex } from './pointgroup.js';

const C = (re, im = 0) => [re, im];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const conj = p => [p[0], -p[1]];
const scale = (p, s) => [p[0] * s, p[1] * s];
const near = (p, q, tol = 1e-6) => Math.abs(p[0] - q[0]) < tol && Math.abs(p[1] - q[1]) < tol;
const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const mul3 = (a, b) => a.map(row => [0, 1, 2].map(j => row.reduce((s, x, k) => s + x * b[k][j], 0)));
const transpose = m => [0, 1, 2].map(i => [0, 1, 2].map(j => m[j][i]));
const keyOf = W => W.flat().map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join();

// 2 × 2 complex matrices, [[a, b], [c, d]] of [re, im].
const mm = (A, B) => [0, 1].map(i => [0, 1].map(j => add(mul(A[i][0], B[0][j]), mul(A[i][1], B[1][j]))));
const dagger = A => [[conj(A[0][0]), conj(A[1][0])], [conj(A[0][1]), conj(A[1][1])]];
const negate = A => A.map(row => row.map(z => scale(z, -1)));
const same = (A, B) => A.every((row, i) => row.every((z, j) => near(z, B[i][j])));
const ONE = [[C(1), C(0)], [C(0), C(1)]];
function su2(theta, n) {  // cos(θ/2) − i sin(θ/2) n·σ
  const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
  return [[C(c, -s * n[2]), C(-s * n[1], -s * n[0])], [C(s * n[1], -s * n[0]), C(c, s * n[2])]];
}

// The unit Cartesian vector of lattice indices (lattice: rows).
const along = (indices, lattice) => {
  const v = [0, 1, 2].map(k => indices.reduce((sum, u, i) => sum + u * lattice[i][k], 0));
  const norm = Math.hypot(...v);
  return v.map(x => x / norm);
};
// A PointGroup element's lift (src/groups/pointgroup.js: its Cartesian matrix and its axis's lattice indices), in the
// group's lattice.
export function liftOf(element, lattice) {
  const P = element.proper ? element.cartesian : element.cartesian.map(row => row.map(x => -x));
  const trace = P[0][0] + P[1][1] + P[2][2];
  if (trace > 3 - 1e-9 || !element.axis) return ONE;
  const n = along(element.axis, lattice);
  const axial = [P[2][1] - P[1][2], P[0][2] - P[2][0], P[1][0] - P[0][1]];
  const s = (axial[0] * n[0] + axial[1] * n[1] + axial[2] * n[2]) / 2, c = (trace - 1) / 2;
  let theta = Math.atan2(s, c);
  if (Math.abs(Math.abs(theta) - Math.PI) < 1e-6) theta = Math.PI;
  return su2(theta, n);
}
// A proper rotation matrix's lift (either: conjugation does not mind).
function liftOfMatrix(R) {
  const trace = R[0][0] + R[1][1] + R[2][2];
  const w = Math.sqrt(Math.max(0, 1 + trace)) / 2;
  let q;
  if (w > 1e-6) q = [w, (R[2][1] - R[1][2]) / (4 * w), (R[0][2] - R[2][0]) / (4 * w), (R[1][0] - R[0][1]) / (4 * w)];
  else {  // (a half turn: its axis from R + 1)
    const k = [0, 1, 2].reduce((best, i) => (R[i][i] > R[best][best] ? i : best), 0);
    const v = [0, 1, 2].map(i => R[i][k] + (i === k ? 1 : 0));
    const norm = Math.hypot(...v);
    q = [0, ...v.map(x => x / norm)];
  }
  const s = Math.hypot(q[1], q[2], q[3]);
  if (s < 1e-12) return ONE;
  return su2(2 * Math.atan2(s, q[0]), [q[1] / s, q[2] / s, q[3] / s]);
}

// The turns a group may need onto a setting: the cube's 24 rotations, and the hexagon's (about z by 30° steps, and those
// after a half turn about x); the identity first.
const TURNS = (() => {
  const out = [];
  for (const p of [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]]) {
    for (let signs = 0; signs < 8; signs++) {
      const Q = p.map((j, i) => [0, 1, 2].map(k => (k === j ? ((signs >> i) & 1 ? -1 : 1) : 0)));
      if (det3(Q) > 0) out.push(Q);
    }
  }
  for (let k = 1; k < 12; k++) {
    const c = Math.cos(k * Math.PI / 6), s = Math.sin(k * Math.PI / 6);
    const Rz = [[c, -s, 0], [s, c, 0], [0, 0, 1]];
    out.push(Rz, mul3(Rz, [[1, 0, 0], [0, -1, 0], [0, 0, -1]]));
  }
  return out;
})();

const HEXAGONAL = new Set(['C3', 'S6', 'D3', 'C3v', 'D3d', 'C6', 'C3h', 'C6h', 'D6', 'C6v', 'D3h', 'D6h']);
// A setting as a PointGroup: its elements' table operations, and each operation's class and Koster sign.
const settings = new Map();
function setting(iuc) {
  if (!settings.has(iuc)) {
    const table = TABLES[iuc];
    const hexagonal = HEXAGONAL.has(table.schoenflies);
    const lattice = hexagonal ? [[1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const ops = table.ops.map(op => { const v = op.split(',').map(Number); return [v.slice(0, 3), v.slice(3, 6), v.slice(6)]; });
    const group = new PointGroup(ops, lattice, table.schoenflies, { orthogonal: !hexagonal });
    const op = [];
    table.ops.forEach((key, o) => { op[group.index.get(key)] = o; });
    const where = new Map(group.elements.map((e, i) => [keyOf(e.cartesian), i]));
    settings.set(iuc, { table, group, op, where, lifts: group.elements.map(e => liftOf(e, lattice)) });
  }
  return settings.get(iuc);
}
// A group's principal element: its proper rotation of the highest order, else a mirror (ITA's axis).
const principalOf = group => {
  const proper = group.elements.filter(e => e.proper && e.axis);
  if (proper.length) return proper.reduce((p, q) => (q.angle < p.angle - 1e-9 ? q : p));
  return group.elements.find(e => e.axis) ?? null;
};

// The order a table's single-valued rows take, as the books set them: g before u, ′ before ″, then A, B, E, T, each by
// its number, ¹E before ²E.
function mullikenKey(tex) {
  const m = tex.match(/^(?:\{\}\^\{(\d)\})?([ABET])(?:_\{(\d*)([gu]?)\})?('*)$/);
  if (!m) return [9, 9, 9, 9, 9];
  const [, left, letter, number, parity, primes] = m;
  return [parity === 'u' ? 1 : 0, primes.length, 'ABET'.indexOf(letter), Number(number || 0), Number(left || 0)];
}
const byKey = (p, q) => {
  const a = mullikenKey(p.label), b = mullikenKey(q.label);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

// The table of a PointGroup (src/groups/pointgroup.js), or null. Returns { iuc (the setting's), group, order, omega
// (TeX, or null), classes: [{ members (elements), representative (Koster's first, an element) }], sizes, classOf and
// koster (per element), lifts (vista's, per element), single and double: [{ kind, label, dim, chi (TeX), value
// ([re, im] per class), reality (double: Koster's a, b or c) }] }.
export function tableFor(group) {
  const n = group.elements.length;
  let best = null;
  for (const iuc of Object.keys(TABLES)) {
    if (TABLES[iuc].ops.length !== n) continue;
    const S = setting(iuc);
    for (const Q of TURNS) {
      const image = group.elements.map(e => S.where.get(keyOf(mul3(mul3(Q, e.cartesian), transpose(Q)))));
      if (image.some(i => i === undefined)) continue;
      // (the identity best; else a turn taking the principal axis onto the setting's, as ITA writes both)
      let score = Q === TURNS[0] ? 2 : 0;
      const p = principalOf(group);
      if (!score && p) {
        const u = mul3(Q, along(p.axis, group.lattice).map(x => [x])).map(row => row[0]);
        const target = S.group.elements[image[group.elements.indexOf(p)]];
        const v = along(target.axis, S.group.lattice);
        score = u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > 0 ? 1 : 0;
      }
      if (!best || score > best.score) best = { score, iuc, S, Q, image };
      if (score === 2) break;
    }
    if (best?.score === 2) break;
  }
  if (!best) return null;
  const { iuc, S, Q, image } = best;
  const { table } = S;
  const UQ = liftOfMatrix(Q);
  const lifts = group.elements.map(e => liftOf(e, group.lattice));
  const kosterOf = [];
  table.classes.forEach((c, k) => c.members.forEach((o, j) => { kosterOf[o] = [k, c.signs[j]]; }));
  const classOf = [], koster = [];
  group.elements.forEach((e, g) => {
    const s = image[g], [k, sign] = kosterOf[S.op[s]];
    const carried = mm(mm(UQ, lifts[g]), dagger(UQ));
    if (!same(carried, S.lifts[s]) && !same(carried, negate(S.lifts[s]))) throw new Error(`${iuc}: a lift not the setting's`);
    classOf[g] = k;
    koster[g] = sign * (same(carried, S.lifts[s]) ? 1 : -1);
  });
  const elementOf = new Map(image.map((s, g) => [S.op[s], g]));
  const classes = table.classes.map(c => ({ members: c.members.map(o => elementOf.get(o)), representative: elementOf.get(c.members[0]) }));
  const single = table.single.map(r => {
    let label = r.label;
    if (r.value.every(z => Math.abs(z[1]) < 1e-9)) {
      try { label = mullikenTex(group.label(group.elements.map((_, g) => r.value[classOf[g]][0]))); } catch { /* (the table's) */ }
    }
    return { kind: 'single', label, bilbao: r.bilbao, koster: r.koster, dim: r.dim, chi: r.chi, value: r.value };
  }).sort(byKey);
  const double = table.double.map(r => ({ kind: 'double', label: r.label, dim: r.dim, chi: r.chi, value: r.value, reality: r.reality }));
  return {
    iuc, group, order: n, omega: table.omega, classes, sizes: classes.map(c => c.members.length),
    classOf, koster, lifts, single, double,
  };
}

// The irreps of a table, single-valued then double-valued.
export const irrepsOf = t => [...t.single, ...t.double];

// A class function (per class, complex; on Koster's unbarred lifts where double) in the table's irreps of a kind, each
// { irrep, count }, the counts whole (else an error).
export function decompose(t, value, kind) {
  const out = [];
  for (const irrep of t[kind]) {
    let sum = C(0);
    irrep.value.forEach((chi, c) => { sum = add(sum, scale(mul(conj(chi), value[c]), t.sizes[c])); });
    const n = sum[0] / t.order;
    if (Math.abs(n - Math.round(n)) > 1e-6 || Math.abs(sum[1] / t.order) > 1e-6) throw new Error(`${t.iuc}: not a representation (${irrep.label} ${n})`);
    if (Math.round(n)) out.push({ irrep, count: Math.round(n) });
  }
  return out;
}

// Γ_a ⊗ Γ_b: its characters the product of theirs, single-valued where both are (or both double), else double.
export function product(t, a, b) {
  const value = a.value.map((x, c) => mul(x, b.value[c]));
  return decompose(t, value, a.kind === b.kind ? 'single' : 'double');
}

// The k-th power of each class's (Koster's unbarred) operation: its class, and its sign (+1 Koster's unbarred lift of
// that class, −1 the other).
function powers(t, k) {
  const elements = t.group.elements;
  return t.classes.map(({ representative: g }) => {
    const R = elements[g].rotation, U1 = t.koster[g] === 1 ? t.lifts[g] : negate(t.lifts[g]);
    let Rk = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], U = ONE;
    for (let n = 0; n < k; n++) { Rk = mul3(Rk, R); U = mm(U, U1); }
    const key = Rk.flat().join(), gk = elements.findIndex(e => e.rotation.flat().join() === key);
    const sign = same(U, t.lifts[gk]) ? 1 : -1;  // (U^k vista's lift of the power, or the other)
    return { k: t.classOf[gk], sign: sign * t.koster[gk] };
  });
}
// An irrep's characters on the k-th powers of the classes' operations.
const onPowers = (t, a, k) => powers(t, k).map(({ k: c, sign }) => (a.kind === 'double' ? scale(a.value[c], sign) : a.value[c]));
// [Γ²] and {Γ²}, the symmetric and antisymmetric squares: (χ(g)² ± χ(g²))/2, single-valued whatever Γ.
export function squaresOf(t, a) {
  const x2 = onPowers(t, a, 2);
  const of = sign => a.value.map((x, c) => scale(add(mul(x, x), scale(x2[c], sign)), 0.5));
  return { symmetric: decompose(t, of(1), 'single'), antisymmetric: decompose(t, of(-1), 'single') };
}
// [Γ³] and {Γ³}, the symmetric and antisymmetric cubes: (χ(g)³ ± 3χ(g)χ(g²) + 2χ(g³))/6, of Γ's kind.
export function cubesOf(t, a) {
  const x2 = onPowers(t, a, 2), x3 = onPowers(t, a, 3);
  const of = sign => a.value.map((x, c) => scale(add(add(mul(mul(x, x), x), scale(mul(x, x2[c]), 3 * sign)), scale(x3[c], 2)), 1 / 6));
  return { symmetric: decompose(t, of(1), a.kind), antisymmetric: decompose(t, of(-1), a.kind) };
}
// Frobenius and Schur's indicator, Σ χ(g²)/|G|: +1 a real irrep, 0 a complex one, −1 a pseudoreal one (Koster's a, b
// and c).
export function realityOf(t, a) {
  const x2 = onPowers(t, a, 2);
  return Math.round(x2.reduce((s, x, c) => s + t.sizes[c] * x[0], 0) / t.order);
}

// A group's irreps restricted to a subgroup: G's table and H's (each tableFor), and F, the frame taking G's Cartesian
// frame to H's (rows: H's axes in G's frame; each element h of H is F g Fᵀ, g an element of G). Each irrep of G as H's:
// [{ irrep, parts: [{ irrep, count }] }]; null where an element of H is not G's.
export function restriction(G, H, F) {
  const Fp = det3(F) < 0 ? F.map(row => row.map(x => -x)) : F;
  const UF = liftOfMatrix(Fp);
  const where = new Map(G.group.elements.map((e, g) => [keyOf(e.cartesian), g]));
  const pairs = H.group.elements.map((e, h) => ({ g: where.get(keyOf(mul3(mul3(transpose(F), e.cartesian), F))), h }));
  if (pairs.some(p => p.g === undefined)) return null;
  return irrepsOf(G).map(irrep => {
    const value = H.classes.map(() => null);
    for (const { g, h } of pairs) {
      // χ on Koster's unbarred lift of h: of g's (G's), carried to H's frame (+1 vista's lift of h, or the other)
      const carried = mm(mm(UF, G.lifts[g]), dagger(UF));
      const sign = same(carried, H.lifts[h]) ? 1 : -1;
      const chi = irrep.kind === 'double' ? scale(irrep.value[G.classOf[g]], G.koster[g] * sign * H.koster[h]) : irrep.value[G.classOf[g]];
      const k = H.classOf[h];
      if (value[k] === null) value[k] = chi;
      else if (!near(value[k], chi, 1e-5)) throw new Error(`${irrep.label}: not a class function on ${H.iuc}`);
    }
    return { irrep, parts: decompose(H, value, irrep.kind) };
  });
}
