// Standard uncertainties of distances and angles (BRAINSTORMING's A12), from the file's own: σ(F)² = Σ (∂F/∂q)² σ(q)²
// over the cell's parameters and the coordinates of the rows (the file's atoms) the atoms come from, correlations left
// out (CIFs do not carry them; PLATON and Mercury do the same). An atom's fractional position is R p + t + n, p its
// row's coordinates and R the operation that made it, so it moves with p by R; two atoms of one row move together.
// Cell lengths written alike (a = b in a tetragonal cell) are one parameter, angles too; a number written without an
// uncertainty (90°, a special position's 1/2) has none. Derivatives by central differences.
import { latticeFromParameters } from '../io/structure.js';

const CELL = ['a', 'b', 'c', 'alpha', 'beta', 'gamma'];
const STEP = { length: 1e-6, angle: 1e-6, coordinate: 1e-7 };  // Å, degrees, fractions

// Cartesian points from fractional ones, in a cell of the given parameters.
const placed = (cell, points) => {
  const [a, b, c] = latticeFromParameters(cell.a, cell.b, cell.c, cell.alpha, cell.beta, cell.gamma);
  return points.map(f => [0, 1, 2].map(k => f[0] * a[k] + f[1] * b[k] + f[2] * c[k]));
};
const difference = (p, q) => p.map((x, k) => x - q[k]);
const length = v => Math.hypot(...v);
// A distance (two points) or the angle at the middle of three (degrees), from fractional points.
export function measure(cell, points) {
  const [p, q, r] = placed(cell, points);
  if (!r) return length(difference(q, p));
  const u = difference(p, q), v = difference(r, q);
  const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return Math.atan2(length(cross), u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) * 180 / Math.PI;
}

// The uncertainty of a distance (two atoms) or an angle (three): model { cell, sigma (the cell's), rows (each row's
// coordinates' σ) }; atoms [{ row, R, f }] (f the atom's fractional position, R the fractional operation from its row).
// 0 where nothing it depends on has an uncertainty.
export function uncertaintyOf(model, atoms) {
  const { cell, sigma, rows } = model;
  const points = atoms.map(atom => atom.f);
  const parameters = [];  // { sigma, move(cell, points) }: each independent parameter, nudged
  // The cell: lengths (or angles) written alike one parameter.
  const groups = [];
  for (const key of CELL) {
    if (!(sigma[key] > 0)) continue;
    const kind = CELL.indexOf(key) < 3 ? 'length' : 'angle';
    const same = groups.find(g => g.kind === kind && Math.abs(cell[g.keys[0]] - cell[key]) < 1e-9 && Math.abs(sigma[g.keys[0]] - sigma[key]) < 1e-12);
    if (same) same.keys.push(key); else groups.push({ kind, keys: [key] });
  }
  for (const { kind, keys } of groups) {
    parameters.push({ sigma: sigma[keys[0]], step: STEP[kind], move: (h) => [{ ...cell, ...Object.fromEntries(keys.map(key => [key, cell[key] + h])) }, points] });
  }
  // Each row's coordinates, carried to each of its atoms by that atom's R.
  for (const row of new Set(atoms.map(atom => atom.row))) {
    (rows[row] ?? [0, 0, 0]).forEach((s, j) => {
      if (!(s > 0)) return;
      parameters.push({ sigma: s, step: STEP.coordinate, move: h => [cell, atoms.map(atom => (atom.row !== row ? atom.f : atom.f.map((x, i) => x + atom.R[i][j] * h)))] });
    });
  }
  let total = 0;
  for (const { sigma: s, step, move } of parameters) {
    const derivative = (measure(...move(step)) - measure(...move(-step))) / (2 * step);
    total += (derivative * s) ** 2;
  }
  return Math.sqrt(total);
}

// A value with its uncertainty as CIFs write it (IUCr's rule): the uncertainty to two significant digits if they are
// 19 or less, else to one, and the value to the same place: 2.1013(4), 2.10134(15), 93.2(12). Without one, null.
export function written(value, s) {
  if (!(s > 0) || !Number.isFinite(value)) return null;
  let place = Math.floor(Math.log10(s));
  let digits = Math.round(s / 10 ** (place - 1));  // its first two digits
  if (digits > 19) {
    digits = Math.round(s / 10 ** place);
    if (digits === 10) { digits = 1; place += 1; }
  } else place -= 1;
  const decimals = Math.max(0, -place);
  const su = decimals ? digits : Math.round(s);
  return `${value.toFixed(decimals)}(${su})`;
}
