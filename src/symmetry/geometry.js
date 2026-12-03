// The symmetry elements of a space group, where they are in the file's cell: rotation and screw axes, rotoinversion
// axes with their centres, mirror and glide planes, inversion centres. From each operation x -> W x + τ (Cartesian),
// as International Tables find an operation's geometric element: its intrinsic translation w = (1/N) Σ W^k τ (N the
// order of W), and its location, the fixed points of x -> W x + (τ − w).
//
// An element: { kind: 'axis' | 'plane' | 'centre', order (2, 3, 4, 6; for a rotoinversion axis -3, -4, -6),
// screw (k of n_k), glide ('a', 'b', 'c', 'g', 'n', 'd' or 'e'; '' for a mirror) with kind (as drawn: 'axial', 'n',
// 'd' or 'e'), glideVector (Cartesian, in the plane) and glideIn (on the conventional cell's mesh), point (a point of it, Cartesian), direction (an axis's,
// unit, Cartesian), normal (a plane's, unit, Cartesian), operation (the one it was found from, { W, tau }, Cartesian) }.
import * as la from '../math/linalg.js';

const TOL = 1e-4;
const identity = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const minus = W => W.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x));

// The unit axis of a proper rotation, oriented so that the rotation turns positively about it, and its angle.
function axisAngle(W) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (W[0][0] + W[1][1] + W[2][2] - 1) / 2)));
  const axial = [W[2][1] - W[1][2], W[0][2] - W[2][0], W[1][0] - W[0][1]];
  if (la.norm(axial) > 1e-6) return [la.scale(axial, 1 / la.norm(axial)), angle];
  // A half turn: W + 1 has the axis in its columns.
  const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => W[i][j] + (i === j ? 1 : 0)));
  const best = columns.reduce((p, q) => (la.norm(q) > la.norm(p) ? q : p));
  const n = la.scale(best, 1 / la.norm(best));
  // (a half turn's sense is no matter; its axis made to point first along a, then b, then c, for a fixed choice)
  const sign = Math.sign(n.find(x => Math.abs(x) > 1e-9) ?? 1);  // (not a component that is rounding's noise)
  return [la.scale(n, sign), angle];
}

// The point nearest the origin of {x : M x = b} (a line or a plane of fixed points, or one point), by least squares.
function solve(M, b) {
  const MtM = la.mul(la.transpose(M), M);
  const { values, vectors } = la.symmetricEigen(MtM);
  const rhs = la.apply(la.transpose(M), b);
  const top = Math.max(...values);
  return vectors.reduce((x, v, n) => (values[n] > 1e-9 * top ? la.add(x, la.scale(v, la.dot(v, rhs) / values[n])) : x), [0, 0, 0]);
}

// The shortest translation of the group along a direction (the lattice's period there, with its centrings).
function period(direction, translations) {
  let best = Infinity;
  for (const t of translations) {
    const along = la.dot(t, direction);
    if (Math.abs(along) > TOL && la.norm(la.sub(t, la.scale(direction, along))) < TOL) best = Math.min(best, Math.abs(along));
  }
  return best;
}

// A plane's mesh: its two shortest independent translations (normal n; candidates Cartesian), Cartesian. In two
// dimensions these are a basis of the plane's lattice.
function mesh(n, candidates) {
  const found = candidates.filter(v => la.norm(v) > TOL && Math.abs(la.dot(v, n)) < 1e-6 * la.norm(v))
    .sort((p, q) => la.norm(p) - la.norm(q));
  const u = found[0];
  return u && [u, found.find(w => la.norm(la.cross(u, w)) > 1e-6 * la.norm(u) * la.norm(w))];
}

// A vector of the plane as s u + t v on its mesh [u, v].
function onMesh(g, [u, v]) {
  const [uu, uv, vv, gu, gv] = [la.dot(u, u), la.dot(u, v), la.dot(v, v), la.dot(g, u), la.dot(g, v)];
  const det = uu * vv - uv * uv;
  return [(vv * gu - uv * gv) / det, (uu * gv - uv * gu) / det];
}

// A glide, from the in-plane part of τ, as International Tables name and draw it (Tables 2.1.2.1 and 2.1.2.2), on the
// conventional cell's mesh (its edges in the plane, no centrings):
//   - half an edge: axial, a, b or c along those axes, g along another (dashed);
//   - half a diagonal: n (dash-dotted); a hexagonal mesh's a + b is an edge;
//   - a quarter of a diagonal: d (dash-dotted, with arrows);
//   - two axial glides on one plane (a centring apart): e (found where the copies meet: elementsInBlock);
//   - any other, g, drawn by the plane's own lattice (its centrings too) as above: half an edge dashed, half a
//     diagonal dash-dotted (Fm-3m's x − y = ¼, glide (¼, ¼, ½)).
// kind is what is drawn ('axial', 'n', 'd', 'e'); glideIn the glide on the conventional mesh (equal glides compared
// there). null for a mirror (a glide that is one of the plane's translations).
function glideOf(inPlane, n, conventional, translations) {
  const integers = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) integers.push(la.apply(la.transpose(conventional), [i, j, k]));
  const m = mesh(n, integers);
  const glideIn = onMesh(inPlane, m).map(x => x - Math.round(x));
  if (glideIn.every(x => Math.abs(x) < TOL)) return null;
  const glideVector = la.add(la.scale(m[0], glideIn[0]), la.scale(m[1], glideIn[1]));
  const halves = (mesh_, st) => {  // half an edge or half a diagonal: 'axial' or 'n' (else null)
    if (!st.every(x => Math.abs(Math.abs(x) - 0.5) < TOL || Math.abs(x) < TOL)) return null;
    const L = la.scale(la.add(la.scale(mesh_[0], st[0]), la.scale(mesh_[1], st[1])), 2);
    return la.norm(L) > Math.max(la.norm(mesh_[0]), la.norm(mesh_[1])) * (1 + 1e-6) ? 'n' : 'axial';
  };
  const quarter = glideIn.every(x => Math.abs(Math.abs(x) - 0.25) < TOL);
  if (quarter) return { glide: 'd', kind: 'd', glideVector, glideIn };
  const kind = halves(m, glideIn);
  if (kind === 'n') return { glide: 'n', kind, glideVector, glideIn };
  if (kind === 'axial') {
    const f = la.apply(la.inverse(la.transpose(conventional)), la.scale(glideVector, 2)).map(x => Math.round(Math.abs(x) * 1e4) / 1e4);
    const glide = ['a', 'b', 'c'].find((letter, i) => f[i] === 1 && f.every((x, j) => j === i || x === 0)) ?? 'g';
    return { glide, kind, glideVector, glideIn };
  }
  const own = mesh(n, translations) ?? m;
  const st = onMesh(glideVector, own).map(x => x - Math.round(x));
  if (st.every(x => Math.abs(x) < TOL)) return null;
  return { glide: 'g', kind: halves(own, st) ?? 'axial', glideVector, glideIn, general: true };
}

// Are two glides of one plane the same: equal or opposite, modulo its mesh?
const sameGlide = (p, q) => [1, -1].some(sign => p.glideIn.every((x, i) => {
  const d = x - sign * q.glideIn[i];
  return Math.abs(d - Math.round(d)) < TOL;
}));

// The group's elements. operations: [{W, tau, primed}] Cartesian (every operation of the group in the file's cell, its
// centrings' too, a magnetic group's anti-centrings' with their primes; primed: coupled with time reversal, which each
// element keeps, as Litvin's (2008) tables colour it); translations: the group's pure translations near the origin (Cartesian), for the screws' periods
// and the planes' lattices; conventional: the conventional cell's edges (rows), for glide letters; cell: the edges
// whose translations each operation is taken with (an inversion at τ/2 is also one at (τ + L)/2, and an axis has
// copies, rotation or screw, between the lattice's): the conventional cell's, which a magnetic cell may hold twice.
export function symmetryElements(operations, translations, conventional, cell = null) {
  const found = [];
  const lattice = [];
  if (cell) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) lattice.push(la.add(la.add(la.scale(cell[0], i), la.scale(cell[1], j)), la.scale(cell[2], k)));
  else lattice.push([0, 0, 0]);
  const all = operations.flatMap(({ W, tau, primed = false }) => lattice.map(L => ({ W, tau: la.add(tau, L), primed })));
  for (const { W, tau, primed } of all) {
    const det = la.det(W);
    const operation = { W, tau, primed };
    if (W.every((row, i) => row.every((x, j) => Math.abs(x - identity[i][j]) < TOL))) continue;  // a translation
    if (det > 0) {
      const [n, angle] = axisAngle(W);
      const order = Math.round(2 * Math.PI / angle);
      // The intrinsic translation (along the axis) and the axis through the fixed points of what remains.
      const w = la.scale(n, la.dot(tau, n));
      const point = solve(minus(W), la.sub(tau, w));
      const T = period(n, translations);
      const k = Number.isFinite(T) ? ((Math.round(order * la.dot(w, n) / T) % order) + order) % order : 0;
      found.push({ kind: 'axis', order, screw: k, point, direction: n, operation, primed });
    } else if (W.every((row, i) => row.every((x, j) => Math.abs(x + identity[i][j]) < TOL))) {
      found.push({ kind: 'centre', point: la.scale(tau, 0.5), operation, primed });
    } else {
      const [n, alpha] = axisAngle(W.map(row => row.map(x => -x)));  // −W turns by alpha about n
      if (Math.abs(alpha - Math.PI) < 1e-3) {  // a mirror or glide: the plane x·n = (τ·n)/2, the glide its in-plane part
        const point = la.scale(n, la.dot(tau, n) / 2);
        const glide = glideOf(la.sub(tau, la.scale(n, la.dot(tau, n))), n, conventional, translations) ?? { glide: '' };
        found.push({ kind: 'plane', ...glide, point, normal: n, operation, primed });
      } else {  // a rotoinversion: its axis, and its one fixed point
        const order = Math.round(2 * Math.PI / (Math.PI - alpha));  // −W's angle α: −3 (α = 60°), −4 (90°), −6 (120°)
        found.push({ kind: 'axis', order: -{ 6: 3, 4: 4, 3: 6 }[order] || -order, screw: 0, point: solve(minus(W), tau), direction: n, centre: true, operation, primed });
      }
    }
  }
  // The same element from several operations once (4⁺, 4⁻ and 2 on one line stay apart: the block chooses among them).
  const seen = new Map();
  const key = e => [e.kind, e.primed ? 1 : 0, e.order ?? '', e.screw ?? '', e.glide ?? '', ...(e.glideIn ?? []).map(x => x.toFixed(4)), e.centre ? 1 : 0,
    ...(e.direction ?? e.normal ?? []).map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)),
    ...(e.kind === 'axis' ? la.sub(e.point, la.scale(e.direction, la.dot(e.point, e.direction)))
      : e.kind === 'plane' ? [la.dot(e.point, e.normal)] : e.point).map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4))].join();
  for (const e of found) if (!seen.has(key(e))) seen.set(key(e), e);
  return [...seen.values()];
}

// The elements in a block (fractional [least, most] along each edge, or n for [0, n]; lattice rows, Cartesian): every
// copy of each element by the group's lattice (edges: rows, Cartesian; the conventional cell's, which a magnetic cell
// may hold twice) that meets the block, axes clipped to it (two ends), planes to it (their corners), the same element
// met twice once. A line or plane is kept with the highest of what lies on it: a 4-fold axis over the 2-fold that is
// its square; a glide plane that is also a mirror is a mirror. Each keeps the operations that lie on it (operations:
// [{ W, tau }], Cartesian, each copy's own: x -> W x + τ moved by s is x -> W x + τ + s − W s): an axis's every
// rotation, screw and rotoinversion, a plane's reflection (an e plane's two), a centre's inversion.
export function elementsInBlock(elements, lattice, block, edges = lattice) {
  const bounds = block.map(r => (Array.isArray(r) ? r : [0, r]));
  const A = la.transpose(lattice);
  const Ainv = la.inverse(A);
  const frac = x => la.apply(Ainv, x);
  const inside = f => f.every((x, i) => x > bounds[i][0] - 1e-6 && x < bounds[i][1] + 1e-6);
  // The shifts: whole cells of the group's lattice, from before the block's lowest corner to past its highest.
  const E = la.transpose(edges), Einv = la.inverse(E);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(c => la.apply(Einv, la.apply(A, [c & 1, (c >> 1) & 1, (c >> 2) & 1].map((x, i) => bounds[i][x]))));
  const range = i => [Math.floor(Math.min(...corners.map(c => c[i]))) - 1, Math.ceil(Math.max(...corners.map(c => c[i]))) + 1];
  const [[i0, i1], [j0, j1], [k0, k1]] = [0, 1, 2].map(range);
  const shifts = [];
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) shifts.push(la.apply(E, [i, j, k]));
  const lines = near(), planes = near(), centres = near();
  // A line through p along d, clipped to the block: its two ends (fractional parameters on the box's faces).
  const clipLine = (p, d) => {
    const fp = frac(p), fd = frac(d);
    let lo = -Infinity, hi = Infinity;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(fd[i]) < 1e-9) { if (fp[i] < bounds[i][0] - 1e-6 || fp[i] > bounds[i][1] + 1e-6) return null; continue; }
      const [a, b] = [(bounds[i][0] - fp[i]) / fd[i], (bounds[i][1] - fp[i]) / fd[i]].sort((x, y) => x - y);
      lo = Math.max(lo, a); hi = Math.min(hi, b);
    }
    return hi - lo > 1e-6 ? [la.add(p, la.scale(d, lo)), la.add(p, la.scale(d, hi))] : null;
  };
  for (const element of elements) {
    for (const shift of shifts) {
      const point = la.add(element.point, shift);
      const moved = element.operation ? [{ W: element.operation.W, tau: la.add(element.operation.tau, la.sub(shift, la.apply(element.operation.W, shift))), primed: element.operation.primed }] : [];
      if (element.kind === 'centre') {
        if (inside(frac(point)) && !centres.find(point)) centres.set(point, { ...element, point, operations: moved });
      } else if (element.kind === 'axis') {
        const ends = clipLine(point, element.direction);
        if (!ends) continue;
        const middle = la.scale(la.add(ends[0], ends[1]), 0.5);
        const sameEnds = line => [0, 1].some(i => la.norm(la.sub(line.ends[i], ends[0])) < 1e-4 && la.norm(la.sub(line.ends[1 - i], ends[1])) < 1e-4);
        let line = lines.find(middle, sameEnds);
        if (!line) lines.add(middle, line = { kind: 'axis', ends, direction: element.direction, on: [] });  // (lines share middles)
        line.on.push({ ...element, point, operations: moved });
      } else {
        // A plane: its points in the block (the box's edges where they cross it), its key its normal and offset.
        const n = element.normal;
        const offset = la.dot(point, n);
        const corners = [];
        for (const [i, j, k3] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
          for (const u of bounds[j]) for (const v of bounds[k3]) {
            const p0 = [0, 0, 0]; p0[i] = bounds[i][0]; p0[j] = u; p0[k3] = v;
            const q0 = [...p0]; q0[i] = bounds[i][1];
            const [x0, x1] = [la.apply(A, p0), la.apply(A, q0)];
            const [d0, d1] = [la.dot(x0, n) - offset, la.dot(x1, n) - offset];
            if (Math.abs(d0) < 1e-5) corners.push(x0);
            if (Math.abs(d1) < 1e-5) corners.push(x1);  // (both ends: a plane on a face of the block has four corners)
            if (d0 * d1 < 0 && Math.abs(d0) >= 1e-5 && Math.abs(d1) >= 1e-5) corners.push(la.add(x0, la.scale(la.sub(x1, x0), d0 / (d0 - d1))));
          }
        }
        const unique = dedupe(corners);
        if (unique.length < 3) continue;  // (a plane that only touches an edge or a corner of the block)
        const sign = Math.sign(n.find(x => Math.abs(x) > 1e-9));  // (not a component that is rounding's noise)
        const k = [...la.scale(n, sign), offset * sign];  // (the plane: its normal, one way round, and its offset)
        const old = planes.find(k);
        if (!old) planes.set(k, { ...element, corners: unique, operations: moved });
        else if (old.glide && !element.glide) planes.set(k, { ...element, corners: old.corners, operations: moved });  // a mirror wins
        else if (old.glide && element.glide && old.glide !== 'e' && !sameGlide(old, element)) {
          // Two glides on one plane: e where both are axial (NaCl's x = ¼: b/2 and c/2); else the plainer, by rank
          // (R-3c's c/2, not (⅔, ⅓, −⅙), the same reflection a centring later).
          const rank = e => (e.general ? 3 : { axial: 0, n: 1, d: 2 }[e.kind]);
          if (old.kind === 'axial' && element.kind === 'axial' && !old.general && !element.general) planes.set(k, { ...old, glide: 'e', kind: 'e', operations: [...old.operations, ...moved] });
          else if (rank(element) < rank(old)) planes.set(k, { ...element, corners: old.corners, operations: moved });
        }
      }
    }
  }
  // Each line's symbol, as International Tables draw one for all that lies on it: its highest rotation or screw (a
  // rotation over a screw of its order), or its rotoinversion where that is the higher (3̄ over 3, 4̄ over 2, 6̄ over
  // 3); with an inversion centre on it, n/m (2/m, 4/m, 4_2/m, 6/m, 6_3/m).
  const centreList = centres.values();
  const axes = lines.values().map(line => {
    const proper = line.on.filter(e => e.order > 0).sort((p, q) => q.order - p.order || (p.screw ? 1 : 0) - (q.screw ? 1 : 0))[0];
    const improper = line.on.filter(e => e.order < 0).sort((p, q) => p.order - q.order)[0];
    const d = line.direction;
    const onLine = c => la.norm(la.sub(la.sub(c.point, line.ends[0]), la.scale(d, la.dot(la.sub(c.point, line.ends[0]), d)))) < 1e-4;
    const centred = centreList.some(onLine);
    let symbol;  // (primed: the chosen element's, coupled with time reversal)
    if (improper && (!proper || -improper.order > proper.order || (improper.order === -3 && proper.order === 3)
      || (improper.order === -6 && proper.order === 3))) symbol = { order: improper.order, screw: 0, centred: false, primed: Boolean(improper.primed) };
    else symbol = { order: proper.order, screw: proper.screw, centred: centred && proper.order % 2 === 0, primed: Boolean(proper.primed) };
    const span = la.sub(line.ends[1], line.ends[0]);
    const onSegment = p => { const s = la.dot(la.sub(p, line.ends[0]), span) / la.dot(span, span); return s >= -1e-6 && s <= 1 + 1e-6; };
    // (its rotoinversions, those whose centre is on the segment drawn)
    return { ...line, ...symbol, operations: line.on.filter(e => !e.centre || onSegment(e.point)).flatMap(e => e.operations) };
  });
  return { axes, planes: planes.values(), centres: centreList };
}

// A map from points (any dimension) to values, a point found again within 1e-4 of where it was set: looked for in its
// cell of a 0.01 grid and the cells around it, so that no rounding edge parts two copies of one point (x = ½ of a
// 10.325 Å cell is 5.1625 Å, on the edge of a 0.001 rounding). find(point, accept): the value there that accept takes;
// set(point, value) puts it there, in place of what is there; add(point, value) puts it beside.
function near() {
  const cells = new Map();
  const index = point => point.map(x => Math.floor(x / 1e-2));
  const around = point => {
    let keys = [[]];
    for (const i of index(point)) keys = keys.flatMap(k => [i - 1, i, i + 1].map(j => [...k, j]));
    return keys.map(k => k.join());
  };
  const close = (p, q) => p.every((x, i) => Math.abs(x - q[i]) < 1e-4);
  const find = (point, accept = () => true) => {
    for (const k of around(point)) for (const entry of cells.get(k) ?? []) if (close(entry.point, point) && accept(entry.value)) return entry.value;
    return undefined;
  };
  return {
    find,
    set(point, value) {
      for (const k of around(point)) for (const entry of cells.get(k) ?? []) if (close(entry.point, point)) { entry.value = value; return; }
      this.add(point, value);
    },
    add(point, value) {
      const k = index(point).join();
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ point, value });
    },
    values: () => [...cells.values()].flat().map(entry => entry.value),
  };
}

function dedupe(points) {
  const out = [];
  for (const p of points) if (!out.some(q => la.norm(la.sub(p, q)) < 1e-4)) out.push(p);
  return out;
}
