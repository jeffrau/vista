// A vector image of the view: an SVG of shapes, sharp at any size, each one a thing a drawing program can select.
// Not the screen's picture: no lighting from the scene, no shadows or reflections; atoms, sticks and arrows shaded
// simply, lit from where the view's light is (a Drawing's from the upper left). Orthographic or in perspective, as the view is (the user's, 5 December: "The SVG
// should follow the view. That's the whole point."): in perspective an atom's picture is the cone of the eye's rays
// that graze it, a stick's sides and a head's are the lines along it that the eye's rays graze, each circle on a
// piece is drawn as the ellipse its picture is, a plane's near side is the side the eye is on, and nearer is nearer
// the eye.
//
// How it is ordered. The picture is painted from the back to the front, so every piece must be wholly before or
// behind every other it overlaps. Pieces that pass through each other are cut first:
//   - A binary space partition on the flat faces (the polyhedra's, a sheet's). Whatever straddles a face's plane is cut
//     by it: a face into two polygons, a line into two lengths, an atom into two caps, a stick into two lengths with
//     an oblique end. Each side is partitioned in turn; the pieces are then painted from the far side of each plane to
//     the near one, as the eye sees it. Between pieces that no face separates, the further first.
//   - A curved piece (an atom, a sphere or an ellipsoid; a stick, a cylinder between two flat ends) is a convex body:
//     itself less the half-spaces it has been cut by. Its picture is the convex hull of its edges' pictures: its rim
//     as the eye sees it, the curve each cutting plane makes on it, the corners where those meet.
//   - Pieces of one atom or stick that nothing overlapping is painted between are joined again, and a plane that no
//     longer bounds a piece is forgotten, so that only what a face really passes through stays cut.
//   - A stick ends on the circle where it leaves an atom, not at the atom's centre; one that runs through an atom (a
//     moment's arrow) is two sticks, one each side.
//   - A line (a cell's edge, a polyhedron's) is cut where its picture crosses the outline of an atom, a stick or an
//     arrow's head, and where it enters and leaves the atom or the stick itself: each length is then wholly before
//     it, behind it or within it. What is within is left out (kept, and painted first, where the atom is seen
//     through), and each length is painted after everything it is before and ahead of everything it is behind.
//   - A piece of a cut atom is a shape of its own: its outline, filled from the atom's shading set down where the
//     atom is (a gradient an atom, its colours its colour's by reference), so that every piece of one atom is shaded
//     as the whole atom would be there. (Not the atom's circle with the outline as its clip: the two edges lay on
//     each other and were smoothed twice, and an ellipsoid's clip was taken in the ellipse's own turned space.)
//   - A curved piece's outline is written as what it is: arcs of the ellipses its edges are on the picture (the
//     atom's rim, the curve a plane cuts on it, a stick's end), straight between them. Its points are still taken
//     along each curve, 0.04 px from it at most, to find which of them the outline is made of; where a stick's side
//     or a cone's leaves its end, and where two cuts cross, the point is the exact one.
// Nothing here knows three.js or the page: positions are [x, y, z] in Å, colours '#rrggbb'.
import { wordWidth } from './pdf.js';  // (a word's width, to place grown words apart)

const add = (a, b, s = 1) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const apply = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];  // m: rows
const transposed = m => [0, 1, 2].map(j => [m[0][j], m[1][j], m[2][j]]);
function inverted(m) {
  const [a, b, c] = m, det = dot(a, cross(b, c));
  return transposed([cross(b, c), cross(c, a), cross(a, b)].map(row => row.map(x => x / det)));
}
// Two unit vectors square to v and to each other.
const across = v => { const first = unit(cross(v, Math.abs(v[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [first, cross(v, first)]; };

// The view: the point `centre` is drawn at `origin` (px), `right` and `up` are the screen's directions, `eye` points at
// the viewer, `scale` is px to the Å. at(p): its place on the picture; depth(p): larger, further. And what the rest
// asks of a view, of either kind alike: toward(p), the way from p to the eye; scaleAt(p, reach), px to the Å there (at
// the nearest of what reaches so far round p); facing(normal, offset), whether the eye is on the normal's side of the
// plane normal · x = offset; along(a, b, f), how far from a to b (0 to 1) the point is whose picture is f of the way
// from a's to b's; rimOf(centre, inverse), an atom's rim in the space where it is the unit ball (x = centre + A y,
// inverse A⁻¹): the circle whose points' normals are square to the eye's ray, { axis, at, radius }, its middle at
// `at` along `axis`; curves(…), curves in space { centre, p, q, step } (their points centre + p cos t + q sin t) on
// the picture: { c, p, q, step } an ellipse c + p cos s + q sin s, with at(t), the picture of the point at t, and
// phase(t), its s (none: s = t).
export function orthographic({ centre, origin, right, up, eye, scale }) {
  const at = p => { const d = sub(p, centre); return [origin[0] + scale * dot(d, right), origin[1] - scale * dot(d, up)]; };
  const flat = v => [scale * dot(v, right), -scale * dot(v, up)];
  return { centre, origin, right, up, eye, scale, camera: null, at,
    depth: p => -dot(sub(p, centre), eye),
    toward: () => eye, scaleAt: () => scale, facing: normal => dot(normal, eye) > 0, along: (a, b, f) => f,
    rimOf: (middle, inverse) => ({ axis: unit(apply(inverse, eye)), at: 0, radius: 1 }),
    curves: curves => curves.map(({ centre: middle, p, q, step }) => {
      const c = at(middle), [P, Q] = [flat(p), flat(q)];
      return { c, p: P, q: Q, step, at: t => [c[0] + P[0] * Math.cos(t) + Q[0] * Math.sin(t), c[1] + P[1] * Math.cos(t) + Q[1] * Math.sin(t)], phase: null };
    }) };
}
// In perspective: the eye at `camera`, looking along −eye, the picture `focal` px before it (the screen's: half its
// height over the tangent of half the field of view, times the zoom), its middle at `origin`; `centre` the point
// looked at (scale: px to the Å there). A point's picture: its place across the eye's axis over how far it is along
// it. A curve in space: an ellipse's picture is an ellipse, found from the curve's dual conic, C* = h(p) h(p)ᵀ +
// h(q) h(q)ᵀ − h(o) h(o)ᵀ (h: the picture's homogeneous coordinates, o: the curve's middle from the eye), which is
// λ [[S − c cᵀ, −c], [−cᵀ, −1]] for the ellipse of middle c and S = P Pᵀ + Q Qᵀ; its own half-widths P, Q along S's
// axes, Q's sign that of the picture's own way round. A point at t is not at s = t on it (the middle of a circle's
// picture is not the picture of its middle): phase(t) finds its s. near: how near the eye anything is drawn (the
// screen's near plane), Å along its axis: ahead(p, reach), whether p is so far before it with `reach` to spare;
// meet(a, b), how far from a to b the line from a reaches it.
export function perspective({ camera, origin, right, up, eye, focal, centre, near = 0.01 }) {
  const z = p => -dot(sub(p, camera), eye);  // (how far before the eye, along its axis)
  const at = p => { const d = sub(p, camera), w = -dot(d, eye); return [origin[0] + focal * dot(d, right) / w, origin[1] - focal * dot(d, up) / w]; };
  const homogeneous = v => { const w = -dot(v, eye); return [focal * dot(v, right) + origin[0] * w, -focal * dot(v, up) + origin[1] * w, w]; };
  const curve = ({ centre: middle, p, q, step }) => {
    const [hp, hq, ho] = [homogeneous(p), homogeneous(q), homogeneous(sub(middle, camera))];
    const dual = (i, j) => hp[i] * hp[j] + hq[i] * hq[j] - ho[i] * ho[j], lambda = -dual(2, 2);
    const c = [-dual(0, 2) / lambda, -dual(1, 2) / lambda];
    const [a, b, d] = [dual(0, 0) / lambda + c[0] * c[0], dual(0, 1) / lambda + c[0] * c[1], dual(1, 1) / lambda + c[1] * c[1]];
    const mean = (a + d) / 2, spread = Math.hypot((a - d) / 2, b), [rx, ry] = [Math.sqrt(Math.max(0, mean + spread)), Math.sqrt(Math.max(0, mean - spread))];
    const turn = Math.atan2(2 * b, a - d) / 2, e1 = [Math.cos(turn), Math.sin(turn)], e2 = [-Math.sin(turn), Math.cos(turn)];
    const point = t => at(add(add(middle, p, Math.cos(t)), q, Math.sin(t)));
    const [x0, x1] = [point(0), point(1e-3)], way = Math.sign((x0[0] - c[0]) * (x1[1] - x0[1]) - (x0[1] - c[1]) * (x1[0] - x0[0])) || 1;
    const P = [rx * e1[0], rx * e1[1]], Q = [way * ry * e2[0], way * ry * e2[1]];
    const phase = t => {
      if (ry < 1e-9 || rx < 1e-9) return t;
      const x = point(t), v = [x[0] - c[0], x[1] - c[1]], s = Math.atan2(way * (v[0] * e2[0] + v[1] * e2[1]) / ry, (v[0] * e1[0] + v[1] * e1[1]) / rx);
      return s + 2 * Math.PI * Math.round((t - s) / (2 * Math.PI));
    };
    return { c, p: P, q: Q, step, at: point, phase };
  };
  return { centre, origin, right, up, eye, camera, focal, scale: focal / z(centre), at,
    depth: p => len(sub(p, camera)),
    toward: p => unit(sub(camera, p)),
    scaleAt: (p, reach = 0) => focal / Math.max(z(p) - reach, 1e-3 * z(p)),
    facing: (normal, offset) => dot(normal, camera) - offset > 0,
    along: (a, b, f) => { const [za, zb] = [z(a), z(b)]; return f * za / (zb * (1 - f) + f * za); },
    ahead: (p, reach = 0) => z(p) - reach > near, meet: (a, b) => (z(a) - near * 1.001) / (z(a) - z(b)),
    rimOf: (middle, inverse) => { const y = apply(inverse, sub(camera, middle)), far = len(y); return { axis: y.map(x => x / far), at: 1 / far, radius: Math.sqrt(Math.max(0, 1 - 1 / (far * far))) }; },
    // (the eye's ray through a place on the picture: its way, from the eye)
    ray: ([x, y]) => add(add(scaledSum(right, (x - origin[0]) / focal), up, -(y - origin[1]) / focal), eye, -1),
    curves: curves => curves.map(curve) };
}

const TOL = 1e-7;
const kept = (point, planes, but = -1, also = -1, third = -1) => planes.every((plane, n) => n === but || n === also || n === third
  || plane.sign * (dot(plane.normal, point) - plane.offset) >= -TOL);
const ring = (centre, radius, [p, q], count) => Array.from({ length: count }, (_, n) => {
  const t = 2 * Math.PI * n / count;
  return add(add(centre, p, radius * Math.cos(t)), q, radius * Math.sin(t));
});
// How many points round a circle of `radius` px, for its chords to lie within 0.04 px of it.
const round = radius => Math.max(12, Math.min(128, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - 0.04 / Math.max(radius, 0.05))))));

// A piece's edges are points in space, each with the curves it is on: point.on = [[curve, t], …], the curve
// points.curves[curve] = { centre, p, q, step }, its points centre + p cos t + q sin t, taken `step` apart in t (an
// outline is written from them: arcs of those ellipses, see traced()).
// A ball's edges: of the unit ball first, in the space where the atom is one (x = centre + A y), then carried back.
// planes: [{ normal, offset, sign }], the piece on the side sign × (normal · x − offset) ≥ 0.
// An atom's rim: in the space where it is the unit ball, the circle middle + radius (s1 cos t + s2 sin t) where the
// surface's normal is square to the eye's ray (orthographic, the great circle square to the eye; in perspective, where
// the cone from the eye grazes the ball); curve: it in space, the picture's curve 0.
function rimOf(piece, view) {
  const { axis, at, radius } = view.rimOf(piece.centre, piece.inverse), [s1, s2] = across(axis), middle = scaledSum(axis, at);
  return { s1, s2, middle, radius, curve: { centre: add(piece.centre, apply(piece.matrix, middle)), p: apply(piece.matrix, scaledSum(s1, radius)), q: apply(piece.matrix, scaledSum(s2, radius)) } };
}
function ballEdges(piece, view) {
  const { centre, matrix, planes: own } = piece;
  const { s1, s2, middle: rimMiddle, radius: rimRadius, curve: rim } = rimOf(piece, view);
  const planes = own.map(plane => {
    const normal = apply(transposed(matrix), plane.normal), l = len(normal);
    return { normal: normal.map(x => x / l), offset: (plane.offset - dot(plane.normal, centre)) / l, sign: plane.sign };
  });
  const count = round(piece.reach * view.scaleAt(centre, piece.reach)), step = 2 * Math.PI / count;
  const points = [], curves = [{ ...rim, step }];  // (the rim: curve 0)
  const put = (y, ...on) => { const point = add(centre, apply(matrix, y)); point.on = on; points.push(point); };
  ring(rimMiddle, rimRadius, [s1, s2], count).forEach((y, n) => { if (kept(y, planes)) put(y, [0, n * step]); });
  // (a plane's circle on the ball: its middle, its radius, the two directions across it; where a point of it is on it)
  const circles = planes.map((plane, n) => {
    const d = plane.offset;
    if (Math.abs(d) >= 1) return null;
    const [p, q] = across(plane.normal), radius = Math.sqrt(1 - d * d), middle = scaledSum(plane.normal, d);
    const curve = curves.push({ centre: add(centre, apply(matrix, middle)), p: apply(matrix, scaledSum(p, radius)), q: apply(matrix, scaledSum(q, radius)), step, plane: n }) - 1;
    return { curve, middle, radius, p, q, at: y => [curve, Math.atan2(dot(sub(y, middle), q), dot(sub(y, middle), p))], n };
  });
  for (const circle of circles) {
    if (!circle) continue;
    const plane = planes[circle.n], d = plane.offset;
    ring(circle.middle, circle.radius, [circle.p, circle.q], count).forEach((y, m) => { if (kept(y, planes, circle.n)) put(y, [circle.curve, m * step]); });
    // (where the plane's circle meets the rim: a corner of the picture, exactly)
    const [A, B] = [dot(plane.normal, s1), dot(plane.normal, s2)], h = Math.hypot(A, B), level = (d - dot(plane.normal, rimMiddle)) / rimRadius;
    if (h > 1e-9 && Math.abs(level / h) <= 1) for (const way of [1, -1]) {
      const t = Math.atan2(B, A) + way * Math.acos(level / h), point = add(add(rimMiddle, s1, rimRadius * Math.cos(t)), s2, rimRadius * Math.sin(t));
      if (kept(point, planes, circle.n)) put(point, [0, t], circle.at(point));
    }
  }
  // (where two planes' line leaves the ball, and where three planes meet inside it: a wedge's corners)
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
    const [p, q] = [planes[i], planes[j]], along = cross(p.normal, q.normal);
    if (len(along) < 1e-9) continue;
    const l = unit(along), g = dot(p.normal, q.normal), det = 1 - g * g;
    const foot = add(scaledSum(p.normal, (p.offset - g * q.offset) / det), q.normal, (q.offset - g * p.offset) / det), inside = 1 - dot(foot, foot);
    if (inside <= 0) continue;
    for (const way of [1, -1]) { const point = add(foot, l, way * Math.sqrt(inside)); if (kept(point, planes, i, j)) put(point, ...[circles[i], circles[j]].filter(Boolean).map(circle => circle.at(point))); }
    for (let k = j + 1; k < planes.length; k++) {
      const lead = dot(planes[k].normal, l);
      if (Math.abs(lead) < 1e-9) continue;
      const point = add(foot, l, (planes[k].offset - dot(planes[k].normal, foot)) / lead);
      if (dot(point, point) <= 1 + TOL && kept(point, planes, i, j, k)) put(point);
    }
  }
  points.curves = curves;
  return points;
}
const scaledSum = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
// Where a cos t + b sin t = c: the two t, or none.
const angles = (a, b, c) => { const h = Math.hypot(a, b); return h > 1e-12 && Math.abs(c / h) <= 1 ? [1, -1].map(way => Math.atan2(b, a) + way * Math.acos(c / h)) : []; };

// A stick's edges: the cylinder's section by each plane (its two ends among them), an ellipse: its points by the
// angle round the axis, t. Besides those taken evenly, exactly: where the eye sees the cylinder's side end (the two
// lines of its outline start there), and where two sections cross.
// Where the eye sees a stick's side end, round its axis (t, by `frame`, across(u)): where the side's normal is square
// to the eye's ray, along the whole of it (orthographic, square to the eye; in perspective, n · (eye − a) = radius)
const sidesOf = (frame, a, radius, view) => (view.camera ? (w => angles(dot(frame[0], w), dot(frame[1], w), radius))(sub(view.camera, a))
  : angles(dot(frame[0], view.eye), dot(frame[1], view.eye), 0));
function rodEdges(piece, view) {
  const { a, b, radius, planes } = piece, u = unit(sub(b, a)), frame = across(u);
  const all = [{ normal: u, offset: dot(u, a), sign: 1 }, { normal: u, offset: dot(u, b), sign: -1 }, ...planes];
  const scale = Math.max(view.scaleAt(a, radius), view.scaleAt(b, radius));
  const count = Math.max(12, round(radius * scale)), step = 2 * Math.PI / count, points = [], curves = [];
  const sections = all.map(plane => {
    const lead = dot(plane.normal, u);
    if (Math.abs(lead) < 1e-6) return null;
    const raised = v => add(v, u, -dot(plane.normal, v) / lead);  // (a direction across the axis, carried onto the plane along it)
    const section = { centre: add(a, u, (plane.offset - dot(plane.normal, a)) / lead), p: raised(scaledSum(frame[0], radius)), q: raised(scaledSum(frame[1], radius)), step };
    section.curve = curves.push(section) - 1;
    return section;
  });
  const exact = radius * scale >= 0.3;  // (a stick thinner than that: its points are within 0.04 px as they are)
  const sides = exact ? sidesOf(frame, a, radius, view) : [];
  sections.forEach((section, n) => {
    if (!section) return;
    const at = t => add(add(section.centre, section.p, Math.cos(t)), section.q, Math.sin(t));
    const put = (t, but, ...on) => { const point = at(t); if (kept(point, all, n, but)) { point.on = [[section.curve, t], ...on]; points.push(point); } };
    for (let m = 0; m < count; m++) put(m * step, -1);
    for (const t of sides) put(t, -1);
    if (exact) sections.forEach((other, m) => {
      if (!other || m === n) return;
      const plane = all[m];
      for (const t of angles(dot(plane.normal, section.p), dot(plane.normal, section.q), plane.offset - dot(plane.normal, section.centre))) put(t, m, [other.curve, t]);
    });
  });
  points.curves = curves;
  return points;
}

// The convex hull of points on the picture (Andrew's chain).
export function hull(points) {
  // (points at one place are one point, on every curve that any of them is on: a corner that falls on a point taken
  // along the rim is still the corner)
  const sorted = [];
  for (const p of [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
    const last = sorted.at(-1);
    if (!last || Math.abs(p[0] - last[0]) > 1e-7 || Math.abs(p[1] - last[1]) > 1e-7) sorted.push(p);
    else if (p.on) last.on = [...(last.on ?? []), ...p.on.filter(([curve]) => !(last.on ?? []).some(([other]) => other === curve))];
  }
  const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const half = list => {
    const chain = [];
    for (const p of list) { while (chain.length >= 2 && turn(chain.at(-2), chain.at(-1), p) <= 1e-9) chain.pop(); chain.push(p); }
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
export const area = polygon => Math.abs(polygon.reduce((sum, p, n) => { const q = polygon[(n + 1) % polygon.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

// Points spread evenly over the unit sphere (Fibonacci's spiral): where a cut atom's surface is, for its depth.
const SPREAD = Array.from({ length: 60 }, (_, n) => {
  const z = 1 - (2 * n + 1) / 60, r = Math.sqrt(1 - z * z), t = n * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(t), r * Math.sin(t), z];
});
// A curved piece's picture: its outline on the picture, and where it is in depth (a cut atom's: its surface's that is
// left; its edges' alone would put its two caps at one depth); null where nothing of it is left.
export function pictured(piece, view) {
  const edges = piece.kind === 'ball' ? ballEdges(piece, view) : rodEdges(piece, view);
  if (edges.length < 3) return null;
  const points = onPicture(edges, view), outline = hull(points);
  if (outline.length < 3 || area(outline) < 0.01) return null;
  let where = edges;
  if (piece.kind === 'ball' && piece.planes.length) {
    const surface = SPREAD.map(y => add(piece.centre, apply(piece.matrix, y))).filter(point => kept(point, piece.planes));
    if (surface.length) where = surface;
  }
  return { outline, points, curves: view.curves(edges.curves), space: edges.curves,
    depth: piece.kind === 'ball' && !piece.planes.length ? view.depth(piece.centre) : where.reduce((sum, point) => sum + view.depth(point), 0) / where.length };
}
// Edges' points on the picture, each with the curves it is on still (the curves there: the view's curves()).
const onPicture = (points, view) => points.map(point => { const at = view.at(point); if (point.on) at.on = point.on; return at; });
// A curve on the picture: its point at t, and where that is round its ellipse (phase: s; none, t itself). Curves
// given as ellipses alone, { c, p, q }, are their own.
const pointOn = (curve, t) => (curve.at ? curve.at(t) : [curve.c[0] + curve.p[0] * Math.cos(t) + curve.q[0] * Math.sin(t), curve.c[1] + curve.p[1] * Math.cos(t) + curve.q[1] * Math.sin(t)]);
const phaseOf = (curve, t) => (curve.phase ? curve.phase(t) : t);
// (a point of an ellipse c + p cos s + q sin s, moved `by` square to it, outwards (less than 0, inwards))
const beyond = ({ c, p, q }, s, by) => {
  const at = [c[0] + p[0] * Math.cos(s) + q[0] * Math.sin(s), c[1] + p[1] * Math.cos(s) + q[1] * Math.sin(s)];
  const along = [q[0] * Math.cos(s) - p[0] * Math.sin(s), q[1] * Math.cos(s) - p[1] * Math.sin(s)], l = Math.hypot(...along) || 1;
  const sense = (at[0] - c[0]) * along[1] - (at[1] - c[1]) * along[0] > 0 ? 1 : -1;  // (outwards: away from the middle)
  return [at[0] + sense * by * along[1] / l, at[1] - sense * by * along[0] / l];
};
// An ellipse on the picture from two of its half-widths that go together (p, q: its points c + p cos t + q sin t):
// its own half-widths rx ≥ ry and how far its long one is turned from the picture's x, degrees.
export function ellipseOf(p, q) {
  const [a, b, d] = [p[0] * p[0] + q[0] * q[0], p[0] * p[1] + q[0] * q[1], p[1] * p[1] + q[1] * q[1]], mean = (a + d) / 2, spread = Math.hypot((a - d) / 2, b);
  return { rx: Math.sqrt(mean + spread), ry: Math.sqrt(Math.max(0, mean - spread)), angle: Math.abs(b) < 1e-9 ? (a >= d ? 0 : 90) : Math.atan2(mean + spread - a, b) * 180 / Math.PI };
}

// The pieces as given, made ready: an atom its matrix (a sphere's from its radius); a stick trimmed to the circle
// where it leaves the atom at its end, and parted round an atom it runs through, with which of its ends are open
// (free); each its number.
export function prepared(given) {
  let serial = 0;
  const pieces = [], balls = [];
  for (const piece of given) {
    if (piece.kind !== 'ball') continue;
    const matrix = piece.matrix ?? [[piece.radius, 0, 0], [0, piece.radius, 0], [0, 0, piece.radius]];
    const inverse = inverted(matrix), columns = transposed(matrix);
    const made = { ...piece, id: ++serial, matrix, inverse, reach: Math.max(...columns.map(len)), planes: [] };
    balls.push(made);
    pieces.push(made);
  }
  // (an atom's surface along a direction from its centre: how far)
  const surface = (atom, u) => 1 / len(apply(atom.inverse, u));
  for (const piece of given) {
    if (piece.kind === 'ball') continue;
    if (piece.kind !== 'rod') { pieces.push({ ...piece, id: ++serial, ...(piece.kind === 'cone' ? { at: add(piece.a, sub(piece.b, piece.a), 0.5) } : {}) }); continue; }
    const u = unit(sub(piece.b, piece.a)), long = len(sub(piece.b, piece.a)), group = ++serial;
    const headed = end => given.some(head => head.kind === 'cone' && len(sub(head.a, end)) < head.radius);
    // (the atoms on its axis: each takes the stretch within it away)
    const gaps = [];
    for (const atom of balls) {
      const along = dot(sub(atom.centre, piece.a), u);
      if (along < -atom.reach || along > long + atom.reach) continue;
      const off = len(sub(add(piece.a, u, along), atom.centre));
      if (off > 1e-3) continue;
      const r = surface(atom, u), half = Math.sqrt(Math.max(0, r * r - piece.radius * piece.radius));
      if (r > piece.radius) gaps.push([along - half, along + half]);
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let from = 0;
    for (const [lo, hi] of [...gaps, [long, long]]) {
      // (free: which of its two ends are the stick's own, open to the eye: not where it leaves an atom, and no
      // arrow's head on it. Such an end is drawn as the flat disc it is)
      if (lo - from > 1e-6) pieces.push({ ...piece, id: ++serial, group, a: add(piece.a, u, from), b: add(piece.a, u, Math.min(lo, long)), planes: [],
        free: [from === 0 && !headed(piece.a), lo >= long - 1e-9 && !headed(piece.b)] });
      from = Math.max(from, hi);
      if (from >= long) break;
    }
  }
  return pieces;
}

// Where the solid pieces are on the picture, roughly (a box, px), and which of them are at a place: a grid of squares,
// each with the pieces whose boxes touch it.
const SOLID = new Set(['ball', 'rod', 'cone']);
function roughBox(piece, view) {
  if (view.camera) {  // (in perspective: the pictures of the corners of a box round it)
    const [lo, hi] = piece.kind === 'ball' ? [add(piece.centre, [1, 1, 1], -piece.reach), add(piece.centre, [1, 1, 1], piece.reach)]
      : [0, 1, 2].map(n => [Math.min(piece.a[n], piece.b[n]) - piece.radius, Math.max(piece.a[n], piece.b[n]) + piece.radius]).reduce(([l, h], [m, n]) => [[...l, m], [...h, n]], [[], []]);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(n => view.at([n & 1 ? hi[0] : lo[0], n & 2 ? hi[1] : lo[1], n & 4 ? hi[2] : lo[2]]));
    return [Math.min(...corners.map(p => p[0])), Math.max(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1])), Math.max(...corners.map(p => p[1]))];
  }
  if (piece.kind === 'ball') { const [x, y] = view.at(piece.centre), r = piece.reach * view.scale; return [x - r, x + r, y - r, y + r]; }
  const [p, q] = [view.at(piece.a), view.at(piece.b)], r = piece.radius * view.scale;
  return [Math.min(p[0], q[0]) - r, Math.max(p[0], q[0]) + r, Math.min(p[1], q[1]) - r, Math.max(p[1], q[1]) + r];
}
function placed(solids, view) {
  const boxes = solids.map(solid => roughBox(solid, view));
  if (!solids.length) return { within: () => [] };
  const sizes = boxes.map(box => Math.max(box[1] - box[0], box[3] - box[2])).sort((p, q) => p - q);
  const square = Math.max(4, 2 * sizes[sizes.length >> 1]);
  const [left, top] = [Math.min(...boxes.map(box => box[0])), Math.min(...boxes.map(box => box[2]))];
  const cells = new Map(), cell = (x, y) => `${x},${y}`, of = (v, from) => Math.floor((v - from) / square);
  boxes.forEach((box, n) => {
    for (let x = of(box[0], left); x <= of(box[1], left); x++) for (let y = of(box[2], top); y <= of(box[3], top); y++) {
      const key = cell(x, y);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(n);
    }
  });
  const last = Math.max(...boxes.map(box => of(box[1], left))), lowest = Math.max(...boxes.map(box => of(box[3], top)));
  // (the pieces whose boxes meet the box [x1, x2, y1, y2])
  const within = box => {
    const found = new Set();
    for (let x = Math.max(0, of(box[0], left)); x <= Math.min(last, of(box[1], left)); x++) for (let y = Math.max(0, of(box[2], top)); y <= Math.min(lowest, of(box[3], top)); y++) {
      for (const n of cells.get(cell(x, y)) ?? []) if (!(boxes[n][1] < box[0] || box[1] < boxes[n][0] || boxes[n][3] < box[2] || box[3] < boxes[n][2])) found.add(n);
    }
    return [...found].map(n => solids[n]);
  };
  return { within };
}
// Where t² a + 2 t b + c ≤ 0: [t1, t2], or null.
const between = (a, b, c) => {
  if (a < 1e-18) return c < 0 ? [-Infinity, Infinity] : null;
  const disc = b * b - a * c;
  if (disc <= 0) return null;
  const root = Math.sqrt(disc);
  return [(-b - root) / a, (-b + root) / a];
};
// Where t² a + 2 t b + c = 0, a of either sign (in perspective a line's picture can run into an atom's towards its
// vanishing point): the two t, in order; [−∞, ∞] where it is ≤ 0 throughout; null where it is never.
const crossings = (a, b, c) => {
  if (a > 1e-18) return between(a, b, c);
  if (a > -1e-18) return Math.abs(b) > 1e-18 ? [-c / (2 * b), -c / (2 * b)] : c < 0 ? [-Infinity, Infinity] : null;
  const disc = b * b - a * c;
  if (disc <= 0) return [-Infinity, Infinity];
  const root = Math.sqrt(disc);
  return [(-b + root) / a, (-b - root) / a];
};
// The part of the segment p + t d, 0 ≤ t ≤ 1, on the picture within a convex outline: [t1, t2], or null.
function clipped(p, d, outline) {
  let lo = 0, hi = 1;
  const sense = Math.sign(outline.reduce((sum, a, n) => { const b = outline[(n + 1) % outline.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
  for (let n = 0; n < outline.length; n++) {
    const a = outline[n], b = outline[(n + 1) % outline.length], edge = [b[0] - a[0], b[1] - a[1]];
    const at = sense * (edge[0] * (p[1] - a[1]) - edge[1] * (p[0] - a[0])), rate = sense * (edge[0] * d[1] - edge[1] * d[0]);  // (inside: ≥ 0)
    if (Math.abs(rate) < 1e-12) { if (at < 0) return null; continue; }
    if (rate > 0) lo = Math.max(lo, -at / rate); else hi = Math.min(hi, -at / rate);
    if (lo >= hi) return null;
  }
  return [lo, hi];
}
const inside = (point, outline) => clipped(point, [0, 0], outline) !== null;
// A flat polygon's normal (Newell's: from all its sides, whatever three of its corners are in a line), its sense its
// corners' order's.
export const newell = points => unit(points.reduce((n, p, k) => {
  const q = points[(k + 1) % points.length];
  return [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])];
}, [0, 0, 0]));
// How far within a convex outline a point is, from the nearest of its edges but those along its rim, the chords
// between two of its points on curve 0 and no other curve.
function clearance(point, outline) {
  const sense = Math.sign(outline.reduce((sum, a, n) => { const b = outline[(n + 1) % outline.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
  const curves = a => (a.on ?? []).map(([curve]) => curve), rim = (a, b) => curves(a).includes(0) && curves(b).includes(0) && !curves(a).some(curve => curve !== 0 && curves(b).includes(curve));
  let least = Infinity;
  for (let n = 0; n < outline.length; n++) {
    const a = outline[n], b = outline[(n + 1) % outline.length], edge = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...edge);
    if (l < 1e-9 || rim(a, b)) continue;
    least = Math.min(least, sense * (edge[0] * (point[1] - a[1]) - edge[1] * (point[0] - a[0])) / l);
  }
  return least;
}
// Under an atom's band, ink from SEAM px within its rim (px). Of a stretch of a cut atom's rim [t1, t2], the parts
// where that is within the piece, half a pixel clear of its cuts (within the rim, from half a pixel in to SEAM),
// found about every pixel and to a hundredth of one at each end.
const SEAM = 1.5;
function within(cut, [t1, t2]) {
  const curve = cut.curves[0], { rx } = ellipseOf(curve.p, curve.q);
  const ok = t => [0.5, SEAM].every(depth => clearance(beyond(curve, phaseOf(curve, t), -depth), cut.outline) >= 0.5);
  const count = Math.min(256, Math.max(8, Math.ceil((t2 - t1) * rx))), at = k => t1 + (t2 - t1) * k / count;
  const edge = (a, b) => {  // (between a, outside, and b, inside, or the other way round: the last of the one)
    const want = ok(b);
    for (let n = 0; n < 20 && Math.abs(b - a) * rx > 0.01; n++) { const m = (a + b) / 2; if (ok(m) === want) b = m; else a = m; }
    return b;
  };
  const runs = [];
  let from = ok(t1) ? t1 : null;
  for (let k = 1; k <= count; k++) {
    const now = ok(at(k));
    if (now && from === null) from = edge(at(k - 1), at(k));
    else if (!now && from !== null) { runs.push([from, edge(at(k), at(k - 1))]); from = null; }
  }
  if (from !== null) runs.push([from, t2]);
  return runs.filter(([a, b]) => b - a > 1e-6);
}
// A stick's or an arrow's head's whole outline on the picture (whatever planes have cut it since), kept by its number.
function outlines(view) {
  const kept = new Map();
  return piece => {
    if (!kept.has(piece.id)) kept.set(piece.id, piece.kind === 'cone' ? coneOutline(piece, view) : pictured({ ...piece, planes: [] }, view)?.outline ?? null);
    return kept.get(piece.id);
  };
}
// A point of a line beside a solid piece: 1, before it (nearer the eye, outside it); −1, behind it or within it; 0,
// not on its picture. An atom: in the space where it is the unit ball. A stick or a head: against its axis, where
// the eye's ray through the point passes nearest it.
function beside(point, solid, view, outlineOf) {
  if (solid.kind === 'ball') {
    const y = apply(solid.inverse, sub(point, solid.centre)), eye = unit(apply(solid.inverse, view.toward(point))), along = dot(y, eye), all = dot(y, y);
    if (all - along * along >= 1) return 0;
    return all > 1 && along > 0 ? 1 : -1;
  }
  const outline = outlineOf(solid);
  if (!outline || outline.length < 3 || !inside(view.at(point), outline)) return 0;
  const axis = sub(solid.b, solid.a), long = len(axis), u = axis.map(x => x / long), w = sub(point, solid.a), eye = view.toward(point), lean = dot(u, eye);
  if (solid.kind === 'rod') {
    const run = dot(w, u), off = len(add(w, u, -run));
    if (run >= 0 && run <= long && off < solid.radius) return -1;
  }
  const s = 1 - lean * lean > 1e-9 ? Math.max(0, Math.min(long, (dot(w, u) - dot(w, eye) * lean) / (1 - lean * lean))) : long / 2;
  return view.depth(point) < view.depth(add(solid.a, u, s)) ? 1 : -1;
}
// The lines parted among the solid pieces: cut where the picture of each crosses a solid's outline and where it enters
// and leaves the solid itself (an atom, a stick); what is within one that is not seen through, left out.
function parted(pieces, view) {
  const solids = pieces.filter(piece => SOLID.has(piece.kind));
  if (!solids.length || !pieces.some(piece => piece.kind === 'line')) return pieces;
  const { within } = placed(solids, view), outlineOf = outlines(view), parts = [];
  for (const piece of pieces) {
    if (piece.kind !== 'line') { parts.push(piece); continue; }
    const d = sub(piece.b, piece.a), long = len(d), [from, to] = [view.at(piece.a), view.at(piece.b)], flat = [to[0] - from[0], to[1] - from[1]];
    if (long < 1e-9) continue;
    const pad = (piece.width ?? 1) / 2;
    const marks = [0, 1], gone = [];
    for (const solid of within([Math.min(from[0], to[0]) - pad, Math.max(from[0], to[0]) + pad, Math.min(from[1], to[1]) - pad, Math.max(from[1], to[1]) + pad])) {
      let picture = null, body = null;
      if (solid.kind === 'ball') {
        const y = apply(solid.inverse, sub(piece.a, solid.centre)), dy = apply(solid.inverse, d);
        // (in perspective: where the eye's ray through the line's point meets the ball, the eye at y_e: K |v|² −
        // (y_e · v)² < 0, v = y − y_e, K = |y_e|² − 1)
        if (view.camera) {
          const ye = apply(solid.inverse, sub(view.camera, solid.centre)), v = sub(y, ye), K = dot(ye, ye) - 1;
          picture = crossings(K * dot(dy, dy) - dot(ye, dy) ** 2, K * dot(v, dy) - dot(ye, v) * dot(ye, dy), K * dot(v, v) - dot(ye, v) ** 2);
        } else {
          const eye = unit(apply(solid.inverse, view.eye)), [p, dp] = [add(y, eye, -dot(y, eye)), add(dy, eye, -dot(dy, eye))];
          picture = between(dot(dp, dp), dot(p, dp), dot(p, p) - 1);
        }
        body = picture && between(dot(dy, dy), dot(y, dy), dot(y, y) - 1);
      } else {
        const outline = outlineOf(solid);
        picture = outline && outline.length >= 3 ? clipped(from, flat, outline)?.map(f => view.along(piece.a, piece.b, f)) ?? null : null;  // (as far along the line itself)
        if (picture && solid.kind === 'rod') {
          const axis = sub(solid.b, solid.a), reach = len(axis), u = axis.map(x => x / reach), w = sub(piece.a, solid.a);
          const [r, dr, run, rate] = [add(w, u, -dot(w, u)), add(d, u, -dot(d, u)), dot(w, u), dot(d, u)];
          const round = between(dot(dr, dr), dot(r, dr), dot(r, r) - solid.radius ** 2);
          const ends = Math.abs(rate) < 1e-12 ? (run >= 0 && run <= reach ? [-Infinity, Infinity] : null) : [(0 - run) / rate, (reach - run) / rate].sort((p, q) => p - q);
          body = round && ends && Math.max(round[0], ends[0]) < Math.min(round[1], ends[1]) ? [Math.max(round[0], ends[0]), Math.min(round[1], ends[1])] : null;
        }
      }
      for (const span of [picture, body]) for (const t of span ?? []) if (t > 1e-9 && t < 1 - 1e-9) marks.push(t);
      if (body && (solid.opacity ?? 1) > 0.999) gone.push(body);
    }
    marks.sort((p, q) => p - q);
    for (let n = 0; n + 1 < marks.length; n++) {
      const [t1, t2] = [marks[n], marks[n + 1]], middle = (t1 + t2) / 2;
      if (t2 - t1 < 1e-9 || gone.some(([lo, hi]) => middle > lo && middle < hi)) continue;
      parts.push({ ...piece, a: add(piece.a, d, t1), b: add(piece.a, d, t2), start: (piece.start ?? 0) + t1 * long });
    }
  }
  return parts;
}

// The pieces in the order they are painted, cut where they must be. limit: how many cuts at most (beyond it, a piece
// that straddles a plane goes to the side its middle is on, uncut).
export function ordered(given, view, { limit = 20000 } = {}) {
  const EPS = 1e-6;
  let cuts = 0;
  const pieces = parted(given, view), outlineOf = outlines(view);
  const middleOf = piece => (piece.kind === 'line' || piece.kind === 'cone' ? add(piece.a, sub(piece.b, piece.a), 0.5) : piece.kind === 'ball' ? piece.centre
    : piece.kind === 'rod' ? add(piece.a, sub(piece.b, piece.a), 0.5) : piece.points.reduce((sum, p) => add(sum, p), [0, 0, 0]).map(x => x / piece.points.length));
  function partition(list) {
    const splitter = list.find(piece => piece.kind === 'face');
    if (!splitter) return { leaf: list };
    const normal = unit(cross(sub(splitter.points[1], splitter.points[0]), sub(splitter.points[2], splitter.points[0]))), offset = dot(normal, splitter.points[0]);
    const side = point => dot(normal, point) - offset;
    const here = [], before = [], behind = [];
    const whole = piece => (side(middleOf(piece)) >= 0 ? before : behind).push(piece);
    for (const piece of list) {
      if (piece.kind === 'face') {
        const d = piece.points.map(side);
        if (d.every(x => Math.abs(x) < EPS)) here.push(piece);
        else if (d.every(x => x > -EPS)) before.push(piece);
        else if (d.every(x => x < EPS)) behind.push(piece);
        else if (cuts >= limit) whole(piece);
        else {
          const front = [], back = [];
          piece.points.forEach((p, n) => {
            const q = piece.points[(n + 1) % piece.points.length], [dp, dq] = [side(p), side(q)];
            if (dp > -EPS) front.push(p);
            if (dp < EPS) back.push(p);
            if ((dp > EPS && dq < -EPS) || (dp < -EPS && dq > EPS)) { const x = add(p, sub(q, p), dp / (dp - dq)); front.push(x); back.push(x); }
          });
          cuts++;
          if (front.length >= 3) before.push({ ...piece, points: front });
          if (back.length >= 3) behind.push({ ...piece, points: back });
        }
      } else if (piece.kind === 'line') {
        const [da, db] = [side(piece.a), side(piece.b)];
        if (da > -EPS && db > -EPS) (Math.abs(da) < EPS && Math.abs(db) < EPS ? here : before).push(piece);
        else if (da < EPS && db < EPS) behind.push(piece);
        else if (cuts >= limit) whole(piece);
        else {
          const x = add(piece.a, sub(piece.b, piece.a), da / (da - db));
          cuts++;
          (da > 0 ? before : behind).push({ ...piece, b: x });
          (da > 0 ? behind : before).push({ ...piece, a: x, start: (piece.start ?? 0) + len(sub(x, piece.a)) });
        }
      } else if (piece.kind === 'ball' || piece.kind === 'rod') {
        // (how far it reaches either side of the plane: an atom by its matrix; a cylinder its axis's ends and its radius, tilted)
        let reach;
        if (piece.kind === 'ball') { const r = len(apply(transposed(piece.matrix), normal)), d = side(piece.centre); reach = [d - r, d + r]; }
        else { const u = unit(sub(piece.b, piece.a)), tilt = piece.radius * Math.sqrt(Math.max(0, 1 - dot(normal, u) ** 2)), d = [side(piece.a), side(piece.b)]; reach = [Math.min(...d) - tilt, Math.max(...d) + tilt]; }
        if (reach[0] > -1e-4) before.push(piece);
        else if (reach[1] < 1e-4) behind.push(piece);
        else if (cuts >= limit) whole(piece);
        else {
          const halves = [1, -1].map(sign => ({ ...piece, planes: [...piece.planes, { normal, offset, sign }] }));
          const [front, back] = halves.map(half => pictured(half, view));
          if (front && back) cuts++;
          if (front) before.push(halves[0]);
          if (back) behind.push(halves[1]);
        }
      } else {  // (an arrow's head, by its middle; on the plane, painted after the face)
        const d = side(piece.at);
        (Math.abs(d) < 1e-4 ? here : d > 0 ? before : behind).push(piece);
      }
    }
    return { normal, offset, here, before: partition(before), behind: partition(behind) };
  }
  const depthOf = piece => ((piece.kind === 'ball' && piece.planes.length) || piece.kind === 'rod' ? pictured(piece, view)?.depth ?? view.depth(middleOf(piece)) : view.depth(middleOf(piece)));
  // Pieces no face separates, the further first: each by its depth, but a line's length after every atom, stick and
  // head it is before and ahead of every one it is behind or within (parted() has made each wholly the one or the
  // other): its depth moved to between theirs where its own middle's is not.
  const NEXT = 1e-5;
  const settled = leaf => {
    const keyed = leaf.map(piece => [piece, depthOf(piece)]), solids = keyed.filter(([piece]) => SOLID.has(piece.kind));
    if (solids.length && solids.length < keyed.length) {
      const { within } = placed(solids.map(([piece, depth]) => ({ ...piece, planes: [], depth, reach: piece.reach })), view);
      for (const entry of keyed) {
        if (entry[0].kind !== 'line') continue;
        const middle = middleOf(entry[0]), [x, y] = view.at(middle);
        let after = -Infinity, ahead = Infinity;  // (its depth: more than `after`, less than `ahead`)
        for (const solid of within([x, x, y, y])) {
          const side = beside(middle, solid, view, outlineOf);
          if (side > 0) ahead = Math.min(ahead, solid.depth); else if (side < 0) after = Math.max(after, solid.depth);
        }
        if (after >= ahead) entry[1] = (after + ahead) / 2;
        else if (entry[1] <= after) entry[1] = Math.min(after + NEXT, (after + ahead) / 2);
        else if (entry[1] >= ahead) entry[1] = Math.max(ahead - NEXT, (after + ahead) / 2);
      }
    }
    return keyed.sort((p, q) => q[1] - p[1]).map(([piece]) => piece);
  };
  let order = [];
  // (the tree walked without recursion's depth: a long chain of faces is as deep as it is long)
  const stack = [partition(pieces)];
  while (stack.length) {
    const node = stack.pop();
    if (Array.isArray(node)) { order.push(...node); continue; }
    if (node.leaf) { order.push(...settled(node.leaf)); continue; }
    const facing = view.facing(node.normal, node.offset);
    stack.push(facing ? node.before : node.behind, [...node.here.filter(p => p.kind === 'face'), ...node.here.filter(p => p.kind !== 'face')], facing ? node.behind : node.before);
  }

  // Joined again: two pieces of one atom or stick, the two sides of one plane and alike otherwise, with nothing that
  // overlaps them painted between (a line's two lengths, end to end, alike).
  const planeKey = plane => `${plane.normal.map(x => x.toFixed(6)).join()}:${plane.offset.toFixed(6)}`;
  const boxes = new WeakMap();
  const boxOf = piece => {
    if (!boxes.has(piece)) {
      const points = piece.kind === 'face' ? piece.points.map(view.at) : piece.kind === 'line' ? [piece.a, piece.b].map(view.at)
        : piece.kind === 'cone' ? coneOutline(piece, view) : pictured(piece, view)?.outline ?? [view.at(middleOf(piece))];
      const pad = piece.kind === 'line' ? (piece.width ?? 1) / 2 + 0.5 : 0.5;
      boxes.set(piece, [Math.min(...points.map(q => q[0])) - pad, Math.max(...points.map(q => q[0])) + pad, Math.min(...points.map(q => q[1])) - pad, Math.max(...points.map(q => q[1])) + pad]);
    }
    return boxes.get(piece);
  };
  const apart = (p, q) => p[1] < q[0] || q[1] < p[0] || p[3] < q[2] || q[3] < p[2];
  const joinable = (p, q) => {
    if (p.id !== q.id) return null;
    if (p.kind === 'line') return len(sub(p.b, q.a)) < 1e-6 ? { ...p, b: q.b } : len(sub(q.b, p.a)) < 1e-6 ? { ...q, b: p.b } : null;
    if (!p.planes || p.planes.length !== q.planes.length) return null;
    const mine = new Map(p.planes.map(plane => [planeKey(plane), plane.sign])), differ = q.planes.filter(plane => mine.get(planeKey(plane)) !== plane.sign);
    return differ.length === 1 && mine.has(planeKey(differ[0])) ? { ...p, planes: p.planes.filter(plane => planeKey(plane) !== planeKey(differ[0])) } : null;
  };
  for (let n = 0; n < order.length; n++) {
    const p = order[n];
    if (!(p.planes?.length || p.kind === 'line')) continue;
    for (let m = n + 1; m < order.length && m < n + 400; m++) {
      const q = order[m];
      if (q.id !== p.id) { if (!apart(boxOf(q), boxOf(p))) break; continue; }
      const one = joinable(p, q);
      if (!one || order.slice(n + 1, m).some(between => !apart(boxOf(between), boxOf(q)))) break;
      order.splice(m, 1, one);
      order.splice(n, 1);
      n = Math.max(-1, n - 2);
      break;
    }
  }
  // (a plane that no longer bounds its piece: forgotten, so that a whole atom is a circle again)
  order = order.map(piece => {
    if (!piece.planes?.length) return piece;
    const mine = pictured(piece, view);
    if (!mine) return null;
    const needed = piece.planes.filter((plane, n) => {
      const without = pictured({ ...piece, planes: piece.planes.filter((_, k) => k !== n) }, view);
      return Math.abs(area(without.outline) - area(mine.outline)) > 0.02;
    });
    return { ...piece, planes: needed };
  }).filter(Boolean);
  return { order, cuts };
}

// A cone's outline on the picture: its base's ellipse and its tip; the two points of the base where the eye sees
// the cone's side end, exactly (the outline's two lines to the tip start there). outline.curves: the base's;
// outline.sides: those two points (none where the tip is seen within the base); outline.angles: theirs round the base.
export function coneOutline(piece, view) {
  const axis = sub(piece.b, piece.a), high = len(axis), u = axis.map(x => x / high), [p, q] = across(u);
  const scale = view.scaleAt(piece.a, piece.radius), count = Math.max(12, round(piece.radius * scale)), step = 2 * Math.PI / count;
  const at = t => { const point = add(add(piece.a, p, piece.radius * Math.cos(t)), q, piece.radius * Math.sin(t)); point.on = [[0, t]]; return point; };
  const base = Array.from({ length: count }, (_, n) => at(n * step));
  // (the side's normal along a line from the tip, h n + r u, square to the eye's ray from the tip)
  const eye = view.toward(piece.b), turns = piece.radius * scale >= 0.3 ? angles(dot(p, eye), dot(q, eye), -piece.radius * dot(u, eye) / high) : [], sides = turns.map(at);
  const outline = hull(onPicture([...base, ...sides, piece.b], view));
  outline.curves = view.curves([{ centre: piece.a, p: scaledSum(p, piece.radius), q: scaledSum(q, piece.radius), step }]);
  outline.sides = sides.map(view.at);
  outline.angles = turns;  // (theirs round the base, t)
  return outline;
}

// An outline as it is written, from its points on the picture: straight from each to the next, but where the two are
// on one curve and next to each other on it, along that ellipse; steps along one ellipse that follow on are one arc,
// cut to a third of a turn at most (a quarter where the ellipse is long) so that its ends as they are written, to
// 0.01 px, settle it. An ellipse too thin for that (eight times as long as it is wide, or under 0.3 px wide) is left
// as its points. { from, steps }, the last step back to `from`; a step { to }, straight, or along an ellipse
// { to, arcs: [{ to, rx, ry, angle, sweep }], through: the outline's own points on the way, `to` the last }; each
// with the curve it is along (curve; -1, none) and one its two ends are both on at all (shared; -1, none), for an
// outline drawn round only some of it (not where a face cut it).
export function traced(outline, curves = []) {
  const count = outline.length, TURN = 2 * Math.PI;
  const shapes = curves.map(({ p, q }) => {
    const shape = ellipseOf(p, q);
    return shape.ry >= 0.3 && shape.rx <= 8 * shape.ry ? { ...shape, clockwise: p[0] * q[1] - p[1] * q[0] > 0, most: shape.rx <= 1.5 * shape.ry ? TURN / 3 : TURN / 4 } : null;
  });
  const along = (from, to) => {
    for (const [curve, t1] of from.on ?? []) for (const [other, t2] of to.on ?? []) {
      if (other !== curve || !shapes[curve]) continue;
      let turn = (t2 - t1) % TURN;
      if (turn > Math.PI) turn -= TURN; else if (turn < -Math.PI) turn += TURN;
      if (Math.abs(turn) > 1e-9 && Math.abs(turn) <= curves[curve].step * 1.001) return { curve, from: t1, turn };
    }
    return null;
  };
  const edges = outline.map((from, n) => along(from, outline[(n + 1) % count]));
  // (which curve a straight step lies along, written as points or not: one its two ends are next to each other on;
  // -1 for none. shared: a curve its ends are both on, next to each other or not (one seen edge on); -1 for none)
  const lies = outline.map((from, n) => {
    const to = outline[(n + 1) % count];
    let curve = -1, shared = -1;
    for (const [one, t1] of from.on ?? []) for (const [other, t2] of to.on ?? []) {
      if (other !== one) continue;
      if (shared < 0) shared = one;
      let turn = Math.abs(t2 - t1) % TURN;
      if (turn > Math.PI) turn = TURN - turn;
      if (curve < 0 && turn <= (curves[one]?.step ?? 0) * 1.001) curve = one;
    }
    return { curve, shared };
  });
  const follows = (first, next) => Boolean(first && next && first.curve === next.curve && first.turn * next.turn > 0);
  let start = 0;  // (where a run starts; a whole ellipse: anywhere)
  for (let n = 0; n < count; n++) if (!follows(edges[(n + count - 1) % count], edges[n])) { start = n; break; }
  const steps = [];
  for (let done = 0; done < count;) {
    const edge = edges[(start + done) % count];
    if (!edge) { steps.push({ to: outline[(start + done + 1) % count], ...lies[(start + done) % count] }); done++; continue; }
    let turn = edge.turn, run = 1;
    while (done + run < count && follows(edges[(start + done + run - 1) % count], edges[(start + done + run) % count])) turn += edges[(start + done + run++) % count].turn;
    // (cut by how far round the picture's ellipse it goes, which in perspective is not how far round the curve)
    const shape = shapes[edge.curve], curve = curves[edge.curve], swept = curve.phase ? Math.max(Math.abs(turn), Math.abs(curve.phase(edge.from + turn) - curve.phase(edge.from))) : Math.abs(turn);
    const parts = Math.max(1, Math.ceil(swept / shape.most - 1e-9));
    const arc = { rx: shape.rx, ry: shape.ry, angle: shape.rx - shape.ry < 0.01 ? 0 : shape.angle, sweep: shape.clockwise === turn > 0 ? 1 : 0 };
    const through = Array.from({ length: run }, (_, n) => outline[(start + done + n + 1) % count]), to = through[run - 1];
    steps.push({ to, through, curve: edge.curve, shared: edge.curve, arcs: Array.from({ length: parts }, (_, n) => {
      const t = edge.from + turn * (n + 1) / parts;
      return { ...arc, to: n === parts - 1 ? to : pointOn(curve, t) };
    }) });
    done += run;
  }
  return { from: outline[start], steps };
}

// Colours.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hexOf = c => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const toward = (hex, to, t) => hexOf(rgb(hex).map((v, i) => v + (to[i] - v) * t));
const lighter = (hex, t) => toward(hex, [255, 255, 255], t), darker = (hex, t) => toward(hex, [0, 0, 0], t);
const fixed = n => String(Number(n.toFixed(2))).replace(/^(-?)0\./, '$1.');  // (two places, no zero before the point: .5)
const escaped = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const LIGHT = [-0.6, -0.8];  // where a Drawing's light comes from, on the picture (the upper left)
// A flat surface's tone, by how far it faces the light: full on, lighter by a third (0.35); edge on to it, darker by
// as much (−0.3). A Drawing's light at the upper left (where the atoms' highlights are) and before the picture (SUN);
// a vector image's the view's own (vectorImage()'s `light`).
export const SUN = [-0.45, 0.6, 0.66];  // (to the right, up, towards the eye)
export const toneOf = (normal, view) => -0.3 + 0.65 * Math.max(0, dot(normal, view.right) * SUN[0] + dot(normal, view.up) * SUN[1] + dot(normal, view.eye) * SUN[2]);

// An arrow's head is shaded round it, from its light side to its dark one: the shade the same along every line from
// its tip, as a cone's is. SVG has no gradient that turns about a point (its two run across, in bands, or outwards,
// in rings, and a gradient's transform keeps bands bands), so the shading is a fan drawn once: thin wedges from the
// tip, white up to the highlight and black down the dark side, each barely there and laid on the last, so that
// no two meet edge to edge. Every head places the one fan by a matrix: its tip, and its two sides for the fan's.
// The fan's own space: the tip at (0, 0), the light side's edge to (100, 0), the dark side's to (0, 100); across
// it v, 0 at the light edge and 1 at the dark; the shade there as a stick's is across (FAN_SHADE: [v, lighter (+) or
// darker (−) by]).
const FAN_SHADE = [[0, 0.12], [0.3, 0.55], [0.62, 0], [1, -0.38]], FAN_STEPS = [20, 12];  // (wedges: white, black)
function fan(id) {
  const [[, edge], [peak, most], [turn], [, least]] = FAN_SHADE, [whites, blacks] = FAN_STEPS, past = 0.06;
  const short = (x, places) => String(Number(x.toFixed(places))).replace(/^(-?)0\./, '$1.');
  const wedge = (v1, v2, opacity) => `<path d="M0 0L${fixed(100 * (1 - v1))} ${fixed(100 * v1)}L${fixed(100 * (1 - v2))} ${fixed(100 * v2)}Z" fill-opacity="${short(opacity, 4)}"/>`;
  const white = [], black = [];
  // (each wedge: where the shade is at least its level; its own opacity what brings the wedges so far to that level)
  for (let n = 1, under = 0; n <= whites; n++) {
    const level = most * (n - 0.5) / whites, reached = most * n / whites;
    white.push(wedge(level <= edge ? -past : peak * (level - edge) / (most - edge), turn - (turn - peak) * level / most, 1 - (1 - reached) / (1 - under)));
    under = reached;
  }
  for (let n = 1, under = 0; n <= blacks; n++) {
    const level = -least * (n - 0.5) / blacks, reached = -least * n / blacks;
    black.push(wedge(turn + (1 - turn) * level / -least, 1 + past, 1 - (1 - reached) / (1 - under)));
    under = reached;
  }
  return `<g id="${id}"><g fill="#fff">${white.join('')}</g><g fill="#000">${black.join('')}</g></g>`;
}

// An outline: its first point, then each step from the one before it, as SVG lets a path be written; a stretch
// along an ellipse as arcs of it or as the outline's own points (traced()), whichever is the shorter to write: a
// few points of a small curve are; the points themselves rounded first, so that nothing drifts. keep: the steps to
// write, where only some are (an outline round its rim alone): each stretch of them from where it starts, begun
// after one left out so that none is broken where the outline began; all of them, the outline closed as ever.
export function written(outline, curves = outline.curves, keep = null) {
  const { from, steps } = traced(outline, curves), rounded = p => [Number(p[0].toFixed(2)), Number(p[1].toFixed(2))];
  const next = (x, first) => { const text = fixed(x); return first || text.startsWith('-') ? text : ` ${text}`; };
  const open = Boolean(keep) && !steps.every(keep);
  if (open && !steps.some(keep)) return '';
  const first = open ? (steps.findIndex(step => !keep(step)) + 1) % steps.length : 0;
  let here = rounded(first ? steps[first - 1].to : from), text = open ? '' : `M${fixed(here[0])} ${fixed(here[1])}`, lines = false, pen = !open;
  // (straight through the points from `here`; the outline's last, straight back to its first, is z's)
  const straight = (points, last) => {
    let [at, on, out] = [here, lines, ''];
    points.forEach((point, n) => {
      const to = rounded(point);
      if (!(last && n === points.length - 1) && (to[0] !== at[0] || to[1] !== at[1])) { out += `${on ? '' : 'l'}${next(to[0] - at[0], !on)}${next(to[1] - at[1], false)}`; on = true; }
      at = to;
    });
    return out;
  };
  const curved = arcs => {
    let [at, out] = [here, ''];
    for (const arc of arcs) {
      const to = rounded(arc.to), [dx, dy] = [to[0] - at[0], to[1] - at[1]];
      if (dx || dy) out += `a${fixed(arc.rx)} ${fixed(arc.ry)} ${fixed(arc.angle)} 0 ${arc.sweep} ${fixed(dx)}${next(dy, false)}`;
      at = to;
    }
    return out;
  };
  for (let k = 0; k < steps.length; k++) {
    const n = (first + k) % steps.length, step = steps[n];
    if (open && !keep(step)) { pen = false; here = rounded(step.to); continue; }
    if (!pen) { text += `M${fixed(here[0])} ${fixed(here[1])}`; pen = true; lines = false; }
    const last = !open && n === steps.length - 1, asPoints = straight(step.through ?? [step.to], last), asArcs = step.arcs ? curved(step.arcs) : null;
    const arcs = asArcs !== null && asArcs.length < asPoints.length;
    text += arcs ? asArcs : asPoints;
    lines = arcs ? false : lines || asPoints !== '';
    here = rounded(step.to);
  }
  return open ? text : `${text}z`;
}

// An atom's band, round the stretches of its rim [t1, t2] (its rim on the picture: c + p cos s + q sin s, s its phase
// of t): each an arc of the ellipse `half` further out.
export function banded(curve, stretches, half) {
  const { p, q } = curve;
  const shape = ellipseOf(p, q), clockwise = p[0] * q[1] - p[1] * q[0] > 0;
  const out = s => beyond(curve, s, half);
  const [rx, ry, angle] = [fixed(shape.rx + half), fixed(shape.ry + half), fixed(shape.rx - shape.ry < 0.01 ? 0 : shape.angle)];
  return stretches.map(([t1, t2]) => {
    const [s1, s2] = [phaseOf(curve, t1), phaseOf(curve, t2)], [a, b] = [out(s1), out(s2)];
    return `M${fixed(a[0])} ${fixed(a[1])}A${rx} ${ry} ${angle} ${s2 - s1 > Math.PI ? 1 : 0} ${clockwise ? 1 : 0} ${fixed(b[0])} ${fixed(b[1])}`;
  }).join('');
}
// A piece of an atom (cut: its pictured()): the stretches of its rim that are its own, not where a face cut it, as
// t of its picture's curve 0: the rim between the corners where a cut meets it, each stretch its own where its middle
// is, stretches that follow on one, begun after one that is not its own; null, all of it; none, none of it. The rim
// taken as ballEdges takes it, in the space where the atom is the unit ball.
export function rimStretches(piece, cut, view) {
  const TAU = 2 * Math.PI, { s1, s2, middle: rimMiddle, radius: rimRadius } = rimOf(piece, view);
  const mine = t => kept(add(piece.centre, apply(piece.matrix, add(add(rimMiddle, s1, rimRadius * Math.cos(t)), s2, rimRadius * Math.sin(t)))), piece.planes);
  const corners = [...new Set(cut.points.flatMap(point => (point.on?.length > 1 ? point.on.filter(([curve]) => curve === 0).map(([, t]) => Number((((t % TAU) + TAU) % TAU).toFixed(9))) : [])))].sort((a, b) => a - b);
  const spans = corners.map((t1, n) => [t1, n + 1 < corners.length ? corners[n + 1] : corners[0] + TAU]).filter(([t1, t2]) => t2 - t1 > 1e-6);
  const own = spans.map(([t1, t2]) => mine((t1 + t2) / 2));
  if (!spans.length ? mine(0) : own.every(Boolean)) return null;
  if (!own.some(Boolean)) return [];
  const first = own.indexOf(false), stretches = [];
  for (let k = 1; k <= spans.length; k++) {
    const n = (first + k) % spans.length;
    if (!own[n]) continue;
    const [t1, t2] = spans[n], last = stretches.at(-1);
    if (last && own[(n + spans.length - 1) % spans.length] && k > 1) last[1] += t2 - t1; else stretches.push([t1, t2]);
  }
  return stretches;
}
// Where a face meets an atom it cuts (the user's, 5 December, of opaque polyhedra in a Drawing: "the thing associated
// with the polyhedral shape terminates at a sphere, but it doesn't draw a little line"): seamer(faces), the scene's
// faces whole (prepared()'s), gives seams(piece, cut, view) for a piece of an atom (cut: its pictured()): for each
// plane that cut it, the piece on the eye's side (the other the face covers), the stretches [t1, t2] of the plane's
// circle on it (its picture's curve) that are its own (kept by its other planes), turned to the eye (the atom's
// surface there facing it: beyond, the edge is behind the atom) and within one of the faces in that plane (the plane
// goes on past them, cutting where no face is: there, none). Found 192 places round, each change of it to 1e-9 of
// a turn (halving).
export function seamer(faces) {
  const flats = faces.map(face => {
    const normal = newell(face.points), [u, v] = across(normal);
    return { normal, offset: dot(normal, face.points[0]), u, v, corners: face.points.map(p => [dot(p, u), dot(p, v)]) };
  });
  const within = (point, flat) => {  // (crossings of a ray along u: odd, inside)
    const [x, y] = [dot(point, flat.u), dot(point, flat.v)];
    let inside = false;
    flat.corners.forEach(([x1, y1], n) => {
      const [x2, y2] = flat.corners[(n + 1) % flat.corners.length];
      if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) * (x2 - x1) / (y2 - y1)) inside = !inside;
    });
    return inside;
  };
  const COUNT = 192, TURN = 2 * Math.PI;
  return (piece, cut, view) => {
    if (!piece.planes?.length || !cut?.space) return [];
    const out = [];
    cut.space.forEach((curve, c) => {
      if (curve.plane === undefined) return;
      const plane = piece.planes[curve.plane];
      if (view.facing(plane.normal, plane.offset) !== plane.sign > 0) return;
      const mine = flats.filter(flat => { const g = dot(flat.normal, plane.normal); return Math.abs(g) > 1 - 1e-6 && Math.abs(Math.sign(g) * flat.offset - plane.offset) < 1e-5; });
      if (!mine.length) return;
      const seen = t => {
        const point = add(add(curve.centre, curve.p, Math.cos(t)), curve.q, Math.sin(t)), y = apply(piece.inverse, sub(point, piece.centre));
        return dot(y, apply(piece.inverse, view.toward(point))) > 0 && kept(point, piece.planes, curve.plane) && mine.some(flat => within(point, flat));
      };
      const at = Array.from({ length: COUNT }, (_, n) => n * TURN / COUNT), marks = at.map(seen);
      if (marks.every(Boolean)) { out.push({ curve: c, stretches: [[0, Math.PI], [Math.PI, TURN]] }); return; }
      if (!marks.some(Boolean)) return;
      const change = (a, b) => { const from = seen(a); for (let k = 0; k < 40 && b - a > 1e-9; k++) { const m = (a + b) / 2; if (seen(m) === from) a = m; else b = m; } return (a + b) / 2; };
      const first = marks.indexOf(false), stretches = [];
      let start = null;
      for (let k = 1; k <= COUNT; k++) {
        const n = (first + k) % COUNT, before = (n + COUNT - 1) % COUNT, [a, b] = [at[before], at[before] + TURN / COUNT];
        if (marks[n] && !marks[before]) start = change(a, b);
        else if (!marks[n] && marks[before] && start !== null) { let end = change(a, b); if (end < start) end += TURN; stretches.push([start, end]); start = null; }
      }
      const kept_ = stretches.filter(([t1, t2]) => t2 - t1 > 1e-3);  // (none too short to draw)
      if (kept_.length) out.push({ curve: c, stretches: kept_ });
    });
    return out;
  };
}
// An atom's picture: an ellipse, the unit ball's image; a sphere's a circle. In perspective, its rim's picture, an
// ellipse too, longer across than towards the picture's middle the further out it is. Orthographic, B: the picture's
// rows of its matrix, px, and p, q, r their products (B₀·B₀, B₀·B₁, B₁·B₁).
export function ballPicture(piece, view) {
  let x, y, rx, ry, angle, B, p, q, r;
  if (view.camera) {
    const rim = view.curves([rimOf(piece, view).curve])[0];
    [x, y] = rim.c;
    ({ rx, ry, angle } = ellipseOf(rim.p, rim.q));
    // (an atom off the middle is a little long, towards the middle and away, at any angle; its shading is the
    // sphere's in its own box turned as it is, its bright spot at the box's upper left: the same ellipse written
    // turned a quarter or half turn less, so that its box is within 45° of upright and the spot towards the light)
    if (angle > 135) angle -= 180;
    else if (angle > 45) [angle, rx, ry] = [angle - 90, ry, rx];
  } else {
    const columns = transposed(piece.matrix);
    B = [columns.map(c => view.scale * dot(c, view.right)), columns.map(c => -view.scale * dot(c, view.up))];
    [p, q, r] = [dot(B[0], B[0]), dot(B[0], B[1]), dot(B[1], B[1])];
    const mean = (p + r) / 2, spread = Math.hypot((p - r) / 2, q);
    [rx, ry] = [Math.sqrt(mean + spread), Math.sqrt(Math.max(0, mean - spread))];
    angle = Math.abs(q) < 1e-9 ? (p >= r ? 0 : 90) : Math.atan2(mean + spread - p, q) * 180 / Math.PI;  // (its long axis, from the picture's x)
    [x, y] = view.at(piece.centre);
  }
  return { x, y, rx, ry, angle, B, p, q, r };
}

// What of a piece is before the eye's near plane, in perspective, as the screen draws it: a line cut there, anything
// else that reaches it left out (a list of none or one).
export const aheadOf = view => (!view.camera ? piece => [piece] : piece => {
  const reach = piece.kind === 'ball' ? piece.radius ?? Math.max(...transposed(piece.matrix).map(len)) : piece.radius ?? 0;
  if (piece.kind === 'ball') return view.ahead(piece.centre, reach) ? [piece] : [];
  if (piece.kind === 'face') return piece.points.every(point => view.ahead(point)) ? [piece] : [];
  const [a, b] = [view.ahead(piece.a, reach), view.ahead(piece.b, reach)];
  if (a && b) return [piece];
  if (piece.kind !== 'line' || (!a && !b)) return [];
  const t = view.meet(piece.a, piece.b), at = add(piece.a, sub(piece.b, piece.a), t);
  return [a ? { ...piece, b: at } : { ...piece, a: at, start: (piece.start ?? 0) + len(sub(at, piece.a)) }];
});

// Words grown for print that would run into one another (the user's, 5 December, of a distance's label and an angle's
// run together at Column: "fix it, do it"): each a box about its middle, turned as it is: as wide as its letters
// (wordWidth()) and 0.45 of its size more, 1.2 of its size high: its letters from their accents to their
// descenders and its halo, and a little room (0.1 of its size round it: MnF2's 55.90° had only just cleared 3.300 Å).
// Two that overlap (on any of the four sides' ways, the separating axes, the least the overlap) pushed apart along
// that way by as much, and a hundredth of a pixel: half each, or all of it the one not held (the axes' letters, held
// in their corner). Again, until none overlaps, 40 times at most. boxes: [{ x, y (its middle), wide, high, angle
// (degrees), held }]; each one's middle.
const sides = angle => { const a = angle * Math.PI / 180; return [[Math.cos(a), Math.sin(a)], [-Math.sin(a), Math.cos(a)]]; };
function clash(p, q) {
  const d = [q.x - p.x, q.y - p.y], reach = (box, n) => { const [u, v] = sides(box.angle); return box.wide / 2 * Math.abs(u[0] * n[0] + u[1] * n[1]) + box.high / 2 * Math.abs(v[0] * n[0] + v[1] * n[1]); };
  let best = null;
  for (const n of [...sides(p.angle), ...sides(q.angle)]) {
    const along = d[0] * n[0] + d[1] * n[1], over = reach(p, n) + reach(q, n) - Math.abs(along);
    if (over <= 0) return null;
    if (!best || over < best.over) best = { over, n: along >= 0 ? n : [-n[0], -n[1]] };
  }
  return [best.n[0] * (best.over + 0.01), best.n[1] * (best.over + 0.01)];
}
export function apart(boxes) {
  const at = boxes.map(box => ({ ...box }));
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        if (at[i].held && at[j].held) continue;
        const push = clash(at[i], at[j]);
        if (!push) continue;
        const [pi, pj] = at[i].held ? [0, 1] : at[j].held ? [1, 0] : [0.5, 0.5];
        at[i].x -= pi * push[0]; at[i].y -= pi * push[1];
        at[j].x += pj * push[0]; at[j].y += pj * push[1];
        moved = true;
      }
    }
    if (!moved) break;
  }
  return at.map(box => [box.x, box.y]);
}
// Each word's middle as printed (texts as vectorImage's): k times as large, the axes' letters (corner) from the
// picture's corner (cornered), every other about where it was; grown (k > 1), moved apart where they would overlap.
export function wordPlaces(texts, k, cornered) {
  const middles = texts.map(({ x, y, size = 16, corner = false }) => (corner ? cornered([x, y - 0.34 * size]) : [x, y - 0.34 * size]));
  if (k <= 1 || texts.length < 2) return middles;
  const boxes = texts.map(({ text, size = 16, italic = false, bold = false, anchor = 'middle', angle = 0, corner = false }, n) => {
    const wide = (wordWidth(String(text), { italic, bold }) + 0.45) * size * k, [u] = sides(angle), shift = { start: 0.5, end: -0.5 }[anchor] ?? 0;
    return { x: middles[n][0] + shift * wide * u[0], y: middles[n][1] + shift * wide * u[1], wide, high: 1.2 * size * k, angle, held: corner };
  });
  return apart(boxes).map(([x, y], n) => [middles[n][0] + x - boxes[n].x, middles[n][1] + y - boxes[n].y]);
}

// The Save card's Size (the user's, 5 December, of a weight for print: "Do #1"): a picture as wide as a journal's
// figure, APS's (Physical Review's) two widths, a page's (7 in, 17.8 cm) and a column's (3⅜ in, 8.6 cm), or the
// screen's. Printed so, a pixel of it is that width over the picture's in points; its marks are made heavier (k, at
// least 1) so that a pixel of the screen's weight prints at 0.5 pt. A Drawing's (src/viewer/drawing.js): a dot 0.5 pt
// across, a cell's edge 0.45, the finest ruling 0.75 pt apart; and no ruled line under 0.25 pt (`least`, px):
// thinner, every m-th line kept, m times as wide (printable()). A Vector's (the user's, 5 December: "It's mainly just
// for the annotations and things"): its lines, words, axes and the selection's marks; its atoms, sticks and faces as
// they are. The screen's, k 1 and nothing held back. The file's width and height in cm.
export const PRINT_WIDTHS = { page: 17.8, column: 8.6 };
export function printWeight(width, size) {
  const cm = PRINT_WIDTHS[size];
  if (!cm) return { k: 1, least: 0, cm: null };
  const pt = cm / 2.54 * 72, perPx = pt / width;
  return { k: Math.max(1, 0.5 / perPx), least: 0.25 / perPx, cm };
}

// The SVG. width, height: px; view: orthographic()'s or perspective()'s; pieces: the scene's, as prepared() takes them:
//   { kind: 'ball', centre, radius | matrix (rows; the unit ball's image), colour, opacity }
//   { kind: 'rod', a, b, radius, colour, opacity }           a cylinder
//   { kind: 'cone', a (its base's middle), b (its tip), radius, colour, opacity }
//   { kind: 'face', points, colour, opacity, lit }           a flat polygon; lit, shaded by the light (a polyhedron's face)
//   { kind: 'line', a, b, colour, width (px), opacity, dash: [on, off] (px) }
// and over everything, on the picture itself (px): a line { kind: 'line', flat: [from, to], colour, width, head (an
// arrow's: { long, wide }), dash, offset (where its dashes start), opacity, mark (the selection's, not the axes')}, a
// ring { kind: 'ring', flat: [centre], radius, width, colour, opacity } (a chosen atom's). texts: [{ x, y, text, size, colour, italic, bold, anchor, halo }], over everything; background: a colour or none.
// The look (the Save card's, for an SVG): shading, 'gradient' (each atom, stick and head shaded round, lit by
// `light`) or 'flat' (each one colour; a stick's or a head's flat end still its one tone, or an arrow seen end on
// would be lost in its shaft); highlight: a white glint on each atom, where the light would glint on it (Blinn's: the
// way half between the light's and the eye's); light: where the light comes from, in the view's frame (to the right, up, towards the eye): the
// view's own (the user's, 5 December: "we have a light direction. Can we use it for the SVG?"; SUN, the upper left,
// had been every image's), each atom's bright spot, its glint, a stick's and a head's lit side, a face's and a flat
// end's tone by it; outline: the view's Outlines (Display's), px, a dark line so wide outside each atom and stick that has
// one there (outlined); in perspective so wide where the view's centre is, and each piece's as far off as it is.
// size: the Save card's Size (printWeight()), 'screen', 'page' or 'column': its lines, words, axes and the selection's
// marks k times as heavy, the file so many cm wide.
export function vectorImage({ width, height, view, pieces, texts = [], background = null, title = '', limit, shading = 'gradient', highlight = false, outline: inked = 0, size = 'screen', light = SUN }) {
  const { k, cm } = printWeight(width, size);
  // (the light: its way in the view's frame (lamp) and in the scene's (sun); an atom's bright spot 0.6 of its radius
  // towards the light's place on the picture ((−0.27, −0.36) of it for SUN, where it had been); its glint where the way half
  // between the light's and the eye's meets it (shine, of its radius): Blinn's)
  const lamp = unit(light), sun = add(add(scaledSum(view.right, lamp[0]), view.up, lamp[1]), view.eye, lamp[2]);
  const spot = [0.6 * lamp[0], -0.6 * lamp[1]], halfway = [lamp[0], lamp[1], lamp[2] + 1], shine = len(halfway) > 1e-6 ? [halfway[0] / len(halfway), -halfway[1] / len(halfway)] : null;
  const toneAt = normal => -0.3 + 0.65 * Math.max(0, dot(normal, sun));
  // (a stick's or a head's lit side on the picture, a to b in space, from and to on the picture: n, the way across it
  // towards the light's part square to its axis; lateral, how far round that part is from the eye to the side, 0 to 1)
  const sideLit = (a, b, from, to) => {
    const axis = unit(sub(b, a)), square = add(sun, axis, -dot(sun, axis));
    let n = unit([to[1] - from[1], from[0] - to[0], 0]);
    const across = add(scaledSum(view.right, n[0]), view.up, -n[1]), flat_ = add(across, axis, -dot(across, axis)), l = len(flat_), s = l > 1e-9 ? dot(square, flat_) / l : 0;
    if (s < 0) n = n.map(x => -x);
    return { n, lateral: len(square) > 1e-9 ? Math.min(1, Math.abs(s) / len(square)) : 0 };
  };
  const flat = pieces.filter(piece => piece.flat);  // (lines given on the picture itself, px: over everything)
  // (printed, the scene's lines k times as wide, their dashes k times as long)
  const heavier = piece => (k > 1 && piece.kind === 'line' ? { ...piece, width: (piece.width ?? 1) * k, ...(piece.dash ? { dash: piece.dash.map(x => x * k) } : {}) } : piece);
  // (in perspective, what is wholly before the eye's near plane, as the screen draws it: a line cut there, anything
  // else that reaches it left out)
  const ahead = aheadOf(view);
  const { order, cuts } = ordered(prepared(pieces.filter(piece => !piece.flat).map(heavier).flatMap(ahead)), view, { limit });
  const defs = [], body = [], plain = shading === 'flat', glinted = highlight, ringed = inked > 0.005;
  const shone = new Set();  // (the atoms whose glint is drawn, by number: one piece of an atom has it)
  let serial = 0, fanned = false, linked = false;  // (linked: something in the file refers to another by xlink:href)
  const path = written;
  // (the outlines, as dark as the screen's, in the file once: an atom's a band as wide as asked just outside its rim,
  // a line along an ellipse half that much bigger, the whole ellipse filled too (a) or round stretches of it (r); a
  // stick's (o) a line twice as wide under it, the half outside showing. Under an atom's edge, ink: drawn edge to
  // edge with its band and nothing under them, a viewer that smooths each shape's edge alone (Firefox) let the
  // background through between the two (the user's, 5 December: "these little slight gaps"), and now lets ink. Round
  // stretches, a second band (i) under the first, from SEAM px within the rim to the first's middle)
  const INK = '#1b1b1b';
  if (ringed) defs.push(`<style>.o,.r,.i{fill:none;stroke:${INK};stroke-linejoin:round}.a{fill:${INK};stroke:${INK}}.o{stroke-width:${fixed(2 * inked)}}.r,.a{stroke-width:${fixed(inked)}}.i{stroke-width:${fixed(inked / 2 + SEAM)}}</style>`);
  // (a shape and what goes with it, under it (its outline) and over it (its glint), faded as one)
  // (in perspective an outline is as wide as the screen's where its piece is: its own width, written where it is not
  // the file's; in style="", as the style's rule would be over an attribute (stroke-width="", which every piece had
  // drawn as wide as the view's centre's))
  const inkOf = point => (view.camera ? inked * view.scaleAt(point) / view.scale : inked);
  const wide = (ink, times = 1, plus = 0) => (Math.abs(ink - inked) > 0.005 ? ` style="stroke-width:${fixed(times * ink + plus)}"` : '');
  const together = (piece, under, shape, over = []) => {
    const parts = [...under, shape, ...over];
    if (parts.length === 1) return shape.replace(/\/>$/, `${seen(piece)}/>`);
    return seen(piece) ? `<g${seen(piece)}>${parts.join('')}</g>` : parts.join('');
  };
  // (an atom's band, round the stretches of its rim [t1, t2] that are its own (its rim on the picture: c + p cos s +
  // q sin s, s its phase of t): each an arc of the ellipse half the band's width further out, or `half` further)
  const band = (curve, stretches, half = inked / 2) => banded(curve, stretches, half);
  // (a flat end that faces the eye, a head's base or a stick's open end: where it meets the side, a band just outside
  // its rim as wide as an outline, so that the end is outlined all the way round (the user's, 5 December: "the circle,
  // that's the bottom of the head, that should have an outline"; "Same thing with the circle for the tail"), lining up
  // with the outline where the side leaves it (theirs: "line up with the other outline"; a line on the rim itself sat
  // half its width in from it). Its rim on the picture (curve), the two places t where the side leaves it (sides), and
  // a point towards the side (the head's tip, the stick's other end): of the rim's two arcs between them, the one
  // nearer that point)
  const crease = (curve, sides, toward, ink = inked) => {
    if (sides.length !== 2) return '';
    const at = t => pointOn(curve, t);
    let [from, to] = sides[0] < sides[1] ? sides : [sides[1], sides[0]];
    const [one, other] = [at((from + to) / 2), at((from + to) / 2 + Math.PI)];
    if (Math.hypot(other[0] - toward[0], other[1] - toward[1]) < Math.hypot(one[0] - toward[0], one[1] - toward[1])) [from, to] = [to, from + 2 * Math.PI];
    return `<path class="r"${wide(ink)} d="${band(curve, [[from, to]], ink / 2)}"/>`;
  };
  // (a glint: a small white dot where an atom's picture faces the light (the user's: "the little circle"), 0.45 of the
  // way to its rim and 0.16 of its narrower half-width across. In the unit disc the atom's picture is the image of (L:
  // its picture's own turn and half-widths), the point whose image faces the light; at: the dot's middle, relative
  // to the atom's)
  const glintOf = (x, y, rx, ry, angle) => {
    const a = angle * Math.PI / 180, [c, s] = [Math.cos(a), Math.sin(a)], L = [[c * rx, -s * ry], [s * rx, c * ry]];
    const far = shine ? Math.hypot(...shine) : 0;
    if (far < 1e-6) return { at: [0, 0], cx: x, cy: y, r: 0.16 * Math.min(rx, ry) };  // (the light behind the eye: in the middle)
    const lit = [L[0][0] * shine[0] + L[1][0] * shine[1], L[0][1] * shine[0] + L[1][1] * shine[1]], l = Math.hypot(...lit);
    const at = [far * (L[0][0] * lit[0] + L[0][1] * lit[1]) / l, far * (L[1][0] * lit[0] + L[1][1] * lit[1]) / l];
    return { at, cx: x + at[0], cy: y + at[1], r: 0.16 * Math.min(rx, ry) };
  };
  const glintShape = (glint, more = '') => `<circle cx="${fixed(glint.cx)}" cy="${fixed(glint.cy)}" r="${fixed(glint.r)}" fill="#fff"${more}/>`;
  const seen = attributes => (attributes.opacity !== undefined && attributes.opacity < 0.999 ? ` opacity="${fixed(attributes.opacity)}"` : '');
  // (an atom's shading: one gradient a colour, in the shape's own box; and, for an atom in pieces, that gradient set
  // down where the atom is: placedShades, by the atom's number)
  const shades = new Map(), placedShades = new Map();
  const shadeOf = colour => {
    if (!shades.has(colour)) {
      shades.set(colour, `b${shades.size + 1}`);
      defs.push(`<radialGradient id="${shades.get(colour)}" cx="${fixed(0.5 + spot[0] / 2)}" cy="${fixed(0.5 + spot[1] / 2)}" r="0.7"><stop offset="0" stop-color="${lighter(colour, 0.6)}"/><stop offset="0.45" stop-color="${colour}"/><stop offset="1" stop-color="${darker(colour, 0.33)}"/></radialGradient>`);
    }
    return shades.get(colour);
  };
  // (a stick's: across it, the light's side brighter (sideLit()); one gradient a stick, shared by its pieces. Its
  // brightest 0.3 of the way across from that side, its edge there lighter by 0.12, where the light is as far round
  // to the side as SUN's is for a level stick (lateral 0.67); lit from the eye (0), its brightest in its middle and
  // that edge as dark as the other; from the side (1), 0.2 across)
  const bands = new Map();
  const toned = (c, t) => (t >= 0 ? lighter(c, t) : darker(c, -t));
  const bandOf = (piece, from, to, w) => {
    const key = piece.group ?? piece.id;
    if (!bands.has(key)) {
      const [[x1, y1], [x2, y2]] = [from, to], { n, lateral } = sideLit(piece.a, piece.b, from, to);
      const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2], c = piece.colour, peak = 0.5 - 0.3 * lateral, edge = -0.38 + 0.5 * Math.min(1, lateral / 0.67);
      bands.set(key, `s${bands.size + 1}`);
      defs.push(`<linearGradient id="${bands.get(key)}" gradientUnits="userSpaceOnUse" x1="${fixed(mx + n[0] * w / 2)}" y1="${fixed(my + n[1] * w / 2)}" x2="${fixed(mx - n[0] * w / 2)}" y2="${fixed(my - n[1] * w / 2)}">`
        + `<stop offset="0" stop-color="${toned(c, edge)}"/><stop offset="${fixed(peak)}" stop-color="${lighter(c, 0.55)}"/><stop offset="${fixed(peak + 0.32 * (1 - peak) / 0.7)}" stop-color="${c}"/><stop offset="1" stop-color="${darker(c, 0.38)}"/></linearGradient>`);
    }
    return bands.get(key);
  };
  // (a flat end's tone, a stick's or a cone's base, or a polyhedron's face: toneOf()'s)
  const faced = (colour, normal) => {
    const tone = toneAt(normal);
    return tone >= 0 ? lighter(colour, tone) : darker(colour, -tone);
  };
  // (a dashed line's length: how far into the dashes it starts, the whole line's carried on)
  const into = (piece, dash = piece.dash, scale = view.scale) => {
    const along = ((piece.start ?? 0) * scale) % dash.reduce((sum, x) => sum + x, 0);
    return along > 0.005 ? ` stroke-dashoffset="${fixed(along)}"` : '';
  };
  for (const piece of order) {
    if (piece.kind === 'ball') {
      const { x, y, rx, ry, angle, B, p, q, r } = ballPicture(piece, view);
      const circular = Math.abs(rx - ry) < 0.01;
      const shape = circular ? `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(rx)}"` : `<ellipse cx="${fixed(x)}" cy="${fixed(y)}" rx="${fixed(rx)}" ry="${fixed(ry)}" transform="rotate(${fixed(angle)} ${fixed(x)} ${fixed(y)})"`;
      const glint = glinted ? glintOf(x, y, rx, ry, angle) : null, inked_ = ringed && piece.outlined, ink = inkOf(piece.centre);
      // (its outline whole: the ellipse half the band's width further out, filled)
      const ring = inked_ ? (circular ? `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(rx + ink / 2)}" class="a"${wide(ink)}/>`
        : `<ellipse cx="${fixed(x)}" cy="${fixed(y)}" rx="${fixed(rx + ink / 2)}" ry="${fixed(ry + ink / 2)}" transform="rotate(${fixed(angle)} ${fixed(x)} ${fixed(y)})" class="a"${wide(ink)}/>`) : '';
      if (!piece.planes.length) {
        body.push(together(piece, ring ? [ring] : [], `${shape} fill="${plain ? piece.colour : `url(#${shadeOf(piece.colour)})`}"/>`, glint ? [glintShape(glint)] : []));
        continue;
      }
      const cut = pictured(piece, view);
      if (!cut) continue;
      const d = path(cut.outline, cut.curves), under = [], over = [];
      // (its outline round the stretches of its rim that are its own, not where a face cut it: the rim between the
      // corners where a cut meets it, each stretch its own where its middle is. The rim taken as ballEdges takes it, in
      // the space where the atom is the unit ball, so that its t is the picture's curve's, the first)
      if (inked_) {
        const stretches = rimStretches(piece, cut, view);
        if (stretches === null) under.push(ring);
        else if (stretches.length) {
          // (and under it, from SEAM px within the rim to its middle: each stretch but for its ends by a corner, where
          // that would not be within the piece, from where a point half a pixel further in is within its outline)
          const runs = stretches.flatMap(stretch => within(cut, stretch));
          if (runs.length) under.push(`<path class="i"${wide(ink, 0.5, SEAM)} d="${band(cut.curves[0], runs, (ink / 2 - SEAM) / 2)}"/>`);
          under.push(`<path class="r"${wide(ink)} d="${band(cut.curves[0], stretches, ink / 2)}"/>`);
        }
      }
      // (its glint, with the piece whose surface it is on: the point of the atom's near side whose picture it is; cut
      // by the piece's outline where it is not wholly within it)
      if (glint && !shone.has(piece.id)) {
        let on = null;
        if (view.camera) {  // (in perspective: where the eye's ray through it first meets the atom)
          const way = view.ray([glint.cx, glint.cy]), ye = apply(piece.inverse, sub(view.camera, piece.centre)), dy = apply(piece.inverse, way);
          const [a, b, c] = [dot(dy, dy), dot(ye, dy), dot(ye, ye) - 1], disc = b * b - a * c;
          if (disc >= 0) on = add(view.camera, way, (-b - Math.sqrt(disc)) / a);
        } else {
          const det = p * r - q * q, z = [(r * glint.at[0] - q * glint.at[1]) / det, (p * glint.at[1] - q * glint.at[0]) / det];
          const y0 = add(scaledSum(B[0], z[0]), B[1], z[1]), k = unit(cross(B[0], B[1]));
          const s = Math.sqrt(Math.max(0, 1 - dot(y0, y0))) * Math.sign(dot(apply(piece.matrix, k), view.eye) || 1);
          on = add(piece.centre, apply(piece.matrix, add(y0, k, s)));
        }
        if (on && kept(on, piece.planes)) {
          shone.add(piece.id);
          const within = Array.from({ length: 16 }, (_, m) => [glint.cx + glint.r * Math.cos(m * Math.PI / 8), glint.cy + glint.r * Math.sin(m * Math.PI / 8)])
            .every(point => inside(point, cut.outline));
          if (!within) defs.push(`<clipPath id="c${++serial}"><path d="${d}"/></clipPath>`);
          over.push(glintShape(glint, within ? '' : ` clip-path="url(#c${serial})"`));
        }
      }
      if (plain) { body.push(together(piece, under, `<path d="${d}" fill="${piece.colour}"/>`, over)); continue; }
      // (a piece of a cut atom: its outline, filled as the whole atom is there. The whole atom's shading is in its own
      // box, its circle's or its ellipse's; a piece has a smaller box, so the atom's shading is set down once where
      // that box is (its colours its colour's gradient's, by reference), and every piece of the atom is filled from it.
      // It had been the atom's whole circle with the outline as its clip: the circle's edge and the clip's lay on
      // each other and were smoothed twice, and a drawing program had a clipped circle where it now has a shape)
      if (!placedShades.has(piece.id)) {
        const [X, Y, RX, RY] = [x, y, rx, ry].map(v => Number(v.toFixed(2)));  // (as the whole atom's shape is written)
        placedShades.set(piece.id, `g${placedShades.size + 1}`);
        linked = true;
        defs.push(`<radialGradient id="${placedShades.get(piece.id)}" xlink:href="#${shadeOf(piece.colour)}" gradientUnits="userSpaceOnUse"`
          + (circular ? ` cx="${fixed(X + spot[0] * RX)}" cy="${fixed(Y + spot[1] * RX)}" r="${fixed(1.4 * RX)}"/>`
            : ` gradientTransform="rotate(${fixed(angle)} ${fixed(X)} ${fixed(Y)}) translate(${fixed(X - RX)} ${fixed(Y - RY)}) scale(${fixed(2 * RX)} ${fixed(2 * RY)})"/>`));
      }
      body.push(together(piece, under, `<path d="${d}" fill="url(#${placedShades.get(piece.id)})"/>`, over));
    } else if (piece.kind === 'rod') {
      const cut = pictured(piece, view);
      if (!cut) continue;
      const middle = add(piece.a, sub(piece.b, piece.a), 0.5), ink = inkOf(middle);
      const [from, to] = [view.at(piece.a), view.at(piece.b)], w = 2 * piece.radius * view.scaleAt(middle);
      const flat = Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.3;  // (seen end on: a disc)
      // (an open end that faces the eye: the flat disc it is, over the stick's side, in one tone. Its curve is the
      // stick's first, or second; what a face has left of it: the part within its points)
      const u = unit(sub(piece.b, piece.a)), ends = [];
      [-1, 1].forEach((way, curve) => {
        if (!piece.free?.[curve] || way * dot(u, view.toward(curve ? piece.b : piece.a)) < 0.02) return;
        const fill = ` fill="${faced(piece.colour, scaledSum(u, way))}"/>`, { c, p, q } = cut.curves[curve], shape = ellipseOf(p, q);
        if (shape.ry < 0.05) return;
        if (!piece.planes.length) {
          ends.push(`<ellipse cx="${fixed(c[0])}" cy="${fixed(c[1])}" rx="${fixed(shape.rx)}" ry="${fixed(shape.ry)}"${shape.rx - shape.ry < 0.01 ? '' : ` transform="rotate(${fixed(shape.angle)} ${fixed(c[0])} ${fixed(c[1])})"`}${fill}`);
          // (outlined: its rim where it meets the side too; the side leaves it where the eye's ray grazes the stick)
          if (ringed && piece.outlined) { const line = crease(cut.curves[curve], sidesOf(across(u), piece.a, piece.radius, view), curve ? from : to, ink); if (line) ends.push(line); }
          return;
        }
        const left = hull(cut.points.filter(point => point.on?.some(([on]) => on === curve)));
        if (left.length >= 3 && area(left) > 0.01) ends.push(`<path d="${path(left, cut.curves)}"${fill}`);
      });
      const side = `<path d="${path(cut.outline, cut.curves)}" fill="${flat || plain ? piece.colour : `url(#${bandOf(piece, from, to, w)})`}"/>`;
      // (its outline along its two sides and round its ends, an open one's and where it leaves an atom or meets a
      // head (the user's, 5 December: "the places where the bonds touch the atoms, should they have lines"; "I'm okay
      // if it's only there", the screen's outlines having none): its first two curves; not where a face cut it, the
      // others. A side is a straight step whose ends are on no one curve)
      const rim = ringed && piece.outlined ? path(cut.outline, cut.curves, step => (step.curve >= 0 ? step.curve : step.shared) <= 1) : '';
      // (seen through: the stick and its end faded as one)
      body.push(together(piece, rim ? [`<path class="o"${wide(ink, 2)} d="${rim}"/>`] : [], side, ends));
    } else if (piece.kind === 'cone') {
      const outline = coneOutline(piece, view);
      if (outline.length < 3) continue;
      const [base, tip] = [view.at(piece.a), view.at(piece.b)], w = piece.radius * view.scaleAt(piece.a), c = piece.colour, ink = inkOf(piece.at ?? piece.a);
      const long = Math.hypot(tip[0] - base[0], tip[1] - base[1]), d = path(outline);
      const under = ringed && piece.outlined ? [`<path class="o"${wide(ink, 2)} d="${d}"/>`] : [];
      const away = dot(sub(piece.b, piece.a), view.toward(piece.a)) < -0.05 * len(sub(piece.b, piece.a));  // (its base towards the eye)
      const rim = ellipseOf(outline.curves[0].p, outline.curves[0].q), [ex, ey] = outline.curves[0].c;  // (its base, towards the eye: an ellipse)
      const disc = away ? `<ellipse cx="${fixed(ex)}" cy="${fixed(ey)}" rx="${fixed(rim.rx)}" ry="${fixed(rim.ry)}"${rim.rx - rim.ry < 0.01 ? '' : ` transform="rotate(${fixed(rim.angle)} ${fixed(ex)} ${fixed(ey)})"`} fill="${faced(c, unit(sub(piece.a, piece.b)))}"/>` : '';
      if (long < 0.3) { body.push(together(piece, under, `<path d="${d}" fill="${c}"/>`)); continue; }
      // (its base towards the eye, outlined: its rim where it meets the side too, so that it is outlined all round)
      const rimLine = away && ringed && piece.outlined && outline.sides.length === 2 ? crease(outline.curves[0], outline.angles, tip, ink) : '';
      if (plain) { body.push(together(piece, under, `<path d="${d}" fill="${c}"/>`, [disc, rimLine].filter(Boolean))); continue; }
      // (shaded as a cone is, round from its light side to its dark: the fan, placed from the tip between its two
      // sides and far enough out to cover it; the outline cuts it. The tip seen within the base: the sides taken
      // either side of its axis, as wide as the base)
      const { n } = sideLit(piece.a, piece.b, base, tip);  // (its lit side: the light's part square to its axis)
      const back = [base[0] - (tip[0] - base[0]) * 0.5, base[1] - (tip[1] - base[1]) * 0.5];  // (past the base: its ellipse's far side)
      const ends = outline.sides.length === 2 ? outline.sides : [1, -1].map(way => [back[0] + way * n[0] * w * 1.9, back[1] + way * n[1] * w * 1.9]);
      const lit = ends.map(end => (end[0] - base[0]) * n[0] + (end[1] - base[1]) * n[1]);
      const [light, dark] = (lit[0] >= lit[1] ? ends : [ends[1], ends[0]]).map(end => [end[0] - tip[0], end[1] - tip[1]]);
      const det = light[0] * dark[1] - light[1] * dark[0];
      if (Math.abs(det) < 1e-9) { body.push(together(piece, under, `<path d="${d}" fill="${c}"/>`)); continue; }
      // (how far out the outline reaches, in the two sides' own measure)
      const reach = 1.03 * Math.max(...outline.map(p => ((p[0] - tip[0]) * (dark[1] - light[1]) - (p[1] - tip[1]) * (dark[0] - light[0])) / det));
      const placed = [light[0], light[1], dark[0], dark[1]].map(x => String(Number((x * reach / 100).toFixed(4))).replace(/^(-?)0\./, '$1.')).join(' ');
      if (!fanned) { fanned = true; linked = true; defs.push(fan('k')); }
      defs.push(`<clipPath id="c${++serial}"><path d="${d}"/></clipPath>`);
      // (its outline outside the clip, which would cut its outer half away)
      const shaded = `<g clip-path="url(#c${serial})"><path d="${d}" fill="${c}"/><use xlink:href="#k" transform="matrix(${placed} ${fixed(tip[0])} ${fixed(tip[1])})"/>${disc}</g>`;
      body.push(under.length || rimLine ? together(piece, under, shaded, rimLine ? [rimLine] : []) : shaded.replace('>', `${seen(piece)}>`));
    } else if (piece.kind === 'face') {
      // (a face lit on the screen, a polyhedron's (the user's, 5 December: "the polyhedra look a little empty… flat
      // shading mostly, based on a light source"): one tone, as a flat end has, its side towards the eye's; a plane's,
      // unlit there, its colour)
      const opacity = piece.opacity ?? 1;
      let fill = piece.colour;
      if (piece.lit) {
        const normal = newell(piece.points);
        fill = faced(piece.colour, view.facing(normal, dot(normal, piece.points[0])) ? normal : normal.map(x => -x));
      }
      body.push(`<path d="${path(piece.points.map(view.at))}" fill="${fill}"${opacity < 0.999 ? ` fill-opacity="${fixed(opacity)}"` : ''}/>`);
    } else if (piece.kind === 'line') {
      const [from, to] = [view.at(piece.a), view.at(piece.b)];
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.05) continue;
      // (its dashes as long as on the screen where it is: in perspective, by how far off its middle is)
      const scale = view.scaleAt(add(piece.a, sub(piece.b, piece.a), 0.5)), dash = piece.dash && view.camera ? piece.dash.map(x => x * scale / view.scale) : piece.dash;
      body.push(`<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(to[0])} ${fixed(to[1])}" stroke="${piece.colour}"${(piece.width ?? 1) === 1 ? '' : ` stroke-width="${fixed(piece.width)}"`}${dash ? ` stroke-dasharray="${dash.map(fixed).join(' ')}"${into(piece, dash, scale)}` : ''}${seen(piece)}/>`);
    }
  }
  // (printed, the axes in the corner k times as large from the picture's corner (the lower left), and so their
  // letters (`corner`); every other word k times as large about where it was, its middle (0.34 of its size above its
  // baseline) where it was)
  const cornered = ([x, y]) => [k * x, height - k * (height - y)];
  // (a word turned, `angle` degrees about its middle: a distance's, along its line; grown, apart: wordPlaces())
  const places = wordPlaces(texts, k, cornered);
  const words = texts.map(({ text, size: font = 16, colour = '#111111', italic = false, bold = false, anchor = 'middle', halo = false, angle = 0 }, n) => {
    const [mx, my] = places[n], base = my + 0.34 * font * k;
    return `<text x="${fixed(mx)}" y="${fixed(base)}" font-size="${fixed(font * k)}" fill="${colour}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}`
      + `${angle ? ` transform="rotate(${fixed(angle)} ${fixed(mx)} ${fixed(my)})"` : ''}`
      + `${halo ? ` stroke="#ffffff" stroke-width="${fixed(3 * k)}" stroke-linejoin="round" paint-order="stroke"` : ''}>${escaped(text)}</text>`;
  });
  // (lines on the picture; an arrow's, a head at its end as the screen's axes have (the user's, 5 December: "the basis
  // vectors in SVG aren't arrows; they're just lines"): 0.28 of the line long as it is turned, head.wide px either side)
  // (and the selection's marks: a ring, a circle about an atom; a dashed line, its dashes from `offset` on)
  // (printed, k times as heavy: an arrow k times as large, from the corner; a mark where it was; a ring as wide as on
  // the screen, as its atom is as large (its width goes with the atom's size), but never under 0.5 pt, k px)
  const over = flat.map(({ kind, flat: [from_, to_], colour, width: thin = 1, head: given = null, radius = 0, dash: dashed = null, offset: phase = 0, opacity = 1 }) => {
    const [from, to] = given ? [from_, to_].map(cornered) : [from_, to_], wide = thin * k, head = given && { ...given, wide: given.wide * k };
    const dash = dashed && dashed.map(x => x * k), offset = phase * k;
    const seen_ = opacity < 0.999 ? ` opacity="${fixed(opacity)}"` : '';
    if (kind === 'ring') return radius > 0.05 ? `<circle cx="${fixed(from[0])}" cy="${fixed(from[1])}" r="${fixed(radius)}" fill="none" stroke="${colour}" stroke-width="${fixed(Math.max(thin, k))}"${seen_}/>` : '';
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]], L = Math.hypot(dx, dy);
    if (dash && L < 0.05) return '';
    const dashes = dash && dash[0] > 0.01 ? ` stroke-dasharray="${dash.map(fixed).join(' ')}"${offset > 0.005 ? ` stroke-dashoffset="${fixed(offset)}"` : ''}` : '';
    if (!head || L < 0.5) return `<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(to[0])} ${fixed(to[1])}" stroke="${colour}"${wide === 1 ? '' : ` stroke-width="${fixed(wide)}"`}${dashes}${seen_}/>`;
    const base = [to[0] - head.long * dx, to[1] - head.long * dy], [nx, ny] = [-dy / L * head.wide, dx / L * head.wide];
    return `<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(base[0])} ${fixed(base[1])}" stroke="${colour}"${wide === 1 ? '' : ` stroke-width="${fixed(wide)}"`}/>`
      + `<path d="M${fixed(to[0])} ${fixed(to[1])}L${fixed(base[0] + nx)} ${fixed(base[1] + ny)}L${fixed(base[0] - nx)} ${fixed(base[1] - ny)}z" fill="${colour}"/>`;
  }).filter(Boolean);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"${linked ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} viewBox="0 0 ${fixed(width)} ${fixed(height)}" width="${cm ? `${cm}cm` : fixed(width)}" height="${cm ? `${fixed(cm * height / width)}cm` : fixed(height)}" font-family="'STIX Two Text', 'Times New Roman', serif">
${title ? `<title>${escaped(title)}</title>\n` : ''}<defs>${defs.join('')}</defs>
${background ? `<rect width="100%" height="100%" fill="${background}"/>\n` : ''}<g id="structure">
${body.join('\n')}
</g>
${over.length || words.length ? `<g id="text">\n${[...over, ...words].join('\n')}\n</g>\n` : ''}</svg>
`;
  return { svg, cuts, shapes: body.length };
}
