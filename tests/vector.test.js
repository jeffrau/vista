// The vector image's geometry (src/viewer/vector.js): a cut ball's picture, the order pieces are painted in, sticks
// trimmed to their atoms, outlines as arcs, lines parted among the atoms and sticks, and the SVG.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { wordWidth } from '../src/viewer/pdf.js';
import { apart, area, ordered, orthographic, perspective, pictured, prepared, traced, vectorImage, wordPlaces } from '../src/viewer/vector.js';

// Looking down −z, x to the right, y up, 10 px to the Å, the origin at (100, 100).
const view = orthographic({ centre: [0, 0, 0], origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], scale: 10 });
const near = (x, y, tolerance) => Math.abs(x - y) < tolerance;
const ball = (centre, radius, more = {}) => ({ kind: 'ball', centre, radius, colour: '#9c7ac7', ...more });
const face = (points, more = {}) => ({ kind: 'face', points, colour: '#9c7ac7', opacity: 0.3, ...more });

test('a ball\'s picture: a disc; cut through its middle by a tilted plane, a half-disc and half the cut\'s ellipse', () => {
  const [whole] = prepared([ball([0, 0, 0], 2)]);
  assert.ok(near(area(pictured(whole, view).outline), Math.PI * 20 * 20, 5));  // (a polygon of many sides, just inside the circle)
  for (const tilt of [20, 45, 70]) {
    const t = tilt * Math.PI / 180, normal = [Math.sin(t), 0, Math.cos(t)];  // (the plane's normal, `tilt` from the eye)
    const halves = [1, -1].map(sign => pictured({ ...whole, planes: [{ normal, offset: 0, sign }] }, view));
    const expected = Math.PI * 400 / 2 + Math.PI * 400 * Math.cos(t) / 2;
    for (const half of halves) assert.ok(near(area(half.outline), expected, 5), `${tilt}°: ${area(half.outline)} against ${expected}`);
    assert.ok(halves[0].depth < halves[1].depth, 'the half on the eye\'s side is the nearer');
  }
  // (a cap wholly beyond the plane: nothing; a plane that misses the ball: all of it)
  assert.equal(pictured({ ...whole, planes: [{ normal: [0, 0, 1], offset: 3, sign: 1 }] }, view), null);
  assert.ok(near(area(pictured({ ...whole, planes: [{ normal: [0, 0, 1], offset: 3, sign: -1 }] }, view).outline), Math.PI * 400, 5));
});

test('an ellipsoid\'s picture: the ellipse its matrix gives', () => {
  const [made] = prepared([{ kind: 'ball', centre: [0, 0, 0], matrix: [[3, 0, 0], [0, 1, 0], [0, 0, 2]], colour: '#9c7ac7' }]);
  assert.ok(near(area(pictured(made, view).outline), Math.PI * 30 * 10, 2));
  const { svg } = vectorImage({ width: 200, height: 200, view, pieces: [made] });
  assert.match(svg, /<ellipse cx="100" cy="100" rx="30" ry="10" transform="rotate\(0 100 100\)"/);
});

test('painted back to front: a face between two atoms, and an atom a face passes through in two caps', () => {
  const sheet = face([[-3, -3, 0], [3, -3, 0], [0, 3, 0]]);
  const { order } = ordered(prepared([ball([0, 0, 2], 1, { colour: '#111111' }), sheet, ball([0, 0, -2], 1, { colour: '#222222' })]), view);
  assert.deepEqual(order.map(piece => piece.colour ?? piece.kind), ['#222222', '#9c7ac7', '#111111']);
  // (the same from the other side)
  const behind = orthographic({ ...view, eye: [0, 0, -1], right: [-1, 0, 0] });
  assert.deepEqual(ordered(prepared([ball([0, 0, 2], 1, { colour: '#111111' }), sheet, ball([0, 0, -2], 1, { colour: '#222222' })]), behind).order.map(piece => piece.colour), ['#111111', '#9c7ac7', '#222222']);
  // An atom at the face's corner, the face tilted: its far cap, the face, its near cap.
  const tilted = face([[0, 0, 0], [4, 0, 2], [0, 4, 2]]);
  const cut = ordered(prepared([ball([0, 0, 0], 1), tilted]), view);
  assert.deepEqual(cut.order.map(piece => piece.kind), ['ball', 'face', 'ball']);
  assert.equal(cut.cuts, 1);
  assert.deepEqual(cut.order.filter(piece => piece.kind === 'ball').map(piece => piece.planes.length), [1, 1]);
  // An atom the face's plane crosses, but well away from the face on the picture: one piece again.
  const far = ordered(prepared([ball([-8, -8, -3], 1), tilted]), view);
  assert.deepEqual(far.order.map(piece => [piece.kind, piece.planes?.length ?? 0]).sort(), [['ball', 0], ['face', 0]]);  // (in either order: neither is over the other)
});

test('a stick: from the circle where it leaves each atom; cut where a face crosses it; parted round an atom it runs through', () => {
  const pieces = prepared([ball([0, 0, 0], 1), ball([4, 0, 0], 0.5), { kind: 'rod', a: [0, 0, 0], b: [4, 0, 0], radius: 0.1, colour: '#c4c4c9' }]);
  const rod = pieces.find(piece => piece.kind === 'rod');
  assert.ok(near(rod.a[0], Math.sqrt(1 - 0.01), 1e-9) && near(rod.b[0], 4 - Math.sqrt(0.25 - 0.01), 1e-9));
  // (seen from the side: a rectangle, its ends on edge)
  assert.ok(near(area(pictured(rod, view).outline), 10 * (rod.b[0] - rod.a[0]) * 2, 0.5));
  // An arrow's shaft through an atom: two sticks, one each side.
  const through = prepared([ball([0, 0, 0], 1), { kind: 'rod', a: [0, -3, 0], b: [0, 3, 0], radius: 0.1, colour: '#4a4650' }]).filter(piece => piece.kind === 'rod');
  assert.equal(through.length, 2);
  assert.ok(near(through[0].b[1], -Math.sqrt(0.99), 1e-9) && near(through[1].a[1], Math.sqrt(0.99), 1e-9));
  assert.equal(through[0].group, through[1].group);
  // A stick through a face: two lengths, the face between them.
  const crossed = ordered(prepared([{ kind: 'rod', a: [0, 0, -2], b: [1, 0, 2], radius: 0.1, colour: '#c4c4c9' }, face([[-3, -3, 0], [3, -3, 0], [0, 3, 0]])]), view);
  assert.deepEqual(crossed.order.map(piece => piece.kind), ['rod', 'face', 'rod']);
});

// Outlines as arcs (the user's: "I need to know if the arcs will change anything visually. If they won't, please do
// it"): a curved piece's outline is the ellipses its edges are, not points along them.
test('an outline as arcs: a cut atom\'s rim and its cut; a stick\'s ends and its two sides; a cone\'s base and its two lines; a thin ellipse left as points', () => {
  // (a point on an ellipse about `c`, half-widths rx, ry, its long one `angle` from the picture's x: how far off, as a fraction)
  const off = ([x, y], c, { rx, ry, angle }) => {
    const t = angle * Math.PI / 180, [u, v] = [(x - c[0]) * Math.cos(t) + (y - c[1]) * Math.sin(t), -(x - c[0]) * Math.sin(t) + (y - c[1]) * Math.cos(t)];
    return Math.abs(Math.hypot(u / rx, v / ry) - 1);
  };
  const outlineOf = piece => { const made = pictured(piece, view); return traced(made.outline, made.curves); };
  // Half an atom, cut through its middle by a plane 45° from the eye: half its rim, a circle of 20 px, and half the
  // cut's ellipse, 20 by 20 cos 45°; nothing straight; each arc a third of a turn at most, its ends on its ellipse.
  const [whole] = prepared([ball([0, 0, 0], 2)]), tilt = Math.PI / 4;
  const half = outlineOf({ ...whole, planes: [{ normal: [Math.sin(tilt), 0, Math.cos(tilt)], offset: 0, sign: 1 }] });
  assert.deepEqual(half.steps.map(step => step.arcs?.length ?? 0), [2, 2]);
  const [first, second] = half.steps.map(step => step.arcs[0]).sort((p, q) => q.ry - p.ry);
  assert.ok(near(first.rx, 20, 1e-6) && near(first.ry, 20, 1e-6) && near(second.rx, 20, 1e-6) && near(second.ry, 20 * Math.cos(tilt), 1e-6));
  for (const step of half.steps) for (const arc of step.arcs) assert.ok(off(arc.to, [100, 100], arc) < 1e-9);
  // (the two corners, where the cut meets the rim: on the picture's y axis through the middle, exactly)
  assert.deepEqual(half.steps.map(step => step.to.map(x => Number(x.toFixed(6)))).sort((p, q) => p[1] - q[1]), [[100, 80], [100, 120]]);
  // A stick leaning 30° towards the eye: its two ends half-ellipses (2 px by 2 sin 30°) from the exact points where
  // its sides leave them, two straight sides, square to the ends' long half-widths.
  const lean = Math.PI / 6, stick = prepared([{ kind: 'rod', a: [0, 0, 0], b: [3 * Math.cos(lean), 0, 3 * Math.sin(lean)], radius: 0.2, colour: '#c4c4c9' }])[0];
  const sides = outlineOf(stick);
  assert.deepEqual(sides.steps.map(step => step.arcs?.length ?? 0).sort(), [0, 0, 2, 2]);
  for (const step of sides.steps.filter(step => step.arcs)) assert.ok(near(step.arcs[0].rx, 2, 1e-6) && near(step.arcs[0].ry, 1, 1e-6) && near(Math.abs(step.arcs[0].angle), 90, 1e-6));
  const ends = [sides.from, ...sides.steps.map(step => step.to)].map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);
  assert.deepEqual([...new Set(ends.map(([, y]) => y))].sort((p, q) => p - q), [98, 102]);  // (the sides: y = ±2 px exactly)
  // Seen end on: one ellipse, a circle, in three arcs. Seen from the side: its ends on edge, too thin for arcs.
  const round = outlineOf(prepared([{ kind: 'rod', a: [0, 0, -1], b: [0, 0, 1], radius: 0.2, colour: '#c4c4c9' }])[0]);
  assert.deepEqual(round.steps.map(step => step.arcs?.length), [3]);
  const edgeOn = outlineOf(prepared([{ kind: 'rod', a: [0, 0, 0], b: [3, 0, 0], radius: 0.2, colour: '#c4c4c9' }])[0]);
  assert.ok(edgeOn.steps.every(step => !step.arcs));
  // In the SVG: each half of the atom a path, two arcs of r 20 and two of 20 by 14.14; a cone its base's arcs and its tip.
  const { svg } = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 2), face([[-3, -3, 3], [3, -3, -3], [3, 3, -3], [-3, 3, 3]]),
    { kind: 'cone', a: [5, 0, 0], b: [5, 2, 1], radius: 0.5, colour: '#4a4650' }] });
  const atoms = [...svg.matchAll(/<path d="([^"]*)" fill="url\(#g1\)"\/>/g)].map(found => found[1]);
  assert.equal(atoms.length, 2);
  for (const d of atoms) assert.ok((d.match(/a20 20 0 0/g) ?? []).length === 2 && (d.match(/a20 14\.14 /g) ?? []).length === 2 && !d.includes('l'), d);
  const clips = [...svg.matchAll(/<clipPath id="c\d+"><path d="([^"]*)"/g)].map(found => found[1]);
  assert.equal(clips.length, 1);  // (the cone's alone: an atom's piece is its own shape, not the atom's circle clipped)
  // (from where its side leaves its base, 5 by 5/√5 px, to its tip at (150, 80) and back down, then round the base's near half)
  assert.ok(/^M145\.03 99\.75l4\.97-19\.75 4\.97 19\.75(a5 2\.24 0 0 1 [-\d. ]+){3}z$/.test(clips[0]), clips[0]);
});

// An atom in pieces (the user's: "build it. If it doesn't change the output, then keep it, but make sure to test it"):
// each piece a path of its own, filled from the atom's shading set down where the atom is. The whole atom's is in its
// shape's own box (cx .36, cy .32, r 0.7 of it, for the light SUN); the piece's is that, in the picture's own measure.
test('an atom in pieces: each a path filled from the atom\'s own gradient, placed as the whole atom\'s is; an ellipsoid\'s by a transform', () => {
  const sheet = face([[-3, -3, 3], [3, -3, -3], [3, 3, -3], [-3, 3, 3]]);
  // A sphere of 20 px at (100, 100), cut in two: one gradient for the atom, its colours its colour's (by reference),
  // its middle 0.6 r towards the light's place on the picture (SUN's: 0.27 r left of the atom's and 0.36 r above), its
  // reach 1.4 r; both halves filled from it; no circle.
  const { svg } = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 2), sheet] });
  assert.match(svg, /<radialGradient id="b1" cx="\.36" cy="\.32" r="0\.7"><stop /);
  assert.match(svg, /<radialGradient id="g1" xlink:href="#b1" gradientUnits="userSpaceOnUse" cx="94\.59" cy="92\.79" r="28"\/>/);
  assert.equal((svg.match(/fill="url\(#g1\)"/g) ?? []).length, 2);
  assert.equal((svg.match(/<radialGradient /g) ?? []).length, 2);
  assert.ok(!svg.includes('<circle') && !svg.includes('clip-path') && svg.includes('xmlns:xlink='));
  // Seen through: each piece as faded as the atom.
  assert.equal((vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 2, { opacity: 0.4 }), sheet] }).svg.match(/fill="url\(#g1\)" opacity="\.4"\/>/g) ?? []).length, 2);
  // Whole, the atom is its circle still, shaded in its own box: nothing placed, nothing referred to.
  const whole = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 2)] }).svg;
  assert.match(whole, /<circle cx="100" cy="100" r="20" fill="url\(#b1\)"\/>/);
  assert.ok(!whole.includes('xlink'));
  // An ellipsoid, 30 px by 10 on the picture and turned 30° on it, cut in two: its box's shading carried to where it is
  // (the box, 60 by 20 from its corner, then the turn about its middle, the same turn the whole ellipse is written
  // with: its long axis's, 150° here), and its halves paths, not its ellipse clipped (a clip is taken in the clipped
  // shape's own turned space: the halves had been cut askew).
  const turn = Math.PI / 6, [c, w] = [Math.cos(turn), Math.sin(turn)];
  const turned = vectorImage({ width: 200, height: 200, view, pieces: [{ kind: 'ball', centre: [0, 0, 0], matrix: [[3 * c, -w, 0], [3 * w, c, 0], [0, 0, 2]], colour: '#9c7ac7' }, sheet] }).svg;
  assert.match(turned, /<radialGradient id="g1" xlink:href="#b1" gradientUnits="userSpaceOnUse" gradientTransform="rotate\(150 100 100\) translate\(70 90\) scale\(60 20\)"\/>/);
  // (whole, the same ellipsoid: its ellipse with that turn, shaded in its own box)
  assert.match(vectorImage({ width: 200, height: 200, view, pieces: [{ kind: 'ball', centre: [0, 0, 0], matrix: [[3 * c, -w, 0], [3 * w, c, 0], [0, 0, 2]], colour: '#9c7ac7' }] }).svg,
    /<ellipse cx="100" cy="100" rx="30" ry="10" transform="rotate\(150 100 100\)" fill="url\(#b1\)"\/>/);
  assert.equal((turned.match(/<path d="[^"]*" fill="url\(#g1\)"\/>/g) ?? []).length, 2);
  assert.ok(!turned.includes('<ellipse') && !turned.includes('clip-path'));
});

// A stick's open end (the user's: "the ends of the arrows are not drawn as little discs"): the flat disc it is, where
// it faces the eye; not where the stick leaves an atom, nor under an arrow's head, nor facing away.
test('a stick\'s open end: a flat disc where it faces the eye, in one tone; none in an atom, under a head or facing away', () => {
  const stick = (a, b, more = {}) => ({ kind: 'rod', a, b, radius: 0.2, colour: '#808080', ...more });
  const discs = pieces => [...vectorImage({ width: 200, height: 200, view, pieces }).svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)"[^>]*fill="(#[0-9a-f]{6})"\/>/g)].map(found => found.slice(1));
  // Leaning 30° towards the eye from the origin, to the right: its far end faces away, its near one is a disc: at its
  // end's place, 2 px by 2 sin 30°; turned from the light (the upper left), so darker than the stick, by 0.3. One
  // that leans to the upper left faces the light: lighter.
  const lean = Math.PI / 6, end = [3 * Math.cos(lean), 0, 3 * Math.sin(lean)];
  const [[x, y, rx, ry, tone], ...more] = discs([stick([0, 0, 0], end)]);
  assert.equal(more.length, 0);
  assert.deepEqual([x, y, rx, ry].map(Number), [Number((100 + 10 * end[0]).toFixed(2)), 100, 2, 1]);
  assert.equal(tone, '#5a5a5a');
  assert.ok(parseInt(discs([stick([0, 0, 0], [-2, 2, 1.5])])[0][4].slice(1, 3), 16) > 0xa0);
  assert.equal(prepared([stick([0, 0, 0], end)])[0].free.join(), 'true,true');
  // Seen through: the stick and its disc faded as one.
  assert.match(vectorImage({ width: 200, height: 200, view, pieces: [stick([0, 0, 0], end, { opacity: 0.4 })] }).svg, /<g opacity="\.4"><path d="[^"]*" fill="url\(#s1\)"\/><ellipse [^>]*\/><\/g>/);
  // From an atom to an atom: neither end open. An arrow towards the eye: its head on the near end, its tail away.
  assert.equal(discs([ball([0, 0, 0], 0.5), ball(end, 0.5), stick([0, 0, 0], end)]).length, 0);
  assert.equal(prepared([ball([0, 0, 0], 0.5), ball(end, 0.5), stick([0, 0, 0], end)]).find(piece => piece.kind === 'rod').free.join(), 'false,false');
  const head = { kind: 'cone', a: end, b: [4 * Math.cos(lean), 0, 4 * Math.sin(lean)], radius: 0.5, colour: '#808080' };
  assert.equal(discs([stick([0, 0, 0], end), head]).length, 0);
  // The arrow turned away: its tail's disc, and its head's base as an ellipse too, 5 px by 5 sin 30°.
  const away = discs([stick(end, [0, 0, 0]), { ...head, a: [0, 0, 0], b: [-Math.cos(lean), 0, -Math.sin(lean)] }]).map(found => found.slice(2, 4).map(Number));
  assert.deepEqual(away.sort((p, q) => p[0] - q[0]), [[2, 1], [5, 2.5]]);
  // A face through the stick: the near half keeps the disc (what is left of the end, by its own points).
  const halves = vectorImage({ width: 200, height: 200, view, pieces: [stick([0, 0, 0], end), face([[1.5, -3, -3], [1.5, 3, -3], [1.5, 3, 3], [1.5, -3, 3]])] }).svg;
  assert.equal((halves.match(/fill="url\(#s1\)"/g) ?? []).length, 2);
  assert.equal((halves.match(new RegExp(`<(ellipse|path) [^>]*fill="${tone}"/>`, 'g')) ?? []).length, 1);
});

// A line among the atoms and sticks (the user's, La2CuO4: "is this line supposed to be crossing the atom?": a cell's
// edge was painted whole, over the atom at its corner and over those on it, wherever its own middle was the nearer).
test('a polyhedron\'s face: lit, one tone by how far it faces the light at the upper left, as a flat end is; its side towards the eye; a plane\'s, its colour', () => {
  // (the user's, 5 December: "the polyhedra look a little empty… flat shading mostly, based on a light source"). The
  // light towards (−0.45, 0.6, 0.66) (right, up, towards the eye), the highlights' way: square to it, lighter by
  // 0.35; facing the eye, by 0.65 × 0.66 − 0.3 = 0.129; turned from it, darker by 0.3.
  const tone = (normal, more = {}) => {
    const [u, v] = Math.abs(normal[2]) < 0.9 ? [[normal[1], -normal[0], 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]];
    const w = [normal[1] * u[2] - normal[2] * u[1], normal[2] * u[0] - normal[0] * u[2], normal[0] * u[1] - normal[1] * u[0]];
    const corners = [[0, 0], [1, 0], [0, 1]].map(([s, t]) => [0, 1, 2].map(i => s * u[i] + t * w[i]));
    const { svg } = vectorImage({ width: 200, height: 200, view, pieces: [face(corners, { opacity: 1, colour: '#808080', lit: true, ...more })] });
    return /<path d="[^"]*" fill="(#[0-9a-f]{6})"\/>/.exec(svg)?.[1];
  };
  const grey = t => `#${Math.round(128 + (t >= 0 ? (255 - 128) * t : 128 * t)).toString(16).padStart(2, '0').repeat(3)}`;
  assert.equal(tone([-0.45, 0.6, 0.66]), grey(0.35));
  assert.equal(tone([0, 0, 1]), grey(0.65 * 0.66 - 0.3));
  assert.equal(tone([0, 0, -1]), grey(0.65 * 0.66 - 0.3));  // (its corners the other way round: the same face)
  assert.equal(tone([0.6, -0.48, 0.64]), grey(-0.3));  // (towards the eye, and the lower right)
  assert.notEqual(grey(0.35), grey(-0.3));
  assert.equal(tone([-0.45, 0.6, 0.66], { lit: false }), '#808080');
});

test('a line among atoms and sticks: it stops where it enters one; before one, painted after it, and behind one, first, wherever its own middle is', () => {
  const line = (a, b, more = {}) => ({ kind: 'line', a, b, colour: '#5a5a5a', ...more });
  const kinds = made => made.order.map(piece => piece.kind);
  const same = (p, q) => p.every((x, n) => near(x, q[n], 1e-6));
  const h = Math.SQRT1_2;
  // An edge from an atom's centre, towards the eye and away from it: from the atom's surface, after the atom and before it.
  const towards = ordered(prepared([ball([0, 0, 0], 1), line([0, 0, 0], [3, 0, 3])]), view);
  assert.deepEqual(kinds(towards), ['ball', 'line']);
  assert.ok(same(towards.order[1].a, [h, 0, h]) && same(towards.order[1].b, [3, 0, 3]), JSON.stringify(towards.order[1].a));
  const away = ordered(prepared([ball([0, 0, 0], 1), line([0, 0, 0], [3, 0, -3])]), view);
  assert.deepEqual(kinds(away), ['line', 'ball']);
  assert.ok(same(away.order[0].a, [h, 0, -h]) && same(away.order[0].b, [3, 0, -3]));
  // A line through an atom: to where it goes in, the atom, on from where it comes out. Through one that is seen
  // through: what is within it kept, and painted before it.
  const through = ordered(prepared([ball([0, 0, 0], 1), line([-3, 0, -3], [3, 0, 3])]), view);
  assert.deepEqual(kinds(through), ['line', 'ball', 'line']);
  assert.ok(same(through.order[0].b, [-h, 0, -h]) && same(through.order[2].a, [h, 0, h]));
  assert.ok(near(through.order[2].start, 3 / h + 1, 1e-6));  // (how far along the whole line it starts, Å)
  const faded = ordered(prepared([ball([0, 0, 0], 1, { opacity: 0.4 }), line([-3, 0, -3], [3, 0, 3])]), view);
  assert.deepEqual(kinds(faded), ['line', 'ball', 'line']);
  assert.ok(same(faded.order[0].b, [h, 0, h]) && same(faded.order[2].a, [h, 0, h]));
  // A long line before an atom, its own middle far behind it: the length across the atom's picture after the atom.
  const long = ordered(prepared([ball([0, 0, 0], 1), line([-0.5, 0.2, 2.5], [20, 0.2, -18])]), view);
  assert.deepEqual(kinds(long), ['line', 'ball', 'line']);
  assert.ok(same(long.order[2].a, [-0.5, 0.2, 2.5]) && near(long.order[2].b[0], Math.sqrt(1 - 0.04), 1e-6), JSON.stringify(long.order[2]));
  // Along a stick's axis: nothing of it within the stick.
  const rod = { kind: 'rod', a: [0, 0, 0], b: [0, 3, 0], radius: 0.2, colour: '#c4c4c9' };
  const inside = ordered(prepared([rod, line([0, -1, 0], [0, 4, 0])]), view).order.filter(piece => piece.kind === 'line');
  assert.deepEqual(inside.map(piece => [piece.a[1], piece.b[1]].map(y => Number(y.toFixed(6)))).sort((p, q) => p[0] - q[0]), [[-1, 0], [3, 4]]);
  // Across a stick that leans away: before its far end though further than its middle, painted after it; behind its
  // near end though nearer than its middle, before it.
  const leaning = { kind: 'rod', a: [0, 0, 0], b: [4, 0, -4], radius: 0.1, colour: '#c4c4c9' };
  const before = ordered(prepared([leaning, line([3.5, -2, -3], [3.5, 2, -3])]), view).order;
  assert.deepEqual(before.map(piece => piece.kind), ['line', 'line', 'rod', 'line']);
  assert.ok(Math.abs(before[3].a[1]) < 0.11 && Math.abs(before[3].b[1]) < 0.11, 'the length across the stick, alone, over it');
  const behind = ordered(prepared([leaning, line([0.5, -2, -1], [0.5, 2, -1])]), view).order;
  assert.deepEqual(behind.map(piece => piece.kind), ['line', 'rod', 'line', 'line']);
  assert.ok(Math.abs(behind[0].a[1]) < 0.11 && Math.abs(behind[0].b[1]) < 0.11);
  // A dashed line parted: its second length's dashes carried on from the whole line's (40 px along, of dashes 4 + 2).
  const { svg } = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1), line([-3, 0, 0], [3, 0, 0], { dash: [4, 2] })] });
  const dashed = [...svg.matchAll(/<path d="M([\d.]+) 100L([\d.]+) 100"[^>]*stroke-dasharray="4 2"( stroke-dashoffset="([\d.]+)")?/g)].map(found => [Number(found[1]), Number(found[2]), found[4] ?? null]);
  assert.deepEqual(dashed.sort((p, q) => p[0] - q[0]), [[70, 90, null], [110, 130, '4']]);
});

test('the SVG: a circle an atom, shaded; a cone shaded by the one fan; text; nothing cut where nothing crosses', () => {
  const { svg, cuts, shapes } = vectorImage({ width: 200, height: 200, view, background: '#ffffff', title: 'A test',
    pieces: [ball([0, 0, 0], 1), ball([3, 0, 0], 1, { colour: '#7cd63c', opacity: 0.5 }), { kind: 'rod', a: [0, 0, 0], b: [3, 0, 0], radius: 0.1, colour: '#c4c4c9' },
      { kind: 'cone', a: [0, 2, 0], b: [0, 3, 0], radius: 0.3, colour: '#4a4650' }, { kind: 'line', a: [-5, -5, 0], b: [5, -5, 0], colour: '#5a5a5a', width: 1, dash: [4, 3] }],
    texts: [{ x: 20, y: 20, text: 'Mn & F', size: 14, italic: true }] });
  assert.equal(cuts, 0);
  assert.equal(shapes, 5);
  assert.equal((svg.match(/<circle /g) ?? []).length, 2);
  assert.equal((svg.match(/<radialGradient /g) ?? []).length, 2);  // (one a colour)
  assert.equal((svg.match(/<linearGradient /g) ?? []).length, 1);  // (the stick's)
  assert.match(svg, /<circle cx="130" cy="100" r="10" fill="url\(#b\d\)" opacity="\.5"\/>/);  // (numbers without a zero before the point)
  assert.match(svg, /<path d="M50 150L150 150" stroke="#5a5a5a" stroke-dasharray="4 3"\/>/);  // (a line: a short path; its width left out where it is 1)
  assert.match(svg, /<path d="M[\d.]+ [\d.]+l[-\d. ]+z" fill="url\(#s1\)"\/>/);  // (an outline: each point from the one before)
  assert.match(svg, /stroke-dasharray="4 3"/);
  assert.match(svg, /<text x="20" y="20" font-size="14" fill="#111111" text-anchor="middle" font-style="italic">Mn &amp; F<\/text>/);
  assert.equal((svg.match(/<g clip-path=/g) ?? []).length, 1);  // (the cone: its colour and the fan, within its outline)
  // The fan (the user's: "Could we get a smooth gradient on the cones? I don't want you to do it manually… that'll
  // dramatically increase the size"): once in the file, 20 white wedges and 12 black from (0, 0), each faint, each on
  // the last (a wedge's far edges only ever move inwards); a head places it by a matrix: here the tip at (100, 70),
  // the cone 6 px wide and 10 long, straight up, so its light side is the left.
  const drawn = svg.match(/<g id="k"><g fill="#fff">(.*?)<\/g><g fill="#000">(.*?)<\/g><\/g>/);
  const wedges = drawn.slice(1, 3).map(part => [...part.matchAll(/<path d="M0 0L([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)Z" fill-opacity="([\d.]+)"\/>/g)].map(found => found.slice(1).map(Number)));
  assert.deepEqual(wedges.map(part => part.length), [20, 12]);
  assert.ok(wedges.flat().every(wedge => wedge[4] > 0 && wedge[4] < 0.06), 'each wedge barely there');
  for (const part of wedges) for (let n = 1; n < part.length; n++) assert.ok(part[n][1] >= part[n - 1][1] - 1e-9 && part[n][3] <= part[n - 1][3] + 1e-9, 'each within the last');
  // (together: the highlight 0.55 towards white, the dark edge 0.38 towards black, as a stick's)
  const together = part => 1 - part.reduce((left, wedge) => left * (1 - wedge[4]), 1);
  assert.ok(near(together(wedges[0]), 0.55, 2e-3) && near(together(wedges[1]), 0.38, 2e-3), `${together(wedges[0])}, ${together(wedges[1])}`);
  const placed = svg.match(/<use xlink:href="#k" transform="matrix\(([-\d. ]+)\)"\/>/)[1].split(' ').map(Number);
  assert.equal((svg.match(/<use /g) ?? []).length, 1);
  assert.deepEqual(placed.slice(4), [100, 70]);
  assert.ok(placed[0] < 0 && placed[2] > 0 && placed[1] > 0 && placed[3] > 0, `the light side to the left, both downwards from the tip: ${placed}`);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink" viewBox="0 0 200 200"/);
  // (no arrow, no fan: nothing of it in the file)
  const plain = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1)] }).svg;
  assert.ok(!plain.includes('xlink') && !plain.includes('id="k"'));
});

// The look, the Save card's (the user's, 5 December: "gradient and flat, a new row in the card. Support the outlines
// and highlight checkbox"; "Highlight the little circle maybe").
test('the look: Flat, one colour a shape; Highlight, a white dot on each atom, once on an atom in pieces; outlines outside the rim and along a stick\'s sides', () => {
  const stick = { kind: 'rod', a: [0, 0, 0], b: [3, 0, 0], radius: 0.2, colour: '#808080' };
  const head = { kind: 'cone', a: [0, 2, 0], b: [0, 3, 0], radius: 0.3, colour: '#4a4650' };
  const pieces = [ball([0, 0, 0], 1), ball([3, 0, 0], 1, { colour: '#7cd63c' }), stick, head];
  // Flat: each atom, stick and head its colour; no gradient, no fan, no clip, nothing referred to.
  const flat = vectorImage({ width: 200, height: 200, view, pieces, shading: 'flat' }).svg;
  assert.ok(!/Gradient|id="k"|clip-path|xlink/.test(flat));
  assert.match(flat, /<circle cx="100" cy="100" r="10" fill="#9c7ac7"\/>/);
  assert.match(flat, /<path d="[^"]*" fill="#808080"\/>/);
  assert.match(flat, /<path d="[^"]*" fill="#4a4650"\/>/);
  // Highlight: a white dot where the way half between the light's and the eye's meets the atom (Blinn's), for SUN 0.41
  // of the way to the rim towards the upper left ((−0.247, −0.330) of the radius), 0.16 of the radius across, over its
  // atom. With Gradient too (the user's: "the gradient shading could have the highlight box too. Why not?").
  const lit = vectorImage({ width: 200, height: 200, view, pieces, shading: 'flat', highlight: true }).svg;
  assert.match(lit, /<circle cx="100" cy="100" r="10" fill="#9c7ac7"\/><circle cx="97\.53" cy="96\.7" r="1\.6" fill="#fff"\/>/);
  assert.equal((lit.match(/<circle [^>]*fill="#fff"\/>/g) ?? []).length, 2);
  const shaded = vectorImage({ width: 200, height: 200, view, pieces, highlight: true }).svg;
  assert.match(shaded, /<circle cx="100" cy="100" r="10" fill="url\(#b1\)"\/><circle cx="97\.53" cy="96\.7" r="1\.6" fill="#fff"\/>/);
  assert.match(shaded, /<radialGradient id="b1" cx="\.36" cy="\.32" r="0\.7">/);  // (its box from −r to r: −0.27 r, −0.36 r)
  assert.equal((shaded.match(/<circle [^>]*fill="#fff"\/>/g) ?? []).length, 2);
  assert.equal((vectorImage({ width: 200, height: 200, view, pieces }).svg.match(/<circle [^>]*fill="#fff"/g) ?? []).length, 0);
  // An atom in two: the dot once, with the half whose surface it is on, whole within it. A face through it: each half
  // its share, cut by its outline, the face between them (the user's, of quartz: "The highlight is a little
  // truncated": it had been one half's share alone). Its plane through it but the face itself away from the dot:
  // the whole dot, once, uncut, with the nearer half (two shares would leave a hairline where they meet).
  const sheet = face([[-3, -3, 3], [3, -3, -3], [3, 3, -3], [-3, 3, 3]]);
  const halves = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1), sheet], shading: 'flat', highlight: true }).svg;
  assert.equal((halves.match(/fill="#fff"/g) ?? []).length, 1);
  assert.ok(!halves.includes('clip-path'));
  const n = [0.36, 0.27, 0.05], u1 = [0.27, -0.36, 0].map(x => x / 0.45), l = Math.hypot(...n), nn = n.map(x => x / l);
  const u2 = [nn[1] * u1[2] - nn[2] * u1[1], nn[2] * u1[0] - nn[0] * u1[2], nn[0] * u1[1] - nn[1] * u1[0]];
  const through = face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(i => 3 * s * u1[i] + 3 * t * u2[i])));
  const across = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1), through], shading: 'flat', highlight: true }).svg;
  assert.deepEqual([...across.matchAll(/<circle cx="97\.53" cy="96\.7" r="1\.6" fill="#fff"( clip-path="url\(#c\d\)")?\/>/g)].map(found => found[1]), [' clip-path="url(#c1)"', ' clip-path="url(#c2)"']);
  assert.equal((across.match(/fill="#fff"/g) ?? []).length, 2);
  const aside = face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(i => (3 * s + 3.5) * u1[i] + 3 * t * u2[i])));
  const apart_ = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1), aside], shading: 'flat', highlight: true }).svg;
  assert.equal((apart_.match(/<path d="[^"]*" fill="#9c7ac7"\/>/g) ?? []).length, 2);  // (cut in two still)
  assert.deepEqual(apart_.match(/<circle [^>]*fill="#fff"[^>]*>/g), ['<circle cx="97.53" cy="96.7" r="1.6" fill="#fff"/>']);
  assert.ok(apart_.indexOf('fill="#fff"') > apart_.lastIndexOf('fill="#9c7ac7"/>'), 'with the half drawn last');
  // Outlines (the view's, px; round what has them there): the style once; a whole atom's a line 1.5 px wide on the
  // circle 0.75 px further out, under it, the circle filled too (the atom's edge over ink, not over the background:
  // Firefox smooths each shape's edge alone, and two drawn edge to edge let it through, the user's "little slight
  // gaps"); a stick's along its two sides and across its ends where it meets the atoms
  // (the user's: "the places where the bonds touch the atoms, should they have lines"), a line twice as wide under
  // it; nothing round what has none.
  const outlined = pieces.map(piece => (piece.kind === 'cone' ? piece : { ...piece, outlined: true }));
  const inked = vectorImage({ width: 200, height: 200, view, pieces: outlined, outline: 1.5 }).svg;
  assert.match(inked, /<style>\.o,\.r,\.i\{fill:none;stroke:#1b1b1b;stroke-linejoin:round\}\.a\{fill:#1b1b1b;stroke:#1b1b1b\}\.o\{stroke-width:3\}\.r,\.a\{stroke-width:1\.5\}\.i\{stroke-width:2\.25\}<\/style>/);
  assert.match(inked, /<circle cx="100" cy="100" r="10\.75" class="a"\/><circle cx="100" cy="100" r="10" fill="url\(#b1\)"\/>/);
  const round = inked.match(/<path class="o" d="([^"]*)"\/><path d="([^"]*)" fill="url\(#s1\)"\/>/);
  assert.equal(round[1], round[2]);  // (all the way round: its sides, and its ends seen edge on, lines across it)
  // Cut by a face across it: each piece's line along its sides and across its end in its atom, not along the cut.
  const halved = vectorImage({ width: 200, height: 200, view, outline: 1.5,
    pieces: [...outlined, face([[1.5, -3, -3], [1.5, 3, -3], [1.5, 3, 3], [1.5, -3, 3]])] }).svg;
  const parts = [...halved.matchAll(/<path class="o" d="([^"]*)"\/>/g)].map(found => found[1]);
  assert.equal(parts.length, 2);
  for (const part of parts) assert.ok((part.match(/M/g) ?? []).length === 1 && !part.endsWith('z'), part);
  assert.equal((inked.match(/class="[aor]"/g) ?? []).length, 3);  // (the head has none)
  assert.ok(!vectorImage({ width: 200, height: 200, view, pieces, outline: 1.5 }).svg.includes('class='));
  // (an arrow's head outlined, the user's: "Be nice if the moments had outlines": all the way round, under its
  // shading, which its outline's clip would cut)
  assert.match(vectorImage({ width: 200, height: 200, view, pieces: [{ ...head, outlined: true }], outline: 1.5 }).svg, /<path class="o" d="([^"]*)"\/><g clip-path="url\(#c1\)"><path d="\1" fill="#4a4650"\/>/);
  // A flat end towards the eye, outlined all the way round (the user's: "the circle, that's the bottom of the head,
  // that should have an outline"; "Same thing with the circle for the tail"): its rim where the side leaves it, a
  // band 1.5 px wide just outside it (as the side's outline is, and lined up with it: "line up with the other
  // outline"), the arc towards the side. A head pointing away, leaning 30° (its base 5 px by 2.5, its tip 8.66 px to
  // the left): from where its two lines leave the base, x = 100 − 2.5² / 8.66, out 0.75 px square to those lines,
  // round its left.
  const lean = Math.PI / 6, rim = svg => [...svg.matchAll(/<path class="r" d="M([-\d.]+) ([-\d.]+)A([\d.]+) ([\d.]+) [-\d.]+ ([01]) [01] ([-\d.]+) ([-\d.]+)"\/>/g)].map(found => found.slice(1).map(Number));
  const away = vectorImage({ width: 200, height: 200, view, outline: 1.5, pieces: [{ ...head, a: [0, 0, 0], b: [-Math.cos(lean), 0, -Math.sin(lean)], radius: 0.5, outlined: true }] }).svg;
  const [[x1, y1, rx, ry, large, x2, y2]] = rim(away);
  assert.deepEqual([rx, ry, large], [5.75, 3.25, 0]);
  const side = [100 - 6.25 / 8.66, 100 - 5 * Math.sqrt(1 - (6.25 / 8.66 / 2.5) ** 2)], along = [side[0] - (100 - 8.66), side[1] - 100], length = Math.hypot(...along);
  const leaves = [side[0] + 0.75 * along[1] / length, side[1] - 0.75 * along[0] / length];  // (out from the line, up)
  assert.ok(near(x1, leaves[0], 0.03) && near(Math.min(y1, y2), leaves[1], 0.03) && near(x2, x1, 0.01) && near(y1 + y2, 200, 0.02), `${x1} ${y1} ${x2} ${y2}; ${leaves}`);
  // (a stick's open end towards the eye, 4 px by 2, 26 px to the right: round its left, from 0.75 px above its top to
  // as far below its bottom)
  const tail = vectorImage({ width: 200, height: 200, view, outline: 1.5, pieces: [{ ...stick, b: [3 * Math.cos(lean), 0, 3 * Math.sin(lean)], outlined: true }] }).svg;
  const [[t1, s1, , , , t2, s2]] = rim(tail);
  assert.ok(near(t1, 100 + 30 * Math.cos(lean), 0.02) && near(t2, t1, 0.02) && near(Math.abs(s1 - s2), 5.5, 0.02), `${t1} ${s1} ${t2} ${s2}`);
  // (facing away, or not outlined: none)
  assert.equal(rim(vectorImage({ width: 200, height: 200, view, outline: 1.5, pieces: [{ ...head, a: [0, 0, 0], b: [Math.cos(lean), 0, Math.sin(lean)], radius: 0.5, outlined: true }] }).svg).length, 0);
  assert.equal(rim(vectorImage({ width: 200, height: 200, view, outline: 1.5, pieces: [{ ...head, a: [0, 0, 0], b: [-Math.cos(lean), 0, -Math.sin(lean)], radius: 0.5 }] }).svg).length, 0);
  // Faded: the atom and its outline as one.
  assert.match(vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1, { opacity: 0.4, outlined: true })], outline: 1.5 }).svg,
    /<g opacity="\.4"><circle [^>]*class="a"\/><circle [^>]*\/><\/g>/);
  // An atom in two: each half's outline round its own half of the rim alone, an arc 0.75 px out from it; the two meet
  // where the cut meets the rim, none along the cut.
  const cut = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1, { outlined: true }), sheet], outline: 1.5 }).svg;
  const arcs = [...cut.matchAll(/<path class="r" d="M([-\d.]+) ([-\d.]+)A10\.75 10\.75 0 [01] [01] ([-\d.]+) ([-\d.]+)"\/>/g)].map(found => found.slice(1).map(Number));
  assert.equal(arcs.length, 2, cut);
  assert.ok(near(arcs[0][0], arcs[1][2], 0.02) && near(arcs[0][1], arcs[1][3], 0.02) && near(arcs[0][2], arcs[1][0], 0.02) && near(arcs[0][3], arcs[1][1], 0.02), JSON.stringify(arcs));
  for (const [x, y] of arcs) assert.ok(near(Math.hypot(x - 100, y - 100), 10.75, 0.02));
  assert.ok(near(arcs[0][0], 100, 0.02) && near(Math.abs(arcs[0][1] - 100), 10.75, 0.02), 'the cut meets the rim at its top and its bottom');
  // (under each, ink from 1.5 px within the rim to the band's middle, a line 2.25 px wide on the circle 9.625 px out,
  // the atom's edge over it; round the same stretch, but where that would come within half a pixel of the cut)
  const inner = svg => [...svg.matchAll(/<path class="i" d="M([-\d.]+) ([-\d.]+)A9\.63 9\.63 0 [01] [01] ([-\d.]+) ([-\d.]+)"\/><path class="r"/g)].map(found => found.slice(1).map(Number));
  assert.equal(inner(cut).length, 2, cut);
  for (const [x1, y1, x2, y2] of inner(cut)) assert.ok(near(x1, x2, 0.01) && near(Math.abs(x1 - 100), 0, 0.05) && near(y1 + y2, 200, 0.01) && near(Math.abs(y1 - 100), 9.62, 0.01), `${x1} ${y1} ${x2} ${y2}`);
  // (cut square to the picture 0.9 Å right of the middle: the piece 1 px wide on the right has none, too narrow for
  // it; the other's ends where a point 0.5 px within the rim is 8.5 px right, 63.5° round from the top, short of the
  // corners, 64.2°)
  const thin = inner(vectorImage({ width: 200, height: 200, view, outline: 1.5, pieces: [ball([0, 0, 0], 1, { outlined: true }), face([[0.9, -3, -3], [0.9, 3, -3], [0.9, 3, 3], [0.9, -3, 3]])] }).svg);
  const short = Math.asin(8.5 / 9.5), ends = [100 + 9.625 * Math.sin(short), 100 - 9.625 * Math.cos(short)];
  assert.equal(thin.length, 1);
  assert.ok(near(thin[0][0], ends[0], 0.02) && near(thin[0][1], ends[1], 0.02) && near(thin[0][2], ends[0], 0.02) && near(thin[0][3], 200 - ends[1], 0.02), `${thin[0]}; ${ends}`);
});

// The view's light (the user's, 5 December: "we have a light direction. Can we use it for the SVG?"): from the
// right and before the picture, (1, 0, 1). An atom's bright spot 0.6 of its way, 0.42 r to the right (cx .71 of its
// box); its glint where the way half between the light's and the eye's meets it, 0.38 r to the right; a stick across
// the picture lit from the eye (its brightest in its middle, both edges dark), one up it from the right (its brightest
// 0.29 of the way across from its right, that edge lighter by 0.12); a face turned to the right lighter by 0.35 (it
// faces the light), one turned to the left darker by 0.3 (edge on to it). For SUN, the upper left: those faces
// darker by 0.2 and lighter by 0.21.
test('the view\'s light: an atom\'s spot and glint, a stick\'s lit side and a face\'s tone all by it', () => {
  const rods = [{ kind: 'rod', a: [0, 0, 0], b: [3, 0, 0], radius: 0.2, colour: '#808080' }, { kind: 'rod', a: [0, 0, 0], b: [0, -3, 0], radius: 0.2, colour: '#808080' }];
  const svg = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1), ...rods], highlight: true, light: [1, 0, 1] }).svg;
  assert.match(svg, /<radialGradient id="b1" cx="\.71" cy="\.5" r="0\.7">/);
  assert.match(svg, /<circle cx="100" cy="100" r="10" fill="url\(#b1\)"\/><circle cx="103\.83" cy="100" r="1\.6" fill="#fff"\/>/);
  assert.match(svg, /<linearGradient id="s1" [^>]*><stop offset="0" stop-color="#4f4f4f"\/><stop offset="\.5" stop-color="#c6c6c6"\/>/);
  assert.match(svg, /<linearGradient id="s2" gradientUnits="userSpaceOnUse" x1="102" y1="119\.9" x2="98" y2="119\.9"><stop offset="0" stop-color="#8f8f8f"\/><stop offset="\.29" /);
  const faces = [face([[-1, -1, 1], [1, -1, -1], [1, 1, -1], [-1, 1, 1]], { colour: '#808080', opacity: 1, lit: true }),
    face([[3, -1, -1], [5, -1, 1], [5, 1, 1], [3, 1, -1]], { colour: '#808080', opacity: 1, lit: true })];
  const tones = light => vectorImage({ width: 200, height: 200, view, pieces: faces, light }).svg.match(/fill="#[0-9a-f]+"/g);
  assert.deepEqual(tones([1, 0, 1]), ['fill="#acacac"', 'fill="#5a5a5a"']);
  assert.deepEqual(tones(undefined), ['fill="#666666"', 'fill="#9b9b9b"']);
  // (from the eye itself: the spot and the glint in the middle)
  const straight = vectorImage({ width: 200, height: 200, view, pieces: [ball([0, 0, 0], 1)], highlight: true, light: [0, 0, 1] }).svg;
  assert.match(straight, /cx="\.5" cy="\.5" r="0\.7">[^]*<circle cx="100" cy="100" r="1\.6" fill="#fff"\/>/);
});

test('a vector image a column wide: its lines, words, axes and marks heavier, its atoms as they are; the file 8.6 cm', () => {
  // (the Save card's Size, the Drawing's (the user's, 5 December: "the sizing options the same way we have for the
  // drawing... It's mainly just for the annotations and things"): a picture 1000 px wide, 243.78 pt: a pixel 0.2438 pt,
  // k = 0.5 / 0.2438 = 2.051)
  const view = orthographic({ centre: [0, 0, 0], origin: [500, 250], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], scale: 20 });
  const pieces = [{ kind: 'ball', centre: [0, 0, 0], radius: 1, colour: '#9c7ac7' }, { kind: 'line', a: [-10, 5, 0], b: [10, 5, 0], colour: '#111111', width: 1, dash: [4, 2] },
    { kind: 'line', flat: [[52, 448], [82, 448]], colour: '#111111', width: 1, head: { long: 0.28, wide: 2.1 } },
    { kind: 'line', flat: [[400, 100], [600, 100]], colour: '#111111', width: 1, dash: [3, 3], offset: 1, mark: true },
    { kind: 'ring', flat: [[500, 250]], radius: 25, width: 3, colour: '#111111', mark: true }];
  const texts = [{ x: 94, y: 453, text: 'a', size: 16, italic: true, corner: true }, { x: 300, y: 200, text: '2.5 Å', size: 16, halo: true, angle: 30 }];
  const screen = vectorImage({ width: 1000, height: 500, view, pieces, texts }).svg, column = vectorImage({ width: 1000, height: 500, view, pieces, texts, size: 'column' }).svg;
  const k = 0.5 / (8.6 / 2.54 * 72 / 1000);
  assert.ok(near(k, 2.051, 0.001));
  assert.match(screen, /viewBox="0 0 1000 500" width="1000" height="500"/);
  assert.match(column, /viewBox="0 0 1000 500" width="8.6cm" height="4.3cm"/);
  // (the atom as it was)
  assert.match(column, /<circle cx="500" cy="250" r="20" fill="url\(#b1\)"\/>/);
  // (the cell's line 2.05 px wide, its dashes 8.2 and 4.1; on the screen 1 and 4 2)
  assert.match(screen, /<path d="M300 150L700 150" stroke="#111111" stroke-dasharray="4 2"\/>/);
  assert.match(column, /<path d="M300 150L700 150" stroke="#111111" stroke-width="2\.05" stroke-dasharray="8\.2 4\.1"\/>/);
  // (the axis from the lower left corner k times as long: (52, 448) to (106.65, 393.35), on to (168.18, 393.35), its head from 150.96)
  assert.match(column, /<path d="M106\.65 393\.35L150\.96 393\.35" stroke="#111111" stroke-width="2\.05"\/><path d="M168\.18 393\.35L150\.96 397\.65L150\.96 389\.04z" fill="#111111"\/>/);
  // (the mark where it was, its dashes and their phase k times as long; the ring round the atom as large and as wide,
  // 3 px, its width going with the atom's size; 0.5 px wide, as wide as 0.5 pt, k px)
  assert.match(column, /<path d="M400 100L600 100" stroke="#111111" stroke-width="2\.05" stroke-dasharray="6\.15 6\.15" stroke-dashoffset="2\.05"\/>/);
  assert.match(column, /<circle cx="500" cy="250" r="25" fill="none" stroke="#111111" stroke-width="3"\/>/);
  const thin = vectorImage({ width: 1000, height: 500, view, pieces: [{ kind: 'ring', flat: [[500, 250]], radius: 25, width: 0.5, colour: '#111111' }], size: 'column' }).svg;
  assert.match(thin, /<circle cx="500" cy="250" r="25" fill="none" stroke="#111111" stroke-width="2\.05"\/>/);
  // (the axis's letter from the corner, k times as large; the distance k times as large about its middle, (300,
  // 194.56), its halo too)
  assert.match(column, /<text x="192\.8" y="403\.6" font-size="32\.82" fill="#111111" text-anchor="middle" font-style="italic">a<\/text>/);
  assert.match(column, /<text x="300" y="205\.72" font-size="32\.82" fill="#111111" text-anchor="middle" transform="rotate\(30 300 194\.56\)" stroke="#ffffff" stroke-width="6\.15"/);
  assert.match(screen, /<text x="300" y="200" font-size="16" fill="#111111" text-anchor="middle" transform="rotate\(30 300 194\.56\)" stroke="#ffffff" stroke-width="3"/);
});

test('words grown for print moved apart where they would overlap: by the least that clears them, half each; the axes\' letters held', () => {
  const at = boxes => apart(boxes).map(place => place.map(v => Number(v.toFixed(3)) + 0));
  // (two boxes 40 by 10 px, their middles 30 apart across and 4 down: overlapping 10 across and 6 down; pushed apart
  // down the page, 6.01, half each; one held, the other all of it; apart already, as they were)
  const two = [{ x: 0, y: 0, wide: 40, high: 10, angle: 0 }, { x: 30, y: 4, wide: 40, high: 10, angle: 0 }];
  assert.deepEqual(at(two), [[0, -3.005], [30, 7.005]]);
  assert.deepEqual(at([{ ...two[0], held: true }, two[1]]), [[0, 0], [30, 10.01]]);
  assert.deepEqual(at([two[0], { ...two[1], y: 10.5 }]), [[0, 0], [30, 10.5]]);
  // (one upright, 10 across and 40 down, its middle 22 across: overlapping 3 across, 25 down; across, then)
  assert.deepEqual(at([two[0], { x: 22, y: 0, wide: 40, high: 10, angle: 90 }]), [[-1.505, 0], [23.505, 0]]);
  // (three on one place: none overlapping after)
  const three = apart([0, 1, 2].map(() => ({ x: 50, y: 50, wide: 40, high: 10, angle: 0 })));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.abs(three[i][0] - three[j][0]) >= 40 || Math.abs(three[i][1] - three[j][1]) >= 10, JSON.stringify(three));
  // A distance's label upright beside an angle's, as MnF2's 3.300 Å and 55.90° measured (the user's, 5 December: of
  // them run together at Column, "fix it, do it"): on the screen (k 1) where they were, though near; twice as large,
  // apart (their boxes as wordPlaces() takes them: Times's widths and 0.45 of the size, 1.2 of it high), and the
  // axis's letter in its corner as it was.
  const texts = [{ x: 600, y: 300, text: '3.300 Å', size: 13, angle: 90 }, { x: 585, y: 330, text: '55.90°', size: 13 }, { x: 94, y: 453, text: 'a', size: 16, italic: true, corner: true }];
  const cornered = ([x, y]) => [2 * x, 500 - 2 * (500 - y)];
  assert.deepEqual(wordPlaces(texts, 1, place => place), texts.map(({ x, y, size }) => [x, y - 0.34 * size]));
  const [upright, level, letter] = wordPlaces(texts, 2, cornered);
  assert.deepEqual(letter, cornered([94, 453 - 0.34 * 16]));
  const box = (place, text, size, angle) => ({ x: place[0], y: place[1], wide: (wordWidth(text) + 0.45) * size * 2, high: 1.2 * size * 2, angle });
  const after = apart([box(upright, '3.300 Å', 13, 90), box(level, '55.90°', 13, 0)]);
  assert.deepEqual(after.map(place => place.map(v => Number(v.toFixed(6)))), [upright, level].map(place => place.map(v => Number(v.toFixed(6)))));  // (nothing left to move)
  const before = apart([box([600, 300 - 0.34 * 13], '3.300 Å', 13, 90), box([585, 330 - 0.34 * 13], '55.90°', 13, 0)]);
  assert.ok(Math.hypot(before[0][0] - 600, before[0][1] - 295.58) > 1, 'they had overlapped');
});

// In perspective (the user's, 5 December: "The SVG should follow the view. That's the whole point."): the eye 10 Å
// up the z axis, looking down it, the picture 100 px before it, its middle at (100, 100).
const lens = (camera = [0, 0, 10], more = {}) => perspective({ camera, origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], focal: 100, centre: [camera[0], camera[1], 0], ...more });
// (the eye's ray through a place on the picture, from the eye; how near it passes a line a + s u)
const rayAt = ([x, y], focal = 100, origin = [100, 100]) => [(x - origin[0]) / focal, -(y - origin[1]) / focal, -1];
const skew = (from, way, a, u) => {
  const n = [way[1] * u[2] - way[2] * u[1], way[2] * u[0] - way[0] * u[2], way[0] * u[1] - way[1] * u[0]], l = Math.hypot(...n);
  return Math.abs((a[0] - from[0]) * n[0] + (a[1] - from[1]) * n[1] + (a[2] - from[2]) * n[2]) / l;
};
const missBy = (from, way, centre, radius) => {  // (how far outside the ball the ray passes; less than 0, through it)
  const w = [centre[0] - from[0], centre[1] - from[1], centre[2] - from[2]], l = Math.hypot(...way), along = (w[0] * way[0] + w[1] * way[1] + w[2] * way[2]) / l;
  return Math.sqrt(Math.max(0, w[0] ** 2 + w[1] ** 2 + w[2] ** 2 - along * along)) - radius;
};

test('in perspective: an atom off the axis is the cone of rays that graze it; a stick\'s sides graze it; nearer, larger', () => {
  // An atom 3 Å right and 1 up: its picture an ellipse, long towards the picture's middle and away; just inside it the
  // eye's rays meet the atom, just outside they miss it (0.03 px, beyond the file's rounding to 0.01).
  const { svg } = vectorImage({ width: 200, height: 200, view: lens(), pieces: [ball([3, 1, 0], 1)] });
  const [, cx, cy, rx, ry, angle] = /<ellipse cx="([-\d.]+)" cy="([-\d.]+)" rx="([\d.]+)" ry="([\d.]+)" transform="rotate\(([-\d.]+) /.exec(svg).map(Number);
  assert.ok(rx > ry + 0.3 && near(Math.tan(angle * Math.PI / 180), -1 / 3, 0.01), `${rx} ${ry} ${angle}`);
  for (let k = 0; k < 72; k++) {
    const s = k * Math.PI / 36, a = angle * Math.PI / 180, edge = d => [cx + (rx + d) * Math.cos(s) * Math.cos(a) - (ry + d) * Math.sin(s) * Math.sin(a), cy + (rx + d) * Math.cos(s) * Math.sin(a) + (ry + d) * Math.sin(s) * Math.cos(a)];
    assert.ok(missBy([0, 0, 10], rayAt(edge(-0.03)), [3, 1, 0], 1) < 0 && missBy([0, 0, 10], rayAt(edge(0.03)), [3, 1, 0], 1) > 0, `at ${k * 5}°`);
  }
  // (one down and to the left: long at −33.69°, the picture's way to it, written as a box turned that far, upright
  // within 45°, rather than 146.31°, so that its shading's bright spot stays at the upper left)
  const left = vectorImage({ width: 200, height: 200, view: lens(), pieces: [ball([-3, -2, 0], 1)] }).svg;
  const [, lx, ly] = /<ellipse [^>]*rx="([\d.]+)" ry="([\d.]+)" transform="rotate\(-33.69 /.exec(left).map(Number);
  assert.ok(lx > ly + 0.3, left);
  // A stick across the picture, 2 Å up: the rays through its outline's two long lines graze it (pass its axis at its
  // radius), and the lines close in on each other towards its far end (it leans away)
  const stick = { kind: 'rod', a: [-2, 2, 1], b: [2, 2, -1], radius: 0.4, colour: '#808080' };
  const { outline } = pictured(prepared([stick])[0], lens());
  const long = outline.map((p, n) => [p, outline[(n + 1) % outline.length]]).sort(([p, q], [r, t]) => Math.hypot(r[0] - t[0], r[1] - t[1]) - Math.hypot(p[0] - q[0], p[1] - q[1])).slice(0, 2);
  const u = [4 / Math.sqrt(20), 0, -2 / Math.sqrt(20)];
  for (const [p, q] of long) for (const f of [0.25, 0.5, 0.75]) {
    const at = [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
    assert.ok(near(skew([0, 0, 10], rayAt(at), stick.a, u), 0.4, 1e-6), `${skew([0, 0, 10], rayAt(at), stick.a, u)}`);
  }
  const across = x => { const ys = long.map(([p, q]) => p[1] + (x - p[0]) * (q[1] - p[1]) / (q[0] - p[0])); return Math.abs(ys[0] - ys[1]); };
  assert.ok(across(115) < across(85) - 0.5, `${across(85)} ${across(115)}`);
  // Two atoms alike, 8 Å and 12 Å from the eye: the nearer 12 / 8 times as large (√(d² − 1) to a part in 200)
  const two = vectorImage({ width: 200, height: 200, view: lens(), pieces: [ball([0, 0, 2], 1), ball([0, 0, -2], 1)] }).svg;
  const radii = [...two.matchAll(/<circle cx="100" cy="100" r="([\d.]+)"/g)].map(found => Number(found[1]));
  assert.ok(radii.length === 2 && near(radii[1] / radii[0], Math.sqrt(143 / 63), 0.005), `${radii}`);
});

test('in perspective: each outline as wide as the screen\'s where its atom is, in style="", which the style\'s rule is not over', () => {
  // (the eye 8 and 12 Å from the two, the view's centre 10: 1.5 px outlines 10 / 8 and 10 / 12 times as wide. As
  // stroke-width="", the class's rule (1.5) had drawn both in a browser as wide as the centre's: a rule is over an
  // attribute, not over style="")
  const svg = vectorImage({ width: 200, height: 200, view: lens(), outline: 1.5, pieces: [{ ...ball([0, 0, 2], 1), outlined: true }, { ...ball([0, 0, -2], 1), outlined: true }] }).svg;
  const widths = [...svg.matchAll(/class="a"( style="stroke-width:([\d.]+)")?/g)].map(found => Number(found[2]));
  assert.equal(widths.length, 2);
  assert.ok(widths.every(Number.isFinite) && near(widths[0], 1.25, 0.006) && near(widths[1], 1.875, 0.006), `${widths}`);
  assert.doesNotMatch(svg, /class="[oari]"[^>]* stroke-width=/);
});

test('in perspective: a plane\'s near side is the side the eye is on; a line behind an atom is cut where the rays grazing it reach it', () => {
  // A sheet edge on to the eye's direction, x = 0, and an atom either side: the eye 3 Å to its right sees the left one
  // through it (orthographic, edge on, either order would do)
  const sheet = face([[0, -3, -3], [0, 3, -3], [0, 0, 3]]);
  const { order } = ordered(prepared([ball([1, 0, 0], 0.5, { colour: '#111111' }), sheet, ball([-1, 0, 0], 0.5, { colour: '#222222' })]), lens([3, 0, 10]));
  assert.deepEqual(order.map(piece => piece.colour ?? piece.kind), ['#222222', '#9c7ac7', '#111111']);
  // A line that comes from before an atom of 1 Å (its near end 8.9 Å from the eye, the atom 10) and passes behind it
  // (2 Å behind at x = 0): cut where the ray that grazes the atom's left side reaches it (x = −1.096 Å, z = −0.904, on
  // the picture 100 / √99 = 10.05 px left of the middle, where the atom's picture ends; orthographic, it would be cut
  // at x = −1, 10 px), the length before it painted after the atom and the rest before it.
  const line = { kind: 'line', a: [-8, 0, 6], b: [8, 0, -10], colour: '#000000', width: 1 };
  const { svg } = vectorImage({ width: 200, height: 200, view: lens(), pieces: [ball([0, 0, 0], 1), line] });
  assert.match(svg, /<path d="M89.95 100L140 100" stroke="#000000"\/>\n<circle cx="100" cy="100" r="10.05" fill="url\(#b1\)"\/>\n<path d="M-100 100L89.95 100" stroke="#000000"\/>/);
});

test('in perspective: only what is before the eye\'s near plane, a line cut there', () => {
  // The eye at z = 10, its near plane 0.5 before it (z = 9.5): an atom reaching z = 9.4 drawn, one reaching 9.9 not,
  // nor a stick that reaches 10; a line from z = 10 Å before the eye to 2 behind it cut just before the plane (0.5005
  // Å from the eye: (10 − 0.5005) / 12 of the way, x = 0.7916 Å, 100 + 100 · 0.7916 / 0.5005 px)
  const close = perspective({ camera: [0, 0, 10], origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], focal: 100, centre: [0, 0, 0], near: 0.5 });
  const { svg } = vectorImage({ width: 200, height: 200, view: close, pieces: [ball([0, 2, 9.1], 0.3, { colour: '#111111' }), ball([0, -2, 9.5], 0.4, { colour: '#222222' }),
    { kind: 'rod', a: [2, 0, 0], b: [2, 0, 9.8], radius: 0.2, colour: '#333333' }, { kind: 'line', a: [0, 0, 0], b: [1, 0, 12], colour: '#000000', width: 1 }] });
  assert.ok(svg.includes('#111111') && !svg.includes('#222222') && !svg.includes('#333333') && !/NaN|Infinity/.test(svg), svg);
  const [, x1, , x2] = /<path d="M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)" stroke="#000000"/.exec(svg).map(Number), t = (10 - 0.5005) / 12;
  assert.ok(x1 === 100 && near(x2, 100 + 100 * t / 0.5005, 0.01), `${x1} ${x2}`);
});

test('in perspective, far away: as orthographic', () => {
  // The eye 10⁵ Å off, the picture 10⁶ px before it: 10 px to the Å at the middle, as `view`. The pieces in the same
  // order, cut alike; each one's picture as large to a part in 10⁴; the same shapes in the file, a whole atom's
  // within 0.02 px.
  const far = perspective({ camera: [0, 0, 1e5], origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], focal: 1e6, centre: [0, 0, 0] });
  const pieces = [ball([0, 0, 0], 1.5, { outlined: true }), ball([3, 1, -1], 1), ball([-3, 3.5, 2], 0.8, { outlined: true }), { kind: 'rod', a: [0, 0, 0], b: [3, 1, -1], radius: 0.2, colour: '#808080', outlined: true },
    { kind: 'rod', a: [-3, -2, 1], b: [-1, -3, 2], radius: 0.25, colour: '#4a4650', outlined: true }, { kind: 'cone', a: [-1, -3, 2], b: [-0.5, -3.5, 3.2], radius: 0.5, colour: '#4a4650', outlined: true },
    face([[-4, 2, -1], [4, 2, -1], [0, -1, 1.5]]), { kind: 'line', a: [-5, -5, 0], b: [5, 5, 0.5], colour: '#000000', width: 1, dash: [4, 2] }];
  const [flat, deep] = [view, far].map(seen => ordered(prepared(pieces), seen).order);
  assert.deepEqual(deep.map(piece => [piece.kind, piece.id, piece.planes?.length]), flat.map(piece => [piece.kind, piece.id, piece.planes?.length]));
  flat.forEach((piece, n) => {
    if (piece.kind !== 'ball' && piece.kind !== 'rod') return;
    const [a, b] = [pictured(piece, view), pictured(deep[n], far)].map(seen => area(seen.outline));
    assert.ok(near(a / b, 1, 1e-4), `${piece.kind} ${piece.id}: ${a} ${b}`);
  });
  for (const look of [{}, { shading: 'flat', highlight: true, outline: 1.5 }]) {
    const [one, other] = [view, far].map(seen => vectorImage({ width: 200, height: 200, view: seen, pieces, ...look }).svg);
    const kinds = svg => ['<circle', '<ellipse', '<path', '<g', 'Gradient id'].map(kind => svg.split(kind).length);
    assert.deepEqual(kinds(other), kinds(one));
    const circles = svg => [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].flatMap(found => found.slice(1).map(Number));
    const [a, b] = [circles(one), circles(other)];
    assert.ok(a.length >= 3 && a.length === b.length && a.every((x, n) => near(x, b[n], 0.021)), `${a} ${b}`);
  }
});

test('the SVG\'s axes: arrows, as the screen\'s are, each a line to a head 0.28 of it long and 2.1 px either side', () => {
  // (a, along the picture's x, 30 px from (52, 148); one turned towards the eye, 10 px long, its head 2.8 px of it)
  const { svg } = vectorImage({ width: 200, height: 200, view, background: '#ffffff',
    pieces: [{ kind: 'line', flat: [[52, 148], [82, 148]], colour: '#111111', width: 1, head: { long: 0.28, wide: 2.1 } },
      { kind: 'line', flat: [[52, 148], [52, 138]], colour: '#111111', width: 1, head: { long: 0.28, wide: 2.1 } },
      { kind: 'line', flat: [[10, 10], [20, 10]], colour: '#111111', width: 1 }] });
  assert.match(svg, /<path d="M52 148L73\.6 148" stroke="#111111"\/><path d="M82 148L73\.6 150\.1L73\.6 145\.9z" fill="#111111"\/>/);
  assert.match(svg, /<path d="M52 148L52 140\.8" stroke="#111111"\/><path d="M52 138L54\.1 140\.8L49\.9 140\.8z" fill="#111111"\/>/);
  assert.match(svg, /<path d="M10 10L20 10" stroke="#111111"\/>\n/);  // (a line without a head as it was)
});

test('the selection\'s marks over the SVG, as on the screen: a ring about a chosen atom, a dashed line, a distance turned along it', () => {
  // (the user's, 5 December: "it draws the text for the angle and the text for the distance, but it doesn't draw the
  // dotted line or the circles")
  const { svg } = vectorImage({ width: 200, height: 200, view, background: '#ffffff',
    pieces: [{ kind: 'ring', flat: [[50, 60]], radius: 12.7, width: 1.53, colour: '#111111', opacity: 1, mark: true },
      { kind: 'line', flat: [[50, 60], [110, 120]], colour: '#111111', width: 1, opacity: 1, mark: true, dash: [6, 4], offset: 2.5 }],
    texts: [{ x: 84.2, y: 85.5, text: '3.300 Å', size: 13, angle: 45 }] });
  assert.match(svg, /<circle cx="50" cy="60" r="12\.7" fill="none" stroke="#111111" stroke-width="1\.53"\/>/);
  assert.match(svg, /<path d="M50 60L110 120" stroke="#111111" stroke-dasharray="6 4" stroke-dashoffset="2\.5"\/>/);
  assert.match(svg, /<text x="84\.2" y="85\.5" [^>]*transform="rotate\(45 84\.2 81\.08\)">3\.300 Å<\/text>/);  // (about its middle, 0.34 of 13 above its baseline)
});
