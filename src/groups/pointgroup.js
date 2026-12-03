// Crystallographic point groups (find-gamma's spinrep/pointgroup.py): element names, classes, Mulliken labels and the
// matrices of the multipoles. Elements are integer matrices in the conventional lattice basis of a standard setting.
// Mulliken labels follow the conventions of the Bilbao Crystallographic Server, as the paper does: for the tetragonal
// and hexagonal groups with two classes of perpendicular two-fold axes, C2′ lies along the conventional a axes and σv
// contains them, so that B1g of D4h transforms as x² − y² and B1g of D6h is even under C2[100].
import * as d from '../math/dense.js';

export const TRIVIAL = 'Γ0+', POLAR = 'Γ1-', AXIAL = 'Γ1+', QUADRUPOLE = 'Γ2+';
const CENTROSYMMETRIC = new Set(['Ci', 'C2h', 'D2h', 'C4h', 'D4h', 'S6', 'D3d', 'C6h', 'D6h', 'Th', 'Oh']);
const HORIZONTAL_MIRROR = new Set(['Cs', 'C3h', 'D3h']);

const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const inverse3 = m => {
  const D = det3(m);
  const c = (i, j) => {
    const r = [0, 1, 2].filter(k => k !== i), s = [0, 1, 2].filter(k => k !== j);
    return ((i + j) % 2 ? -1 : 1) * (m[r[0]][s[0]] * m[r[1]][s[1]] - m[r[0]][s[1]] * m[r[1]][s[0]]);
  };
  return [0, 1, 2].map(i => [0, 1, 2].map(j => c(j, i) / D));
};
const key = r => r.flat().join();
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const axial = w => [w[2][1] - w[1][2], w[0][2] - w[2][0], w[1][0] - w[0][1]];

// A direction as its primitive integer lattice vector, the first nonzero component positive.
function primitiveDirection(vector) {
  const top = Math.max(...vector.map(Math.abs));
  const v = vector.map(x => x / top);
  for (let s = 1; s <= 12; s++) {
    const w = v.map(x => x * s);
    if (w.every(x => Math.abs(x - Math.round(x)) < 1e-6)) {
      let r = w.map(Math.round);
      const g = r.filter(x => x).reduce(gcd);
      r = r.map(x => x / g);
      return r.find(x => x) > 0 ? r : r.map(x => -x);
    }
  }
  throw new Error(`not a lattice direction: ${vector}`);
}
const axisName = (axis, orthogonal) => {
  const s = axis.join();
  if (s === '0,0,1') return 'z';
  if (orthogonal && s === '1,0,0') return 'x';
  if (orthogonal && s === '0,1,0') return 'y';
  return `[${axis.join('')}]`;
};

function makeElement(rotation, lattice, orthogonal) {
  const A = d.transpose(lattice);
  const w = d.multiply(d.multiply(A, rotation), inverse3(A));
  const det = Math.round(det3(rotation));
  const properPart = d.scale(w, det);
  const angle = Math.acos(Math.max(-1, Math.min(1, (d.trace(properPart) - 1) / 2)));
  const element = { rotation, cartesian: w, proper: det > 0, angle, axis: null };
  if (key(rotation) === '1,0,0,0,1,0,0,0,1') return { ...element, name: '1' };
  if (key(rotation) === '-1,0,0,0,-1,0,0,0,-1') return { ...element, name: 'I' };
  // Its axis: the fixed direction of a rotation, the reversed direction of an improper element.
  const shifted = rotation.map((row, i) => row.map((x, j) => x - (i === j ? det : 0)));
  const axis = primitiveDirection(d.nullSpace(shifted, 1e-9)[0] ?? d.eigh(d.multiply(d.transpose(shifted), shifted)).vectors[0]);
  const along = d.apply(A, axis);
  const unit = along.map(x => x / d.norm(along));
  const label = axisName(axis, orthogonal);
  if (det > 0) {
    const n = Math.round(2 * Math.PI / angle);
    const sense = d.dot(axial(w), unit) > 0 ? '+' : '-';
    return { ...element, axis, name: `C${n}${label}${n > 2 ? sense : ''}` };
  }
  // Improper: W = σ_u R_u(α); a mirror when α = 0, else S_n.
  const reflection = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? 1 : 0) - 2 * unit[i] * unit[j]));
  const inPlane = d.multiply(reflection, w);
  const alpha = Math.acos(Math.max(-1, Math.min(1, (d.trace(inPlane) - 1) / 2)));
  if (alpha < 1e-6) return { ...element, axis, name: `σ${label}` };
  const n = Math.round(2 * Math.PI / alpha);
  const sense = d.dot(axial(inPlane), unit) > 0 ? '+' : '-';
  return { ...element, axis, name: `S${n}${label}${sense}` };
}
const order = e => (e.angle < 1e-6 ? 1 : Math.round(2 * Math.PI / e.angle));
const sortKey = e => [['1', 'C', 'I', 'σ', 'S'].indexOf(e.name[0]), e.proper ? 0 : 1, -order(e), e.name];
const compare = (p, q) => {
  const [a, b] = [sortKey(p), sortKey(q)];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
};

// The point group of `rotations` (integer, the conventional basis; each once or not), in a lattice (rows: the ideal
// conventional cell, in the frame its Cartesian matrices are wanted in), named `schoenflies`; orthogonal: whether the
// axes x, y are named (cubic, tetragonal and orthorhombic groups).
export class PointGroup {
  constructor(rotations, lattice, schoenflies, { orthogonal = false } = {}) {
    const unique = [...new Map(rotations.map(r => [key(r.map(row => row.map(Math.round))), r.map(row => row.map(Math.round))])).values()];
    this.schoenflies = schoenflies;
    this.lattice = lattice;
    this.orthogonal = orthogonal;
    this.elements = unique.map(r => makeElement(r, lattice, orthogonal)).sort(compare);
    this.index = new Map(this.elements.map((e, i) => [key(e.rotation), i]));
    this.classes = [];
    const seen = new Set();
    this.elements.forEach((e, i) => {
      if (seen.has(i)) return;
      const members = [...new Set(this.elements.map(g => this.index.get(key(d.multiply(d.multiply(g.rotation, e.rotation), inverse3(g.rotation).map(row => row.map(Math.round)))))))].sort((p, q) => p - q);
      members.forEach(m => seen.add(m));
      this.classes.push(members);
    });
  }

  get size() { return this.elements.length; }
  get identity() { return this.index.get('1,0,0,0,1,0,0,0,1'); }
  get cartesian() { return this.elements.map(e => e.cartesian); }
  order(e) { return order(e); }

  // The characters of the rank-ℓ multipole with inversion parity `parity` (Γℓ^(−1)^ℓ the momentum multipoles; Γ1+
  // the axial vector).
  multipoleCharacters(ell, parity) {
    return this.elements.map(e => {
      let rotation = 1;
      for (let m = 1; m <= ell; m++) rotation += 2 * Math.cos(m * e.angle);
      return e.proper ? rotation : parity * rotation;
    });
  }

  // The orthogonal matrices of the rank-ℓ momentum multipole Γℓ^(−1)^ℓ, (2ℓ+1)×(2ℓ+1) for each element: its action on
  // harmonic polynomials of degree ℓ, f(q) → f(Wᵀq), orthogonal in the Fischer inner product ⟨x^a, x^b⟩ = δ a!/ℓ!; the
  // harmonic ones the orthogonal complement of |q|² times those of degree ℓ − 2.
  multipoleMatrices(ell) {
    const list = monomials(ell);
    const position = new Map(list.map((a, i) => [a.join(), i]));
    const norms = list.map(a => Math.sqrt(factorialProduct(a) / factorial(ell)));
    const toOrthonormal = polynomial => {
      const v = new Array(list.length).fill(0);
      for (const [a, c] of polynomial) v[position.get(a)] += c;
      return v.map((x, i) => x * norms[i]);
    };
    let harmonic;
    if (ell >= 2) {
      const r2 = new Map([['2,0,0', 1], ['0,2,0', 1], ['0,0,2', 1]]);
      const image = monomials(ell - 2).map(b => toOrthonormal(multiplyPolynomials(r2, new Map([[b.join(), 1]]))));
      const basis = d.orthonormal([...image, ...d.identity(list.length)]);
      harmonic = basis.slice(image.length, image.length + 2 * ell + 1);  // (rows: the harmonic functions)
    } else harmonic = d.identity(list.length);
    return this.elements.map(e => {
      const w = d.transpose(e.cartesian);  // f(q) → f(Wᵀq)
      const columns = list.map((a, n) => {
        let polynomial = new Map([['0,0,0', 1]]);
        a.forEach((power, axis) => {
          const linear = new Map([0, 1, 2].map(j => [[0, 1, 2].map(i => +(i === j)).join(), w[axis][j]]));
          for (let k = 0; k < power; k++) polynomial = multiplyPolynomials(polynomial, linear);
        });
        return toOrthonormal(polynomial).map(x => x / norms[n]);
      });
      const matrix = d.transpose(columns);
      return d.multiply(d.multiply(harmonic, matrix), d.transpose(harmonic));
    });
  }

  // The matrices of Γ0+, Γ1−, Γ1+ and Γ2+ (traceless symmetric tensors on (3z² − r², x² − y², xy, xz, yz)/√…).
  standardMatrices() {
    const w = this.cartesian;
    const basis = tracelessSymmetricBasis();
    const quadrupole = w.map(m => basis.map(a => basis.map(b => {
      // tr(A W B Wᵀ) = Σ A_ij W_ik B_kl W_jl
      let sum = 0;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) sum += a[i][j] * m[i][k] * b[k][l] * m[j][l];
      return sum;
    })));
    return {
      [TRIVIAL]: w.map(() => [[1]]),
      [POLAR]: w,
      [AXIAL]: w.map(m => d.scale(m, Math.sign(det3(m)))),
      [QUADRUPOLE]: quadrupole,
    };
  }

  // Mulliken labels: the reference elements.
  find(predicate) { const i = this.elements.findIndex(predicate); return i < 0 ? null : i; }
  principal(n) { return this.find(e => e.proper && order(e) === n && e.axis?.join() === '0,0,1'); }
  rotoinversion4() { return this.find(e => !e.proper && e.name.startsWith('S4')); }
  aTypeVectors() {
    const vectors = [[1, 0, 0], [0, 1, 0]];
    const [a, b] = this.lattice;
    if (Math.abs(d.norm(a.map((x, i) => x + b[i])) - d.norm(a)) < 1e-6 * d.norm(a)) vectors.push([1, 1, 0]);  // hexagonal: a + b is one too
    return vectors;
  }
  c2Prime(aType) {
    const inPlane = e => e.proper && order(e) === 2 && e.axis && e.axis[2] === 0;
    if (!aType) return this.find(inPlane);
    const vectors = this.aTypeVectors().map(v => v.join());
    return this.find(e => inPlane(e) && vectors.includes(e.axis.join()));
  }
  sigmaV() {  // a vertical mirror containing a conventional a axis
    const vectors = this.aTypeVectors();
    return this.find(e => e.name.startsWith('σ') && e.axis.join() !== '0,0,1' && vectors.some(v => d.apply(e.rotation, v).join() === v.join()));
  }
  mirror(normal = null) { return this.find(e => e.name.startsWith('σ') && (!normal || e.axis.join() === normal.join())); }
  twofold(axis = null) { return this.find(e => e.proper && order(e) === 2 && (!axis || e.axis?.join() === axis.join())); }

  // The Mulliken symbol of the real irreducible representation with characters chi (one per element, in order).
  label(chi) {
    const dimension = Math.round(chi[this.identity]);
    const s = this.schoenflies;
    const positive = i => {
      if (i === null || i === undefined) throw new Error(`missing reference element for labelling in ${s}`);
      return chi[i] > 0;
    };
    const ab = i => (positive(i) ? 'A' : 'B');
    const num = i => (positive(i) ? '1' : '2');
    let base;
    if (dimension === 1) {
      if (['C1', 'Ci', 'Cs', 'C3', 'S6', 'C3h', 'T', 'Th'].includes(s)) base = 'A';
      else if (['D3', 'D3d', 'D3h'].includes(s)) base = 'A' + num(this.c2Prime(false));
      else if (s === 'C3v') base = 'A' + num(this.mirror());
      else if (['C2', 'C2h'].includes(s)) base = ab(this.twofold());
      else if (['C4', 'C4h'].includes(s)) base = ab(this.principal(4));
      else if (s === 'S4') base = ab(this.rotoinversion4());
      else if (['C6', 'C6h'].includes(s)) base = ab(this.principal(6));
      else if (['D4', 'D4h'].includes(s)) base = ab(this.principal(4)) + num(this.c2Prime(true));
      else if (s === 'C4v') base = ab(this.principal(4)) + num(this.sigmaV());
      else if (s === 'D2d') base = ab(this.rotoinversion4()) + num(this.c2Prime(false));
      else if (['D6', 'D6h'].includes(s)) base = ab(this.principal(6)) + num(this.c2Prime(true));
      else if (s === 'C6v') base = ab(this.principal(6)) + num(this.sigmaV());
      else if (['D2', 'D2h'].includes(s)) {
        const even = [[[0, 0, 1], '1'], [[0, 1, 0], '2'], [[1, 0, 0], '3']].filter(([axis]) => positive(this.twofold(axis))).map(([, n]) => n);
        base = even.length === 3 ? 'A' : 'B' + even[0];
      } else if (s === 'C2v') base = positive(this.twofold()) ? 'A' + num(this.mirror()) : 'B' + num(this.mirror([0, 1, 0]));
      else if (['O', 'Oh'].includes(s)) base = 'A' + num(this.find(e => e.proper && order(e) === 4));
      else if (s === 'Td') base = 'A' + num(this.rotoinversion4());
      else throw new Error(`unknown point group ${s}`);
    } else if (dimension === 2) {
      base = 'E';
      if (['C6', 'C6h', 'D6', 'D6h', 'C6v'].includes(s)) base += positive(this.principal(6)) ? '1' : '2';
    } else if (dimension === 3) {
      base = 'T';
      if (['O', 'Oh'].includes(s)) base += num(this.find(e => e.proper && order(e) === 4));
      else if (s === 'Td') base += num(this.rotoinversion4());
    } else throw new Error(`no real irreducible representation of dimension ${dimension} in ${s}`);
    if (CENTROSYMMETRIC.has(s)) base += positive(this.index.get('-1,0,0,0,-1,0,0,0,-1')) ? 'g' : 'u';
    if (HORIZONTAL_MIRROR.has(s)) base += positive(s === 'Cs' ? this.mirror() : this.mirror([0, 0, 1])) ? "'" : "''";
    return base;
  }
}

export const sortLabels = labels => [...labels].sort((p, q) => 'ABET'.indexOf(p[0]) - 'ABET'.indexOf(q[0]) || (p < q ? -1 : p > q ? 1 : 0));

// A Mulliken label as HTML (A<sub>1g</sub>, E′′) and as TeX (A_{1g}, E''); a decomposition, 2E ⊕ A_{1g}.
const MULLIKEN = /^(\d*)([ABET])(\d?)([gu]?)('*)$/;
export function mullikenHtml(label) {
  const match = label.match(MULLIKEN);
  if (!match) return label;
  const [, , letter, number, parity, primes] = match;
  return letter + (number || parity ? `<sub>${number}${parity}</sub>` : '') + '′'.repeat(primes.length);
}
export function mullikenTex(label) {
  const match = label.match(MULLIKEN);
  if (!match) return label;
  const [, , letter, number, parity, primes] = match;
  return letter + (number || parity ? `_{${number}${parity}}` : '') + "'".repeat(primes.length);
}

export function monomials(degree) {
  const out = [];
  for (let a = degree; a >= 0; a--) for (let b = degree - a; b >= 0; b--) out.push([a, b, degree - a - b]);
  return out;
}
const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));
const factorialProduct = a => a.reduce((p, e) => p * factorial(e), 1);
function multiplyPolynomials(p, q) {  // maps from 'a,b,c' to coefficients
  const out = new Map();
  for (const [a, c] of p) for (const [b, e] of q) {
    const k = a.split(',').map((x, i) => Number(x) + Number(b.split(',')[i])).join();
    out.set(k, (out.get(k) ?? 0) + c * e);
  }
  return out;
}
function tracelessSymmetricBasis() {
  const s2 = Math.SQRT2, s6 = Math.sqrt(6);
  const basis = [
    [[-1 / s6, 0, 0], [0, -1 / s6, 0], [0, 0, 2 / s6]],
    [[1 / s2, 0, 0], [0, -1 / s2, 0], [0, 0, 0]],
  ];
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    m[i][j] = m[j][i] = 1 / s2;
    basis.push(m);
  }
  return basis;
}
