// The interactions the crystal's symmetry allows between spins (the sidebar's Interactions page), as Sunny.jl reports
// them (print_site, print_bond, print_symmetry_table), found by Neumann's principle as find-gamma's web/neumann.py does:
// each coupling a tensor, each symmetry operation a linear map on it, and the allowed couplings the image of the
// group average of those maps (a projector), with no representation theory.
//   - Single-ion anisotropy at a site: the Stevens operators 𝒪_k^q of rank k = 2, 4, 6 (time-even; odd ranks are not)
//     left invariant by the site's symmetry, f(x) = f(Wᵀx).
//   - Exchange on a bond i → j, H = S_iᵀ J S_j: an operation of the bond's symmetry (one that maps the bond onto itself)
//     takes J to R J Rᵀ, or (R J Rᵀ)ᵀ where it swaps the bond's ends, R = det(W) W its proper part (spins are axial).
//     J splits into the parts no operation mixes: J (isotropic), the Dzyaloshinskii–Moriya vector D (antisymmetric,
//     S_iᵀ A S_j = D·(S_i × S_j): D → R D, or −R D when the ends swap), and the symmetric traceless part Γ (R Γ Rᵀ).
//   - The bond's orbit: its images under the crystal's operations, each with J carried there (R J Rᵀ), so that each
//     parameter means the same on every bond of the orbit (Sunny's reference bond).
// Everything is in the crystal's ideal Cartesian frame (x along a, y in the a, b plane: the multipoles' frame); the
// group is the crystal's (the paramagnetic one, as Sunny takes it: a coupling is a property of the Hamiltonian).
import * as la from '../math/linalg.js';
import * as d from '../math/dense.js';
import { pointGroup } from '../symmetry/pointgroups.js';

const TOL = 0.02;  // Å: an image this near a site is that site (moyo's tolerance is 0.01 Å)
const GRID = 0.01;  // the grid sites are filed on, in fractions of the cell

// Polynomials in x, y, z: maps from 'a,b,c' (exponents) to coefficients.
const keyOf = a => a.join();
function multiply(p, q) {
  const out = new Map();
  for (const [a, x] of p) for (const [b, y] of q) {
    const ea = a.split(',').map(Number), eb = b.split(',').map(Number);
    const k = keyOf(ea.map((e, i) => e + eb[i]));
    out.set(k, (out.get(k) ?? 0) + x * y);
  }
  for (const [k, v] of out) if (Math.abs(v) < 1e-12) out.delete(k);
  return out;
}
const add = (p, q, s = 1) => {
  const out = new Map(p);
  for (const [k, v] of q) out.set(k, (out.get(k) ?? 0) + s * v);
  for (const [k, v] of out) if (Math.abs(v) < 1e-12) out.delete(k);
  return out;
};
const monomial = (a, c = 1) => new Map([[keyOf(a), c]]);
const X = monomial([1, 0, 0]), Y = monomial([0, 1, 0]), Z = monomial([0, 0, 1]);
const R2 = add(add(monomial([2, 0, 0]), monomial([0, 2, 0])), monomial([0, 0, 2]));
const pow = (p, n) => { let out = monomial([0, 0, 0]); for (let i = 0; i < n; i++) out = multiply(out, p); return out; };

// The Stevens operators' classical forms: 𝒪_k^q = p_k|q|(z, r²) × Re (x + iy)^q (q ≥ 0) or Im (x + iy)^|q| (q < 0),
// with p_kq as Stevens tabulated them (Hutchings, 1964): integer polynomials, e.g. 𝒪_4^0 = 35z⁴ − 30z²r² + 3r⁴,
// 𝒪_4^4 = x⁴ − 6x²y² + y⁴, 𝒪_2^{−2} = 2xy.
const P = {  // [k][q]: [[coefficient, power of z, power of r²], ...]
  2: [[[3, 2, 0], [-1, 0, 1]], [[1, 1, 0]], [[1, 0, 0]]],
  4: [[[35, 4, 0], [-30, 2, 1], [3, 0, 2]], [[7, 3, 0], [-3, 1, 1]], [[7, 2, 0], [-1, 0, 1]], [[1, 1, 0]], [[1, 0, 0]]],
  6: [[[231, 6, 0], [-315, 4, 1], [105, 2, 2], [-5, 0, 3]], [[33, 5, 0], [-30, 3, 1], [5, 1, 2]], [[33, 4, 0], [-18, 2, 1], [1, 0, 2]],
    [[11, 3, 0], [-3, 1, 1]], [[11, 2, 0], [-1, 0, 1]], [[1, 1, 0]], [[1, 0, 0]]],
};
function planar(q, part) {  // Re or Im (x + iy)^q
  const out = new Map();
  for (let j = 0; j <= q; j++) {
    if ((j % 2 === 0) !== (part === 're')) continue;
    let c = 1;
    for (let i = 1; i <= j; i++) c = c * (q - j + i) / i;  // binomial(q, j)
    out.set(keyOf([q - j, j, 0]), Math.round(c) * (-1) ** Math.floor(j / 2));
  }
  return out;
}
export function stevens(k, q) {
  let z = new Map();
  for (const [c, zp, rp] of P[k][Math.abs(q)]) z = add(z, multiply(monomial([0, 0, zp], c), pow(R2, rp)));
  return multiply(z, planar(Math.abs(q), q >= 0 ? 're' : 'im'));
}
// The order the operators are written in, and whose pivots the echelon form takes first: q = 0, then k, −k, k − 1, … .
export const ORDER = k => [0, ...Array.from({ length: k }, (_, n) => k - n).flatMap(q => [q, -q])];

// A polynomial as a vector over the monomials of degree k.
const monomials = k => {
  const out = [];
  for (let a = k; a >= 0; a--) for (let b = k - a; b >= 0; b--) out.push([a, b, k - a - b]);
  return out;
};
function substitute(p, W) {  // p(Wᵀx): each x_i → Σ_j W_ji x_j
  const linear = [0, 1, 2].map(i => [X, Y, Z].reduce((sum, v, j) => add(sum, v, W[j][i]), new Map()));
  let out = new Map();
  for (const [key, c] of p) {
    const [a, b, e] = key.split(',').map(Number);
    out = add(out, multiply(multiply(pow(linear[0], a), pow(linear[1], b)), multiply(pow(linear[2], e), monomial([0, 0, 0], c))));
  }
  return out;
}

// Each rank's invariant combinations of Stevens operators under `rotations` (Cartesian, the frame they are written in):
// [{ k, qs: ORDER(k), basis: [coefficients over qs] }], each basis vector's first coefficient 1 (reduced row echelon).
export function anisotropy(rotations, ranks = [2, 4, 6]) {
  return ranks.map(k => {
    const qs = ORDER(k);
    const list = monomials(k);
    const vector = p => list.map(a => p.get(keyOf(a)) ?? 0);
    const operators = qs.map(q => stevens(k, q));
    const columns = d.transpose(operators.map(vector));  // monomials × operators
    // The group on the operators: D(W) e_q = the coefficients of 𝒪_q(Wᵀx).
    const images = rotations.map(W => d.transpose(operators.map(o => d.leastSquares(columns, vector(substitute(o, W))))));
    const average = images.reduce((sum, m) => d.add(sum, m), d.zeros(qs.length)).map(row => row.map(x => x / rotations.length));
    return { k, qs, basis: image(average) };
  });
}

const clean = x => (Math.abs(x) < 1e-9 ? 0 : Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x);

// A crystallographic rotation in a crystal's ideal Cartesian frame has entries 0, ±1/2, ±√3/2 or ±1: each entry put
// exactly there (the operations come rounded, and the file's cell is not quite the ideal one), so that the projectors
// below are exact.
const EXACT = [0, 0.5, Math.sqrt(3) / 2, 1];
export const exactRotation = W => W.map(row => row.map(x => {
  const near = EXACT.find(v => Math.abs(Math.abs(x) - v) < 1e-3);
  return near === undefined ? x : Math.sign(x) * near;
}));

// The image of a projector (the group average), as a basis in reduced row echelon form: its rank is its trace (each
// eigenvalue 0 or 1), and the basis is that many of its columns' leading directions, so that rounding's noise in
// the average does not count as more.
function image(average) {
  const rank = Math.round(average.reduce((sum, row, i) => sum + row[i], 0));
  if (rank <= 0) return [];
  const { values, vectors } = d.eigh(d.multiply(average, d.transpose(average)));  // (ascending)
  const top = vectors.slice(values.length - rank);
  return d.echelon(top, 1e-6).map(row => row.map(x => clean(Math.abs(x - Math.round(x * 1e6) / 1e6) < 1e-9 ? Math.round(x * 1e6) / 1e6 : x)));
}

const properPart = W => { const s = Math.sign(la.det(W)); return W.map(row => row.map(x => s * x)); };

// A proper rotation's axis (unit; for a half turn, from Q + 1).
function axisOf(Q) {
  const v = [Q[2][1] - Q[1][2], Q[0][2] - Q[2][0], Q[1][0] - Q[0][1]];
  if (la.norm(v) > 1e-6) return la.scale(v, 1 / la.norm(v));
  const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => Q[i][j] + (i === j ? 1 : 0)));
  const best = columns.reduce((p, q) => (la.norm(q) > la.norm(p) ? q : p));
  return la.scale(best, 1 / la.norm(best));
}
// Sunny's preference among axes (suggest_frame_for_atom): z, then x, then y, then [111], then the other body diagonals,
// then by how many components it has; here then by its components, so that ties always go the same way.
function axisScore(n) {
  const near = (u, v) => la.norm(la.sub(u, v)) < 1e-6;
  const r3 = 1 / Math.sqrt(3);
  if (near(n, [0, 0, 1])) return 0;
  if (near(n, [1, 0, 0])) return 1;
  if (near(n, [0, 1, 0])) return 2;
  if (near(n, [r3, r3, r3])) return 3;
  if (n.every(x => Math.abs(Math.abs(x) - r3) < 1e-6)) return 4;
  return 10 * n.filter(x => Math.abs(x) > 1e-6).length;
}
const lexicographic = (p, q) => q[0] - p[0] || q[1] - p[1] || q[2] - p[2];

// The natural axes of a site (or a bond): the rows x, y, z of a frame, chosen from its symmetry as Sunny chooses them.
// z: the axis most of its operations share (each operation's proper part's axis; a mirror's normal), x: of those
// perpendicular to z, the same way; y = z × x. Null where no operation but the identity and the inversion has an axis.
// along: a direction z must take (a bond's), then x from the axes perpendicular to it.
export function naturalAxes(rotations, along = null) {
  const axes = new Map();
  for (const W of rotations) {
    const Q = properPart(W);
    if (Q.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-6))) continue;
    let n = axisOf(Q);
    const sum = n[0] + n[1] + n[2];
    const first = n.find(x => Math.abs(x) > 1e-6);
    if (sum < -1e-6 || (Math.abs(sum) <= 1e-6 && first < 0)) n = la.scale(n, -1);
    n = n.map(x => (Math.abs(x) < 1e-9 ? 0 : x));
    const key = n.map(x => x.toFixed(5)).join();
    if (!axes.has(key)) axes.set(key, { n, count: 0 });
    axes.get(key).count++;
  }
  const best = list => [...list].sort((p, q) => q.count - p.count || axisScore(p.n) - axisScore(q.n) || lexicographic(p.n, q.n))[0]?.n;
  const z = along ? la.scale(along, 1 / la.norm(along)) : best(axes.values());
  if (!z) return null;
  let x = best([...axes.values()].filter(a => Math.abs(la.dot(a.n, z)) < 1e-6));
  if (!x) {  // none perpendicular: the frame's x (or y) made perpendicular to z
    const seed = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    x = la.sub(seed, la.scale(z, la.dot(seed, z)));
    x = la.scale(x, 1 / la.norm(x));
  }
  return [x, la.cross(z, x), z];
}

// The symmetric traceless matrices, as six coordinates (xx, yy, zz, xy, xz, yz), and the antisymmetric ones as vectors.
const SYMMETRIC = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
const fromSymmetric = v => { const m = d.zeros(3); SYMMETRIC.forEach(([i, j], n) => { m[i][j] = v[n]; m[j][i] = v[n]; }); return m; };
const toSymmetric = m => SYMMETRIC.map(([i, j]) => m[i][j]);
const cross = D => [[0, D[2], -D[1]], [-D[2], 0, D[0]], [D[1], -D[0], 0]];  // A with S_iᵀ A S_j = D · (S_i × S_j)

// The exchange a bond's symmetry allows: stabilizer [{R (proper, Cartesian), swapped}] → { dm: [vectors], gamma:
// [6-vectors, traceless] }, each list in reduced row echelon form (the isotropic J always allowed).
export function exchange(stabilizer) {
  const n = stabilizer.length;
  const dm = d.zeros(3), sym = d.zeros(6);
  for (const { R, swapped } of stabilizer) {
    const s = swapped ? -1 : 1;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) dm[i][j] += s * R[i][j] / n;
    // R Γ Rᵀ on the six coordinates: each basis matrix's image.
    SYMMETRIC.forEach(([a, b], col) => {
      const e = d.zeros(3);
      e[a][b] = 1;
      e[b][a] = 1;
      const image = d.multiply(d.multiply(R, e), d.transpose(R));
      toSymmetric(image).forEach((x, row) => { sym[row][col] += x / n; });
    });
  }
  const dmBasis = image(dm);
  // Γ: the symmetric part's allowed image, less the isotropic part (the trace), reduced.
  const symmetric = image(sym);
  const traceless = symmetric.map(v => { const t = (v[0] + v[1] + v[2]) / 3; return v.map((x, i) => (i < 3 ? x - t : x)); })
    .filter(v => v.some(x => Math.abs(x) > 1e-7));
  // The whole symmetric part too (the g-tensor's letters), reduced in Sunny's order of priority: xx, yy, zz, yz, zx, xy.
  const PRIORITY = [0, 1, 2, 5, 4, 3];
  const ordered = symmetric.length ? d.echelon(symmetric.map(v => PRIORITY.map(n => v[n])), 1e-6)
    .map(v => { const out = new Array(6); PRIORITY.forEach((n, m) => { out[n] = clean(v[m]); }); return out; }) : [];
  return { dm: dmBasis, gamma: traceless.length ? d.echelon(traceless, 1e-6).map(row => row.map(clean)) : [], symmetric: ordered };
}

// The model of a crystal for the page: lattice (rows, the file's cell), sites [{position (fractional), species}],
// operations [{W, tau}] (the crystal's point operations, one per rotation, Cartesian in the file's frame), translations
// (the crystal's translations within the file's cell, fractional: its lattice's and centrings'), frame (rows: the ideal
// x, y, z in the file's frame).
export function interactionModel({ lattice, sites, operations, translations, frame, conventional = null }) {
  const A = la.transpose(lattice), Ainv = la.inverse(A);
  const M = d.orthonormal(frame.map(row => row.slice()));  // (made exactly orthonormal)
  const toFrame = W => exactRotation(d.multiply(d.multiply(M, W), d.transpose(M)));
  const all = operations.flatMap(({ W, tau }) => translations.map(t => ({ W, tau: la.add(tau, la.apply(A, t)) })));
  const cartesian = f => la.apply(A, f);
  // Sites by their place modulo the cell, on a grid of TOL.
  const grid = new Map();
  const cells = Math.round(1 / GRID);
  const cell = f => f.map(x => Math.floor((((x % 1) + 1) % 1) * cells) % cells);
  sites.forEach((site, index) => {
    const key = cell(site.position).join();
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(index);
  });
  function siteAt(point) {  // a Cartesian point → { index, shift } (fractional shift of the site's own position), or null
    const f = la.apply(Ainv, point);
    const [i, j, k] = cell(f);
    const n = cells;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const index of grid.get([(i + a + n) % n, (j + b + n) % n, (k + c + n) % n].join()) ?? []) {
        const delta = la.sub(f, sites[index].position);
        const shift = delta.map(Math.round);
        if (la.norm(la.apply(A, la.sub(delta, shift))) < TOL) return { index, shift };
      }
    }
    return null;
  }
  const proper = properPart;

  // A site's symmetry: the operations that keep it (modulo the cell), in the frame.
  function siteRotations(index) {
    const r = cartesian(sites[index].position);
    const found = new Map();
    for (const { W, tau } of all) {
      const image = siteAt(la.add(la.apply(W, r), tau));
      if (image?.index === index) found.set(W.flat().map(x => x.toFixed(6)).join(), toFrame(W));
    }
    return [...found.values()];
  }

  // A bond (i, j, shift): from site i in the cell to site j moved by `shift` (integers). Its key, either way round.
  const keyBond = (i, j, s) => `${i}|${j}|${s.join(',')}`;
  const canonical = (i, j, s) => { const a = keyBond(i, j, s), b = keyBond(j, i, s.map(x => -x)); return a < b ? a : b; };
  const ends = ({ i, j, shift }) => [cartesian(sites[i].position), cartesian(la.add(sites[j].position, shift))];
  function image(bond, { W, tau }) {  // the bond's image, i' → j' as the operation takes i → j, or null
    const [p, q] = ends(bond).map(r => siteAt(la.add(la.apply(W, r), tau)));
    if (!p || !q) return null;
    return { i: p.index, j: q.index, shift: la.sub(q.shift, p.shift) };
  }

  // The bond's symmetry and orbit: every image, once, with the operation that makes it (its proper part in the frame)
  // and whether the image is the bond itself, the same way round or swapped.
  function analyse(bond) {
    const key = canonical(bond.i, bond.j, bond.shift);
    const own = keyBond(bond.i, bond.j, bond.shift);
    const stabilizer = new Map(), orbit = new Map();
    for (const op of all) {
      const b = image(bond, op);
      if (!b) continue;
      const k = canonical(b.i, b.j, b.shift);
      const R = toFrame(proper(op.W));
      if (k === key) stabilizer.set(op.W.flat().map(x => x.toFixed(6)).join(), { R, W: toFrame(op.W), swapped: keyBond(b.i, b.j, b.shift) !== own });
      if (!orbit.has(k)) orbit.set(k, { ...b, R });
    }
    const operations_ = [...stabilizer.values()];
    let group = null;
    try { group = pointGroup(operations_.map(s => s.W)); } catch { group = null; }
    const [p, q] = ends(bond);
    const direction = d.apply(M, la.sub(q, p));  // from i to j, in the frame
    return { key, distance: la.norm(la.sub(q, p)), direction: la.scale(direction, 1 / la.norm(direction)), stabilizer: operations_, group,
      allowed: exchange(operations_), orbit: [...orbit.values()] };
  }

  // The bonds between the given sites, nearest first, grouped by orbit: up to `count` distances (shells), each with its
  // orbits [{ bond (the first found, from the lowest site), distance, analysis, coordination (bonds per site of the
  // orbit's first site) }].
  function shells(indices, count = 6, start = 0) {
    const chosen = new Set(indices);
    const lengths = lattice.map(la.norm);
    const volume = Math.abs(la.det(lattice));
    const heights = [0, 1, 2].map(n => volume / la.norm(la.cross(lattice[(n + 1) % 3], lattice[(n + 2) % 3])));  // between planes
    const found = [];
    let reach = Math.min(...lengths) * 1.01;
    // Widen the search until it holds enough distances.
    for (let attempt = 0; attempt < 6; attempt++) {
      found.length = 0;
      const span = heights.map(h => Math.ceil(reach / h) + 1);
      for (const i of chosen) for (const j of chosen) {
        for (let a = -span[0]; a <= span[0]; a++) for (let b = -span[1]; b <= span[1]; b++) for (let c = -span[2]; c <= span[2]; c++) {
          const shift = [a, b, c];
          if (i === j && !a && !b && !c) continue;
          const distance = la.norm(cartesian(la.sub(la.add(sites[j].position, shift), sites[i].position)));
          if (distance <= reach && distance > 1e-3) found.push({ i, j, shift, distance });
        }
      }
      const distances = [...new Set(found.map(b => b.distance.toFixed(3)))];
      if (distances.length >= start + count + 1) break;
      reach *= 1.6;
    }
    found.sort((p, q) => p.distance - q.distance || p.i - q.i || p.j - q.j);
    const distances = [...new Set(found.map(b => b.distance.toFixed(3)))].slice(start, start + count);
    const seen = new Set(), out = [];
    for (const text of distances) {
      const orbits = [];
      for (const bond of found.filter(b => b.distance.toFixed(3) === text)) {
        const key = canonical(bond.i, bond.j, bond.shift);
        if (seen.has(key)) continue;
        const first = analyse(bond);
        for (const member of first.orbit) seen.add(canonical(member.i, member.j, member.shift));
        // Its reference: the member whose allowed D and Γ are written with the fewest entries in the frame (as Sunny
        // chooses), then from the lowest site, i before j, with the least shift.
        const entries = R => first.allowed.dm.map(v => la.apply(R, v)).flat().concat(first.allowed.gamma
          .flatMap(v => { const m = fromSymmetric(v); return d.multiply(d.multiply(R, m), d.transpose(R)).flat(); }))
          .filter(x => Math.abs(x) > 1e-9).length;
        const score = member => entries(member.R) + 1e-2 * (member.i + member.j) + (member.i <= member.j ? 0 : 5e-3)
          + 1e-3 * member.shift.reduce((sum, x) => sum + Math.abs(x) + (x < 0 ? 0.5 : 0), 0);
        const best = first.orbit.reduce((p, q) => (score(q) < score(p) - 1e-12 ? q : p));
        const reference = { i: best.i, j: best.j, shift: best.shift, distance: bond.distance };
        const analysis = best === first.orbit[0] ? first : analyse(reference);
        // (a bond from a site to its own image touches each of its atoms twice: from it, and to it)
        const around = site => analysis.orbit.reduce((sum, b) => sum + (b.i === site) + (b.j === site), 0);
        orbits.push({ bond: reference, distance: bond.distance, analysis, coordination: around(reference.i), coordinationJ: around(reference.j) });
      }
      out.push({ distance: Number(text), orbits });
    }
    return out;
  }

  // Each site's orbit: its first site (the reference), and the rotation R (in the frame) that carries the reference's
  // local axes to it. They are carried from neighbour to neighbour, nearest first (a spanning tree of the orbit by
  // distance), each step by the operation that takes the one site onto the other most locally: the one that moves the
  // middle of the bond between them least (a rotation about an axis through it rather than a screw), a rotation before
  // a reflection; its proper part, det(W) W (spins are axial). Carried so, a pyrochlore's z all point into their up
  // tetrahedra (as its papers' local axes do): carried from the reference alone, by whatever operation reaches each
  // site, they would point in or out as that operation happened to take an up tetrahedron to an up or a down one.
  let references = null;
  function referenceOf(index) {
    if (!references) {
      references = sites.map(() => null);
      const orbitOf = sites.map(() => -1);
      sites.forEach((site, s) => {
        if (orbitOf[s] >= 0) return;
        const r = cartesian(site.position);
        for (const { W, tau } of all) {
          const t = siteAt(la.add(la.apply(W, r), tau));
          if (t && orbitOf[t.index] < 0) orbitOf[t.index] = s;
        }
      });
      const cellShifts = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) cellShifts.push([a, b, c]);
      for (const ref of new Set(orbitOf)) {
        const members = sites.map((_, n) => n).filter(n => orbitOf[n] === ref);
        references[ref] = { ref, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
        const done = new Set([ref]);
        // Each site not done: its shortest bond to one done (Prim's way, each site's best kept as sites are done: the
        // user's, PCN-20's 96 Cu took seconds when every pair was measured again at each step), the lower p on ties.
        const nearest = new Map();
        const reach = p => {
          for (const q of members) {
            if (done.has(q)) continue;
            for (const shift of cellShifts) {
              const length = la.norm(cartesian(la.sub(la.add(sites[q].position, shift), sites[p].position)));
              const c = nearest.get(q);
              if (!c || length < c.length - 1e-6 || (Math.abs(length - c.length) <= 1e-6 && p < c.p)) nearest.set(q, { p, q, shift, length });
            }
          }
        };
        reach(ref);
        while (done.size < members.length) {
          // The shortest bond from a site done to one not (the nearest copy of it), lower indices first on ties.
          let best = null;
          for (const c of nearest.values()) {
            if (!best || c.length < best.length - 1e-6 || (Math.abs(c.length - best.length) <= 1e-6 && (c.q < best.q || (c.q === best.q && c.p < best.p)))) best = c;
          }
          const { p, q, shift } = best;
          nearest.delete(q);
          const from = cartesian(sites[p].position), to = cartesian(la.add(sites[q].position, shift));
          const middle = la.scale(la.add(from, to), 0.5);
          // The operations that take p onto q (some copy of it), each moved by a whole cell to land on that one, by
          // how far they move the bond's middle; rotations first.
          let chosen = null;
          for (const { W, tau } of all) {
            const image = la.add(la.apply(W, from), tau);
            const delta = la.apply(Ainv, la.sub(image, to));
            const cells_ = delta.map(Math.round);
            if (la.norm(la.apply(A, la.sub(delta, cells_))) > TOL) continue;
            const moved = la.norm(la.sub(la.sub(la.add(la.apply(W, middle), tau), la.apply(A, cells_)), middle));
            const score = moved + (la.det(W) > 0 ? 0 : 1e-6);
            if (!chosen || score < chosen.score - 1e-9) chosen = { W, score };
          }
          const step = toFrame(proper(chosen.W));
          references[q] = { ref, R: d.multiply(step, references[p].R) };
          done.add(q);
          reach(q);
        }
      }
    }
    return references[index];
  }
  // A site's local axes: its orbit's reference's natural axes carried to it (rows x, y, z in the frame), and whether it
  // has them; else the frame's own.
  // An orbit's axes may be turned over (Flip): a half turn about each site's x (y and z reversed), all its sites alike,
  // for the conventions symmetry cannot choose (a pyrochlore's z into or out of its up tetrahedra).
  const frames = new Map(), flipped = new Set();
  function siteFrame(index) {
    const { ref, R } = referenceOf(index);
    if (!frames.has(ref)) frames.set(ref, naturalAxes(siteRotations(ref)));
    const F = frames.get(ref);
    if (!F) return { F: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], natural: false };
    const carried = d.multiply(F, d.transpose(R));
    return { F: flipped.has(ref) ? [carried[0], carried[1].map(x => -x), carried[2].map(x => -x)] : carried, natural: true };
  }
  const inFrame = (rotations, F) => (F ? rotations.map(W => exactRotation(d.multiply(d.multiply(F, W), d.transpose(F)))) : rotations);
  // A direction (in the frame) along the conventional cell's edges, [uvw] in the smallest integers, or null.
  function uvw(v) {
    if (!conventional) return null;
    const c = d.apply(d.transpose(la.inverse(conventional)), v);  // v = Σ cᵢ aᵢ
    const top = Math.max(...c.map(Math.abs));
    for (let n = 1; n <= 12; n++) {
      const scaled = c.map(x => x / top * n);
      if (scaled.every(x => Math.abs(x - Math.round(x)) < 1e-4)) {
        const ints = scaled.map(Math.round);
        const g = ints.reduce((a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; });
        return ints.map(x => x / (g || 1) + 0);
      }
    }
    return null;
  }

  return {
    siteRotations,
    siteFrame,
    carrier: index => referenceOf(index).R,  // the rotation that carries the orbit's reference site to this one
    orbitOf: index => referenceOf(index).ref,
    flipAxes: index => { const { ref } = referenceOf(index); if (!flipped.delete(ref)) flipped.add(ref); },
    unflipAxes: () => flipped.clear(),
    uvw,
    siteGroup: index => { try { return pointGroup(siteRotations(index)); } catch { return null; } },
    // The g-tensor a site allows: J = R J Rᵀ for each of its operations (a bond from the site to itself), as Sunny's.
    // (each in the axes F, rows, where given)
    gTensor: (index, F = null) => exchange(inFrame(siteRotations(index), F).map(W => ({ R: properPart(W), swapped: false }))),
    anisotropy: (index, F = null) => anisotropy(inFrame(siteRotations(index), F)),
    analyse,
    shells,
    canonical,
    frame: M,
  };
}
