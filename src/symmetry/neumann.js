// What a site's symmetry allows (the user's: the Symmetry page's site card), by Neumann's principle: the positions its
// Wyckoff position allows about an atom (in the file's cell: the site group's operations { W, w } as fractions,
// x ↦ W x + w), and the forms of an axial vector, a polar vector and a quadrupole there, in the site's local axes
// (each operation's rotation R there, orthonormal): a polar vector turned by R, an axial one by θ det(R) R (θ = −1 for
// an operation with time reversal), a quadrupole (symmetric and traceless) as R Q Rᵀ.
import * as d from '../math/dense.js';

export const PAIRS = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];  // Q_xx, Q_yy, Q_zz, Q_xy, Q_xz, Q_yz
const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const minusOne = M => M.map((row, i) => row.map((x, j) => x - (i === j ? 1 : 0)));

// The vectors every map of `maps` (n × n) keeps, and every row of `also` annuls, as the rows of a basis in reduced
// echelon form (none: []).
function kept(maps, n, also = []) {
  const rows = [...maps.flatMap(minusOne), ...also];
  // (entries below 1e-6 cleared before and after: a rotation's rounding, in local axes about 1e-7, would else lead a row)
  const clean = row => row.map(x => (Math.abs(x) < 1e-6 ? 0 : x));
  const basis = d.nullSpace(rows.length ? rows : [new Array(n).fill(0)]).map(clean);
  return basis.length ? d.echelon(basis, 1e-6).map(clean) : [];
}

// The map T ↦ W T Wᵀ on a symmetric tensor's six components.
function onTensors(W) {
  const images = PAIRS.map(([p, q]) => {
    const E = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    E[p][q] = E[q][p] = 1;
    const R = d.multiply(d.multiply(W, E), d.transpose(W));
    return PAIRS.map(([i, j]) => R[i][j]);
  });
  return d.transpose(images);
}

// Each a basis in reduced echelon form (its first free component's coefficient 1): axial vectors (from ops: [{ R, theta
// }]), polar vectors and quadrupoles (from the rotations alone; rows of 6 in PAIRS' order, the trace held to zero), and
// the quadrupoles as matrices.
export function allowedForms(ops) {
  const Rs = ops.map(op => op.R);
  const quadrupole = kept(Rs.map(onTensors), 6, [[1, 1, 1, 0, 0, 0]]);
  return {
    axial: kept(ops.map(({ R, theta = 1 }) => d.scale(R, theta * Math.sign(det3(R)))), 3),
    polar: kept(Rs, 3),
    quadrupole,
    quadrupoleMatrices: quadrupole.map(row => { const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; PAIRS.forEach(([i, j], n) => { m[i][j] = m[j][i] = row[n]; }); return m; }),
  };
}

// The positions the operations { W, w } keep, near the atom at x0 (its fractions): (W − 1) x = −w modulo the lattice,
// reduced to echelon form; a coordinate free where no row leads with it (named x, y or z, as ITA names them; the
// earliest free).
// Returns { terms: per coordinate, [[coefficient, name], …] and its constant (in [0, 1)), free: [{ name, value }] }.
export function coordinateForm(ops, x0) {
  const at = x0.map(x => x - Math.floor(x + 1e-9));
  // (reduced with the coordinates' order reversed, so that each row leads with its last: the first ones free, as ITA
  // names them, (x, −x, ½) rather than (−y, y, ½))
  const reversed = ops.length ? d.echelon(ops.flatMap(({ W }) => minusOne(W).map(row => [...row].reverse())), 1e-7) : [];
  const rows = reversed.map(row => [...row].reverse());
  const leads = rows.map(row => 2 - [...row].reverse().findIndex(x => Math.abs(x) > 1e-9));
  const names = ['x', 'y', 'z'];
  const free = [0, 1, 2].filter(j => !leads.includes(j));
  const coordinates = [0, 1, 2].map(j => {
    const n = leads.indexOf(j);
    if (n < 0) return { terms: [[1, names[j]]], constant: 0 };
    // x_j + Σ a_k x_k = c (k free), c from the atom itself.
    const row = rows[n];
    // (its constant modulo the lattice where the row's coefficients are whole, else as the atom has it)
    const constant = row.reduce((sum, a, k) => sum + a * at[k], 0);
    const whole = row.every(a => Math.abs(a - Math.round(a)) < 1e-9);
    return { terms: free.map(k => [-row[k], names[k]]).filter(([a]) => Math.abs(a) > 1e-9), constant: whole ? constant - Math.floor(constant + 1e-6) : constant };
  });
  return { coordinates, free: free.map(j => ({ name: names[j], value: at[j] })) };
}
