// The functions of each multipole's irreps (find-gamma's web/harmonics.py), for the Multipoles cards: for each row (ℓ =
// 0 … 6 with its parity, and the axial vector) and each irrep of the point group in its decomposition, a basis of the
// row's functions that transform as the irrep, in the group's idealized Cartesian frame (x along a, y in the a, b
// plane, the frame the labels are set in). The functions of rank ℓ are the harmonic polynomials of degree ℓ in x, y, z
// (f(q) → f(Wᵀq)); the axial vector's are R_x, R_y, R_z (det W · W).
//
// They are the usual ones: the real spherical harmonics r^ℓ Z_ℓm, cos mφ and sin mφ with m from 0 up (x, y, z for ℓ = 1),
// wherever the group keeps them apart (every group but the cubic ones), and the cubic harmonics otherwise: the reduced
// row echelon form of the irrep's functions on the spherical harmonics. An irrep of more than one dimension is given
// copy by copy, each copy its partners, which transform as the irrep's standard functions do (the first of x, y, z, of
// R_x, R_y, R_z, of the quadrupole's and of the quadrupole's odd under inversion to hold it once); each copy's first
// partner from the reduced row echelon form of the functions that transform as the first standard function. Every
// coefficient is an integer, common factors and the sign taken out, and each function is written with r² = x² + y² + z²
// where that is shorter. (Where find-gamma took the action on the polynomials by least squares at random points, here
// it is substituted exactly.)
import * as d from '../math/dense.js';
import { AXIAL, POLAR, QUADRUPOLE, monomials, mullikenTex, sortLabels } from './pointgroup.js';
import { alignedBasis, counted, irreducibleSubspaces } from './irreps.js';

// The rows: each one's name, its label and its rank (null for the axial vector).
export const ROWS = [
  ['Scalar', '\\Gamma_0^+', 0], ['Polar Vector', '\\Gamma_1^-', 1], ['Axial Vector', '\\Gamma_1^+', null],
  ['Quadrupole', '\\Gamma_2^+', 2], ['Octupole', '\\Gamma_3^-', 3], ['Hexadecapole', '\\Gamma_4^+', 4],
  ['Dotriacontapole', '\\Gamma_5^-', 5], ['Hexacontatetrapole', '\\Gamma_6^+', 6],
];
const QUADRUPOLE_ORDER = [0, 1, 4, 3, 2];  // the quadrupole functions as 3z² − r², x² − y², yz, zx, xy
const CUBIC = new Set(['T', 'Th', 'Td', 'O', 'Oh']);

// Polynomials: maps from 'a,b,c' (the exponents of x, y, z) to coefficients.
const keyOf = a => a.join();
const exponents = k => k.split(',').map(Number);
function multiply(p, q) {
  const out = new Map();
  for (const [a, x] of p) for (const [b, y] of q) {
    const k = keyOf(exponents(a).map((e, i) => e + exponents(b)[i]));
    out.set(k, (out.get(k) ?? 0) + x * y);
  }
  for (const [k, v] of out) if (!v) out.delete(k);
  return out;
}
const power = (p, n) => { let out = new Map([['0,0,0', 1]]); for (let i = 0; i < n; i++) out = multiply(out, p); return out; };
function plus(p, q) {
  const out = new Map(p);
  for (const [k, v] of q) out.set(k, (out.get(k) ?? 0) + v);
  for (const [k, v] of out) if (!v) out.delete(k);
  return out;
}
const R2 = new Map([['2,0,0', 1], ['0,2,0', 1], ['0,0,2', 1]]);
const comb = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); };
const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));

// The real solid harmonics r^ℓ Z_ℓm with integer coefficients: m = 0, then cos and sin of each m from 1 up (x, y, z
// for ℓ = 1): Re or Im (x + iy)^m times Σ_k c_k z^(ℓ−m−2k) r^2k.
export function spherical(ell) {
  let out = [];
  for (let m = 0; m <= ell; m++) {
    let z = new Map();
    for (let k = 0; k <= (ell - m) / 2; k++) {
      const c = (-1) ** k * comb(ell, k) * comb(2 * ell - 2 * k, ell) * factorial(ell - 2 * k) / factorial(ell - 2 * k - m);
      z = plus(z, multiply(new Map([[keyOf([0, 0, ell - m - 2 * k]), c]]), power(R2, k)));
    }
    for (const part of m ? ['cos', 'sin'] : ['cos']) {
      const plane = new Map();
      for (let j = 0; j <= m; j++) if ((j % 2 === 0) === (part === 'cos')) plane.set(keyOf([m - j, j, 0]), comb(m, j) * (-1) ** Math.floor(j / 2));
      out.push(multiply(plane, z));
    }
  }
  if (ell === 1) out = [out[1], out[2], out[0]];
  return out;
}

// The group on the harmonic polynomials of degree ℓ, f(q) → f(Wᵀq), as orthogonal matrices on the spherical harmonics
// normalised by the Fischer product (⟨x^a, x^b⟩ = δ a!/ℓ!, which every rotation keeps); the harmonics; and the
// spherical harmonics about x (y, z, x in place of x, y, z) on them, columns, for a cubic group's partners along x.
function harmonicAction(pointGroup, ell) {
  const list = monomials(ell);
  const position = new Map(list.map((a, i) => [keyOf(a), i]));
  const harmonics = spherical(ell);
  const weight = list.map(([a, b, c]) => factorial(a) * factorial(b) * factorial(c) / factorial(ell));
  let basis = harmonics.map(h => list.map(a => h.get(keyOf(a)) ?? 0));  // rows: each harmonic's coefficients
  basis = basis.map(row => { const n = Math.sqrt(row.reduce((s, x, i) => s + x * x * weight[i], 0)); return row.map(x => x / n); });
  const columns = d.transpose(basis);  // (monomials × harmonics)
  const matrices = pointGroup.cartesian.map(w => {
    // The action on monomial coefficients: column a holds (Wᵀq)^a, each (Wᵀq)_i = Σ_j W_ji q_j.
    const action = d.zeros(list.length);
    list.forEach((a, n) => {
      let polynomial = new Map([['0,0,0', 1]]);
      a.forEach((e, axis) => {
        const linear = new Map([0, 1, 2].map(j => [keyOf([0, 1, 2].map(i => +(i === j))), w[j][axis]]).filter(([, v]) => v));
        for (let k = 0; k < e; k++) polynomial = multiply(polynomial, linear);
      });
      for (const [k, v] of polynomial) action[position.get(k)][n] += v;
    });
    const weighted = d.multiply(action, columns).map((row, i) => row.map(x => x * weight[i]));
    return d.multiply(basis, weighted);
  });
  const functions = basis.map(row => new Map(list.map((a, i) => [keyOf(a), row[i]]).filter(([, x]) => Math.abs(x) > 1e-12)));
  const aboutX = d.transpose(harmonics.map(h => list.map(([a, b, c]) => h.get(keyOf([b, c, a])) ?? 0)));  // h(y, z, x)
  const along = d.multiply(basis, aboutX.map((row, i) => row.map(x => x * weight[i])));
  const norms = d.transpose(along).map(d.norm);
  return { matrices, functions, along: along.map(row => row.map((x, j) => x / norms[j])) };
}

// The cards: per row label (TeX), the decomposition (TeX) and per irrep (TeX) its copies, each a list of its partners'
// TeX. pointGroup: src/groups/pointgroup.js, its lattice the ideal one in the standard frame.
export function harmonicCards(pointGroup) {
  return rowCards(pointGroup, ROWS.map(([name, label, ell]) => ({ key: label, name, ell, parity: ell === null ? null : (-1) ** ell })));
}

// The same for any rows [{ key, name, ell, parity }]: rank ℓ with inversion parity ±1 (Γℓ±: a site's multipoles, of
// rank k, are all even, Γk+; its orbitals Γℓ^(−1)^ℓ), or the axial vector (ell null).
export function rowCards(pointGroup, rows) {
  const out = {};
  for (const { key, name, ell, parity, withJ = false } of rows) {
    let matrices, functions, along = null;
    if (ell === null) {
      matrices = pointGroup.cartesian.map(w => d.scale(w, Math.sign(det3(w))));
      functions = ['R_x', 'R_y', 'R_z'].map(n => new Map([[n, 1]]));
    } else ({ matrices, functions, along } = harmonicMatrices(pointGroup, ell, parity));
    out[key] = { name, ...irreps(pointGroup, matrices, functions, CUBIC.has(pointGroup.schoenflies) ? along : null, withJ ? writtenWithJ : written) };
  }
  return out;
}

// The group on the harmonics of rank ℓ with inversion parity ±1 (an improper element's matrix times det^ℓ · parity),
// with the harmonics (functions) and the cubic groups' partners (along).
export function harmonicMatrices(pointGroup, ell, parity = (-1) ** ell) {
  const action = harmonicAction(pointGroup, ell);
  if (parity === (-1) ** ell) return action;
  return { ...action, matrices: action.matrices.map((m, g) => (pointGroup.elements[g].proper ? m : d.scale(m, -1))) };
}
const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

// A row's decomposition (its irreps' labels, each with its count) and, per irrep, its copies' partners.
function irreps(pointGroup, matrices, functions, along, write = written) {
  const found = new Map();
  for (const basis of irreducibleSubspaces(matrices, { wholeGroup: true })) {
    const label = pointGroup.label(matrices.map(m => d.trace(d.restrict(m, basis))));
    if (!found.has(label)) found.set(label, []);
    found.get(label).push(basis);
  }
  const labels = sortLabels([...found].flatMap(([label, copies]) => copies.map(() => label)));
  const parts = {};
  for (const label of new Set(labels)) {
    parts[mullikenTex(label)] = copiesOf(pointGroup, matrices, found.get(label), along)
      .map(copy => d.transpose(copy).map(v => write(v, functions)));
  }
  return { decomposition: counted(labels).map(({ label, count }) => ({ label: mullikenTex(label), count })), parts };
}

// An irrep's copies in a row, each a basis (n × d, rows) on the row's functions: a one-dimensional irrep's functions in
// reduced row echelon form, one copy each; a larger irrep's copies with partners transforming as its standard functions
// do, or the echelon form of all of them where that fails. A cubic group's three-dimensional irreps take their first
// partners in echelon form on the harmonics about x (along), so that a copy is one of them where it can be.
function copiesOf(pointGroup, matrices, copies, along) {
  const dimension = copies[0][0].length, n = matrices[0].length;
  const together = copies[0].map((_, i) => copies.flatMap(c => c[i]));  // n × (d · copies)
  const plain = d.echelon(d.transpose(together)).map(row => row.map(x => [x]));  // each a column (n × 1)
  if (dimension === 1) return plain;
  const chi = matrices.map(m => d.trace(d.restrict(m, copies[0])));
  const kind = Math.round(chi.reduce((s, x) => s + x * x, 0) / chi.length);
  const standard = pointGroup.standardMatrices();
  const quadrupole = standard[QUADRUPOLE].map(m => QUADRUPOLE_ORDER.map(i => QUADRUPOLE_ORDER.map(j => m[i][j])));
  const odd = quadrupole.map((m, g) => d.scale(m, Math.sign(det3(pointGroup.elements[g].cartesian))));
  for (const rho of [standard[POLAR], standard[AXIAL], quadrupole, odd]) {
    let projector = d.zeros(rho[0].length);
    rho.forEach((m, g) => { projector = d.add(projector, d.scale(m, chi[g])); });
    projector = d.scale(projector, dimension / kind / chi.length);
    if (Math.round(d.trace(projector)) !== dimension) continue;
    const { values, vectors } = d.eigh(d.scale(d.add(projector, d.transpose(projector)), 0.5));
    const functions = alignedBasis(d.transpose(vectors.filter((_, i) => values[i] > 0.5)));
    const reference = rho.map(m => d.restrict(m, functions));  // the irrep on its standard functions
    // The maps T from the standard functions to the row's that every element commutes with: D(g) T = T R(g).
    const system = matrices.flatMap((m, g) => d.add(d.kron(d.identity(dimension), m), d.scale(d.kron(d.transpose(reference[g]), d.identity(n)), -1)));
    const maps = d.nullSpace(system, 1e-14).map(v => Array.from({ length: n }, (_, i) => Array.from({ length: dimension }, (_, j) => v[j * n + i])));
    if (maps.length !== kind * copies.length) break;
    const first = d.transpose(maps.map(t => t.map(row => row[0])));  // n × maps: where each takes the first function
    const basis = along && dimension === 3 ? along : d.identity(n);
    const chosen = [];
    for (const echelonRow of d.echelon(d.multiply(d.transpose(first), basis))) {
      const row = d.apply(basis, echelonRow);
      const weights = d.leastSquares(first, row);
      const copy = maps.reduce((sum, t, k) => d.add(sum, d.scale(t, weights[k])), d.zeros(n, dimension));
      const stacked = copy.map((r, i) => [...chosen.flatMap(c => c[i]), ...r]);
      if (d.rank(stacked, 1e-8) === dimension * (chosen.length + 1)) chosen.push(copy);
      if (chosen.length === copies.length) return chosen;
    }
    break;
  }
  const out = [];
  for (let i = 0; i < plain.length; i += dimension) out.push(plain[0].map((_, r) => plain.slice(i, i + dimension).map(c => c[r][0])));
  return out;
}

// --- written out

// A function of the row (its components on `functions`) in TeX, with integer coefficients.
export function written(vector, functions) {
  const integral = integralForm(combined(vector, functions));
  if (!/^\d/.test([...integral.keys()][0])) return sum([...integral].map(([name, c]) => [c, name]));  // R_x, R_y, R_z
  return latex(integral);
}
function combined(vector, functions) {
  const polynomial = new Map();
  vector.forEach((x, i) => { for (const [k, v] of functions[i]) polynomial.set(k, (polynomial.get(k) ?? 0) + x * v); });
  for (const [k, v] of polynomial) if (Math.abs(v) <= 1e-9) polynomial.delete(k);
  return polynomial;
}

// J·∇ of a function of the row (its components on `functions`) written out, the gradient expanded (the user's: mixed
// polynomials): Σ_i J_i ∂f/∂x_i, a polynomial in x, y, z and J_x, J_y, J_z with one J in each term, for the harmonics
// odd under the inversion of even rank (Γ_k^− of even k, which no polynomial in x, y, z alone writes). Its J_x, J_y and
// J_z parts in turn, each part's polynomial as `written` writes one, its factor (an integer, or a fraction) in front.
export function writtenWithJ(vector, functions) {
  const mixed = new Map();  // 'a,b,c|i': the coefficient of x^a y^b z^c J_i
  for (const [k, v] of combined(vector, functions)) {
    exponents(k).forEach((n, i, e) => {
      if (!n) return;
      const key = `${keyOf(e.map((m, j) => m - (i === j)))}|${i}`;
      mixed.set(key, (mixed.get(key) ?? 0) + n * v);
    });
  }
  for (const [k, v] of mixed) if (Math.abs(v) <= 1e-9) mixed.delete(k);
  const split = k => k.split('|');
  const integral = integralForm(mixed, (p, q) => Number(split(p)[1]) - Number(split(q)[1]) || before(split(p)[0], split(q)[0]));
  const pieces = [];
  for (const i of [0, 1, 2]) {
    const part = new Map([...integral].filter(([k]) => split(k)[1] === String(i)).map(([k, v]) => [split(k)[0], v]));
    if (!part.size) continue;
    const { tex, scale } = latexScaled(part);
    pieces.push([1 / scale, tex === '1' ? '' : terms(tex) > 1 ? `(${tex})` : tex, `J_${AXES[i]}`]);
  }
  const sign = pieces.length && pieces[0][0] < 0 ? -1 : 1;  // (the first term written positive)
  return pieces.map(([c, body, J], n) => {
    const size = Math.abs(c);
    // (each term a group: a long function broken between its terms, never inside a bracket)
    return `${n ? (sign * c < 0 ? ' - ' : ' + ') : ''}{${Math.abs(size - 1) < 1e-9 ? '' : fractionTex(size)}${body}${J}}`;
  }).join('') || '0';
}
// A positive rational as TeX: an integer, or \tfrac{p}{q}.
function fractionTex(x) {
  for (let q = 1; q <= 720; q++) if (Math.abs(x * q - Math.round(x * q)) < 1e-6 * Math.max(1, x * q)) return q === 1 ? String(Math.round(x)) : `\\tfrac{${Math.round(x * q)}}{${q}}`;
  return String(Math.round(x * 1000) / 1000);
}

const order = k => (/^\d/.test(k) ? [-Math.max(...exponents(k)), ...exponents(k).map(e => -e)] : [k]);
const before = (p, q) => { const [a, b] = [order(p), order(q)]; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// The same function with the smallest integer coefficients (its first term's positive), or rounded where they are not
// rational.
function integralForm(polynomial, compare = before) {
  const smallest = Math.min(...[...polynomial.values()].map(Math.abs));
  const scaled = new Map([...polynomial].map(([k, v]) => [k, v / smallest]));
  for (let multiple = 1; multiple <= 720; multiple++) {
    if ([...scaled.values()].every(v => Math.abs(v * multiple - Math.round(v * multiple)) < 1e-6 * Math.max(1, Math.abs(v * multiple)))) {
      let ints = new Map([...scaled].map(([k, v]) => [k, Math.round(v * multiple)]));
      const common = [...ints.values()].map(Math.abs).reduce(gcd);
      ints = new Map([...ints].map(([k, v]) => [k, v / common]));
      const firstKey = [...ints.keys()].sort(compare)[0];
      const sign = ints.get(firstKey) > 0 ? 1 : -1;
      return new Map([...ints].map(([k, v]) => [k, v * sign]));
    }
  }
  return new Map([...scaled].map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
}

const AXES = 'xyz';
// The in-plane factors of Re and Im (u + iv)^m, their monomials taken out, for a pair of axes u, v.
const PLANE = [[[2, 0, 1], [0, 2, -1]], [[2, 0, 1], [0, 2, -3]], [[2, 0, 3], [0, 2, -1]],
  [[4, 0, 1], [2, 2, -6], [0, 4, 1]], [[4, 0, 1], [2, 2, -10], [0, 4, 5]], [[4, 0, 5], [2, 2, -10], [0, 4, 1]],
  [[4, 0, 3], [2, 2, -10], [0, 4, 3]], [[6, 0, 1], [4, 2, -15], [2, 4, 15], [0, 6, -1]]];
const SQUARES = multiply(multiply(new Map([['2,0,0', 1], ['0,2,0', -1]]), new Map([['0,2,0', 1], ['0,0,2', -1]])), new Map([['0,0,2', 1], ['2,0,0', -1]]));
const place = (i, a, j = null, b = 0) => { const k = [0, 0, 0]; k[i] += a; if (j !== null) k[j] += b; return keyOf(k); };
const monomial = k => exponents(k).map((e, i) => (e ? AXES[i] + (e > 1 ? `^${e}` : '') : '')).join('');
function terms(tex) {
  let depth = 0, count = 1;
  [...tex].forEach((ch, i) => {
    depth += ch === '(' || ch === '{';
    depth -= ch === ')' || ch === '}';
    if (depth === 0 && (ch === '+' || ch === '-') && i) count++;
  });
  return count;
}
function sum(list) {
  let out = '';
  for (const [c, name] of list) {
    const sign = c < 0 ? '-' : '+';
    const size = Math.abs(c) === 1 && name ? '' : String(Math.abs(c));
    out += (out ? ` ${sign} ` : c < 0 ? '-' : '') + size + name;
  }
  return out || '0';
}
const proportional = (p, q) => {
  if (p.size !== q.size || [...p.keys()].some(k => !q.has(k))) return false;
  const ratios = [...p].map(([k, v]) => v / q.get(k));
  return ratios.every(r => Math.abs(r - ratios[0]) < 1e-9 * Math.abs(ratios[0]));
};

// A polynomial in x, y, z with integer coefficients, written as shortly as the usual forms let it be: its monomial
// factor out, then a factor of the plane of two axes (x² − y², …) times a polynomial in the third and r²
// (35z⁴ − 30z²r² + 3r⁴), or a polynomial in one axis and r² alone; else written out. A constant factor is left out.
function latex(polynomial) {
  return latexScaled(polynomial).tex;
}
// The same, and the factor its TeX is the polynomial times ({ tex, scale }): a factored form takes out the factors of
// its parts, so that it writes the polynomial up to such a factor.
function latexScaled(polynomial) {
  const keys = [...polynomial.keys()].map(exponents);
  const least = [0, 1, 2].map(i => Math.min(...keys.map(k => k[i])));
  const rest = new Map([...polynomial].map(([k, v]) => [keyOf(exponents(k).map((e, i) => e - least[i])), v]));
  const head = monomial(keyOf(least));
  const degree = exponents([...rest.keys()][0]).reduce((s, e) => s + e, 0);
  const candidates = [];  // each [pieces, scale]
  if (proportional(rest, SQUARES)) {
    const key = [...rest.keys()][0];
    candidates.push([['x^2 - y^2', 'y^2 - z^2', 'z^2 - x^2'], SQUARES.get(key) / rest.get(key)]);
  }
  for (let w = 0; degree && w < 3; w++) {
    const [u, v] = [0, 1, 2].filter(i => i !== w);
    const factors = [null, ...PLANE, ...PLANE.map(p => p.map(([a, b, c]) => [b, a, c]))];
    for (const factor of factors) {
      const plane = factor === null ? new Map([['0,0,0', 1]]) : new Map(factor.map(([a, b, c]) => [place(u, a, v, b), c]));
      const remaining = degree - exponents([...plane.keys()][0]).reduce((s, e) => s + e, 0);
      if (remaining < 0) continue;
      const powers = Array.from({ length: Math.floor(remaining / 2) + 1 }, (_, k) => [remaining - 2 * k, k]);  // w^p r^2k
      const columns = powers.map(([p, k]) => multiply(plane, multiply(new Map([[place(w, p), 1]]), power(R2, k))));
      const all = [...new Set([...rest.keys(), ...columns.flatMap(c => [...c.keys()])])].sort();
      const a = all.map(k => columns.map(c => c.get(k) ?? 0));
      const b = all.map(k => rest.get(k) ?? 0);
      const x = d.leastSquares(a, b);
      if (!d.apply(a, x).every((y, i) => Math.abs(y - b[i]) < 1e-8)) continue;
      const solved = new Map(powers.map(([p, k], i) => [`${p},${k}`, x[i]]).filter(([, c]) => Math.abs(c) > 1e-9));
      const body = integralForm(solved);
      const scale = body.get([...solved.keys()][0]) / solved.get([...solved.keys()][0]);
      const names = new Map([...body.keys()].map(key => {
        const [p, k] = key.split(',').map(Number);
        return [key, (p ? AXES[w] + (p > 1 ? `^${p}` : '') : '') + (k ? `r^${2 * k}` : '')];
      }));
      const pieces = factor === null ? [] : [sum([...plane].sort((p, q) => exponents(q[0])[u] - exponents(p[0])[u]).map(([key, c]) => [c, monomial(key)]))];
      if (!([...names.values()].length === 1 && [...names.values()][0] === '')) {
        pieces.push(sum([...body].sort((p, q) => {
          const [a1, b1] = p[0].split(',').map(Number), [a2, b2] = q[0].split(',').map(Number);
          return a2 - a1 || b1 - b2;
        }).map(([key, c]) => [c, names.get(key)])));
      }
      if (pieces.length) candidates.push([pieces, scale]);
    }
  }
  const writtenOut = pieces => {
    const parts = head ? [head, ...pieces] : [...pieces];
    if (!parts.length) return '1';
    if (parts.length === 1) return parts[0];
    return parts.map(p => (terms(p) > 1 ? `(${p})` : p)).join('');
  };
  if (degree) candidates.push([[sum([...rest].sort((p, q) => before(p[0], q[0])).map(([k, v]) => [v, monomial(k)]))], 1]);
  if (!candidates.length) return { tex: writtenOut([]), scale: 1 / [...rest.values()][0] };  // (a monomial: its factor out)
  return candidates.map(([pieces, scale]) => ({ tex: writtenOut(pieces), scale })).reduce((best, c) => (c.tex.length < best.tex.length ? c : best));
}
