// A slab's geometry (src/analysis/slab.js): the plane's own lattice vectors, the planes' spacing, the planes of atoms
// along the normal and the gaps between them.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { atomPlanes, gaps, millerIndices, planeNormalTo, planeVectors, slabFrame } from '../src/analysis/slab.js';
import * as la from '../src/math/linalg.js';

const cubic = [[4, 0, 0], [0, 4, 0], [0, 0, 4]];
const hexagonal = [[6.017, 0, 0], [-3.0085, 5.210875, 0], [0, 0, 17.3]];  // CrCl3's (#153)
const triclinic = [[5.1, 0, 0], [1.3, 6.2, 0], [-0.9, 1.7, 7.4]];
const near = (x, y, tolerance = 1e-9) => Math.abs(x - y) < tolerance;

test('Miller indices as typed: whole and not all zero', () => {
  assert.deepEqual(millerIndices([1, 1, 1]), [1, 1, 1]);
  assert.deepEqual(millerIndices([0, -2, 1]), [0, -2, 1]);
  assert.equal(millerIndices([0, 0, 0]), null);
  assert.equal(millerIndices([0.5, 0, 1]), null);
  assert.equal(millerIndices([1, NaN, 0]), null);
  assert.ok(Object.is(millerIndices([-0, 0, 1])[0], 0));
});

test('a cell face\'s vectors are the cell\'s other two edges, right-handed about its normal', () => {
  assert.deepEqual(planeVectors(cubic, [0, 0, 1]), [[1, 0, 0], [0, 1, 0]]);
  assert.deepEqual(planeVectors(cubic, [1, 0, 0]), [[0, 1, 0], [0, 0, 1]]);
  assert.deepEqual(planeVectors(cubic, [0, 1, 0]), [[0, 0, 1], [1, 0, 0]]);
  assert.deepEqual(planeVectors(hexagonal, [0, 0, 1]), [[1, 0, 0], [0, 1, 0]]);
  assert.deepEqual(planeVectors(cubic, [0, 0, 2]), [[1, 0, 0], [0, 1, 0]]);  // (as (001)'s)
});

test('(111) and (110) of a cube: the shortest lattice vectors in the plane', () => {
  const [u, v] = planeVectors(cubic, [1, 1, 1]);
  for (const t of [u, v]) {
    assert.equal(t[0] + t[1] + t[2], 0);
    assert.ok(near(la.norm(la.apply(la.transpose(cubic), t)), 4 * Math.SQRT2));
  }
  assert.deepEqual(planeVectors(cubic, [1, 1, 0]), [[0, 0, 1], [1, -1, 0]]);
});

test('any plane: its two vectors lie in it, span one cell of it, and are right-handed about the normal', () => {
  const volume = Math.abs(la.det(triclinic));
  for (const hkl of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 1], [2, 1, 0], [3, -2, 5], [-1, 4, 2], [0, 3, -4], [6, 10, 15], [-7, 0, 3]]) {
    const { u, v, d, edges, period } = slabFrame(triclinic, hkl);
    assert.equal(period, 1);
    for (const t of [u, v]) {
      assert.ok(t.every(Number.isInteger), `${hkl}: ${t}`);
      assert.equal(hkl[0] * t[0] + hkl[1] * t[1] + hkl[2] * t[2], 0, `${hkl}: ${t} in the plane`);
    }
    const area = la.cross(edges[0], edges[1]);
    assert.ok(near(la.norm(area) * d, volume, 1e-6), `${hkl}: one cell of the plane, one spacing thick, is one cell`);
    assert.ok(la.dot(area, edges[2]) > 0, `${hkl}: right-handed`);
    assert.ok(near(la.norm(edges[2]), d), `${hkl}: the third edge one spacing long`);
    assert.ok(near(la.dot(edges[0], edges[2]), 0, 1e-9) && near(la.dot(edges[1], edges[2]), 0, 1e-9), `${hkl}: a right prism`);
    // (the shortest: no nearer a multiple of each other, and no other lattice vector of the plane shorter than the longer)
    const [lu, lv] = [la.norm(edges[0]), la.norm(edges[1])];
    assert.ok(Math.abs(la.dot(edges[0], edges[1])) <= Math.min(lu, lv) ** 2 / 2 + 1e-9, `${hkl}: reduced`);
  }
});

test('a point\'s height in spacings is hx + ky + lz', () => {
  for (const hkl of [[0, 0, 1], [1, 1, 1], [2, -1, 3], [0, 0, 2]]) {
    const { edges, d } = slabFrame(triclinic, hkl);
    const f = [0.31, -1.27, 2.4], point = la.apply(la.transpose(triclinic), f);
    const height = la.dot(point, edges[2]) / d ** 2;
    assert.ok(near(height, hkl[0] * f[0] + hkl[1] * f[1] + hkl[2] * f[2]), `${hkl}`);
  }
  assert.ok(near(slabFrame(hexagonal, [0, 0, 1]).d, 17.3));
  assert.ok(near(slabFrame(hexagonal, [0, 0, 2]).d, 8.65));
  assert.equal(slabFrame(hexagonal, [0, 0, 2]).period, 2);
  assert.ok(near(slabFrame(cubic, [1, 1, 1]).d, 4 / Math.sqrt(3)));
});

// CrCl3's layers along c: Cr at 0, 1/3, 2/3 (two a cell each), Cl 0.0731 either side (three a cell each).
const layers = [0, 1, 2].flatMap(n => [
  ...[0, 1].map(i => ({ frac: [0.1 + 0.3 * i, 0.5, n / 3], species: 0 })),
  ...[0, 1, 2].flatMap(i => [-1, 1].map(side => ({ frac: [0.2 * i, 0.7, n / 3 + side * 0.0731], species: 1 }))),
]);

test('the planes of atoms along the normal, and the gaps between them', () => {
  const frame = slabFrame(hexagonal, [0, 0, 1]);
  const planes = atomPlanes(layers, frame);
  assert.equal(planes.length, 9);
  assert.deepEqual(planes.map(plane => Number(plane.s.toFixed(4))), [0, 0.0731, 0.2602, 0.3333, 0.4064, 0.5936, 0.6667, 0.7398, 0.9269]);
  assert.deepEqual(planes.map(plane => [...plane.counts]), [0, 1, 1, 0, 1, 1, 0, 1, 1].map(species => [[species, species ? 3 : 2]]));
  const found = gaps(planes, frame.period);
  assert.equal(found.length, 9);
  const widest = found.filter(gap => gap.width > 0.15);
  assert.deepEqual(widest.map(gap => Number(gap.middle.toFixed(4))), [0.1667, 0.5, 0.8333]);  // (between the layers: 1/6, 1/2, 5/6)
  assert.ok(widest.every(gap => near(gap.width * frame.d, (1 / 3 - 2 * 0.0731) * 17.3, 1e-9)));  // 3.24 Å
  // (002): the crystal repeats in two spacings, its planes twice as far apart in d
  const halved = slabFrame(hexagonal, [0, 0, 2]);
  const twice = atomPlanes(layers, halved);
  assert.equal(twice.length, 9);
  assert.ok(near(twice[1].s, 0.1462, 1e-9) && near(twice[8].s, 1.8538, 1e-9));
  // atoms a hair apart across the period's end are one plane
  const split = atomPlanes([{ frac: [0, 0, 0.0005], species: 0 }, { frac: [0.5, 0.5, 0.9995], species: 0 }, { frac: [0, 0, 0.5], species: 1 }], frame);
  assert.equal(split.length, 2);
  assert.equal(split.find(plane => plane.counts.has(0)).counts.get(0), 2);
});

test('the plane normal to a symmetry direction', () => {
  assert.deepEqual(planeNormalTo(cubic, [1, 1, 1]), [1, 1, 1]);
  assert.deepEqual(planeNormalTo(cubic, [0, 0, -1]), [0, 0, 1]);
  assert.deepEqual(planeNormalTo(hexagonal, [0, 0, 1]), [0, 0, 1]);
  assert.deepEqual(planeNormalTo(hexagonal, hexagonal[0]), [2, -1, 0]);  // normal to a: (2 -1 0)
  assert.deepEqual(planeNormalTo(hexagonal, la.add(hexagonal[0], la.scale(hexagonal[1], 0.5))), [1, 0, 0]);  // normal to [210]: (100)
  assert.equal(planeNormalTo(triclinic, [0.3, 0.77, 0.19]), null);
});
