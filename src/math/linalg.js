// Small dense linear algebra: 3-vectors and 3×3 matrices as plain arrays (matrices as rows), and the symmetric
// eigenproblem by Jacobi rotations.

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const norm = a => Math.hypot(a[0], a[1], a[2]);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const transpose = m => [0, 1, 2].map(j => [m[0][j], m[1][j], m[2][j]]);
export const mul = (a, b) => a.map(row => [0, 1, 2].map(j => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
export const apply = (m, v) => m.map(row => dot(row, v));
export const det = m => dot(m[0], cross(m[1], m[2]));

export function inverse(m) {
  const d = det(m);
  if (!d) throw new Error('singular matrix');
  const [a, b, c] = m;
  // Rows of the inverse are the cross products of columns: inv = adj / det, adj = transpose of cofactors.
  const cofactors = [cross(b, c), cross(c, a), cross(a, b)];
  return transpose(cofactors).map(row => scale(row, 1 / d));
}

// The eigenvalues (ascending) and eigenvectors (columns of `vectors`, as rows of the returned list) of a symmetric
// matrix, by cyclic Jacobi rotations.
export function symmetricEigen(matrix) {
  const n = matrix.length;
  const a = matrix.map(row => row.slice());
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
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

// A symmetric positive-definite matrix to a power (½, −½), through its eigenvectors.
export function symmetricPower(matrix, power) {
  const { values, vectors } = symmetricEigen(matrix);
  return [0, 1, 2].map(i => [0, 1, 2].map(j => vectors.reduce((sum, v, n) => sum + v[i] * v[j] * values[n] ** power, 0)));
}
