// The Save card's Drawing (src/viewer/drawing.js): the view as the older literature's plates draw a structure, in ink
// on white: spheres hatched in circles, species told by their fill and named in a key, bonds wider at their nearer ends, the
// cells' hidden edges dashed, polyhedra ruled where they are turned from the light.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { orthographic } from '../src/viewer/vector.js';
import { covered, drawingImage, hatching, stipple } from '../src/viewer/drawing.js';

// Looking down −z, x to the right, y up, 10 px to the Å, the origin at (100, 100).
const view = orthographic({ centre: [0, 0, 0], origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], scale: 10 });
const near = (x, y, tolerance) => Math.abs(x - y) < tolerance;
// (a stipple's dots, from its path: the first M, then each m from the last, each a line of no length)
const dotsOf = d => {
  const dots = [];
  for (const [, kind, x, y] of d.matchAll(/([Mm])(-?[\d.]+)[ ]?(-?[\d.]+)h0/g)) {
    const last = dots.at(-1) ?? [0, 0];
    dots.push(kind === 'M' ? [Number(x), Number(y)] : [last[0] + Number(x), last[1] + Number(y)]);
  }
  return dots;
};

test('a stippled sphere: dots where its picture is dark, as many as cover it as dark as it is; none where the light falls; the same each time', () => {
  const R = 20, d = stipple(R, 7), dots = dotsOf(d);
  assert.equal(d, stipple(R, 7));
  assert.notEqual(d, stipple(R, 8));
  // (within its outline, 0.75 px clear of it)
  assert.ok(dots.every(([x, y]) => Math.hypot(x, y) <= R - 0.75 + 0.1), 'within');
  // (as many as cover the paper as covered() asks, a dot 1 px across: its sum over the disc, 0.05 px squares)
  let ink = 0;
  for (let y = -R + 0.025; y < R; y += 0.05) for (let x = -R + 0.025; x < R; x += 0.05) if (Math.hypot(x, y) <= R - 0.75) ink += covered(x, y, R) * 0.0025;
  const expected = ink / (Math.PI * 0.25);
  assert.ok(near(dots.length, expected, 0.03 * expected), `${dots.length} dots for ${expected.toFixed(0)}`);
  // (the dark side, the lower right, many times the light side's; none within 2.5 px of where the light falls full
  // on, (−0.45, 0.6) R from the middle, up being −y)
  const lowerRight = dots.filter(([x, y]) => x > 0 && y > 0).length, upperLeft = dots.filter(([x, y]) => x < 0 && y < 0).length;
  assert.ok(lowerRight > 5 * upperLeft, `${lowerRight} dots at the lower right, ${upperLeft} at the upper left`);
  assert.ok(dots.every(([x, y]) => Math.hypot(x + 0.45 * R, y + 0.6 * R) > 2.5));
  // (spread evenly: no two dots on each other)
  let closest = Infinity;
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) closest = Math.min(closest, Math.hypot(dots[i][0] - dots[j][0], dots[i][1] - dots[j][1]));
  assert.ok(closest >= 0.6, `two dots ${closest.toFixed(2)} px apart`);
});

test('a sphere hatched in circles: arcs about its middle, gap apart, each where the sphere is darker than half and as wide as it is darker, tapered to its ends; none where the light falls', () => {
  const R = 24, gap = R / 7.5, W = 0.45 * gap, dark = [0.6, 0.8];  // (the dark side: away from the light, down and right)
  const darkness = (x, y) => { const u = x / R, v = -y / R; return 1 - (u * -0.45 + v * 0.6 + Math.sqrt(1 - u * u - v * v) * 0.66) / 0.92; };
  const lines = [...hatching(R).matchAll(/M(-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 0 0 (-?[\d.]+) (-?[\d.]+)A[\d.]+ [\d.]+ 0 0 0 (-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 0 1 (-?[\d.]+) (-?[\d.]+)A[\d.]+ [\d.]+ 0 0 1 (-?[\d.]+) (-?[\d.]+)z/g)]
    .map(found => found.slice(1).map(Number)).map(([px, py, outer, ox, oy, qx, qy, inner, ix, iy, ex, ey]) => ({ P: [px, py], O: [ox, oy], Q: [qx, qy], I: [ix, iy], E: [ex, ey], outer, inner }));
  assert.ok(lines.length >= 4, `${lines.length} arcs`);
  const rings = lines.map(({ P }) => Math.hypot(...P));
  rings.forEach((ring, n) => assert.ok(near(ring, R - 0.55 * gap - n * gap, 0.01), `ring ${n} at ${ring}`));
  for (const { P, O, Q, I, E, outer, inner } of lines) {
    const ring = Math.hypot(...P), along = P[0] * dark[0] + P[1] * dark[1];
    assert.deepEqual(E, P);  // (closed)
    assert.ok(near(Math.hypot(...Q), ring, 0.01) && near(Q[0] * dark[0] + Q[1] * dark[1], along, 0.01), 'its ends mirrored about the dark side');
    assert.ok(near(darkness(...P), 0.5, 0.01) || along < -ring + 0.01, `darkness ${darkness(...P).toFixed(3)} at its end`);
    // (each circle through both ends and its point on the dark side: its middle on the dark side, as far from each)
    for (const [r, M] of [[outer, O], [inner, I]]) {
      assert.ok(near(M[0] * dark[1] - M[1] * dark[0], 0, 0.01), 'on the dark side');
      const c = Math.hypot(...M) - r, from = p => Math.hypot(p[0] - c * dark[0], p[1] - c * dark[1]);
      assert.ok(near(from(P), r, 0.02) && near(from(Q), r, 0.02), `a circle ${r} round, its ends ${from(P).toFixed(3)} and ${from(Q).toFixed(3)} from its middle`);
    }
    // (its width there: as much darker than half as the sphere is, to W at the darkest)
    const width = Math.hypot(...O) - Math.hypot(...I), s = ring / R, darkest = 1 - (-0.75 * s + 0.66 * Math.sqrt(1 - s * s)) / 0.92;
    assert.ok(near(width, W * (darkest - 0.5) / 0.5, 0.03 * W), `${width.toFixed(3)} wide, for ${(W * (darkest - 0.5) / 0.5).toFixed(3)}`);
  }
  // (nothing within 0.4 R of where the light falls full on, (−0.45, −0.6) R from the middle on the picture: the arcs'
  // rings all pass further from it, or their ends stop short of it)
  const light = [-0.45 * R, -0.6 * R];
  for (const { P } of lines) {
    const ring = Math.hypot(...P), end = Math.acos((P[0] * dark[0] + P[1] * dark[1]) / ring);
    const toLight = Math.acos((light[0] * dark[0] + light[1] * dark[1]) / Math.hypot(...light));  // (π: straight across)
    assert.ok(end < toLight - 0.4 * R / ring || Math.abs(ring - Math.hypot(...light)) > 0.4 * R);
  }
});

test('the drawing: each species its fill, those with moments hatched in circles first, named in a key; a bond wider at its nearer end; an arrow a line and a slim head; ink on white alone', () => {
  // Two Mn atoms with moments (species 0), one F (species 1) between them, a bond from the nearer Mn (2 Å towards the
  // eye) to F (2 Å away).
  const ball = (centre, radius, species) => ({ kind: 'ball', centre, radius, colour: '#9c7ac7', species });
  const pieces = [ball([-4, 0, 2], 1, 0), ball([4, 0, -2], 1, 0), ball([0, 0, -2], 0.7, 1),
    { kind: 'rod', a: [-4, 0, 2], b: [0, 0, -2], radius: 0.1, colour: '#b4b4b4', role: 'bond' },
    { kind: 'rod', a: [4, -2, -2], b: [4, 1.5, -2], radius: 0.06, colour: '#333333', role: 'arrow', species: 0 },
    { kind: 'cone', a: [4, 1.5, -2], b: [4, 2.5, -2], radius: 0.2, colour: '#333333', role: 'arrow', species: 0 }];
  const { svg, styles } = drawingImage({ width: 200, height: 200, view, pieces, names: ['Mn', 'F'] });
  assert.deepEqual(styles, { Mn: 'arced', F: 'open' });
  // (only ink and paper)
  assert.deepEqual([...new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map(found => found[1]))].sort(), ['#111111', '#ffffff']);
  // (an atom: a white disc, its outline a band just outside its rim, the nearer the heavier: the atoms' middle size
  // 10 px, f = 10 / 16; the nearer Mn 0.6 + 1.2 of it wide, the further 0.6; each Mn's arcs placed on it)
  const f = 10 / 16, rings = [...svg.matchAll(/<circle cx="([\d.]+)" cy="100" r="([\d.]+)" fill="#ffffff" stroke="#111111" stroke-width="([\d.]+)"\/>/g)].map(found => found.slice(1).map(Number));
  const [mnNear, mnFar] = [rings.find(([x]) => x === 60), rings.find(([x]) => x === 140)];
  assert.ok(near(mnNear[2], 1.8 * f, 0.01) && near(mnNear[1], 10 + 0.9 * f, 0.01), JSON.stringify(mnNear));
  assert.ok(near(mnFar[2], 0.6 * f, 0.01) && near(mnFar[1], 10 + 0.3 * f, 0.01), JSON.stringify(mnFar));
  assert.equal([...svg.matchAll(/<use xlink:href="#m0" x="(60|140)" y="100"\/>/g)].length, 2);
  // (the bond: a band from where it leaves the Mn to where it meets the F, wider at the Mn's end, nearer the eye)
  const band = /<path d="M([-\d. L]+)z" fill="#111111"\/>/.exec(svg)[1].split('L').map(p => p.split(' ').map(Number));
  const [atMn, atF] = [Math.hypot(band[0][0] - band[3][0], band[0][1] - band[3][1]), Math.hypot(band[1][0] - band[2][0], band[1][1] - band[2][1])];
  assert.ok(atMn > 2 * atF && atF > 0.5 * f, `${atMn} at the Mn, ${atF} at the F`);
  // (under it a white margin, short of its ends)
  assert.match(svg, /<path d="M[-\d. ]+L[-\d. ]+" stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M[-\d. L]+z" fill="#111111"\/>/);
  // (the arrow: its shaft a line, hidden where it goes through its atom, each piece on a white margin; its head a slim
  // triangle 0.75 of its radius across each way, with a white margin)
  assert.match(svg, /stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M140 120L140 109\.98" stroke="#111111" stroke-width="[\d.]+"\/>/);
  assert.match(svg, /stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M140 90\.02L140 85" stroke="#111111" stroke-width="[\d.]+"\/>/);
  assert.match(svg, /<path d="M140 75L(?:138\.5 85L141\.5|141\.5 85L138\.5) 85z" fill="#111111" stroke="#ffffff" stroke-width="[\d.]+" stroke-linejoin="round" paint-order="stroke"\/>/);
  // (the key: a small atom of each, its fill, its name in italic, the hatched first)
  const key = /<g id="key">([\s\S]*?)<\/g>/.exec(svg)[1];
  assert.deepEqual([...key.matchAll(/font-style="italic" fill="#111111">([^<]+)</g)].map(found => found[1]), ['Mn', 'F']);
  assert.equal((key.match(/<use xlink:href="#k0"/g) ?? []).length, 1);
});

test('the drawing: the cells\' edges dashed where the box hides them; a polyhedron\'s face ruled where it is turned from the light, the closer the more; a plane finely ruled', () => {
  // A box 4 Å across seen from above, the right and in front: the three edges at its far lower left corner hidden.
  const eye = [0.3, 0.4, 1].map(x => x / Math.hypot(0.3, 0.4, 1)), right = [eye[2], 0, -eye[0]].map(x => x / Math.hypot(eye[2], eye[0]));
  const up = [eye[1] * right[2] - eye[2] * right[1], eye[2] * right[0] - eye[0] * right[2], eye[0] * right[1] - eye[1] * right[0]];
  const tilted = orthographic({ centre: [0, 0, 0], origin: [100, 100], right, up, eye, scale: 10 });
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [n & 1 ? 2 : -2, n & 2 ? 2 : -2, n & 4 ? 2 : -2]);
  const edges = [];
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push({ kind: 'line', a: corners[i], b: corners[i | bit], colour: '#5a5a5a', role: 'cell' });
  const { svg } = drawingImage({ width: 200, height: 200, view: tilted, pieces: edges });
  const lines = [...svg.matchAll(/<path d="M[-\d. ]+L[-\d. ]+" stroke="#111111"[^>]*\/>/g)].map(found => found[0]);
  assert.equal(lines.length, 12);
  assert.equal(lines.filter(line => line.includes('stroke-dasharray')).length, 3);
  // A face towards the light (the light's way, up and left and before the picture): white; one turned from it, ruled
  // across, 2.3 px apart (the darkest); a plane, at 60°, 2.4 px apart, seen through.
  const towards = [-0.45, 0.6, 0.66], away = [0.6, -0.48, 0.64];
  const facing = normal => {  // (a triangle square to `normal` through (0, 0, 0), its corners anticlockwise round it)
    const u = [normal[1], -normal[0], 0].map(x => x / Math.hypot(normal[0], normal[1])), w = [normal[1] * u[2] - normal[2] * u[1], normal[2] * u[0] - normal[0] * u[2], normal[0] * u[1] - normal[1] * u[0]];
    return [[0, 0], [3, 0], [0, 3]].map(([s, t]) => [0, 1, 2].map(i => s * u[i] + t * w[i]));
  };
  const lit = drawingImage({ width: 200, height: 200, view, pieces: [{ kind: 'face', points: facing(towards), colour: '#9c7ac7', opacity: 1, role: 'polyhedron' }] }).svg;
  assert.ok(!/stroke="#111111" stroke-width="\.45"/.test(lit));
  assert.match(lit, /<path d="M[-\d. L]+z" fill="#ffffff"\/>/);  // (opaque: white)
  const dark = drawingImage({ width: 200, height: 200, view, pieces: [{ kind: 'face', points: facing(away), colour: '#9c7ac7', opacity: 0.3, role: 'polyhedron' }] }).svg;
  const ys = [...(/<path d="([^"]+)" stroke="#111111" stroke-width="\.45"\/>/.exec(dark)?.[1] ?? '').matchAll(/M[-\d.]+ ([-\d.]+)L/g)].map(found => Number(found[1]));
  assert.ok(ys.length >= 5 && ys.every((y, n) => n === 0 || near(y - ys[n - 1], 2.3, 0.02)), JSON.stringify(ys));
  assert.ok(!/fill="#ffffff"\/>/.test(dark.split('<g id="drawing">')[1]));  // (seen through: no white)
  const plane = drawingImage({ width: 200, height: 200, view, pieces: [{ kind: 'face', points: [[-3, -3, 0], [3, -3, 0], [3, 3, 0]], colour: '#8c8c8c', opacity: 0.1, role: 'plane' }] }).svg;
  assert.match(plane, /stroke="#111111" stroke-width="\.35"/);
});
