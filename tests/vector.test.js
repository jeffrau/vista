// The vector image's geometry (src/viewer/vector.js): a cut ball's picture, the order pieces are painted in, sticks
// trimmed to their atoms, and the SVG.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { area, ordered, orthographic, pictured, prepared, vectorImage } from '../src/viewer/vector.js';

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

test('the SVG: a circle an atom, shaded; a cone shaded in wedges; text; nothing cut where nothing crosses', () => {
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
  assert.equal((svg.match(/<g clip-path=/g) ?? []).length, 1);  // (the cone's wedges, within its outline)
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 200 200"/);
});
