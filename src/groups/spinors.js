// Angular momentum j as a representation of the site's operations, and the doublets a site allows (N26): for any site
// group, each Kramers doublet (a corepresentation of two dimensions of its double group with time reversal, Koster's,
// src/groups/koster.js) and each non-Kramers doublet (an irrep of two dimensions of the group, even under inversion,
// Mulliken's), and its pseudo-spin τ = σ/2: how the site's operations turn τ (a 3 × 3 rotation for each), each
// component's parity under time reversal, and what τ's parts transform as (a dipole, a quadrupole, an octupole, …).
//   Everything is in the site's local axes, the rule the same for every site group:
//   - an operation's SU(2) matrix: U = cos(θ/2) − i sin(θ/2) n·σ for its proper part, a turn by θ ∈ [0, π] about n (the
//     inversion acting on spinors as 1): the lift whose trace is 2 cos(θ/2) ≥ 0, the one koster.js gives its characters
//     on;
//   - D^j(U) on |j, m⟩ (m = j … −j), the standard phases (Condon and Shortley: J₊ with positive elements), as the j-th
//     symmetric power of U: |j, m⟩ ∝ u^(j+m) v^(j−m) with U taking u, v to their images;
//   - time reversal Θ|j, m⟩ = (−1)^(j−m) |j, −m⟩, antiunitary (Θ² = (−1)^(2j));
//   - a doublet's states: in D^j for the smallest j that holds it, its projector (built from its characters) applied to
//     |j, m⟩ for the largest m it leaves something of: |a⟩, and |b⟩ = Θ|a⟩. For a Kramers doublet ⟨a|Θa⟩ = 0 always
//     (Θ² = −1); for a non-Kramers one (Θ² = +1) |a⟩ = (r₁ + i r₂)/√2 of two states Θ leaves as they are, so that again
//     |b⟩ = Θ|a⟩ is orthogonal to it. τ = σ/2 on (|a⟩, |b⟩): τ^z = (|a⟩⟨a| − |b⟩⟨b|)/2.
//   - τ's parity under time reversal follows from Θ alone: all three components odd for a Kramers doublet (Θ = iσ^y K
//     on it), τ^z odd and τ^x, τ^y even for a non-Kramers one (Θ = σ^x K).
//   - an operation turns τ by R_βα = tr(σ^β U σ^α U†)/2, U its 2 × 2 matrix on the doublet: a rotation (the doublet's own
//     representation's image in SO(3), whatever U's phase). τ's representation split into the group's irreps, each part
//     named by the lowest rank of multipole (of the right parity: odd ranks time-odd) that holds that irrep.
import * as d from '../math/dense.js';
import { DOUBLE } from './koster.js';

// --- complex numbers [re, im], vectors and matrices of them
const cx = (re, im = 0) => [re, im];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const conj = p => [p[0], -p[1]];
const scale = (p, s) => [p[0] * s, p[1] * s];
const zero = () => [0, 0];
const dot = (u, v) => u.reduce((s, x, i) => add(s, mul(conj(x), v[i])), zero());  // ⟨u|v⟩
const norm = u => Math.sqrt(u.reduce((s, x) => s + x[0] * x[0] + x[1] * x[1], 0));
const apply = (m, v) => m.map(row => row.reduce((s, x, j) => add(s, mul(x, v[j])), zero()));
const along = (u, s) => u.map(x => mul(x, s));
const minus = (u, v) => u.map((x, i) => [x[0] - v[i][0], x[1] - v[i][1]]);
const plus = (u, v) => u.map((x, i) => add(x, v[i]));
const unit = u => { const n = norm(u); return u.map(x => scale(x, 1 / n)); };
const power = (p, n) => { let out = cx(1); for (let i = 0; i < n; i++) out = mul(out, p); return out; };
const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));
const binomial = (n, k) => factorial(n) / (factorial(k) * factorial(n - k));

// The SU(2) matrix of a proper rotation Q (3 × 3), the lift with trace 2 cos(θ/2) ≥ 0 (a half turn's either lift: its
// characters vanish on every doublet, and τ turns alike).
export function su2(Q) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (Q[0][0] + Q[1][1] + Q[2][2] - 1) / 2)));
  if (angle < 1e-9) return [[cx(1), zero()], [zero(), cx(1)]];
  let n;
  if (Math.PI - angle > 1e-6) n = [Q[2][1] - Q[1][2], Q[0][2] - Q[2][0], Q[1][0] - Q[0][1]].map(x => x / (2 * Math.sin(angle)));
  else {
    const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => Q[i][j] + (i === j ? 1 : 0)));
    n = columns.reduce((p, q) => (Math.hypot(...q) > Math.hypot(...p) ? q : p));
  }
  const length = Math.hypot(...n);
  n = n.map(x => x / length);
  const c = Math.cos(angle / 2), s = Math.sin(angle / 2);
  return [[cx(c, -n[2] * s), cx(-n[1] * s, -n[0] * s)], [cx(n[1] * s, -n[0] * s), cx(c, n[2] * s)]];
}

// D^j(U) on |j, m⟩, m = j, j − 1, …, −j (rows and columns in that order).
export function spinMatrix(j, U) {
  const size = Math.round(2 * j) + 1;
  const [[a, b], [c, e]] = U;  // U|↑⟩ = a|↑⟩ + c|↓⟩, U|↓⟩ = b|↑⟩ + e|↓⟩
  const out = Array.from({ length: size }, () => Array.from({ length: size }, zero));
  for (let column = 0; column < size; column++) {
    const m = j - column, up = Math.round(j + m), down = Math.round(j - m);
    // (a u + c v)^up (b u + e v)^down, term by term: u^(p + q) v^(2j − p − q), m' = p + q − j
    for (let p = 0; p <= up; p++) for (let q = 0; q <= down; q++) {
      const coefficient = binomial(up, p) * binomial(down, q);
      const term = mul(mul(power(a, p), power(c, up - p)), mul(power(b, q), power(e, down - q)));
      const mPrime = p + q - j, row = Math.round(j - mPrime);
      const ratio = Math.sqrt(factorial(Math.round(j + mPrime)) * factorial(Math.round(j - mPrime)) / (factorial(up) * factorial(down)));
      out[row][column] = add(out[row][column], scale(term, coefficient * ratio));
    }
  }
  return out;
}

// Θ applied to a state of spin j: Θ Σ c_m |m⟩ = Σ c_m* (−1)^(j−m) |−m⟩.
export function timeReversed(j, v) {
  const size = v.length;
  return v.map((_, row) => {  // row ↔ m' = j − row; it comes from m = −m'
    const column = size - 1 - row, m = j - column;
    return scale(conj(v[column]), Math.round(j - m) % 2 ? -1 : 1);
  });
}

// τ's rotation for a doublet's 2 × 2 matrix U on (|a⟩, |b⟩): R_βα = tr(σ^β U σ^α U†)/2.
const PAULI = [[[zero(), cx(1)], [cx(1), zero()]], [[zero(), cx(0, -1)], [cx(0, 1), zero()]], [[cx(1), zero()], [zero(), cx(-1)]]];
const mat2 = (p, q) => [0, 1].map(i => [0, 1].map(k => add(mul(p[i][0], q[0][k]), mul(p[i][1], q[1][k]))));
const dagger2 = p => [[conj(p[0][0]), conj(p[1][0])], [conj(p[0][1]), conj(p[1][1])]];
export function adjoint(U) {
  const Ud = dagger2(U);
  return [0, 1, 2].map(beta => [0, 1, 2].map(alpha => {
    const m = mat2(mat2(PAULI[beta], U), mat2(PAULI[alpha], Ud));
    return (m[0][0][0] + m[1][1][0]) / 2;
  }));
}

const properPart = W => (det3(W) < 0 ? W.map(row => row.map(x => -x)) : W);
const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
function orderOf(Q) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (d.trace(Q) - 1) / 2)));
  return angle < 1e-6 ? 1 : Math.round(2 * Math.PI / angle);
}

// A doublet's states in D^j (j its smallest), from its characters chi (one per element, on the lift above): { j,
// matrices (each element's 2 × 2 on (|a⟩, |b⟩)) }, or null where D^j (j ≤ 8) holds no copy that this rule can take.
function doubletStates(pointGroup, chi, kramers) {
  const elements = pointGroup.elements.map(e => su2(properPart(e.cartesian)));
  const weight = 2 / chi.reduce((s, x) => s + x * x, 0);
  for (let j = kramers ? 0.5 : 1; j <= 8; j += 1) {
    const D = elements.map(U => spinMatrix(j, U));
    const size = D[0].length;
    const P = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => D.reduce((s, m, g) => add(s, scale(m[r][c], chi[g] * weight)), zero())));
    const trace = P.reduce((s, row, i) => s + row[i][0], 0);
    if (trace < 1.5) continue;  // (no copy here)
    for (let column = 0; column < size; column++) {
      const v = P.map(row => row[column]);
      if (norm(v) < 1e-6) continue;
      let a;
      if (kramers) a = unit(v);
      else {  // two states Θ keeps, r₁ and r₂, in the doublet; a = (r₁ + i r₂)/√2
        const real = w => { const s = plus(w, timeReversed(j, w)); return norm(s) > 1e-6 ? unit(s) : unit(along(minus(w, timeReversed(j, w)), cx(0, 1))); };
        const r1 = real(unit(v));
        let r2 = null;
        for (let other = 0; other < size && !r2; other++) {
          const w = P.map(row => row[other]);
          if (norm(w) < 1e-6) continue;
          for (const candidate of [plus(w, timeReversed(j, w)), along(minus(w, timeReversed(j, w)), cx(0, 1))]) {
            const rest = minus(candidate, along(r1, dot(r1, candidate)));
            if (norm(rest) > 1e-6) { r2 = unit(rest); break; }
          }
        }
        if (!r2) continue;
        a = plus(r1, along(r2, cx(0, 1))).map(x => scale(x, Math.SQRT1_2));
      }
      const b = timeReversed(j, a);
      if (norm(minus(b, along(a, dot(a, b)))) < 1 - 1e-6) continue;  // (b not orthogonal to a)
      // The span of a and b kept by every operation: then it is the doublet.
      const matrices = D.map(m => {
        const Da = apply(m, a), Db = apply(m, b);
        return [[dot(a, Da), dot(a, Db)], [dot(b, Da), dot(b, Db)]];
      });
      const kept = D.every((m, g) => [a, b].every((v_, n) => {
        const image = apply(m, v_), U = matrices[g];
        return norm(minus(image, plus(along(a, U[0][n]), along(b, U[1][n])))) < 1e-6;
      }));
      if (kept) return { j, matrices };
    }
  }
  return null;
}

// The doublets of a site group (pointGroup: src/groups/pointgroup.js, in the site's local axes). multipoles: the split
// of its multipoles (src/groups/site.js: [{ k, parts: [{ label }] }], labels in TeX), to name τ's parts by; characters:
// each irrep's (TeX label → one per element) that is even under inversion; J: the ion's, where it is known (then only
// the doublets D^J holds: Kramers for a half-integer J, else non-Kramers), with heldByJ (an integer J's labels);
// labelOf: characters → a Mulliken label (TeX). Each: { key, label (TeX), kramers, j, rotations (τ's, per element),
// parity ([τ^x, τ^y, τ^z] under time reversal), parts: [{ components (0, 1, 2: x, y, z), label, k, name }] }.
export function doubletsOf(pointGroup, { multipoles, characters, J = null, heldByJ = null, labelOf }) {
  const keys = pointGroup.elements.map(e => `${e.proper ? 1 : -1},${orderOf(properPart(e.cartesian))}`);
  const found = [];
  // Kramers: the corepresentations of two dimensions (Koster's).
  if (J === null || !Number.isInteger(J)) {
    for (const corep of DOUBLE[pointGroup.schoenflies] ?? []) {
      if (corep.dimension !== 2) continue;
      const chi = keys.map(key => corep.chi[key]);
      if (J !== null && !holds(chi, keys, J)) continue;
      const states = doubletStates(pointGroup, chi, true);
      if (states) found.push({ key: corep.label, label: corep.label, kramers: true, ...states });
    }
  }
  // Non-Kramers: the group's irreps of two dimensions, even under inversion, in the order the multipoles first hold them.
  if (J === null || Number.isInteger(J)) {
    const labels = [...new Set(multipoles.flatMap(m => m.parts.map(p => p.label)))]
      .filter(label => characters[label] && Math.round(characters[label][pointGroup.identity]) === 2);
    for (const label of labels) {
      if (J !== null && !heldByJ?.includes(label)) continue;
      const states = doubletStates(pointGroup, characters[label], false);
      if (states) found.push({ key: label, label, kramers: false, ...states });
    }
  }
  return found.map(doublet => {
    const rotations = doublet.matrices.map(adjoint);
    const parity = doublet.kramers ? [-1, -1, -1] : [1, 1, -1];
    return { key: doublet.key, label: doublet.label, kramers: doublet.kramers, j: doublet.j, rotations, parity,
      parts: partsOf(rotations, parity, multipoles, labelOf) };
  });
}
// Whether D^J (half-integer) holds a corepresentation with these characters.
function holds(chi, keys, J) {
  const of = keys.map(key => { const n = Number(key.split(',')[1]); return n === 1 ? 2 * J + 1 : Math.sin((2 * J + 1) * Math.PI / n) / Math.sin(Math.PI / n); });
  return chi.reduce((s, x, g) => s + x * of[g], 0) / chi.reduce((s, x) => s + x * x, 0) > 0.5;
}

// τ's representation split along its axes as finely as it goes (the components each part holds), each part's irrep
// (labelOf: its characters → a Mulliken label, TeX) and the lowest rank of multipole, of its parity, that holds it.
const PARTITIONS = [[[0], [1], [2]], [[0, 1], [2]], [[0, 2], [1]], [[1, 2], [0]], [[0, 1, 2]]];
const NAMES = ['Dipole', 'Quadrupole', 'Octupole', 'Hexadecapole', 'Dotriacontapole', 'Hexacontatetrapole'];
function partsOf(rotations, parity, multipoles, labelOf) {
  const blockDiagonal = blocks => rotations.every(R => blocks.every(block => [0, 1, 2].filter(c => !block.includes(c))
    .every(c => block.every(r => Math.abs(R[r][c]) < 1e-6 && Math.abs(R[c][r]) < 1e-6))));
  const blocks = PARTITIONS.find(blockDiagonal);
  return blocks.map(components => {
    const characters = rotations.map(R => components.reduce((s, c) => s + R[c][c], 0));
    const label = labelOf(characters);
    const odd = parity[components[0]] < 0;
    const k = label ? multipoles.find(m => (m.k % 2 === 1) === odd && m.parts.some(p => p.label === label))?.k ?? null : null;
    return { components, label, k, name: k ? NAMES[k - 1] : null };
  });
}
