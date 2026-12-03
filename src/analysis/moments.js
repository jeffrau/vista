// The moments a magnetic space group allows at each site (BRAINSTORMING's N4), as Bilbao's MWYCKPOS and MAGNDATA's
// entries write them: components along the cell's edges a, b, c, each a unit vector (as MCIFs give moments), mx, my,
// mz, with the relations among them (mx,mx,mz) and the zeros (mx,my,0).
//   A site's operations g = {R | t}, θ (those of the group, its centrings' too, that keep it) each turn a moment by
//   θ det(R) D R D⁻¹ (D: the edges' lengths, on the diagonal); the moments it allows are those every one keeps, the
//   image of their mean. Each orbit's first site gets the letters (its free components, the earliest first); every
//   other atom of the orbit, its moment as the first's carried by an operation that takes the one to the other.
import * as la from '../math/linalg.js';
import { fraction } from '../symmetry/elements.js';

const TOL = 1e-6;
const isInteger = x => Math.abs(x - Math.round(x)) < 1e-4;

// Every operation of the MCIF's group: its operations with its centrings ({ R, t, theta }, fractional, the file's cell).
function operationsOf(lists) {
  return lists.operations.flatMap(op => lists.centrings.map(c => ({ R: op.R, t: la.add(op.t, c.t), theta: op.theta * c.theta })));
}

// The null space of a 3×3 matrix N, its free variables the earliest components: rows of the basis B (3 × free), so
// that every vector it holds is B v, v the free components' values. (RREF with the pivots taken from the last column.)
function nullBasis(N) {
  const order = [2, 1, 0];
  const M = N.map(row => order.map(j => row[j]));  // columns z, y, x
  const pivots = [];
  let r = 0;
  for (let c = 0; c < 3 && r < 3; c++) {
    let best = r;
    for (let i = r; i < 3; i++) if (Math.abs(M[i][c]) > Math.abs(M[best][c])) best = i;
    if (Math.abs(M[best][c]) < TOL) continue;
    [M[r], M[best]] = [M[best], M[r]];
    const p = M[r][c];
    M[r] = M[r].map(x => x / p);
    for (let i = 0; i < 3; i++) if (i !== r) { const f = M[i][c]; M[i] = M[i].map((x, j) => x - f * M[r][j]); }
    pivots.push([r, c]);
    r++;
  }
  const pivotColumns = new Set(pivots.map(([, c]) => c));
  const free = [0, 1, 2].filter(c => !pivotColumns.has(c));  // (in the z, y, x order)
  const freeOriginal = free.map(c => order[c]).sort((a, b) => a - b);  // x, y, z indices of the free components
  // Each free component (f: x, y or z) and its vector: it 1, the other free 0, each pivot −(its row's entry).
  return freeOriginal.map(f => {
    const v = [0, 0, 0];
    v[f] = 1;
    for (const [row, c] of pivots) v[order[c]] = -M[row][order.indexOf(f)];
    return { f, v };
  });
}

// A linear form in the free components as TeX: −m_x, 2m_x+m_z, 0.
const LETTERS = ['m_x', 'm_y', 'm_z'];
function form(coefficients, letters) {
  let text = '';
  coefficients.forEach((c, n) => {
    if (Math.abs(c) < 1e-6) return;
    const size = Math.abs(Math.abs(c) - 1) < 1e-6 ? '' : fraction(Math.abs(c));
    text += c < 0 ? `-${size}${letters[n]}` : `${text ? '+' : ''}${size}${letters[n]}`;
  });
  return text || '0';
}

// Per site of the structure: { of, form: [x, y, z] (TeX), none } (of: the orbit's first site, whose letters these are),
// or null without a magnetic group.
export function allowedMoments(structure) {
  const lists = structure.magneticLists;
  if (!lists) return null;
  const operations = operationsOf(lists);
  const D = structure.lattice.map(edge => la.norm(edge));
  const turn = ({ R, theta }) => {  // θ det(R) D R D⁻¹
    const s = theta * Math.sign(la.det(R));
    return R.map((row, i) => row.map((x, j) => s * D[i] * x / D[j]));
  };
  const maps = (g, from, to) => la.sub(la.add(la.apply(g.R, from), g.t), to).every(isInteger);
  const sites = structure.sites.map(site => site.position);
  const result = sites.map(() => null);
  sites.forEach((x, i) => {
    if (result[i]) return;
    // The orbit's first site: its stabilizer's mean, and the moments it allows.
    const stabilizer = operations.filter(g => maps(g, x, x));
    const mean = [0, 1, 2].map(r => [0, 1, 2].map(c => stabilizer.reduce((sum, g) => sum + turn(g)[r][c], 0) / stabilizer.length));
    const basis = nullBasis(mean.map((row, r) => row.map((v, c) => (r === c ? 1 : 0) - v)));
    const letters = basis.map(({ f }) => LETTERS[f]);
    sites.forEach((y, j) => {
      if (result[j]) return;
      const g = j === i ? null : operations.find(op => maps(op, x, y));
      if (j !== i && !g) return;
      const U = g ? turn(g) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      // Its moment: U B v, each component a form in v.
      const components = [0, 1, 2].map(r => form(basis.map(({ v }) => la.dot(U[r], v)), letters));
      result[j] = { of: i, form: components, none: !basis.length };
    });
  });
  return result;
}
