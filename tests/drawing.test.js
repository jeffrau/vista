// The Save card's Drawing (src/viewer/drawing.js): the view as the older literature's plates draw a structure, in ink
// on white: spheres hatched in circles, each species darker or lighter and named in a key, bonds wider at their nearer
// ends, the cells' hidden edges dashed, polyhedra ruled where they are turned from the light.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { orthographic } from '../src/viewer/vector.js';
import { covered, drawingImage, faceInk, hatching, stipple, TONES } from '../src/viewer/drawing.js';

// Looking down −z, x to the right, y up, 10 px to the Å, the origin at (100, 100).
const view = orthographic({ centre: [0, 0, 0], origin: [100, 100], right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], scale: 10 });
const near = (x, y, tolerance) => Math.abs(x - y) < tolerance;
// (a path's points, as SVG writes them: M, L and l, and a's ends; z)
const pathPoints = d => {
  const points = [];
  let at = [0, 0];
  for (const [, kind, args] of d.matchAll(/([MLlaz])([^MLlaz]*)/g)) {
    const numbers = (args.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number), size = kind === 'a' ? 7 : 2;
    for (let n = 0; n + size <= numbers.length; n += size) {
      const [x, y] = numbers.slice(n + size - 2, n + size);
      at = kind === 'M' || kind === 'L' ? [x, y] : [Number((at[0] + x).toFixed(2)), Number((at[1] + y).toFixed(2))];
      points.push(at);
    }
  }
  return points;
};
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

test('spheres hatched in circles, darker or lighter: arcs about the middle, gap apart, each where it is darker than its tone begins at and as wide as it is darker, tapered to its ends; black white arcs on black; open one; none where the light falls, none a whole ring', () => {
  const dark = [0.6, 0.8];  // (the dark side, on the picture: away from the light, down and right)
  // (how dark, evenly with the light: 0 where it falls full on (lit 0.92), 1 on the rim on the dark side (lit −0.75))
  const darkness = R => (x, y) => { const u = x / R, v = -y / R; return (0.92 - (u * -0.45 + v * 0.6 + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * 0.66)) / 1.67; };
  const linesOf = d => [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 0 0 (-?[\d.]+) (-?[\d.]+)A[\d.]+ [\d.]+ 0 0 0 (-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 0 1 (-?[\d.]+) (-?[\d.]+)A[\d.]+ [\d.]+ 0 0 1 (-?[\d.]+) (-?[\d.]+)z/g)]
    .map(found => found.slice(1).map(Number)).map(([px, py, outer, ox, oy, qx, qy, inner, ix, iy, ex, ey]) => ({ P: [px, py], O: [ox, oy], Q: [qx, qy], I: [ix, iy], E: [ex, ey], outer, inner }));
  const R = 24, gap = R / 7.5, counts = {};
  for (const [name, tone] of Object.entries(TONES)) {
    const way = tone.white ? [-dark[0], -dark[1]] : dark, value = tone.white ? (x, y) => 1 - darkness(R)(x, y) : darkness(R), W = tone.width * gap;
    const lines = linesOf(hatching(R, tone));
    assert.equal(lines.map(({ P, O, Q, I, E }) => `M${P}A${O}A${Q}A${I}A${E}z`).length, (hatching(R, tone).match(/M/g) ?? []).length, name);  // (each line read)
    counts[name] = lines.length;
    for (const { P, O, Q, I, E, outer, inner } of lines) {
      const ring = Math.hypot(...P), along = P[0] * way[0] + P[1] * way[1], step = (R - ring) / gap - 0.55;
      // (its ring: a gap from the last, the first 0.55 gap within the rim; an interlined one's between two)
      const between = near(Math.abs(step - Math.round(step)), 0.5, 0.01), from = between ? tone.between : tone.from;
      assert.ok(near(step, Math.round(step), 0.01) || (between && tone.between !== undefined), `${name}: a ring at ${ring}`);
      assert.deepEqual(E, P);  // (closed)
      assert.ok(near(Math.hypot(...Q), ring, 0.01) && near(Q[0] * way[0] + Q[1] * way[1], along, 0.01), `${name}: its ends mirrored about its side`);
      assert.ok(near(value(...P), from, 0.01), `${name}: ${value(...P).toFixed(3)} at its end, for ${from}`);
      // (each circle through both ends and its point on its side: its middle on that side, as far from each)
      for (const [r, M] of [[outer, O], [inner, I]]) {
        assert.ok(near(M[0] * way[1] - M[1] * way[0], 0, 0.01), 'on its side');
        const c = Math.hypot(...M) - r, off = p => Math.hypot(p[0] - c * way[0], p[1] - c * way[1]);
        assert.ok(near(off(P), r, 0.02) && near(off(Q), r, 0.02), `${name}: a circle ${r} round, its ends ${off(P).toFixed(3)} and ${off(Q).toFixed(3)} from its middle`);
      }
      // (its width there: as far past where it begins as the sphere is, to the tone's width where it is darkest)
      const width = Math.hypot(...O) - Math.hypot(...I), most = value(ring * way[0], ring * way[1]), expected = W * (most - from) / (1 - from);
      assert.ok(near(width, expected, 0.03 * W), `${name}: ${width.toFixed(3)} wide, for ${expected.toFixed(3)}`);
      // (none where the light falls full on, (−0.45, −0.6) R from the middle: a dark line's ends stop short of it, a
      // white one's reach round it)
      const light = [-0.45 * R, -0.6 * R], end = Math.acos(along / ring), toLight = Math.acos((light[0] * way[0] + light[1] * way[1]) / Math.hypot(...light));
      if (!tone.white) assert.ok(end < toLight - 0.25 * R / ring || Math.abs(ring - Math.hypot(...light)) > 0.25 * R, `${name}: a line at ${ring} reaching ${end}`);
    }
    // (the middle's own dark (0.16) and light (0.84) short of where any line begins: none closes into a ring)
    assert.ok(value(0, 0) < Math.min(tone.from, tone.between ?? 1), name);
  }
  assert.ok(counts.open === 1 && counts.light >= 3 && counts.mid > counts.light && counts.dark > counts.mid + 3 && counts.black >= 3, JSON.stringify(counts));
  // The ink over the disc, at R 20 px: each crescent ∫ w ρ dφ = ρ w (2 sin φ₀ − 2 φ₀ cos φ₀) / (1 − cos φ₀), its width
  // w on its side and φ₀ the angle to its ends; black's the disc less its white arcs.
  const inkOf = tone => {
    const r = 20, cover = linesOf(hatching(r, tone)).reduce((sum, { P, O, I }) => {
      const ring = Math.hypot(...P), cosine = (P[0] * (tone.white ? -dark[0] : dark[0]) + P[1] * (tone.white ? -dark[1] : dark[1])) / ring, angle = Math.acos(cosine);
      return sum + ring * (Math.hypot(...O) - Math.hypot(...I)) * 2 * (Math.sin(angle) - angle * cosine) / (1 - cosine);
    }, 0) / (Math.PI * r * r);
    return tone.white ? 1 - cover : cover;
  };
  const inks = Object.fromEntries(Object.entries(TONES).map(([name, tone]) => [name, Number(inkOf(tone).toFixed(2))]));
  assert.ok(inks.open < inks.light && near(inks.light, 0.06, 0.011) && near(inks.mid, 0.13, 0.011) && near(inks.dark, 0.27, 0.011) && near(inks.black, 0.83, 0.011), JSON.stringify(inks));
});

test('the drawing: each species its tone, those with moments the darkest, named in a key; a bond wider at its nearer end; an arrow a band and a slim head; ink on white alone', () => {
  // Two Mn atoms with moments (species 0), one F (species 1) between them, a bond from the nearer Mn (2 Å towards the
  // eye) to F (2 Å away).
  const ball = (centre, radius, species) => ({ kind: 'ball', centre, radius, colour: '#9c7ac7', species });
  const pieces = [ball([-4, 0, 2], 1, 0), ball([4, 0, -2], 1, 0), ball([0, 0, -2], 0.7, 1),
    { kind: 'rod', a: [-4, 0, 2], b: [0, 0, -2], radius: 0.1, colour: '#b4b4b4', role: 'bond' },
    { kind: 'rod', a: [4, -2, -2], b: [4, 1.5, -2], radius: 0.06, colour: '#333333', role: 'arrow', species: 0 },
    { kind: 'cone', a: [4, 1.5, -2], b: [4, 2.5, -2], radius: 0.2, colour: '#333333', role: 'arrow', species: 0 }];
  const { svg, styles } = drawingImage({ width: 200, height: 200, view, pieces, names: ['Mn', 'F'] });
  assert.deepEqual(styles, { Mn: 'dark', F: 'light' });  // (two species: dark and light)
  // (only ink and paper)
  assert.deepEqual([...new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map(found => found[1]))].sort(), ['#111111', '#ffffff']);
  // (an atom: a white disc, its outline a band just outside its rim, the nearer the heavier: the atoms' middle size
  // 10 px, f = 10 / 16; the nearer Mn 0.6 + 1.2 of it wide, the further 0.6; each atom's arcs placed on it)
  const f = 10 / 16, rings = [...svg.matchAll(/<circle cx="([\d.]+)" cy="100" r="([\d.]+)" fill="#ffffff" stroke="#111111" stroke-width="([\d.]+)"\/>/g)].map(found => found.slice(1).map(Number));
  const [mnNear, mnFar] = [rings.find(([x]) => x === 60), rings.find(([x]) => x === 140)];
  assert.ok(near(mnNear[2], 1.8 * f, 0.01) && near(mnNear[1], 10 + 0.9 * f, 0.01), JSON.stringify(mnNear));
  assert.ok(near(mnFar[2], 0.6 * f, 0.01) && near(mnFar[1], 10 + 0.3 * f, 0.01), JSON.stringify(mnFar));
  assert.equal([...svg.matchAll(/<use xlink:href="#m0" x="(60|140)" y="100"\/>/g)].length, 2);
  assert.equal([...svg.matchAll(/<use xlink:href="#m1" x="100" y="100"\/>/g)].length, 1);
  // (the bond: a band from where it leaves the Mn to where it meets the F, wider at the Mn's end, nearer the eye)
  const band = [...svg.matchAll(/<path d="M([-\d. L]+)z" fill="#111111"\/>/g)].map(found => found[1].split('L').map(p => p.split(' ').map(Number))).find(points => points[0][0] < 100);
  const [atMn, atF] = [Math.hypot(band[0][0] - band[3][0], band[0][1] - band[3][1]), Math.hypot(band[1][0] - band[2][0], band[1][1] - band[2][1])];
  assert.ok(atMn > 2 * atF && atF > 0.5 * f, `${atMn} at the Mn, ${atF} at the F`);
  // (under it a white margin, short of its ends)
  assert.match(svg, /<path d="M[-\d. ]+L[-\d. ]+" stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M[-\d. L]+z" fill="#111111"\/>/);
  // (the arrow: its shaft a band 0.75 as wide as it is (0.06 Å round, 10 px to the Å: 0.9 px), hidden where it goes
  // through its atom, each piece on a white margin; its head a slim triangle 0.75 of its radius across each way)
  assert.match(svg, /stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M140\.45 120L140\.45 109\.98L139\.55 109\.98L139\.55 120z" fill="#111111"\/>/);
  assert.match(svg, /stroke="#ffffff" stroke-width="[\d.]+"\/><path d="M140\.45 90\.02L140\.45 85L139\.55 85L139\.55 90\.02z" fill="#111111"\/>/);
  // (side on, its cone's outline a triangle from its base to its tip; its white margin along its two sides alone, not
  // across its base, where the shaft meets it)
  const head = /<path d="M(?:138\.5 85L140 75L141\.5|141\.5 85L140 75L138\.5) 85" fill="none" stroke="#ffffff" stroke-width="[\d.]+" stroke-linejoin="round"\/><path d="([^"]+)" fill="#111111"\/>/.exec(svg);
  assert.ok(head, 'the head and its margin');
  assert.deepEqual(pathPoints(head[1]).map(p => p.join(' ')).sort(), ['138.5 85', '140 75', '141.5 85']);
  // (the key: a small atom of each, its tone, its name in italic, the darkest first)
  const key = /<g id="key">([\s\S]*?)<\/g>/.exec(svg)[1];
  assert.deepEqual([...key.matchAll(/font-style="italic" fill="#111111">([^<]+)</g)].map(found => found[1]), ['Mn', 'F']);
  assert.deepEqual([...key.matchAll(/<use xlink:href="#(k\d)"/g)].map(found => found[1]), ['k0', 'k1']);
});

test('an arrow\'s head foreshortened: its cone\'s outline, its base round as the eye sees it, not a flat triangle as wide; its margin not across its shaft', () => {
  // An arrow turned 60 degrees from the picture towards the eye: its shaft 2 Å from the origin, its head 1 Å, 0.4 Å
  // round (drawn 0.75 of that: 3 px). On the picture the head's base at (100, 90), its tip at (100, 85); its base an
  // ellipse 3 px across and 3 sin 60 = 2.6 px along, round behind its middle, where a flat triangle's ended at it.
  const d = [0, 0.5, Math.sqrt(3) / 2], at = k => d.map(x => k * x);
  const arrow = (a, b, c) => [{ kind: 'rod', a, b, radius: 0.06, colour: '#333333', role: 'arrow' }, { kind: 'cone', a: b, b: c, radius: 0.4, colour: '#333333', role: 'arrow' }];
  const { svg } = drawingImage({ width: 200, height: 200, view, pieces: arrow([0, 0, 0], at(2), at(3)) });
  const head = /<path d="([^"]+)" fill="none" stroke="#ffffff" stroke-width="1\.4" stroke-linejoin="round"\/><path d="([^"]+)" fill="#111111"\/>/.exec(svg);
  assert.ok(head, svg);
  const radii = [...head[2].matchAll(/a([\d.]+) ([\d.]+) /g)].map(found => [Number(found[1]), Number(found[2])].sort((p, q) => q - p));
  assert.ok(radii.length > 0 && radii.every(([rx, ry]) => near(rx, 3, 0.02) && near(ry, 3 * Math.sqrt(3) / 2, 0.02)), JSON.stringify(radii));
  const margin = pathPoints(head[1]), tip = [100, 85];
  assert.ok(margin.some(([x, y]) => near(x, tip[0], 0.01) && near(y, tip[1], 0.01)) && Math.max(...margin.map(p => p[1])) > 91.5, JSON.stringify(margin));
  // (its margin open where the shaft leaves it: the shaft 1.3 px wide (its least), from (100, 90) down; no point of the
  // margin within 0.65 + 1.2 px of its line, nor any step of it across that line, behind the base or within 1.2 px)
  assert.ok(!head[1].includes('z'));
  assert.ok(margin.every(([x, y]) => !(y > 88.8 && Math.abs(x - 100) < 1.85)), JSON.stringify(margin));
  const runs = head[1].split('M').filter(Boolean).map(run => pathPoints(`M${run}`));
  for (const run of runs) for (let n = 1; n < run.length; n++) {
    const [[x1, y1], [x2, y2]] = [run[n - 1], run[n]];
    if ((x1 - 100) * (x2 - 100) < 0) assert.ok(y1 + (y2 - y1) * (100 - x1) / (x2 - x1) < 88.8, JSON.stringify(run));
  }
  // Seen end on, pointing at the eye: a disc 3 px round, the tip within it, its margin all round (the shaft behind).
  const { svg: endOn } = drawingImage({ width: 200, height: 200, view, pieces: arrow([0, 0, 0], [0, 0, 2], [0, 0, 3]) });
  const disc = /<path d="([^"]+)" fill="none" stroke="#ffffff" stroke-width="1\.4" stroke-linejoin="round"\/><path d="([^"]+)" fill="#111111"\/>/.exec(endOn);
  assert.ok(disc && disc[1].endsWith('z'), endOn);
  const round = [...disc[2].matchAll(/a([\d.]+) ([\d.]+) /g)].map(found => [Number(found[1]), Number(found[2])]);
  assert.ok(round.length > 0 && round.every(([rx, ry]) => near(rx, 3, 0.02) && near(ry, 3, 0.02)), JSON.stringify(round));
});

test('the drawing: the cells\' edges dashed where the box hides them; a polyhedron\'s face ruled as heavily as the atoms\' light leaves it dark, evenly; a plane finely ruled', () => {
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
  // A polyhedron's face, lit as the atoms are (from (−0.45, 0.6, 0.66) in the view's frame: up and left, before the
  // picture): ruled across, 2.8 px apart (f 1, no atoms), its lines 0.3 of the gap times how dark it is, (0.92 − lit) /
  // 1.67, as the atoms' hatching takes it. Facing the light: none; neither its colour nor how opaque it is counts.
  const facing = normal => {  // (a triangle square to `normal` through (0, 0, 0), its corners anticlockwise round it)
    const u = [normal[1], -normal[0], 0].map(x => x / Math.hypot(normal[0], normal[1])), w = [normal[1] * u[2] - normal[2] * u[1], normal[2] * u[0] - normal[0] * u[2], normal[0] * u[1] - normal[1] * u[0]];
    return [[0, 0], [3, 0], [0, 3]].map(([s, t]) => [0, 1, 2].map(i => s * u[i] + t * w[i]));
  };
  const face = (normal, opacity = 1, colour = '#ffffff') => drawingImage({ width: 200, height: 200, view, pieces: [{ kind: 'face', points: facing(normal), colour, opacity, role: 'polyhedron' }] }).svg;
  const ruling = svg => { const found = /<path d="([^"]+)" stroke="#111111" stroke-width="([\d.]+)"\/>/.exec(svg); return found ? { ys: [...found[1].matchAll(/M[-\d.]+ ([-\d.]+)L/g)].map(m => Number(m[1])), width: Number(found[2]) } : null; };
  const sun = [-0.45, 0.6, 0.66].map(x => x / Math.hypot(0.45, 0.6, 0.66)), lit = face(sun);
  assert.equal(ruling(lit), null);
  assert.match(lit, /<path d="M[-\d. L]+z" fill="#ffffff"\/>/);  // (opaque: white)
  const away = [0.6, -0.48, 0.64], darkness = (0.92 - (-0.45 * away[0] + 0.6 * away[1] + 0.66 * away[2])) / 1.67;
  const dark = face(away, 0.3), { ys, width } = ruling(dark);
  assert.ok(ys.length >= 5 && ys.every((y, n) => n === 0 || near(y - ys[n - 1], 2.8, 0.02)), JSON.stringify(ys));
  assert.ok(near(width, 0.3 * darkness * 2.8, 0.006), `${width} wide, for ${0.3 * darkness * 2.8}`);
  assert.ok(!/fill="#ffffff"\/>/.test(dark.split('<g id="drawing">')[1]));  // (seen through: no white)
  assert.equal(ruling(face(away, 1, '#000000')).width, width);  // (black, opaque: the same)
  // (turned from the light little by little, its lines heavier little by little: no jump from none to many)
  const widths = Array.from({ length: 41 }, (_, n) => {
    const t = n / 40 * 0.55 * Math.PI, axis = [0.8, 0.6, 0];  // (turned about an axis square to the light)
    const c = Math.cos(t), s = Math.sin(t), k = [axis[1] * sun[2] - axis[2] * sun[1], axis[2] * sun[0] - axis[0] * sun[2], axis[0] * sun[1] - axis[1] * sun[0]];
    const across = (axis[0] * sun[0] + axis[1] * sun[1]) * (1 - c);
    return ruling(face(sun.map((v, i) => v * c + k[i] * s + axis[i] * across)))?.width ?? 0;
  });
  assert.ok(widths.every((w, n) => n === 0 || (w >= widths[n - 1] - 0.005 && w - widths[n - 1] < 0.15)), JSON.stringify(widths));
  assert.ok(widths[0] === 0 && widths.at(-1) > 0.4, JSON.stringify(widths));
  const square = { right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1] };
  assert.ok(near(faceInk([0, 0, 1], square), 0.3 * (0.92 - 0.66) / 1.67, 1e-9));  // (square to the eye: 0.047)
  assert.equal(faceInk([0.6, -0.8, 0], square), 0.3);  // (the light grazing it from behind: the most)
  assert.equal(faceInk(sun, square), 0);
  const plane = drawingImage({ width: 200, height: 200, view, pieces: [{ kind: 'face', points: [[-3, -3, 0], [3, -3, 0], [3, 3, 0]], colour: '#8c8c8c', opacity: 0.1, role: 'plane' }] }).svg;
  assert.match(plane, /stroke="#111111" stroke-width="\.35"/);
});
