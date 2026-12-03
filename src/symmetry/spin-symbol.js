// The spin space group's international symbol, and its spin point group's (N12, SPIN-PLAN.md), written as FINDSPINGROUP
// writes them (LiuQH-lab, https://github.com/LiuQH-lab/FindSpinGroup, Apache-2.0: its utils/international_symbol.py and
// utils/seitz_symbol.py, whose rules these are: Y. Yu et al., arXiv:2604.21397, after X. Chen et al., Phys. Rev. X 14,
// 031038 (2024)); its tables in ./spin-symbol-tables.js. Notation, with G₀ the group of the spatial parts (vista's parent group G) and L₀ its
// subgroup of operations with U = 1, i_t and i_k the indices of their point groups and of their translations:
//   t-type (i_k = 1): G₀'s Hermann–Mauguin symbol, each generator's spin part before it:  P -1|4_{2}/ 1|m -1|n 1|m
//   k-type (i_t = 1, i_k > 1): L₀'s symbol, every spin part 1, then the spin translations:  R 1|-3 1|m : -1|(0,0,1/2)
//   g-type (both > 1): G₀'s symbol with its spin parts, then those of its cell's edges and centrings:
//                                                                   C 2_{001}|m 1|c 1|m : (3^{2}_{100},1,1;6^{5}_{100})
//   then the spin-only part: ∞_{uvw}m|1 (collinear, along [uvw]), m_{uvw}|1 (coplanar, its normal), nothing otherwise.
// A spin part is named in the lattice's own frame (FINDSPINGROUP's "oriented spin frame": U as A⁻¹ U A, A the symbol's
// cell's edges as columns): 1, -1, 2, m, n^{k} (a turn by 2πk/n) or -n^{k}, about the lattice direction [uvw]; where its
// axis is no lattice direction, by its components where they are simple (1/2, sqrt(3)/2, …), else by alpha, beta, gamma.
//
// The setting it is written in: the file's own axes where they are a standard setting of the group (G₀'s, or L₀'s for
// the k-type), else moyo's turned nearest them (settingOf); always a cell of the file's own hand, one cell for the
// spatial parts and the spin parts. Where a group has several equivalent standard settings, FINDSPINGROUP (through
// spglib) may take another, and its symbol then differs from this one while naming the same group. A turn's sense in
// a cell that is not cubic, tetragonal or hexagonal is read here with the cell's metric; FINDSPINGROUP tells it only
// against the group's other turns. (SPINSPG-PORT.md's "The names" has the counts over MAGNDATA.)
/*! Spin space groups' international symbols: after FINDSPINGROUP's rules (utils/international_symbol.py, utils/seitz_symbol.py). Copyright 2026 Yutong Yu. Apache License, Version 2.0: src/symmetry/LICENSE-findspingroup.txt */
import * as la from '../math/linalg.js';
import { rows } from './groups.js';
import { POINT_GROUPS } from './pointgroups.js';
import { nearestOrigin, nearestTurn, standardTurns } from './setting.js';
import { KNOWN_OPERATIONS, SG_GENERATORS, SG_TOKENS } from './spin-symbol-tables.js';

const TOL = 1e-4;  // (FINDSPINGROUP's symbol tolerance, calibrated_symbol_tol)
const ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const fractionOf = text => { const [a, b] = text.split('/').map(Number); return b ? a / b : a; };
const byRows = flat => [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
const close = (P, Q, tol) => P.every((row, i) => row.every((x, j) => Math.abs(x - Q[i][j]) < tol));
const isOne = (M, tol = 1e-6) => close(M, ONE, tol);
const wrap = x => { const w = x - Math.floor(x); return w > 1 - 1e-6 || w < 1e-6 ? 0 : w; };
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const negative = M => M.map(row => row.map(x => -x));
const norm = v => Math.hypot(...v);

// The fraction nearest x with a denominator up to `most` (Python's Fraction.limit_denominator): [numerator, denominator].
function nearestFraction(x, most) {
  let best = [Math.round(x), 1], error = Math.abs(x - Math.round(x));
  for (let d = 2; d <= most && error > 1e-12; d++) {
    const n = Math.round(x * d), e = Math.abs(x - n / d);
    if (e < error - 1e-15) { best = [n, d]; error = e; }
  }
  const g = gcd(best[0], best[1]) || 1;
  return [best[0] / g, best[1] / g];
}

// A direction with its first component of any size positive, of unit length (in the frame's own coordinates).
function canonical(v) {
  const n = norm(v), u = v.map(x => x / n), first = u.find(x => Math.abs(x) > 1e-9) ?? 1;
  return first < 0 ? u.map(x => -x + 0) : u;
}
// The null vector of a 3 × 3 matrix of rank 2 (its rows' largest cross product).
function nullVector(M) {
  return [[0, 1], [0, 2], [1, 2]].map(([i, j]) => la.cross(M[i], M[j])).reduce((p, q) => (norm(q) > norm(p) ? q : p));
}

// An axis as whole numbers where it is a lattice direction (ratios of denominators up to 12), its first nonzero positive;
// else null. (FINDSPINGROUP's _vector_to_integer_direction.)
function wholeDirection(axis, tol = 5 * TOL) {
  const a = canonical(axis), ref = a.reduce((best, x, i) => (Math.abs(x) > Math.abs(a[best]) ? i : best), 0);
  const fractions = a.map(x => nearestFraction(x / a[ref], 12));
  if (fractions.some(([n, d], i) => Math.abs(n / d - a[i] / a[ref]) > tol)) return null;
  const common = fractions.reduce((m, [, d]) => m * d / gcd(m, d), 1);
  let ints = fractions.map(([n, d]) => n * (common / d));
  const g = ints.filter(Boolean).reduce((p, x) => gcd(p, x), 0);
  if (!g) return null;
  ints = ints.map(x => x / g);
  return ints.find(Boolean) < 0 ? ints.map(x => -x + 0) : ints;
}
// Its components where each is a simple one (FINDSPINGROUP's _vector_to_symbolic_subscript): [linear, TeX], or null.
const SIMPLE = [[1, '1', '1'], [0.5, '1/2', '\\tfrac{1}{2}'], [Math.SQRT1_2, 'sqrt(2)/2', '\\tfrac{\\sqrt{2}}{2}'],
  [Math.sqrt(3) / 2, 'sqrt(3)/2', '\\tfrac{\\sqrt{3}}{2}'], [1 / Math.sqrt(3), '1/sqrt(3)', '\\tfrac{1}{\\sqrt{3}}'],
  [Math.sqrt(2 / 3), 'sqrt(2/3)', '\\sqrt{\\tfrac{2}{3}}']];
function simpleComponents(axis, tol = 5 * TOL) {
  const parts = canonical(axis).map(x => {
    if (Math.abs(x) < tol) return ['0', '0'];
    const found = SIMPLE.find(([value]) => Math.abs(Math.abs(x) - value) < tol);
    return found ? [`${x < 0 ? '-' : ''}${found[1]}`, `${x < 0 ? '-' : ''}${found[2]}`] : null;
  });
  return parts.every(Boolean) ? [parts.map(p => p[0]).join(','), parts.map(p => p[1]).join(',')] : null;
}

// How an axis is written: { kind: 'direction', direction } | { kind: 'symbolic', linear, tex } | { kind: 'parameter',
// values (its components, zeros kept) }; with its unit vector.
function axisOf(vector) {
  const axis = canonical(vector), direction = wholeDirection(axis);
  if (direction) return { kind: 'direction', direction, axis };
  const simple = simpleComponents(axis);
  if (simple) return { kind: 'symbolic', linear: simple[0], tex: simple[1], axis };
  return { kind: 'parameter', values: axis.map(x => (Math.abs(x) < 1e-8 ? 0 : x)), axis };
}

// m-3m's operations in a cubic basis and 6/mmm's in a hexagonal one, each with its name (the tables'): a matrix that is
// one of them alone takes its name (FINDSPINGROUP's _nearest_known_point_operation_token: the nearest within 5 tol, and
// no other within 2 tol of it, so that a matrix in both tables is named as any other is).
const KNOWN = [...KNOWN_OPERATIONS.cubic, ...KNOWN_OPERATIONS.hexagonal].map(([flat, token]) => {
  const [, hm, power, axis] = token.match(/^(-?\d+|m)(?:\^(-?\d+))?(?:_\{([^}]+)\})?$/);
  return { matrix: byRows(flat), hm, power: power === undefined ? null : Number(power),
    direction: axis ? (axis.match(/-?\d/g) ?? []).map(Number) : null };
});
function knownOperation(M) {
  const ranked = KNOWN.map(known => [Math.hypot(...M.flat().map((x, i) => x - known.matrix.flat()[i])), known]).sort((p, q) => p[0] - q[0]);
  if (ranked[0][0] > 5 * TOL || ranked[1][0] - ranked[0][0] < 2 * TOL) return null;
  return ranked[0][1];
}

// A point operation described (FINDSPINGROUP's describe_point_operation, then its group's one direction to an axis,
// canonicalize_group_seitz_descriptions): { hm ('1', '-1', '2', 'm', 'n', '-n'), power (n > 2: the turn 2π·power/n about
// the axis; else null), order (the matrix's), axis (as axisOf, its first component positive; null for 1 and -1),
// raw (the axis's whole direction before it was turned positive, the tables' own: for sorting, as theirs) }.
//   - M may be written in a lattice's frame (not orthogonal). Unless it is one of the tables' operations, its turn is
//     then read off its trace, and which way it turns from the frame itself: `frame`, its edges as columns (Cartesian),
//     by the right hand about the axis in space (in a left-handed frame, the left). With no frame given, the lesser of
//     k and n − k (the sense is not told).
export function describeOperation(M, frame = null) {
  const det = la.det(M) >= 0 ? 1 : -1, P = det > 0 ? M : negative(M);
  const orderOf = () => { let power = ONE; for (let k = 1; k <= 120; k++) { power = la.mul(power, M); if (isOne(power, 10 * TOL)) return k; } return null; };
  const known = knownOperation(M);
  if (known) {
    if (!known.direction) return { hm: known.hm, power: null, order: orderOf(), axis: null, raw: null };
    // (its axis turned so that its first component is positive: a turn by k then one by n − k)
    const flipped = known.direction.find(Boolean) < 0, fold = /^-?\d+$/.test(known.hm) ? Math.abs(Number(known.hm)) : null;
    const power = known.power !== null && flipped && fold > 2 ? (fold - (known.power % fold || fold)) || fold : known.power;
    return { hm: known.hm, power, order: orderOf(), axis: axisOf(flipped ? known.direction.map(x => -x) : known.direction), raw: known.direction };
  }
  if (isOne(P, 10 * TOL)) return { hm: det > 0 ? '1' : '-1', power: null, order: det > 0 ? 1 : 2, axis: null, raw: null };
  const a = canonical(nullVector(P.map((row, i) => row.map((x, j) => x - (i === j ? 1 : 0)))));
  let turn;  // (the part of a whole turn, about a)
  if (close(la.mul(la.transpose(M), M), ONE, 1e-3)) {
    // (an orthonormal frame: the turn about a, by the right hand)
    const e = ONE.reduce((p, q) => (Math.abs(la.dot(q, a)) < Math.abs(la.dot(p, a)) ? q : p));
    const off = v => { const w = la.sub(v, la.scale(a, la.dot(v, a))); return la.scale(w, 1 / norm(w)); };
    const v1 = off(e), v2 = off(la.apply(P, v1));
    turn = Math.atan2(la.dot(a, la.cross(v1, v2)), Math.max(-1, Math.min(1, la.dot(v1, v2)))) / (2 * Math.PI);
    if (turn < 0) turn += 1;
  } else {
    turn = Math.acos(Math.max(-1, Math.min(1, (P[0][0] + P[1][1] + P[2][2] - 1) / 2))) / (2 * Math.PI);
    if (frame) {
      const n = la.apply(frame, a), U = la.mul(la.mul(frame, P), la.inverse(frame));
      const e = ONE.reduce((p, q) => (Math.abs(la.dot(q, n)) < Math.abs(la.dot(p, n)) ? q : p));
      const v = la.sub(e, la.scale(n, la.dot(e, n) / la.dot(n, n)));
      if (la.dot(n, la.cross(v, la.apply(U, v))) * la.det(frame) < 0) turn = 1 - turn;
    }
  }
  let [k, n] = nearestFraction(turn, 120);
  k = ((k % n) + n) % n || n;
  const hm = det > 0 ? `${n}` : n === 2 ? 'm' : `-${n}`;
  const axis = axisOf(a);
  return { hm, power: n > 2 ? k : null, order: orderOf(), axis, raw: axis.kind === 'direction' ? axis.direction : null };
}

// The distinct free directions of one symbol numbered, alpha1, beta1, gamma1, … (where there is more than one).
function parameterNamer() {
  const keys = [];
  const keyOf = info => info.axis.axis.map(x => (Math.round(x * 1e8) / 1e8 + 0).toFixed(8)).join();
  return {
    add(info) { if (info?.axis?.kind === 'parameter' && !keys.includes(keyOf(info))) keys.push(keyOf(info)); },
    index(info) { return keys.length > 1 ? keys.indexOf(keyOf(info)) + 1 : null; },
  };
}
const digits = d => (d.some(x => Math.abs(x) > 9) ? d.join(',') : d.join(''));
const barred = d => d.map(x => (x < 0 ? `\\bar{${-x}}` : `${x}`)).join(d.some(x => Math.abs(x) > 9) ? ',' : '');
function subscript(info, namer, tex) {
  const { axis } = info;
  if (axis.kind === 'direction') return tex ? barred(axis.direction) : digits(axis.direction);
  if (axis.kind === 'symbolic') return tex ? axis.tex : axis.linear;
  const n = namer?.index(info) ?? null;
  const labels = (tex ? ['\\alpha', '\\beta', '\\gamma'] : ['alpha', 'beta', 'gamma']).map(l => (n === null ? l : tex ? `${l}_{${n}}` : `${l}${n}`));
  return axis.values.map((x, i) => (Math.abs(x) < 1e-8 ? '0' : labels[i])).join(',');
}
// A spin part's token: 1, -1, 2_{001}, 3^{1}_{111}, m_{alpha,beta,0}; null: 1; unresolved: ?.
function spinToken(info, namer, tex = false) {
  if (!info) return '1';
  if (info.unresolved) return '?';
  let token = tex ? info.hm.replace(/^-(\d+)/, '\\bar{$1}') : info.hm;
  if (info.power !== null) token += `^{${info.power}}`;
  if (info.axis) token += `_{${subscript(info, namer, tex)}}`;
  return token;
}
const realTex = token => token.replace(/^-(\d+)/, '\\bar{$1}');

// A spin part U (Cartesian, the file's frame) named for the Symmetry page's lists, [U‖R|t], on the axes R is named on:
// the lattice directions of the setting's cell (`cell`: its edges as columns, Cartesian), as the symbol's spin parts
// are (describeOperation), in the lists' own notation (src/symmetry/elements.js's, Find Γ's): { schoenflies,
// international } (TeX): 1, \bar{1}, C_{2[110]} and 2_{110}, C_{3z}^{+} and 3^{+}_{001}, \sigma_{x} and m_{100},
// S_{4z}^{-} and \bar{4}^{+}_{001}; a turn by 2πk/n other than ±1/n as n^{k}. An axis that is no lattice direction is
// left out (the card's matrix has U whole). orthogonal: the cell's axes at right angles ([100], [010] then x, y).
const ROTOREFLECTION = { 3: 6, 4: 4, 6: 3 };  // (S_6^∓ = 3̄^±, S_4^∓ = 4̄^±, S_3^∓ = 6̄^±)
export function spinPartNames(U, cell, { orthogonal = false } = {}) {
  const info = describeOperation(la.mul(la.mul(la.inverse(cell), U), cell), cell);
  if (info.hm === '1') return { schoenflies: '1', international: '1' };
  if (info.hm === '-1') return { schoenflies: '\\bar{1}', international: '\\bar{1}' };
  const d = info.axis?.kind === 'direction' ? info.axis.direction : null;
  const lattice = d ? barred(d) : '', key = d ? d.join() : '';
  const named = !d ? '' : key === '0,0,1' ? 'z' : orthogonal && key === '1,0,0' ? 'x' : orthogonal && key === '0,1,0' ? 'y' : `[${lattice}]`;
  const sub = d ? `_{${lattice}}` : '';
  if (info.hm === '2') return { schoenflies: `C_{2${named}}`, international: `2${sub}` };
  if (info.hm === 'm') return { schoenflies: named ? `\\sigma_{${named}}` : '\\sigma', international: `m${sub}` };
  const improper = info.hm.startsWith('-'), n = Number(info.hm.replace('-', '')), k = info.power;
  const sense = k === 1 ? '+' : k === n - 1 ? '-' : `${k}`;
  const international = `${improper ? `\\bar{${n}}` : n}^{${sense}}${sub}`;
  if (!improper) return { schoenflies: `C_{${n}${named}}^{${sense}}`, international };
  const other = { '+': '-', '-': '+' }[sense];
  return { schoenflies: ROTOREFLECTION[n] && other ? `S_{${ROTOREFLECTION[n]}${named}}^{${other}}` : international, international };
}
// A space group's token as its point group's: a screw axis a rotation, a glide plane a mirror.
const pointToken = token => { const t = token.replace(/([1-6])_\{?\d+\}?/, '$1'); return ['a', 'b', 'c', 'd', 'e', 'n'].includes(t) ? 'm' : t; };
const numberText = x => { const [n, d] = nearestFraction(x, 12); return Math.abs(n / d - x) < 1e-6 ? (d === 1 ? `${n}` : `${n}/${d}`) : `${+x.toFixed(6)}`; };
const numberTex = x => { const [n, d] = nearestFraction(x, 12); return Math.abs(n / d - x) < 1e-6 ? (d === 1 ? `${n}` : `\\tfrac{${n}}{${d}}`) : `${+x.toFixed(6)}`; };

// A group's standard setting: { number, hall (moyo's Hall number), Q, s } (x_s = Q⁻¹ (x − s)), or null. Its type by moyo (the orbits of three
// points in general position under its operations { R, t }, the file's fractions; as src/symmetry/magnetic.js's
// standardOf). Its setting the file's own axes where they are one (ownSetting); else moyo's, turned by the group's own
// proper operations to the one whose cell's edges lie nearest the file's (as src/symmetry/crystal.js takes its own).
const GENERAL = [[0.1237, 0.3461, 0.4583], [0.2719, 0.0613, 0.3389], [0.4127, 0.2234, 0.0871]];
// A basis (rows, the file's fractions) of the lattice the file's cell and the translations `vectors` make: whole-number
// rows reduced (Euclid's way, column by column) once all are scaled to whole numbers.
function latticeBasis(vectors) {
  const fractions = vectors.flat().map(x => nearestFraction(x, 48));
  const scale = fractions.reduce((m, [, d]) => m * d / gcd(m, d), 1);
  const rows_ = [...ONE.map(e => e.map(x => x * scale)), ...vectors.map(v => v.map(x => Math.round(x * scale)))];
  const basis = [];
  for (let column = 0; column < 3; column++) {
    for (;;) {
      const live = rows_.filter(row => row[column] !== 0 && !basis.includes(row));
      if (live.length < 2) { if (live.length) basis.push(live[0]); break; }
      live.sort((p, q) => Math.abs(p[column]) - Math.abs(q[column]));
      const [least, ...rest] = live;
      for (const row of rest) { const k = Math.round(row[column] / least[column]); for (let j = 0; j < 3; j++) row[j] -= k * least[j]; }
    }
    for (const row of rows_) if (!basis.includes(row) && row[column] !== 0) throw new Error('lattice not reduced');
  }
  return basis.map(row => row.map(x => x / scale));
}
// The file's own axes as the group's standard setting, where they are one: its cell's edges, or whole fractions of them
// (a magnetic supercell's: the crystal's cell 1/2, 1/3, … of it along an edge), with the origin nearest the file's. So a
// symbol's directions are the file's own (∞_{010}: along its b), whatever moyo's choice among the equivalent standard
// settings. For the standard group `number`: every rotation of the group one of its (as whole numbers in that cell), its
// translations the cell's own and its centrings, and an origin (in 24ths) at which each of the tables' generators is an
// operation of the group. { Q, s } or null.
function ownSetting(moyo, number, hall, group, volume) {
  const standard = moyo.operations_from_number(number, { type: 'HallNumber', value: hall }, false).map(op => ({ R: rows(op.rotation), t: op.translation }));
  const rotations = new Set(standard.map(op => op.R.flat().join()));
  const centrings = standard.filter(op => isOne(op.R)).map(op => op.t.map(x => Math.round(wrap(x) * 24) % 24));
  const generators = SG_GENERATORS[number].map(([R, t]) => ({ R: byRows(R), t: t.map(fractionOf).map(x => Math.round(wrap(x) * 24) % 24) })).filter(g => !isOne(g.R));
  const parts = Math.round(1 / volume);  // (how many standard cells to the file's)
  if (Math.abs(1 / volume - parts) > 1e-6) return null;
  const mod = x => ((x % 24) + 24) % 24;
  for (const i of [1, 2, 3, 4, 6]) for (const j of [1, 2, 3, 4, 6]) for (const k of [1, 2, 3, 4, 6]) {
    if (i * j * k !== parts) continue;
    const scale = [i, j, k];  // (x_s = scale · x: Q = diag(1/i, 1/j, 1/k))
    const ops = [];
    let fits = true;
    for (const { R, t } of group) {
      const Rs = R.map((row, a) => row.map((x, b) => x * scale[a] / scale[b]));
      if (!Rs.every(row => row.every(x => Math.abs(x - Math.round(x)) < 1e-6)) || !rotations.has(Rs.map(row => row.map(x => Math.round(x) + 0)).flat().join())) { fits = false; break; }
      const ts = t.map((x, a) => x * scale[a] * 24);
      if (!ts.every(x => Math.abs(x - Math.round(x)) < 1e-3)) { fits = false; break; }
      ops.push({ key: Rs.map(row => row.map(x => Math.round(x) + 0)).flat().join(), t: ts.map(x => mod(Math.round(x))) });
    }
    if (!fits) continue;
    // (its translations: the cell's own and its centrings, no more)
    const shifts = new Set(ops.filter(op => op.key === '1,0,0,0,1,0,0,0,1').map(op => op.t.join()));
    if (shifts.size !== centrings.length || !centrings.every(c => shifts.has(c.join()))) continue;
    const byRotation = new Map();
    for (const op of ops) { if (!byRotation.has(op.key)) byRotation.set(op.key, []); byRotation.get(op.key).push(op.t); }
    const wanted = generators.map(g => ({ g, have: byRotation.get(g.R.flat().join()) ?? [], D: g.R.map((row, a) => row.map((x, b) => x - (a === b ? 1 : 0))) }));
    if (wanted.some(w => !w.have.length)) continue;
    // (the origins, nearest the file's first: (R − 1) p + t the generator's own translation, for each)
    const near = v => Math.min(v, 24 - v);
    const origins = [];
    for (let a = 0; a < 24; a++) for (let b = 0; b < 24; b++) for (let c = 0; c < 24; c++) origins.push([a, b, c]);
    origins.sort((p, q) => (near(p[0]) ** 2 + near(p[1]) ** 2 + near(p[2]) ** 2) - (near(q[0]) ** 2 + near(q[1]) ** 2 + near(q[2]) ** 2));
    const origin = origins.find(p => wanted.every(({ g, have, D }) => {
      const moved = D.map(row => row[0] * p[0] + row[1] * p[1] + row[2] * p[2]);
      return have.some(t => [0, 1, 2].every(a => mod(moved[a] + t[a]) === g.t[a]));
    }));
    if (!origin) continue;
    const Q = [[1 / i, 0, 0], [0, 1 / j, 0], [0, 0, 1 / k]];
    return { Q, s: la.apply(Q, origin.map(x => (x > 12 ? x - 24 : x) / 24)) };
  }
  return null;
}
// A cell (rows) of a given metric (its edges' dot products): Cholesky's.
function cholesky(g) {
  const L = ONE.map(() => [0, 0, 0]);
  for (let i = 0; i < 3; i++) for (let j = 0; j <= i; j++) {
    let sum = g[i][j];
    for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(sum) : sum / L[j][j];
  }
  return L;
}
function settingOf(moyo, lattice, group) {
  try {
    // (in a primitive cell of the group's own translations, B: a point's orbit there is at most 48 points, where in a
    // magnetic supercell's own cell it is thousands, which moyo takes a second over)
    // (of the file's own hand: a left-handed one would show moyo the structure's mirror image, P4₁22 as P4₃22)
    const basis = latticeBasis(group.filter(op => isOne(op.R)).map(op => op.t));
    if (la.det(basis) < 0) basis[0] = basis[0].map(x => -x);
    const B = la.transpose(basis), Binv = la.inverse(B), A = la.transpose(lattice);
    const positions = [], numbers = [];
    GENERAL.forEach((x0, n) => {
      const orbit = new Map();
      for (const { R, t } of group) {
        const p = la.apply(Binv, la.add(la.apply(R, la.apply(B, x0)), t)).map(x => x - Math.floor(x));
        orbit.set(p.map(x => Math.round(x * 1e5) % 1e5).join(), p);
      }
      for (const p of orbit.values()) { positions.push(p); numbers.push(n + 1); }
    });
    // (its cell for moyo: one with the group's own symmetry exactly, the file's metric averaged over the group's
    // rotations (Rᵀ g R). The file's own may have less: a rhombohedral group in a cell 12.415 × 12.415 × 12.429 Å, an
    // orthohexagonal cell's b/a √3 to three places; and moyo then finds a subgroup, or not, by its tolerance. The
    // group's type and its setting, in fractions, are no matter of the metric.)
    const metric = la.mul(la.transpose(A), A);
    const mean = group.reduce((sum, { R }) => { const g = la.mul(la.mul(la.transpose(R), metric), R); return sum.map((row, i) => row.map((x, j) => x + g[i][j] / group.length)); }, ONE.map(() => [0, 0, 0]));
    const cell = cholesky(la.mul(la.mul(la.transpose(B), mean), B));  // (its edges, rows, Cartesian)
    const dataset = moyo.analyze_cell(JSON.stringify({ lattice: { basis: cell.flat() }, positions, numbers }), 1e-2, 'Standard');
    // (moyo's setting is of that cell: x_s = Q′⁻¹ (B⁻¹ x − s′), so Q = B Q′ and s = B s′ in the file's)
    const Q0 = la.mul(B, rows(dataset.std_linear)), s0 = la.apply(B, dataset.std_origin_shift);
    if (la.det(Q0) <= 0) return null;  // (a standard cell of the file's own hand, always)
    const own = ownSetting(moyo, dataset.number, dataset.hall_number, group, Math.abs(la.det(Q0)));
    if (own) return { number: dataset.number, hall: dataset.hall_number, ...own };
    // (else the standard setting nearest the file's own cell, as the crystal's is found (setting.js): moyo's changed by
    // an element of the group's affine normalizer, its origin the one nearest the file's)
    const standard = moyo.operations_from_number(dataset.number, { type: 'HallNumber', value: dataset.hall_number }, false)
      .map(op => ({ R: rows(op.rotation), t: op.translation }));
    const turn = nearestTurn(standard, Q0, lattice, { ties: 'moyo' });
    if (!turn) return { number: dataset.number, hall: dataset.hall_number, Q: Q0, s: s0 };
    const Q = la.mul(Q0, turn.R), allowed = standardTurns(standard);
    return { number: dataset.number, hall: dataset.hall_number, Q, s: nearestOrigin(Q, s0, allowed.origins(turn.R, { all: true }), allowed, lattice) };
  } catch {
    return null;
  }
}

// The point group of a finite set of orthogonal matrices (each once) as Hermann–Mauguin writes it: one of the 32 by its
// operations' kinds (src/symmetry/pointgroups.js); else, about one axis, n, n/m or -2n (a helix's 12/m); else null.
function pointGroupSymbol(matrices) {
  const kinds = matrices.map(M => {
    const d = la.det(M) > 0 ? 1 : -1, P = d > 0 ? M : negative(M);
    const [k, n] = nearestFraction(Math.acos(Math.max(-1, Math.min(1, (P[0][0] + P[1][1] + P[2][2] - 1) / 2))) / (2 * Math.PI), 120);
    return d * (k === 0 ? 1 : n);
  });
  const TYPES = [-6, -4, -3, -2, -1, 1, 2, 3, 4, 6];
  if (kinds.every(k => TYPES.includes(k))) {
    const counts = TYPES.map(type => kinds.filter(k => k === type).length);
    const found = POINT_GROUPS.find(group => group.counts.every((n, i) => n === counts[i]));
    if (found) return found.international;
  }
  const proper = kinds.filter(k => k > 0).length, improper = kinds.length - proper;
  if (!improper) return `${proper}`;
  if (improper === proper && kinds.includes(-2)) return proper % 2 ? `-${2 * proper}` : `${proper}/m`;
  return null;
}

// The spin group's names. structure: { lattice (rows, Å) }; spin: spinSymmetry's { spinOnly, operations [{ R, t, U }] }
// (the file's fractions, U Cartesian). Returns null where a standard setting is not found, else
//   { type ('t', 'k', 'g'), it, ik, parent { number, symbol }, unitary { number, symbol } (G₀ and L₀, moyo's symbols),
//     linear, tex (the spin space group's symbol), point { linear, tex } (the spin point group's),
//     settings { G, L } (G₀'s and L₀'s standard settings, as settingOf's) }.
// options.crystal: the crystal's own group and setting, { number, hall, Q, s, order (its operations in the file's cell,
// how many) }: G₀ or L₀, where it is that group whole, is written in that setting.
// options.settings: the settings to write it in, in place of vista's own choice (another of a group's equivalent
// standard settings: tools/oracle/spin-names-settings.mjs, which looks for FINDSPINGROUP's; a setting's `frame` there
// is the cell the spin parts are named in, where it is not the setting's own).
export function spinGroupSymbol(moyo, structure, spin, options = {}) {
  const A = la.transpose(structure.lattice);
  const ops = spin.operations;
  const key = R => R.flat().map(x => Math.round(x * 1e6)).join();
  const shifts = ops.filter(op => isOne(op.R)), pure = shifts.filter(op => isOne(op.U));
  const unitary = ops.filter(op => isOne(op.U));
  const ik = Math.round(shifts.length / pure.length);
  const it = Math.round(new Set(ops.map(op => key(op.R))).size / new Set(unitary.map(op => key(op.R))).size);
  const type = ik === 1 ? 't' : it === 1 ? 'k' : 'g';
  // (a group that is the crystal's own, every one of its operations, is written in the crystal's own setting, chosen
  // once in src/symmetry/crystal.js: one setting to a group, SETTINGS.md)
  const settle = group => (options.crystal && group.length === options.crystal.order
    ? { number: options.crystal.number, hall: options.crystal.hall, Q: options.crystal.Q, s: options.crystal.s }
    : settingOf(moyo, structure.lattice, group));
  const settings = options.settings ?? { G: settle(ops), L: settle(unitary) };
  if (!settings.G || !settings.L) return null;
  const { number, Q, s, frame } = type === 'k' ? settings.L : settings.G;
  // (the spin parts' frame: the symbol's own cell; `frame`, another cell's Q, is the oracle tool's alone)
  const Qinv = la.inverse(Q), As = la.mul(A, frame ?? Q), AsInv = la.inverse(As);
  const oriented = U => la.mul(la.mul(AsInv, U), As);  // (U in the symbol's cell's own frame)
  // (whether a vector, the standard cell's fractions, is one of the group's translations with U = 1)
  const pureKeys = pure.map(op => op.t);
  const isPure = d => {
    const f = la.apply(Q, d).map(wrap);
    return pureKeys.some(t => t.every((x, i) => { const e = Math.abs(wrap(x) - f[i]); return Math.min(e, 1 - e) < 1e-4; }));
  };
  const standard = ops.map(op => ({
    R: la.mul(la.mul(Qinv, op.R), Q), t: la.apply(Qinv, la.sub(la.add(la.apply(op.R, s), op.t), s)), U: op.U,
  }));
  if (!standard.every(op => op.R.every(row => row.every(x => Math.abs(x - Math.round(x)) < 1e-4)))) return null;
  const find = (rotation, translation) => standard.find(op => close(op.R, rotation, 1e-4) && isPure(la.sub(op.t, translation))) ?? null;
  const describe = op => (op ? describeOperation(oriented(op.U), As) : { unresolved: true });

  const [lattice_, ...tokens] = SG_TOKENS[number];
  const table = SG_GENERATORS[number].map(([R, t]) => ({ R: byRows(R), t: t.map(fractionOf) }));
  // (the tokens' operations; and the centrings: the identity with a translation, the table's stand-in for a placeholder 1 left out)
  const named = table.filter(g => !isOne(g.R)), centrings = table.filter(g => isOne(g.R) && g.t.some(x => wrap(x) !== 0)).map(g => g.t);
  // (the symbol's tokens, its placeholders 1 among them: P 3 1 2's)
  const generatorTokens = tokens.length === named.length ? tokens : tokens.filter(token => token !== '1');
  const namer = parameterNamer();
  const pairs = named.map((g, i) => ({ token: generatorTokens[i] ?? '?', spin: type === 'k' ? null : describe(find(g.R, g.t)) }));
  pairs.forEach(pair => namer.add(pair.spin));

  // The spin translations: a k-type's, a least set that makes them all (with L₀'s centrings); a g-type's, its cell's
  // edges' and its centrings'.
  let shiftTerms = [];
  if (type === 'k') {
    // (every translation of the group modulo the standard cell, with its U: the file's lattice may be coarser or finer)
    const all = new Map();
    for (const op of shifts) {
      const U = oriented(op.U), info = describeOperation(U, As);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
        const v = la.apply(Qinv, la.add(op.t, [i, j, k])).map(wrap);
        all.set(v.map(x => Math.round(x * 1e4)).join(), { v, U, info });
      }
    }
    const elements = [...all.values()];
    const keyOf = e => `${e.v.map(x => Math.round(wrap(x) * 1e4) % 1e4).join()}|${e.U.flat().map(x => Math.round(x * 1e4) + 0).join()}`;
    const closure = generators => {  // (what they make: translations added, their U's multiplied)
      const seen = new Map([[keyOf({ v: [0, 0, 0], U: ONE }), { v: [0, 0, 0], U: ONE }]]);
      const words = generators.flatMap(g => [g, { v: g.v.map(x => wrap(-x)), U: la.inverse(g.U) }]);
      const queue = [...seen.values()];
      while (queue.length && seen.size < 4096) {
        const e = queue.shift();
        for (const w of words) {
          const next = { v: la.add(e.v, w.v).map(wrap), U: la.mul(e.U, w.U) };
          if (!seen.has(keyOf(next))) { seen.set(keyOf(next), next); queue.push(next); }
        }
      }
      return new Set(seen.keys());
    };
    // (FINDSPINGROUP's order: by U's axis (which components, how large, their signs), then the translation)
    const sortKey = e => {
      const d = e.info.raw;
      return [...(d ? [d.map((x, i) => (x ? i : null)).filter(i => i !== null), d.map(x => -Math.abs(x)), d.map(x => -x)] : [[3], [0, 0, 0], [0, 0, 0]]),
        e.v.map(x => Math.round(wrap(x) * 1e6) / 1e6), e.U.flat().map(x => Math.round(x * 1e6) / 1e6)].flat();
    };
    const before = (p, q) => { for (let i = 0; i < Math.max(p.length, q.length); i++) { if (p[i] === undefined) return -1; if (q[i] === undefined) return 1; if (p[i] !== q[i]) return p[i] - q[i]; } return 0; };
    const candidates = elements.filter(e => !isOne(e.U, 1e-4)).sort((p, q) => before(sortKey(p), sortKey(q)));
    const free = centrings.map(c => elements.find(e => isOne(e.U, 1e-4) && e.v.every((x, i) => { const d = Math.abs(x - wrap(c[i])); return Math.min(d, 1 - d) < 1e-4; }))).filter(Boolean);
    const targets = candidates.map(keyOf);
    let chosen = [], made = closure(free);
    const done = set => targets.every(k => set.has(k));
    while (!done(made)) {
      const ranked = [];
      for (const e of candidates) {
        if (made.has(keyOf(e)) || chosen.includes(e)) continue;
        const trial = closure([...free, ...chosen, e]), gain = targets.filter(k => !made.has(k) && trial.has(k)).length;
        if (gain) ranked.push({ rank: [-gain, -(e.info.order ?? 0), ...sortKey(e)], e, trial });
      }
      if (!ranked.length) break;
      const best = ranked.reduce((p, q) => (before(q.rank, p.rank) < 0 ? q : p));
      chosen.push(best.e);
      made = best.trial;
    }
    if (!done(made)) chosen = candidates;
    else {
      for (const e of [...chosen].sort((p, q) => before(sortKey(p), sortKey(q)))) {
        if (chosen.length === 1) break;
        const rest = chosen.filter(other => other !== e);
        if (done(closure([...free, ...rest]))) chosen = rest;
      }
      chosen.sort((p, q) => before(sortKey(p), sortKey(q)));
    }
    chosen.forEach(e => namer.add(e.info));
    shiftTerms = chosen.map(e => ({ info: e.info, vector: e.v }));
  } else if (type === 'g') {
    const shiftOf = target => standard.find(op => isOne(op.R, 1e-4) && isPure(la.sub(op.t, target))) ?? null;
    const edges = ONE.map(e => describe(shiftOf(e)));
    const centred = centrings.map(c => describe(shiftOf(c)));
    [...edges, ...centred].forEach(info => namer.add(info));
    shiftTerms = { edges, centred };
  }

  // The spin-only part: the moments' line, or their plane's normal, in the symbol's cell's frame.
  const only = spin.spinOnly;
  const onlyInfo = only.kind === 'collinear' || only.kind === 'coplanar' ? { axis: axisOf(la.apply(AsInv, only.axis)) } : null;
  namer.add(onlyInfo);

  const write = tex => {
    const token = info => spinToken(info, namer, tex);
    const pairText = (spin_, real) => (tex ? `{}^{${spin_}}${realTex(real)}` : `${spin_}|${real}`);
    let next = 0;
    const whole = (generatorTokens.length === tokens.length ? tokens : tokens.filter(t => t !== '1').length === generatorTokens.length ? tokens : generatorTokens);
    const parts = { space: [], point: [] };
    if (!named.length) { parts.space.push(tokens[0] ?? '1'); parts.point.push(tokens[0] ?? '1'); }
    else for (const real of whole) {
      const spin_ = real === '1' && whole !== generatorTokens ? '1' : token(pairs[next++].spin);
      parts.space.push(pairText(spin_, real));
      parts.point.push(pairText(spin_, pointToken(real)));
    }
    const join = list => (tex ? list.join('\\,') : list.join(' '));
    let space = join([tex ? lattice_ : lattice_, ...parts.space]);
    if (type === 'k' && shiftTerms.length) {
      const terms = shiftTerms.map(({ info, vector }) => (tex ? `{}^{${token(info)}}(${vector.map(x => numberTex(wrap(x))).join(',')})`
        : `${token(info)}|(${vector.map(x => numberText(wrap(x))).join(',')})`));
      space += (tex ? '\\mid ' : ' : ') + join(terms);
    } else if (type === 'g') {
      const edges = shiftTerms.edges.map(token).join(','), centred = shiftTerms.centred.map(token).join(',');
      space += `${tex ? '\\mid ' : ' : '}(${edges}${centred ? `;${centred}` : ''})`;
    }
    const sub = onlyInfo ? subscript(onlyInfo, namer, tex) : '';
    const suffix = only.kind === 'collinear' ? (tex ? `{}^{\\infty_{${sub}}m}1` : `∞_{${sub}}m|1`) : only.kind === 'coplanar' ? (tex ? `{}^{m_{${sub}}}1` : `m_{${sub}}|1`) : '';
    if (suffix) space += (tex ? '\\,' : ' ') + suffix;
    // The spin point group: its point part, then what its operations with R = 1 make in spin space (the spin-only
    // group, with the translations' spin parts): ∞m or ∞/mm (collinear); else that point group's symbol.
    let onlyPart = '';
    if (only.kind === 'collinear') {
      const reversed = shifts.some(op => !isOne(op.U));
      onlyPart = tex ? `{}^{\\infty_{${sub}}${reversed ? '/mm' : 'm'}}1` : `∞_{${sub}}${reversed ? '/mm' : 'm'}|1`;
    } else {
      const made = new Map(shifts.map(op => [op.U.flat().map(x => Math.round(x * 1e4) + 0).join(), op.U]));
      if (only.kind === 'coplanar') {
        const mirror = ONE.map((row, i) => row.map((x, j) => x - 2 * only.axis[i] * only.axis[j]));
        for (const U of [...made.values()]) { const M = la.mul(mirror, U); made.set(M.flat().map(x => Math.round(x * 1e4) + 0).join(), M); }
      }
      const symbol = made.size > 1 ? pointGroupSymbol([...made.values()]) ?? '?' : '';
      if (symbol) onlyPart = tex ? `{}^{${symbol.replace(/-(\d+)/g, '\\bar{$1}')}}1` : `${symbol}|1`;
    }
    const point = join(parts.point) + (onlyPart ? (tex ? '\\,' : ' ') + onlyPart : '');
    return { space, point };
  };
  const linear = write(false), tex = write(true);
  const symbolOf = n => moyo.space_group_type(n).hm_short.replace(/ /g, '');
  return {
    type, it, ik,
    parent: { number: settings.G.number, symbol: symbolOf(settings.G.number) },
    unitary: { number: settings.L.number, symbol: symbolOf(settings.L.number) },
    linear: linear.space, tex: tex.space, point: { linear: linear.point, tex: tex.point }, settings,
  };
}
