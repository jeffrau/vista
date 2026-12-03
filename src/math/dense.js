// Dense real matrices of any size (arrays of rows), for the point groups' representations: products, the symmetric
// eigenproblem (Jacobi), orthonormal bases, row echelon form, null spaces and least squares. Small sizes only (a few
// hundred rows at most), as the representations of a point group on an orbit's sites or on harmonics are.

export const zeros = (n, m = n) => Array.from({ length: n }, () => new Array(m).fill(0));
export const identity = n => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j)));
export const transpose = a => (a.length ? a[0].map((_, j) => a.map(row => row[j])) : []);
export const multiply = (a, b) => {
  const m = b[0]?.length ?? 0;
  return a.map(row => {
    const out = new Array(m).fill(0);
    row.forEach((x, k) => { if (x) for (let j = 0; j < m; j++) out[j] += x * b[k][j]; });
    return out;
  });
};
export const apply = (a, v) => a.map(row => row.reduce((sum, x, j) => sum + x * v[j], 0));
export const add = (a, b) => a.map((row, i) => row.map((x, j) => x + b[i][j]));
export const scale = (a, s) => a.map(row => row.map(x => x * s));
export const trace = a => a.reduce((sum, row, i) => sum + row[i], 0);
export const dot = (u, v) => u.reduce((sum, x, i) => sum + x * v[i], 0);
export const norm = v => Math.sqrt(dot(v, v));
export const columns = a => transpose(a);  // (each column, as an array)
export const fromColumns = list => transpose(list);
export const close = (a, b, tol = 1e-6) => a.every((row, i) => row.every((x, j) => Math.abs(x - b[i][j]) <= tol));
// Bᵀ A B: a representation restricted to a subspace (B's columns orthonormal).
export const restrict = (a, b) => multiply(transpose(b), multiply(a, b));

// The eigenvalues of a symmetric matrix, increasing, and an orthonormal eigenvector for each (Jacobi's method).
export function eigh(matrix) {
  const n = matrix.length;
  const a = matrix.map(row => row.slice());
  const v = identity(n);
  const scaleOf = Math.max(1e-300, ...a.flat().map(Math.abs));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2;
    if (off < (1e-15 * scaleOf) ** 2 * n * n) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = [...Array(n).keys()].sort((i, j) => a[i][i] - a[j][j]);
  return { values: order.map(i => a[i][i]), vectors: order.map(i => v.map(row => row[i])) };
}

// An orthonormal basis of the columns' span (Gram–Schmidt twice), as columns; those within tol of the others dropped.
export function orthonormal(vectors, tol = 1e-8) {
  const out = [];
  for (const vector of vectors) {
    let w = vector.slice();
    for (let pass = 0; pass < 2; pass++) for (const u of out) { const c = dot(u, w); w = w.map((x, i) => x - c * u[i]); }
    const length = norm(w);
    if (length > tol) out.push(w.map(x => x / length));
  }
  return out;
}

// The null space of a matrix (its rows' orthogonal complement), as orthonormal vectors: eigenvectors of AᵀA with
// eigenvalues below tol times the largest.
export function nullSpace(a, tol = 1e-9) {
  const ata = multiply(transpose(a), a);
  const { values, vectors } = eigh(ata);
  const top = Math.max(1, ...values.map(Math.abs));
  return vectors.filter((_, i) => values[i] < tol * top);
}

// The rank of a matrix, by its singular values (the square roots of AᵀA's eigenvalues), relative to the largest.
export function rank(a, tol = 1e-8) {
  const { values } = eigh(multiply(transpose(a), a));
  const top = Math.sqrt(Math.max(0, ...values));
  return values.filter(x => Math.sqrt(Math.max(0, x)) > tol * Math.max(1, top)).length;
}

// The reduced row echelon form of a matrix (partial pivoting; entries within tol of zero taken as zero).
export function echelon(matrix, tol = 1e-8) {
  const a = matrix.map(row => row.slice());
  const rows = a.length, cols = a[0]?.length ?? 0;
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let pivot = r;
    for (let i = r + 1; i < rows; i++) if (Math.abs(a[i][c]) > Math.abs(a[pivot][c])) pivot = i;
    if (Math.abs(a[pivot][c]) <= tol) continue;
    [a[r], a[pivot]] = [a[pivot], a[r]];
    const p = a[r][c];
    a[r] = a[r].map(x => x / p);
    for (let i = 0; i < rows; i++) {
      if (i === r || Math.abs(a[i][c]) <= 0) continue;
      const f = a[i][c];
      a[i] = a[i].map((x, j) => x - f * a[r][j]);
    }
    r++;
  }
  return a.slice(0, r).map(row => row.map(x => (Math.abs(x) <= tol ? 0 : x)));
}

// Least squares: the x that minimises ‖A x − b‖, through the normal equations' pseudo-inverse (eigh of AᵀA).
export function leastSquares(a, b, tol = 1e-12) {
  const at = transpose(a);
  const { values, vectors } = eigh(multiply(at, a));
  const atb = apply(at, b);
  const top = Math.max(1, ...values.map(Math.abs));
  const x = new Array(a[0].length).fill(0);
  vectors.forEach((v, k) => {
    if (values[k] <= tol * top) return;
    const c = dot(v, atb) / values[k];
    for (let i = 0; i < x.length; i++) x[i] += c * v[i];
  });
  return x;
}

// The Kronecker product of two matrices.
export function kron(a, b) {
  const out = zeros(a.length * b.length, a[0].length * b[0].length);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a[0].length; j++) {
    if (!a[i][j]) continue;
    for (let k = 0; k < b.length; k++) for (let l = 0; l < b[0].length; l++) out[i * b.length + k][j * b[0].length + l] = a[i][j] * b[k][l];
  }
  return out;
}

// A seeded source of normal deviates (mulberry32 and Box–Muller): the same numbers each time, for random elements
// whose choice must not change from one run to the next.
export function normals(seed = 0) {
  let state = (seed + 0x6d2b79f5) >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => {
    const u = Math.max(uniform(), 1e-300), v = uniform();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}
