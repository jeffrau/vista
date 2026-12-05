// The Save card's Drawing (src/viewer/drawing.js): the view as the older literature's plates draw a structure, in ink
// on white: spheres hatched in circles, each species darker or lighter and named in a key, bonds wider at their nearer
// ends, the cells' hidden edges dashed, polyhedra ruled where they are turned from the light.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { orthographic } from '../src/viewer/vector.js';
import { covered, darkness, drawingImage, faceInk, flatInk, hatching, marks, printWeight, stipple, TONES } from '../src/viewer/drawing.js';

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
  // (the key: a small atom of each, its tone, its name upright (the user's, 5 December), the darkest first)
  const key = /<g id="key">([\s\S]*?)<\/g>/.exec(svg)[1];
  assert.deepEqual([...key.matchAll(/<text [^>]+>([^<]+)</g)].map(found => found[1]), ['Mn', 'F']);
  assert.doesNotMatch(key, /italic/);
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

test('the Drawing printed: a face\'s lines spread as its tone needs, every third at the most, the least line there', () => {
  // The first drawing's scene (f 0.625) a page wide (k 1, the least line 0.489 px): the grid 1.75 px. A face of ink
  // 0.083, its lines 0.145 px, would keep every fourth (7 px apart): every third, 5.25 px, the least line, 0.489 (the
  // user's, 5 December: "Flat hatching at this spacing is not really hatching"; "There should be a cap"). One of 0.158,
  // 0.276 px: every second, 3.5 px apart, 0.552 wide, as before.
  const ball = (centre, radius, species) => ({ kind: 'ball', centre, radius, colour: '#9c7ac7', species });
  const face = (s, x) => { const u = [0, 1, s].map(v => v / Math.hypot(1, s)); return { kind: 'face', role: 'polyhedron', colour: '#888', opacity: 0.5,
    points: [[0, 0], [12, 0], [12, 12], [0, 12]].map(([a, b]) => [x + a, -30 + b * u[1], b * u[2]]) }; };
  const pieces = [ball([-4, 0, 2], 1, 0), ball([4, 0, -2], 1, 0), ball([0, 0, -2], 0.7, 1), face(0.3, -30), face(1, 10)];
  const { svg } = drawingImage({ width: 986, height: 728, view, pieces, names: ['Mn', 'F'], size: 'page' });
  const ruled = [...svg.matchAll(/<path d="((?:M[-\d. ]+L[-\d. ]+)+)" stroke="#111111" stroke-width="([\d.]+)"\/>/g)].map(found => {
    const ys = [...found[1].matchAll(/M[-\d.]+ ([-\d.]+)/g)].map(m => Number(m[1])).sort((p, q) => p - q);
    return { x: Number(/M([-\d.]+)/.exec(found[1])[1]), wide: Number(found[2]), apart: ys[1] - ys[0], count: ys.length };
  }).filter(face => face.count > 2).sort((p, q) => p.x - q.x);
  assert.equal(ruled.length, 2, JSON.stringify(ruled));
  assert.ok(near(ruled[0].apart, 5.25, 0.02) && near(ruled[0].wide, 0.49, 0.01), JSON.stringify(ruled));
  assert.ok(near(ruled[1].apart, 3.5, 0.02) && near(ruled[1].wide, 0.55, 0.01), JSON.stringify(ruled));
});

test('a line\'s white margin to its ends; at a corner, short only as far as clears the lines that meet there', () => {
  // Three lines 0.8 px wide from the middle (f 1, the margin 0.7 px either side, so 1.1 from the line's middle): along
  // x, 50 px; up the picture; towards the eye (seen end on). The first's margin from 0.4 px out (half the one up the
  // picture, square to it) to its far end, 150 (the user's, 5 December: "The white outline of the cell seems to stop":
  // it had stopped 2 f short of each end, 102 to 148). At 60 degrees instead: 1.1 cot 60 + 0.4 / sin 60 = 1.1 px out.
  const line = b => ({ kind: 'line', a: [0, 0, 0], b, colour: '#111111', width: 1 });
  const margins = svg => [...svg.matchAll(/<path d="M([\d.]+) 100L([\d.]+) 100" stroke="#ffffff"/g)].map(found => found.slice(1).map(Number));
  const square = margins(drawingImage({ width: 200, height: 200, view, pieces: [line([5, 0, 0]), line([0, 5, 0]), line([0, 0, 5])] }).svg);
  assert.ok(square.length === 1 && near(square[0][0], 100.4, 0.01) && near(square[0][1], 150, 0.01), JSON.stringify(square));
  const sixty = margins(drawingImage({ width: 200, height: 200, view, pieces: [line([5, 0, 0]), line([2.5, 5 * Math.sin(Math.PI / 3), 0])] }).svg);
  assert.ok(sixty.length === 1 && near(sixty[0][0], 100 + 1.1 / Math.tan(Math.PI / 3) + 0.4 / Math.sin(Math.PI / 3), 0.01) && near(sixty[0][1], 150, 0.01), JSON.stringify(sixty));
});

test('a bond\'s white margin: none within the atoms it joins, up to their outlines, so that each outline is whole where the bond leaves it', () => {
  // From an atom at the middle (10 px round, the further: its outline 0.6 f = 0.375 px) to one 3 Å along and 3 nearer
  // (its outline 1.8 f = 1.125 px): the bond leaves the first at 7 px from its middle, within its picture; its margin
  // from its outline, 110.38, to the second's, 118.88 (the user's, 5 December: "how thick that white thing is around
  // the bond and how it goes over the atom, and it doesn't even go to the end": it had begun 2 f past the bond's end,
  // 108.24, across the outline), 0.7 f = 0.44 px either side of it.
  const pieces = [{ kind: 'ball', centre: [0, 0, 0], radius: 1, colour: '#9c7ac7', species: 0 }, { kind: 'ball', centre: [3, 0, 3], radius: 1, colour: '#9c7ac7', species: 0 },
    { kind: 'rod', a: [0, 0, 0], b: [3, 0, 3], radius: 0.15, colour: '#888', role: 'bond' }];
  const { svg } = drawingImage({ width: 200, height: 200, view, pieces });
  const found = /<path d="M([\d.]+) 100L([\d.]+) 100" stroke="#ffffff" stroke-width="([\d.]+)"\/><path d="([^"]+)" fill="#111111"\/>/.exec(svg);
  assert.ok(found, svg.slice(0, 800));
  const [from, to, width] = found.slice(1, 4).map(Number), band = pathPoints(found[4]);
  assert.ok(near(from, 110.38, 0.01) && near(to, 118.88, 0.01) && band[0][0] < 107.5, found[0]);
  // (as wide as the bond at its wider end, and 0.44 px either side)
  const wide = Math.max(Math.abs(band[0][1] - band[3][1]), Math.abs(band[1][1] - band[2][1]));
  assert.ok(near(width, wide + 2 * 0.7 * 0.625, 0.015), `${width} for ${wide}`);
});

test('an arrow turned away from the eye, its shaft painted after its head: the shaft\'s white margin stops short of the head, none within it', () => {
  // Up the picture and 60 degrees away from the eye, from an atom 8 px round (f 0.6): the head's base 3 px round, seen
  // 2.6 px deep, its middle at y 85, its nearest point at 87.6; the margin (0.7 f = 0.42 px) stops that much past it,
  // 88.02 (it had stopped 2 f short of the base's middle, 86.2: 1.4 px within the head, white either side of the shaft).
  const t = Math.PI / 3, at = s => [0, s * Math.cos(t), -s * Math.sin(t)];
  const pieces = [{ kind: 'ball', centre: [0, 0, 0], radius: 0.8, colour: '#9c7ac7', species: 0 },
    { kind: 'rod', a: [0, 0, 0], b: at(3), radius: 0.12, colour: '#333', role: 'arrow', species: 0 },
    { kind: 'cone', a: at(3), b: at(4.2), radius: 0.4, colour: '#333', role: 'arrow', species: 0 }];
  for (const fill of ['hatching', 'stipple']) {
    const { svg } = drawingImage({ width: 200, height: 200, view, pieces, fill });
    const head = svg.indexOf('stroke-linejoin="round"/><path'), found = /<path d="M100 ([\d.]+)L100 ([\d.]+)" stroke="#ffffff"/.exec(svg);
    // (and from the atom's outline: its picture 8 px round and its outline, f (0.6 + 1.2 · 0.5) = 0.72 px, out to 91.28)
    assert.ok(found && near(Number(found[1]), 100 - 8 - 0.72, 0.02), `${fill}: ${found?.[0]}`);
    assert.ok(head > 0 && found && found.index > head, fill);  // (the head first)
    assert.ok(near(Number(found[2]), 85 + 3 * Math.sin(t) + 0.42, 0.02), `${fill}: ${found[0]}`);
  }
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

test('the Drawing\'s Shading and Fill: stippled, each tone dots as dark as its lines and where they are; flat, each species ruled or dotted evenly, its tint\'s ink', () => {
  const R = 20, gap = R / 7.5, dark = (x, y) => darkness(x, y, R);
  const nearest = dots => dots.map((p, i) => Math.min(...dots.filter((_, j) => j !== i).map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))));
  const dotted = made => made.map(element => dotsOf(/ d="([^"]*)"/.exec(element)[1]));
  // Gradient, Stipple: three of each (placed in turn), unlike; as many dots (0.5 px round) as cover as much of the disc
  // as the tone's arcs do (0.06, 0.13, 0.27; black's white 0.17), within 0.02; each where the tone's lines are
  // (darker than where they begin; black's white, lighter); open's at its rim alone. None on another but at the
  // darkest (0.6 px apart; light and open's none touching, 1 px less 0.1 for their rounding).
  const hatched = { light: 0.06, mid: 0.13, dark: 0.27, black: 0.83 }, inks = {};
  for (const [name, tone] of Object.entries(TONES)) {
    const made = marks(name, R, 'x', 1, { dots: true }), [dots, other] = dotted(made);
    assert.equal(made.length, 3, name);
    assert.notDeepEqual(dots, other, name);
    assert.match(made[0], tone.white ? /stroke="#ffffff"/ : /stroke="#111111"/);
    const ink = dots.length * Math.PI * 0.25 / (Math.PI * R * R);
    inks[name] = tone.white ? 1 - ink : ink;
    if (hatched[name] !== undefined) assert.ok(near(inks[name], hatched[name], 0.02), `${name}: ${inks[name].toFixed(3)}`);
    const shades = dots.map(([x, y]) => dark(x, y));
    if (tone.white) assert.ok(Math.max(...shades) <= 1 - tone.from + 0.03, `${name}: ${Math.max(...shades)}`);
    else assert.ok(Math.min(...shades) >= tone.from - 0.03, `${name}: ${Math.min(...shades)}`);
    if (tone.rings) assert.ok(dots.every(([x, y]) => Math.hypot(x, y) >= R - 1.1 * gap), name);
    assert.ok(Math.min(...nearest(dots)) >= (name === 'light' || name === 'open' ? 0.95 : 0.6), `${name}: ${Math.min(...nearest(dots))}`);
  }
  assert.ok(inks.open < inks.light, JSON.stringify(inks));
  // Flat, Stipple: dots spread evenly, as many as cover the tint's ink (light 0.1, mid 0.26, dark 0.42) of the disc
  // within R − 0.75, within 0.01; as many in its left half as its right, within 15 %; none touching. Open and black
  // none (a white disc, a black one).
  for (const name of ['light', 'mid', 'dark']) {
    const [dots] = dotted(marks(name, R, 'x', 1, { flat: true, dots: true }));
    const ink = dots.length * Math.PI * 0.25 / (Math.PI * R * R), left = dots.filter(([x]) => x < 0).length;
    assert.ok(near(ink, flatInk(name) * ((R - 0.75) / R) ** 2, 0.01), `${name}: ${ink.toFixed(3)}`);
    assert.ok(Math.abs(left - (dots.length - left)) < 0.15 * dots.length / 2, `${name}: ${left} of ${dots.length}`);
    assert.ok(Math.min(...nearest(dots)) >= 0.95, name);
  }
  assert.deepEqual([flatInk('light'), flatInk('mid'), flatInk('dark')].map(x => Number(x.toFixed(2))), [0.1, 0.26, 0.42]);
  for (const name of ['open', 'black']) for (const dots of [false, true]) assert.deepEqual(marks(name, R, 'x', 1, { flat: true, dots }), [], name);
  // Flat, Hatching: light ruled one way (/), 2 gaps apart, 0.2 of a gap wide; mid 1 gap apart, 0.26; dark ruled both
  // ways (/ and \), 0.24.
  const lines = element => [...element.matchAll(/M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g)].map(found => found.slice(1).map(Number));
  const across = ([x1, y1, x2, y2]) => { const L = Math.hypot(x2 - x1, y2 - y1), [ux, uy] = [(x2 - x1) / L, (y2 - y1) / L]; return { way: Math.round(Math.atan2(uy, ux) * 180 / Math.PI), off: x1 * -uy + y1 * ux }; };
  for (const [name, apart, wide, ways] of [['light', 2, 0.2, [-45]], ['mid', 1, 0.26, [-45]], ['dark', 1, 0.24, [-45, 45]]]) {
    const [made] = marks(name, R, 'x', 1, { flat: true });
    assert.match(made, ways.length > 1 ? /^<g id="x">/ : /^<path id="x" /);
    for (const width of made.matchAll(/stroke-width="([\d.]+)"/g)) assert.ok(near(Number(width[1]), wide * gap, 0.006), `${name}: ${width[1]}`);
    const ruled = lines(made).map(across);
    assert.deepEqual([...new Set(ruled.map(line => Math.abs(line.way) === 135 ? line.way + (line.way > 0 ? -180 : 180) : line.way))].sort((p, q) => p - q), ways, name);
    const offs = ruled.filter(line => line.way === ruled[0].way).map(line => line.off).sort((p, q) => p - q);
    for (let n = 1; n < offs.length; n++) assert.ok(near(offs[n] - offs[n - 1], apart * gap, 0.02), `${name}: ${offs[n] - offs[n - 1]}`);
  }
});

test('the Drawing stippled: a polyhedron\'s face dotted evenly, as many as cover as much as its lines would, clear of its edges; none where the light falls full on; none kept back where the order cuts it', () => {
  // A triangle 6 Å round its middle, square to n = (0.45, −0.6, 0.66) (the light's way turned about the eye's): lit
  // −0.13, dark (0.92 + 0.13) / 1.67 = 0.63, its lines 0.3 of that of the gap: 0.19 of the face.
  const face = n => {
    const length = Math.hypot(...n), m = n.map(x => x / length), u = [m[1], -m[0], 0].map(x => x / Math.hypot(m[0], m[1]));
    const w = [m[1] * u[2] - m[2] * u[1], m[2] * u[0] - m[0] * u[2], m[0] * u[1] - m[1] * u[0]];
    const at = (a, b) => [0, 1, 2].map(k => a * u[k] + b * w[k]);
    return { kind: 'face', role: 'polyhedron', points: [at(6, 0), at(-3, 5.2), at(-3, -5.2)], colour: '#c0a0d0', opacity: 1 };
  };
  const n = [0.45, -0.6, 0.66], ink = faceInk(n.map(x => x / Math.hypot(...n)), view);
  assert.ok(near(ink, 0.188, 0.002), String(ink));
  const { svg } = drawingImage({ width: 200, height: 200, view, pieces: [face(n)], fill: 'stipple' });
  const found = /<path d="M([-\d. L]+)z" fill="#ffffff"\/><path d="([^"]+)" stroke="#111111" stroke-width="1" stroke-linecap="round" fill="none"\/>/.exec(svg);
  assert.ok(found, svg.slice(0, 600));
  const corners = found[1].split('L').map(p => p.split(' ').map(Number)), dots = dotsOf(found[2]);
  const area = Math.abs(corners.reduce((sum, p, i) => { const q = corners[(i + 1) % 3]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  // (as many as cover 0.19 of it less a margin of 0.75 px round its edges (its perimeter times that), within 10 %)
  const perimeter = corners.reduce((sum, p, i) => sum + Math.hypot(corners[(i + 1) % 3][0] - p[0], corners[(i + 1) % 3][1] - p[1]), 0);
  const expected = ink * (area - 0.75 * perimeter) / (Math.PI * 0.25);
  assert.ok(Math.abs(dots.length - expected) < 0.1 * expected, `${dots.length} dots for ${expected.toFixed(0)}`);
  // (each within it, 0.75 px from its edges less 0.05 for rounding)
  const sign = Math.sign((corners[1][0] - corners[0][0]) * (corners[2][1] - corners[0][1]) - (corners[1][1] - corners[0][1]) * (corners[2][0] - corners[0][0]));
  for (const [x, y] of dots) for (let i = 0; i < 3; i++) {
    const [p, q] = [corners[i], corners[(i + 1) % 3]], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    assert.ok(sign * ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / L >= 0.7, `${x} ${y}`);
  }
  // (none touching: each at least √(0.63 π 0.25 / 0.19) = 1.61 px from the next, less 0.1 for rounding)
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) assert.ok(Math.hypot(dots[i][0] - dots[j][0], dots[i][1] - dots[j][1]) >= 1.51);
  // (the same each time; ruled, lines as before; turned to the light, neither)
  assert.equal(drawingImage({ width: 200, height: 200, view, pieces: [face(n)], fill: 'stipple' }).svg, svg);
  assert.doesNotMatch(drawingImage({ width: 200, height: 200, view, pieces: [face(n)] }).svg, /stroke-linecap="round"/);
  const lit = drawingImage({ width: 200, height: 200, view, pieces: [face([-0.45, 0.6, 0.66])], fill: 'stipple' }).svg;
  assert.doesNotMatch(lit, /stroke-linecap="round"/);
  // A face cut in two by another's plane (the order's: the lit one first, so that it cuts the other): its dots spread
  // over the whole and shared, none kept back from the cut, where there is no edge (the user's, 5 December: "Error in
  // FeF3 stipple, white gap"). The two squares 12 Å across through the middle, square to n and to the light; the cut
  // y = 0.75 x, on the picture through (100, 100) square to (0.6, 0.8). Within 1 px of it as many dots as in a strip
  // 2 px wide elsewhere (3 to 5 px from it), within 20 % (kept 0.75 px back each side, 40 for 73).
  const square = normal => { const z = (x, y) => -(normal[0] * x + normal[1] * y) / normal[2]; return { kind: 'face', role: 'polyhedron', points: [[-6, -6], [6, -6], [6, 6], [-6, 6]].map(([x, y]) => [x, y, z(x, y)]), colour: '#888', opacity: 0.5 }; };
  const cut = drawingImage({ width: 200, height: 200, view, pieces: [square([-0.45, 0.6, 0.66]), square(n)], fill: 'stipple' }).svg;
  const pieces = [...cut.matchAll(/<path d="([^"]+)" stroke="#111111" stroke-width="1" stroke-linecap="round" fill="none"\/>/g)].map(found => dotsOf(found[1]));
  assert.equal(pieces.length, 2);
  const off = ([x, y]) => Math.abs((x - 100) * 0.6 + (y - 100) * 0.8), all = pieces.flat();
  const [onCut, elsewhere] = [all.filter(p => off(p) < 1).length, all.filter(p => off(p) >= 3 && off(p) < 5).length / 2];
  assert.ok(onCut > 0.8 * elsewhere, `${onCut} dots along the cut, ${elsewhere} elsewhere`);
});

test('the Drawing\'s Size: a page or a column wide, its marks heavier to print, none under 0.25 pt; the screen\'s as before', () => {
  // A column (8.6 cm, 243.8 pt) of a picture 986 px wide: a pixel 0.247 pt; the marks 0.5 / 0.247 = 2.02 times as
  // heavy, so that one of the screen's pixels prints at 0.5 pt; no ruled line under 0.25 pt, 1.01 px. A page (17.8 cm)
  // 0.49 px, the marks as they are (0.98, at least 1). The screen's none.
  const weigh = (width, size) => Object.values(printWeight(width, size)).map(v => (typeof v === 'number' ? Number(v.toFixed(3)) : v));
  assert.deepEqual(weigh(986, 'column'), [2.022, 1.011, 8.6]);
  assert.deepEqual(weigh(986, 'page'), [1, 0.489, 17.8]);
  assert.deepEqual(weigh(986, 'screen'), [1, 0, null]);
  assert.deepEqual(weigh(1600, 'column').slice(0, 2), [3.282, 1.641]);
  // The first drawing's scene on a picture 986 by 728 px (f 10 / 16), and a polyhedron's face turned 45 degrees up from
  // the eye (normal (0, −1, 1) / √2: lit 0.04, dark 0.53, its lines 0.158 of the grid), the axes' corner and a letter
  // of it, a label.
  const ball = (centre, radius, species) => ({ kind: 'ball', centre, radius, colour: '#9c7ac7', species });
  const face = { kind: 'face', role: 'polyhedron', points: [[10, -25, -25], [30, -25, -25], [30, -5, -5], [10, -5, -5]], colour: '#888', opacity: 0.5 };
  const pieces = [ball([-4, 0, 2], 1, 0), ball([4, 0, -2], 1, 0), ball([0, 0, -2], 0.7, 1), face, { kind: 'line', flat: [[52, 676], [82, 676]], colour: '#111111', width: 1 }];
  const texts = [{ x: 94, y: 681, text: 'a', size: 16, italic: true, corner: true }, { x: 300, y: 105.44, text: 'Mn1', size: 16 }];
  const draw = size => drawingImage({ width: 986, height: 728, view, pieces, texts, names: ['Mn', 'F'], size }).svg;
  const [screen, column] = [draw('screen'), draw('column')], k = 0.5 / (8.6 / 2.54 * 72 / 986), least = 0.25 / (8.6 / 2.54 * 72 / 986);
  assert.equal(screen, drawingImage({ width: 986, height: 728, view, pieces, texts, names: ['Mn', 'F'] }).svg);
  // (its size in cm, the picture the same)
  assert.match(column, /viewBox="0 0 986 728" width="8\.6cm" height="6\.35cm"/);
  assert.match(screen, /viewBox="0 0 986 728" width="986" height="728"/);
  // (each atom's outline k times as heavy)
  const outlines = svg => [...svg.matchAll(/<circle cx="(60|140)" cy="100" r="[\d.]+" fill="#ffffff" stroke="#111111" stroke-width="([\d.]+)"\/>/g)].map(found => Number(found[2])).sort((p, q) => p - q);
  outlines(column).forEach((w, n) => assert.ok(near(w, k * outlines(screen)[n], 0.01), `${w} for ${outlines(screen)[n]}`));
  // (the face's lines: on the screen 2.8 f = 1.75 px apart, 0.28 wide; a column's every second of its grid (1.75 k
  // apart), twice as wide as its own (0.56), 1.12 px, over the least, the ink the same)
  const ruling = svg => { const found = /<path d="((?:M[-\d. ]+L[-\d. ]+)+)" stroke="#111111" stroke-width="([\d.]+)"\/>/.exec(svg); const ys = [...found[1].matchAll(/M[-\d.]+ ([-\d.]+)/g)].map(m => Number(m[1])).sort((p, q) => p - q); return { wide: Number(found[2]), apart: ys[1] - ys[0] }; };
  const [fine, printed] = [ruling(screen), ruling(column)];
  assert.ok(near(fine.apart, 1.75, 0.02) && near(fine.wide, 0.28, 0.01), JSON.stringify(fine));
  assert.ok(near(printed.apart, 2 * 1.75 * k, 0.03) && printed.wide >= least && near(printed.wide / printed.apart, fine.wide / fine.apart, 0.004), JSON.stringify(printed));
  // (the key's atoms and names k times as large; the corner's arrow from k times as far from the corner, k times as
  // long, its letter too; the label k times as large about its middle)
  assert.match(column, new RegExp(`<circle cx="[\\d.]+" cy="[\\d.]+" r="${(7 * k).toFixed(2).replace(/0$/, '')}" fill="#ffffff" stroke="#111111" stroke-width="2\\.02"/>`));
  assert.match(column, /font-size="30\.33" fill="#111111">Mn</);
  assert.match(column, new RegExp(`<path d="M${(52 * k).toFixed(2).replace(/0$/, '')} ${(728 - 52 * k).toFixed(2).replace(/0$/, '')}L`));
  assert.match(column, new RegExp(`<text x="${(94 * k).toFixed(2).replace(/0$/, '')}" y="[\\d.]+" font-size="32\\.36" fill="#111111" text-anchor="middle" font-style="italic">a</text>`));
  const label = /<text x="300" y="([\d.]+)" font-size="32\.36"[^>]*>Mn1</.exec(column);
  assert.ok(label && near(Number(label[1]), 100 + 0.34 * 16 * k, 0.02), label?.[0]);
  // (and a second label 16 px under it, not overlapping on the screen: grown, they would; moved apart, 1.2 of the size
  // k times as large, and a hundredth of a pixel, between their middles, half each)
  const pair = [{ x: 300, y: 105.44, text: 'Mn1', size: 16 }, { x: 300, y: 121.44, text: 'Mn2', size: 16 }];
  const baselines = svg => [...svg.matchAll(/<text x="300" y="([\d.]+)"[^>]*>Mn[12]</g)].map(found => Number(found[1]));
  assert.deepEqual(baselines(drawingImage({ width: 986, height: 728, view, pieces, texts: pair, names: ['Mn', 'F'] }).svg), [105.44, 121.44]);
  const [upper, lower] = baselines(drawingImage({ width: 986, height: 728, view, pieces, texts: pair, names: ['Mn', 'F'], size: 'column' }).svg);
  assert.ok(near(lower - upper, 1.2 * 16 * k + 0.01, 0.02) && near((upper + lower) / 2, 113.44 - 0.34 * 16 + 0.34 * 16 * k, 0.02), `${upper} ${lower}`);
  // (a white margin along a cell's edge as on the screen, 0.7 f = 0.44 px, not k times: 1.01 px a column wide, the least
  // line (the user's, 5 December: "The white outlines seem a little aggressive in column mode"); Mn3Ge's (f 1.5)
  // 1.05 px, where it had been 3.34)
  const edge = { kind: 'line', role: 'cell', a: [-12, 6, 4], b: [12, 6, 4] };
  const margins = svg => [...svg.matchAll(/stroke="#ffffff" stroke-width="([\d.]+)"\/><path d="M[-\d. ]+L[-\d. ]+" stroke="#111111" stroke-width="([\d.]+)"\/>/g)].map(found => (Number(found[1]) - Number(found[2])) / 2);
  const [onScreen, inColumn] = ['screen', 'column'].map(size => margins(drawingImage({ width: 986, height: 728, view, pieces: [...pieces, edge], texts, names: ['Mn', 'F'], size }).svg));
  assert.ok(onScreen.length === 1 && near(onScreen[0], 0.7 * 0.625, 0.01), JSON.stringify(onScreen));
  assert.ok(inColumn.length === 1 && near(inColumn[0], least, 0.01), JSON.stringify(inColumn));
  // (stippled, its dots k times as large)
  assert.match(drawingImage({ width: 986, height: 728, view, pieces, texts, names: ['Mn', 'F'], size: 'column', fill: 'stipple' }).svg, /stroke-width="2\.02" stroke-linecap="round"/);
});

test('where a face meets an atom it cuts, a line: the arc of its plane\'s circle within the face, on the piece before it; none where the plane goes on past the face', () => {
  // (the user's, 5 December, of opaque polyhedra: "the thing associated with the polyhedral shape terminates at a
  // sphere, but it doesn't draw a little line"). An atom of radius 2 at the origin, a polyhedron's corner: a face from
  // it to (8, ±2, 4), coming towards the eye, its plane through the atom's middle. The plane's circle within the face:
  // ±12.6° (atan(2 / √80)) about (2, 0, 1) / √5 · 2, on the picture (117.9, 100) and (117.44, 100 ∓ 4.36), turned to
  // the eye (z > 0); a line there, just outside the atom's piece before the face.
  const ball = { kind: 'ball', centre: [0, 0, 0], radius: 2, colour: '#9c7ac7', species: 0 };
  const face = shift => ({ kind: 'face', role: 'polyhedron', points: [[0, 0, 0], [8, 2, 4], [8, -2, 4]].map(p => p.map((x, i) => x + shift * [2, 0, 1][i] / Math.sqrt(5))), colour: '#888888', opacity: 1 });
  const seams = svg => [...svg.matchAll(/<path d="M([-\d.]+) ([-\d.]+)A[^"]*? ([-\d.]+) ([-\d.]+)" fill="none" stroke="#111111" stroke-width="([\d.]+)" stroke-linecap="round"\/>/g)].map(found => found.slice(1).map(Number));
  const met = seams(drawingImage({ width: 200, height: 200, view, pieces: [ball, face(0)], names: ['F'] }).svg);
  assert.equal(met.length, 1, JSON.stringify(met));
  const [x1, y1, x2, y2, w] = met[0], ends = [[x1, y1], [x2, y2]].sort((p, q) => p[1] - q[1]);
  for (const [[x, y], [ex, ey]] of ends.map((end, n) => [end, [117.44, 100 + (n ? 4.36 : -4.36)]])) assert.ok(near(x, ex + w / 2, 0.3) && near(y, ey, 0.3), JSON.stringify({ x, y, ex, ey, w }));
  // (the same plane, its face moved 3 Å along it, past the atom: the atom cut where no face is; no line)
  assert.deepEqual(seams(drawingImage({ width: 200, height: 200, view, pieces: [ball, face(3)], names: ['F'] }).svg), []);
});
