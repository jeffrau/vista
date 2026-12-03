// A real representation of a finite group split into real irreducible subspaces (find-gamma's spinrep/irreps.py):
// along the eigenspaces of a generic symmetric element of its commutant, which needs no tables and handles
// constituents of real, complex and quaternionic type alike. Random elements come from a seeded source, so that the
// result is the same each time (not numpy's numbers: where an irrep occurs more than once, its copies' basis may differ
// from find-gamma's, though not their span).
import * as d from '../math/dense.js';

// A basis of {X : X A = A X for all A}, as d×d matrices: the null space of Σ (1⊗A − Aᵀ⊗1)ᵀ(…).
export function commutant(matrices, tol = 1e-6) {
  const n = matrices[0].length;
  const one = d.identity(n);
  let gram = d.zeros(n * n);
  for (const a of matrices) {
    const equation = d.add(d.kron(one, a), d.scale(d.kron(d.transpose(a), one), -1));
    gram = d.add(gram, d.multiply(d.transpose(equation), equation));
  }
  const { values, vectors } = d.eigh(gram);
  const top = Math.max(1, values.at(-1));
  // vec(X) in column-major order solves the equations.
  return vectors.filter((_, i) => values[i] < tol * top).map(v => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => v[j * n + i])));
}

// Orthonormal bases (columns' lists, n×m as arrays of rows) of real irreducible invariant subspaces. `matrices` are
// orthogonal and generate the group; with wholeGroup (they are every element), the random symmetric element is a random
// symmetric matrix averaged over the group, without the commutant's basis; its eigenvalues are told apart to 1e-9
// (relative) there and 1e-4 otherwise, and a merged eigenspace is split again.
export function irreducibleSubspaces(matrices, { tol = 1e-6, seed = 0, wholeGroup = false } = {}) {
  const n = matrices[0]?.length ?? 0;
  if (!n) return [];
  const random = d.normals(seed);
  let x;
  if (wholeGroup) {
    const s = d.zeros(n).map(row => row.map(() => random()));
    const symmetric = d.add(s, d.transpose(s));
    x = d.zeros(n);
    for (const m of matrices) x = d.add(x, d.multiply(d.multiply(m, symmetric), d.transpose(m)));
    x = d.scale(x, 1 / matrices.length);
  } else {
    const basis = commutant(matrices, tol);
    x = d.zeros(n);
    for (const b of basis) x = d.add(x, d.scale(b, random()));
    x = d.add(x, d.transpose(x));
  }
  const blocks = eigenspaces(x, wholeGroup ? 1e-9 : 1e-4);
  return blocks.flatMap(block => irreducibleParts(matrices, block, random, tol)).map(alignedBasis);
}

// A block (orthonormal columns, as an n×m array of rows) of an invariant subspace split into irreducible ones: it is
// irreducible if and only if every symmetric element of its commutant is a multiple of 1.
function irreducibleParts(matrices, block, random, tol) {
  const m = block[0].length;
  const restricted = matrices.map(a => d.restrict(a, block));
  const symmetric = commutant(restricted, tol).map(b => {
    const s = d.add(b, d.transpose(b));
    const t = d.trace(s) / m;
    return s.map((row, i) => row.map((v, j) => v - (i === j ? t : 0)));
  }).filter(s => Math.max(...s.flat().map(Math.abs)) > 1e-6);
  if (!symmetric.length) return [block];
  for (let attempt = 0; attempt < 8; attempt++) {
    let x = d.zeros(m);
    for (const s of symmetric) x = d.add(x, d.scale(s, random()));
    const spaces = eigenspaces(x);
    if (spaces.length > 1) return spaces.flatMap(space => irreducibleParts(matrices, d.multiply(block, space), random, tol));
  }
  throw new Error('an invariant subspace could not be split into irreducibles');
}

// Orthonormal bases (n×k arrays of rows) of the eigenspaces of a symmetric matrix, by increasing eigenvalue.
export function eigenspaces(x, relTol = 1e-4) {
  const { values, vectors } = d.eigh(x);
  const scale = Math.max(1, ...values.map(Math.abs));
  const spaces = [];
  let start = 0;
  for (let i = 1; i <= values.length; i++) {
    if (i === values.length || values[i] - values[i - 1] > relTol * scale) {
      spaces.push(d.transpose(vectors.slice(start, i)));
      start = i;
    }
  }
  return spaces;
}

// A deterministic orthonormal basis of a basis's span (n×m, rows), as near the coordinate axes as can be: the
// projector's columns, largest diagonal first, Gram–Schmidt, each with its largest entry positive.
export function alignedBasis(basis) {
  const n = basis.length, m = basis[0].length;
  const projector = d.multiply(basis, d.transpose(basis));
  const columns = [];
  const order = [...Array(n).keys()].sort((i, j) => Math.round(projector[j][j] * 1e6) - Math.round(projector[i][i] * 1e6) || i - j);
  for (const i of order) {
    let v = projector.map(row => row[i]);
    for (const c of columns) { const k = d.dot(c, v); v = v.map((x, j) => x - k * c[j]); }
    const length = d.norm(v);
    if (length > 1e-6) {
      v = v.map(x => x / length);
      const largest = v.reduce((best, x, j) => (Math.abs(x) > Math.abs(v[best]) ? j : best), 0);
      columns.push(v[largest] > 0 ? v : v.map(x => -x));
    }
    if (columns.length === m) break;
  }
  return d.transpose(columns);
}

// The labels of a point-group representation's irreducible constituents (every element's matrix), sorted.
export function constituents(pointGroup, matrices) {
  return irreducibleSubspaces(matrices, { wholeGroup: true }).map(basis => {
    const characters = matrices.map(a => d.trace(d.restrict(a, basis)));
    return { label: pointGroup.label(characters), basis, characters };
  });
}

// A decomposition written out: 2E ⊕ A1g (as labels, each with its count).
export function counted(labels) {
  const counts = new Map();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count }));
}
