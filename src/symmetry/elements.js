// A point operation named, as find-gamma names it (spinrep/pointgroup.py, _make_element; web/notation.py): from its
// integer matrix R in a conventional cell and that cell's edges (for the sense of a rotation and the angle of a
// rotoinversion). Schoenflies: 1, I, C_{4z}^{+}, C_{2[1\bar{1}0]}, \sigma_{z}, S_{6z}^{-}; international (ITA's Seitz):
// 1, \bar{1}, 4^{+}_{001}, 2_{1\bar{1}0}, m_{001}, \bar{3}^{+}_{001}. A time-reversed operation is primed (BCS's
// {2'_{001}|t}). The axis is a lattice direction: the rotation's, or the normal of a mirror, made primitive with its
// first nonzero index positive; Schoenflies writes [001] as z, and [100], [010] as x, y with orthogonal axes.
import * as la from '../math/linalg.js';

// S_n is a rotoinversion of the opposite sense: S_6^∓ = 3̄^±, S_4^∓ = 4̄^±, S_3^∓ = 6̄^± (find-gamma's notation.py).
const ROTOINVERSION = { 6: 3, 4: 4, 3: 6 };
const OPPOSITE = { '+': '-', '-': '+' };

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

function primitiveDirection(v) {
  const largest = Math.max(...v.map(Math.abs));
  const unit = v.map(x => x / largest);
  for (let k = 1; k <= 12; k++) {
    const w = unit.map(x => x * k);
    if (w.every(x => Math.abs(x - Math.round(x)) < 1e-6)) {
      const n = w.map(Math.round);
      const d = n.reduce((g, x) => gcd(g, x), 0);
      const reduced = n.map(x => x / d);
      return reduced.find(x => x !== 0) < 0 ? reduced.map(x => -x + 0) : reduced;
    }
  }
  throw new Error(`not a lattice direction: ${v}`);
}

const axial = w => [w[2][1] - w[1][2], w[0][2] - w[2][0], w[1][0] - w[0][1]];

// The null vector of a 3×3 matrix of rank 2 or less (its rows' cross product, or for rank 1 any vector across the row).
function nullVector(m) {
  const pairs = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => la.cross(m[i], m[j]));
  const best = pairs.reduce((p, q) => (la.norm(q) > la.norm(p) ? q : p));
  if (la.norm(best) > 1e-8) return best;
  const row = m.reduce((p, q) => (la.norm(q) > la.norm(p) ? q : p));  // rank 1: the plane across this row
  const other = Math.abs(row[0]) < 0.9 * la.norm(row) ? [1, 0, 0] : [0, 1, 0];
  return la.cross(row, other);
}

export function element(R, lattice, { orthogonal = false } = {}) {
  const A = la.transpose(lattice);  // columns: the conventional edges
  const W = la.mul(la.mul(A, R), la.inverse(A));  // Cartesian
  const det = Math.round(la.det(R));
  const isI = R.every((row, i) => row.every((x, j) => x === (i === j ? 1 : 0)));
  const isMinusI = R.every((row, i) => row.every((x, j) => x === (i === j ? -1 : 0)));
  if (isI) return { kind: '1', proper: true, order: 1, axis: null, sense: '' };
  if (isMinusI) return { kind: 'I', proper: false, order: 1, axis: null, sense: '' };
  // The axis: R's fixed direction (a rotation), or the direction it reverses (an improper operation).
  const axis = primitiveDirection(nullVector(R.map((row, i) => row.map((x, j) => x - (i === j ? det : 0)))));
  const along = la.apply(A, axis);
  const n = la.scale(along, 1 / la.norm(along));
  const proper = det > 0;
  if (proper) {
    const angle = Math.acos(Math.max(-1, Math.min(1, (W[0][0] + W[1][1] + W[2][2] - 1) / 2)));
    const order = Math.round(2 * Math.PI / angle);
    const sense = order > 2 ? (la.dot(axial(W), n) > 0 ? '+' : '-') : '';
    return { kind: 'C', proper, order, axis, sense };
  }
  // Improper: W = σ_n R_n(α), a mirror when α = 0, else S_n.
  const reflection = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? 1 : 0) - 2 * n[i] * n[j]));
  const inPlane = la.mul(reflection, W);
  const alpha = Math.acos(Math.max(-1, Math.min(1, (inPlane[0][0] + inPlane[1][1] + inPlane[2][2] - 1) / 2)));
  if (alpha < 1e-6) return { kind: 'σ', proper, order: 2, axis, sense: '' };
  const order = Math.round(2 * Math.PI / alpha);
  return { kind: 'S', proper, order, axis, sense: la.dot(axial(inPlane), n) > 0 ? '+' : '-' };
}

const indices = axis => axis.map(x => (x < 0 ? `\\bar{${-x}}` : `${x}`)).join('');
function schoenfliesAxis(axis, orthogonal) {
  const key = axis.join();
  if (key === '0,0,1') return 'z';
  if (orthogonal && key === '1,0,0') return 'x';
  if (orthogonal && key === '0,1,0') return 'y';
  return `[${indices(axis)}]`;
}

// The operation's name in TeX, Schoenflies and international, primed if time-reversed.
export function names(e, { orthogonal = false, primed = false } = {}) {
  const prime = primed ? "'" : '';
  if (e.kind === '1') return { schoenflies: `1${prime}`, international: `1${prime}` };
  if (e.kind === 'I') return { schoenflies: `I${prime}`, international: `\\bar{1}${prime}` };
  const s = schoenfliesAxis(e.axis, orthogonal), i = indices(e.axis);
  const sense = e.sense ? `^{${e.sense}${primed ? '\\prime' : ''}}` : prime;
  if (e.kind === 'C') return { schoenflies: `C_{${e.order}${s}}${sense}`, international: `${e.order}${sense}_{${i}}` };
  if (e.kind === 'σ') return { schoenflies: `\\sigma_{${s}}${prime}`, international: `m${prime}_{${i}}` };
  const opposite = `^{${OPPOSITE[e.sense]}${primed ? '\\prime' : ''}}`;
  return { schoenflies: `S_{${e.order}${s}}${sense}`, international: `\\bar{${ROTOINVERSION[e.order]}}${opposite}_{${i}}` };
}

// A fraction in TeX (\tfrac{1}{2}, -\tfrac{1}{4}, 0), from a number that is one with a denominator up to 48.
export function fraction(x) {
  for (let q = 1; q <= 48; q++) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-6) {
      if (p === 0) return '0';
      const d = gcd(Math.abs(p), q);
      const [a, b] = [Math.abs(p) / d, q / d];
      return `${p < 0 ? '-' : ''}${b === 1 ? a : `\\tfrac{${a}}{${b}}`}`;
    }
  }
  return x.toFixed(4);
}

// An operation's coordinate triplet as International Tables lists the general position: -y+1/2, x+1/2, z+1/2 (TeX);
// exact: its translation as it is, not reduced to [0, 1) (one operation of a symmetry element where it lies: -x+1).
export function triplet(R, t, theta = null, exact = false) {
  const letters = ['x', 'y', 'z'];
  const parts = R.map((row, i) => {
    let text = '';
    row.forEach((c, j) => {
      if (!c) return;
      const k = Math.round(c);
      text += `${k < 0 ? '-' : text ? '+' : ''}${Math.abs(k) === 1 ? '' : Math.abs(k)}${letters[j]}`;
    });
    const shift = exact ? t[i] : t[i] - Math.floor(t[i] + 1e-9);
    if (Math.abs(shift) > 1e-9) text += shift < 0 ? fraction(shift) : `${text ? '+' : ''}${fraction(shift)}`;
    return text || '0';
  });
  return parts.join(',\\,') + (theta === -1 ? ',\\,-1' : theta === 1 ? ',\\,+1' : '');  // (θ only where given: a magnetic group's)
}
