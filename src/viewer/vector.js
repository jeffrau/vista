// A vector image of the view: an SVG of shapes, sharp at any size, each one a thing a drawing program can select.
// Not the screen's picture: no lighting from the scene, no shadows or reflections; atoms, sticks and arrows shaded
// simply, lit from the upper left. Always orthographic.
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
// Nothing here knows three.js or the page: positions are [x, y, z] in Å, colours '#rrggbb'.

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
// the viewer, `scale` is px to the Å. at(p): its place on the picture; depth(p): larger, further.
export function orthographic({ centre, origin, right, up, eye, scale }) {
  return { centre, origin, right, up, eye, scale,
    at: p => { const d = sub(p, centre); return [origin[0] + scale * dot(d, right), origin[1] - scale * dot(d, up)]; },
    depth: p => -dot(sub(p, centre), eye) };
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

// A ball's edges (points in space): of the unit ball first, in the space where the atom is one (x = centre + A y),
// then carried back. planes: [{ normal, offset, sign }], the piece on the side sign × (normal · x − offset) ≥ 0.
function ballEdges(piece, view) {
  const { centre, matrix, inverse, planes: own } = piece;
  const rim = unit(apply(inverse, view.eye));  // (the rim: where the surface's normal is square to the eye)
  const planes = own.map(plane => {
    const normal = apply(transposed(matrix), plane.normal), l = len(normal);
    return { normal: normal.map(x => x / l), offset: (plane.offset - dot(plane.normal, centre)) / l, sign: plane.sign };
  });
  const count = round(piece.reach * view.scale), [s1, s2] = across(rim), origin = [0, 0, 0];
  const points = ring(origin, 1, [s1, s2], count).filter(point => kept(point, planes));
  planes.forEach((plane, n) => {
    const d = plane.offset;
    if (Math.abs(d) >= 1) return;
    points.push(...ring(add(origin, plane.normal, d), Math.sqrt(1 - d * d), across(plane.normal), count).filter(point => kept(point, planes, n)));
    // (where the plane's circle meets the rim: a corner of the picture, exactly)
    const [A, B] = [dot(plane.normal, s1), dot(plane.normal, s2)], h = Math.hypot(A, B);
    if (h > 1e-9 && Math.abs(d / h) <= 1) for (const way of [1, -1]) {
      const t = Math.atan2(B, A) + way * Math.acos(d / h), point = add(scaledSum(s1, Math.cos(t)), s2, Math.sin(t));
      if (kept(point, planes, n)) points.push(point);
    }
  });
  // (where two planes' line leaves the ball, and where three planes meet inside it: a wedge's corners)
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
    const [p, q] = [planes[i], planes[j]], along = cross(p.normal, q.normal);
    if (len(along) < 1e-9) continue;
    const l = unit(along), g = dot(p.normal, q.normal), det = 1 - g * g;
    const foot = add(scaledSum(p.normal, (p.offset - g * q.offset) / det), q.normal, (q.offset - g * p.offset) / det), inside = 1 - dot(foot, foot);
    if (inside <= 0) continue;
    for (const way of [1, -1]) { const point = add(foot, l, way * Math.sqrt(inside)); if (kept(point, planes, i, j)) points.push(point); }
    for (let k = j + 1; k < planes.length; k++) {
      const lead = dot(planes[k].normal, l);
      if (Math.abs(lead) < 1e-9) continue;
      const point = add(foot, l, (planes[k].offset - dot(planes[k].normal, foot)) / lead);
      if (dot(point, point) <= 1 + TOL && kept(point, planes, i, j, k)) points.push(point);
    }
  }
  return points.map(y => add(centre, apply(matrix, y)));
}
const scaledSum = (v, s) => [v[0] * s, v[1] * s, v[2] * s];

// A stick's edges: the cylinder's section by each plane (its two ends among them), an ellipse.
function rodEdges(piece, view) {
  const { a, b, radius, planes } = piece, u = unit(sub(b, a)), frame = across(u);
  const all = [{ normal: u, offset: dot(u, a), sign: 1 }, { normal: u, offset: dot(u, b), sign: -1 }, ...planes];
  const count = Math.max(12, round(radius * view.scale)), points = [];
  all.forEach((plane, n) => {
    const lead = dot(plane.normal, u);
    if (Math.abs(lead) < 1e-6) return;
    for (const foot of ring(a, radius, frame, count)) {
      const point = add(foot, u, (plane.offset - dot(plane.normal, foot)) / lead);
      if (kept(point, all, n)) points.push(point);
    }
  });
  return points;
}

// The convex hull of points on the picture (Andrew's chain).
export function hull(points) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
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
  const outline = hull(edges.map(view.at));
  if (outline.length < 3 || area(outline) < 0.01) return null;
  let where = edges;
  if (piece.kind === 'ball' && piece.planes.length) {
    const surface = SPREAD.map(y => add(piece.centre, apply(piece.matrix, y))).filter(point => kept(point, piece.planes));
    if (surface.length) where = surface;
  }
  return { outline, depth: piece.kind === 'ball' && !piece.planes.length ? view.depth(piece.centre) : where.reduce((sum, point) => sum + view.depth(point), 0) / where.length };
}

// The pieces as given, made ready: an atom its matrix (a sphere's from its radius); a stick trimmed to the circle
// where it leaves the atom at its end, and parted round an atom it runs through; each its number.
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
      if (lo - from > 1e-6) pieces.push({ ...piece, id: ++serial, group, a: add(piece.a, u, from), b: add(piece.a, u, Math.min(lo, long)), planes: [] });
      from = Math.max(from, hi);
      if (from >= long) break;
    }
  }
  return pieces;
}

// The pieces in the order they are painted, cut where they must be. limit: how many cuts at most (beyond it, a piece
// that straddles a plane goes to the side its middle is on, uncut).
export function ordered(pieces, view, { limit = 20000 } = {}) {
  const EPS = 1e-6;
  let cuts = 0;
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
          (da > 0 ? behind : before).push({ ...piece, a: x });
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
    return { normal, here, before: partition(before), behind: partition(behind) };
  }
  const depthOf = piece => (piece.kind === 'ball' || piece.kind === 'rod' ? pictured(piece, view)?.depth ?? view.depth(middleOf(piece)) : view.depth(middleOf(piece)));
  let order = [];
  // (the tree walked without recursion's depth: a long chain of faces is as deep as it is long)
  const stack = [partition(pieces)];
  while (stack.length) {
    const node = stack.pop();
    if (Array.isArray(node)) { order.push(...node); continue; }
    if (node.leaf) { order.push(...node.leaf.map(piece => [piece, depthOf(piece)]).sort((p, q) => q[1] - p[1]).map(([piece]) => piece)); continue; }
    const facing = dot(node.normal, view.eye) > 0;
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

// A cone's outline on the picture: its base's ellipse and its tip.
function coneOutline(piece, view) {
  const u = unit(sub(piece.b, piece.a));
  return hull([...ring(piece.a, piece.radius, across(u), Math.max(12, round(piece.radius * view.scale))), piece.b].map(view.at));
}

// Colours.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hexOf = c => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const toward = (hex, to, t) => hexOf(rgb(hex).map((v, i) => v + (to[i] - v) * t));
const lighter = (hex, t) => toward(hex, [255, 255, 255], t), darker = (hex, t) => toward(hex, [0, 0, 0], t);
const fixed = n => String(Number(n.toFixed(2))).replace(/^(-?)0\./, '$1.');  // (two places, no zero before the point: .5)
const escaped = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LIGHT = [-0.6, -0.8];  // where the light comes from, on the picture (the upper left)

// The SVG. width, height: px; view: orthographic()'s; pieces: the scene's, as prepared() takes them:
//   { kind: 'ball', centre, radius | matrix (rows; the unit ball's image), colour, opacity }
//   { kind: 'rod', a, b, radius, colour, opacity }           a cylinder
//   { kind: 'cone', a (its base's middle), b (its tip), radius, colour, opacity }
//   { kind: 'face', points, colour, opacity }                a flat polygon
//   { kind: 'line', a, b, colour, width (px), opacity, dash: [on, off] (px) }
// texts: [{ x, y, text, size, colour, italic, bold, anchor, halo }], over everything; background: a colour or none.
export function vectorImage({ width, height, view, pieces, texts = [], background = null, title = '', limit }) {
  const flat = pieces.filter(piece => piece.flat);  // (lines given on the picture itself, px: over everything)
  const { order, cuts } = ordered(prepared(pieces.filter(piece => !piece.flat)), view, { limit });
  const defs = [], body = [];
  let serial = 0;
  // (an outline: its first point, then each from the one before it, as SVG lets a path be written; the points
  // themselves rounded first, so that nothing drifts)
  const path = outline => {
    const points = outline.map(p => [Number(p[0].toFixed(2)), Number(p[1].toFixed(2))]);
    const step = (x, first) => { const text = fixed(x); return first || text.startsWith('-') ? text : ` ${text}`; };
    return `M${fixed(points[0][0])} ${fixed(points[0][1])}l${points.slice(1).map((p, n) => `${step(p[0] - points[n][0], n === 0)}${step(p[1] - points[n][1], false)}`).join('')}z`;
  };
  const seen = attributes => (attributes.opacity !== undefined && attributes.opacity < 0.999 ? ` opacity="${fixed(attributes.opacity)}"` : '');
  // (an atom's shading: one gradient a colour, in the shape's own box)
  const shades = new Map();
  const shadeOf = colour => {
    if (!shades.has(colour)) {
      shades.set(colour, `b${shades.size + 1}`);
      defs.push(`<radialGradient id="${shades.get(colour)}" cx="0.36" cy="0.32" r="0.7"><stop offset="0" stop-color="${lighter(colour, 0.6)}"/><stop offset="0.45" stop-color="${colour}"/><stop offset="1" stop-color="${darker(colour, 0.33)}"/></radialGradient>`);
    }
    return shades.get(colour);
  };
  // (a stick's: across it, the light's side brighter; one gradient a stick, shared by its pieces)
  const bands = new Map();
  const bandOf = (piece, [x1, y1], [x2, y2], w) => {
    const key = piece.group ?? piece.id;
    if (!bands.has(key)) {
      let n = unit([y2 - y1, x1 - x2, 0]);
      if (n[0] * LIGHT[0] + n[1] * LIGHT[1] < 0) n = n.map(x => -x);  // (towards the light)
      const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2], c = piece.colour;
      bands.set(key, `s${bands.size + 1}`);
      defs.push(`<linearGradient id="${bands.get(key)}" gradientUnits="userSpaceOnUse" x1="${fixed(mx + n[0] * w / 2)}" y1="${fixed(my + n[1] * w / 2)}" x2="${fixed(mx - n[0] * w / 2)}" y2="${fixed(my - n[1] * w / 2)}">`
        + `<stop offset="0" stop-color="${lighter(c, 0.12)}"/><stop offset="0.3" stop-color="${lighter(c, 0.55)}"/><stop offset="0.62" stop-color="${c}"/><stop offset="1" stop-color="${darker(c, 0.38)}"/></linearGradient>`);
    }
    return bands.get(key);
  };
  for (const piece of order) {
    if (piece.kind === 'ball') {
      // (its picture: an ellipse, the unit ball's image; a sphere's a circle)
      const columns = transposed(piece.matrix), B = [columns.map(c => view.scale * dot(c, view.right)), columns.map(c => -view.scale * dot(c, view.up))];
      const [p, q, r] = [dot(B[0], B[0]), dot(B[0], B[1]), dot(B[1], B[1])], mean = (p + r) / 2, spread = Math.hypot((p - r) / 2, q);
      const [rx, ry] = [Math.sqrt(mean + spread), Math.sqrt(Math.max(0, mean - spread))];
      const angle = Math.abs(q) < 1e-9 ? (p >= r ? 0 : 90) : Math.atan2(mean + spread - p, q) * 180 / Math.PI;  // (its long axis, from the picture's x)
      const [x, y] = view.at(piece.centre);
      const shape = rx - ry < 0.01 ? `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(rx)}"` : `<ellipse cx="${fixed(x)}" cy="${fixed(y)}" rx="${fixed(rx)}" ry="${fixed(ry)}" transform="rotate(${fixed(angle)} ${fixed(x)} ${fixed(y)})"`;
      const fill = ` fill="url(#${shadeOf(piece.colour)})"${seen(piece)}`;
      if (!piece.planes.length) { body.push(`${shape}${fill}/>`); continue; }
      const cut = pictured(piece, view);
      if (!cut) continue;
      defs.push(`<clipPath id="c${++serial}"><path d="${path(cut.outline)}"/></clipPath>`);
      body.push(`${shape}${fill} clip-path="url(#c${serial})"/>`);
    } else if (piece.kind === 'rod') {
      const cut = pictured(piece, view);
      if (!cut) continue;
      const [from, to] = [view.at(piece.a), view.at(piece.b)], w = 2 * piece.radius * view.scale;
      const flat = Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.3;  // (seen end on: a disc)
      body.push(`<path d="${path(cut.outline)}" fill="${flat ? piece.colour : `url(#${bandOf(piece, from, to, w)})`}"${seen(piece)}/>`);
    } else if (piece.kind === 'cone') {
      const outline = coneOutline(piece, view);
      if (outline.length < 3) continue;
      const [base, tip] = [view.at(piece.a), view.at(piece.b)], w = piece.radius * view.scale, c = piece.colour;
      const long = Math.hypot(tip[0] - base[0], tip[1] - base[1]);
      if (long < 0.3) { body.push(`<path d="${path(outline)}" fill="${c}"${seen(piece)}/>`); continue; }
      // (shaded as a cone is: in wedges from its tip, the light's side brighter, each to the base and past it; the outline cuts them)
      let n = unit([tip[1] - base[1], base[0] - tip[0], 0]);
      if (n[0] * LIGHT[0] + n[1] * LIGHT[1] < 0) n = n.map(x => -x);
      const back = [base[0] - (tip[0] - base[0]) * 0.5, base[1] - (tip[1] - base[1]) * 0.5];  // (past the base: its ellipse's far side)
      const wedge = (s1, s2, tone) => `<path d="M${fixed(tip[0])} ${fixed(tip[1])}L${fixed(back[0] + n[0] * w * s1 * 1.6)} ${fixed(back[1] + n[1] * w * s1 * 1.6)}L${fixed(back[0] + n[0] * w * s2 * 1.6)} ${fixed(back[1] + n[1] * w * s2 * 1.6)}Z" fill="${tone}"/>`;
      defs.push(`<clipPath id="c${++serial}"><path d="${path(outline)}"/></clipPath>`);
      const away = dot(sub(piece.b, piece.a), view.eye) < -0.05 * len(sub(piece.b, piece.a));  // (its base towards the eye)
      const disc = away ? `<path d="${path(hull(ring(piece.a, piece.radius, across(unit(sub(piece.b, piece.a))), Math.max(12, round(w))).map(view.at)))}" fill="${darker(c, 0.3)}"/>` : '';
      body.push(`<g clip-path="url(#c${serial})"${seen(piece)}><path d="${path(outline)}" fill="${c}"/>${wedge(1.2, 0.5, lighter(c, 0.14))}${wedge(0.5, 0.12, lighter(c, 0.5))}${wedge(-0.45, -1.2, darker(c, 0.36))}${disc}</g>`);
    } else if (piece.kind === 'face') {
      const opacity = piece.opacity ?? 1;
      body.push(`<path d="${path(piece.points.map(view.at))}" fill="${piece.colour}"${opacity < 0.999 ? ` fill-opacity="${fixed(opacity)}"` : ''}/>`);
    } else if (piece.kind === 'line') {
      const [from, to] = [view.at(piece.a), view.at(piece.b)];
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.05) continue;
      body.push(`<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(to[0])} ${fixed(to[1])}" stroke="${piece.colour}"${(piece.width ?? 1) === 1 ? '' : ` stroke-width="${fixed(piece.width)}"`}${piece.dash ? ` stroke-dasharray="${piece.dash.map(fixed).join(' ')}"` : ''}${seen(piece)}/>`);
    }
  }
  const words = texts.map(({ x, y, text, size = 16, colour = '#111111', italic = false, bold = false, anchor = 'middle', halo = false }) =>
    `<text x="${fixed(x)}" y="${fixed(y)}" font-size="${fixed(size)}" fill="${colour}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}`
    + `${halo ? ' stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : ''}>${escaped(text)}</text>`);
  const over = flat.map(({ flat: [from, to], colour, width: wide = 1 }) => `<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(to[0])} ${fixed(to[1])}" stroke="${colour}"${wide === 1 ? '' : ` stroke-width="${fixed(wide)}"`}/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fixed(width)} ${fixed(height)}" width="${fixed(width)}" height="${fixed(height)}" font-family="'STIX Two Text', 'Times New Roman', serif">
${title ? `<title>${escaped(title)}</title>\n` : ''}<defs>${defs.join('')}</defs>
${background ? `<rect width="100%" height="100%" fill="${background}"/>\n` : ''}<g id="structure">
${body.join('\n')}
</g>
${over.length || words.length ? `<g id="text">\n${[...over, ...words].join('\n')}\n</g>\n` : ''}</svg>
`;
  return { svg, cuts, shapes: body.length };
}
