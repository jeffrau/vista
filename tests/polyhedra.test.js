// A coordination polyhedron's measures (volume, Baur's distortion index, quadratic elongation, angle variance, ECoN)
// and bond-valence sums with Brown's table.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bondParameters, bondValenceSum, hullVolume, polyhedronMeasures } from '../src/analysis/polyhedra.js';

const near = (x, y, tol = 1e-9) => assert.ok(Math.abs(x - y) < tol, `${x} ≠ ${y}`);

test('regular polyhedra: an octahedron and a tetrahedron undistorted, their volumes; a cube; a square is flat', () => {
  const octahedron = polyhedronMeasures([[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 2], [0, 0, -2]]);
  near(octahedron.volume, 32 / 3);
  near(octahedron.distortion, 0);
  near(octahedron.elongation, 1);
  near(octahedron.variance, 0);
  near(octahedron.econ, 6);
  const s = 1 / Math.sqrt(3);
  const tetrahedron = polyhedronMeasures([[s, s, s], [s, -s, -s], [-s, s, -s], [-s, -s, s]]);
  near(tetrahedron.volume, 8 / (9 * Math.sqrt(3)));
  near(tetrahedron.elongation, 1);
  near(tetrahedron.variance, 0);
  const cube = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) cube.push([x, y, z]);
  near(hullVolume(cube), 8);
  const square = polyhedronMeasures([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]);
  assert.equal(square.volume, null);
  assert.equal(square.elongation, undefined);
});

test('a distorted octahedron: two bonds stretched by 10 %, a square twisted', () => {
  const l = 2;
  const stretched = polyhedronMeasures([[l, 0, 0], [-l, 0, 0], [0, l, 0], [0, -l, 0], [0, 0, 1.1 * l], [0, 0, -1.1 * l]]);
  const mean = (4 * l + 2.2 * l) / 6;
  near(stretched.distortion, (4 * (mean - l) + 2 * (1.1 * l - mean)) / (6 * mean));
  near(stretched.volume, (4 / 3) * l * l * 1.1 * l);
  const l0 = Math.cbrt(stretched.volume * 3 / 4);
  near(stretched.elongation, (4 * l * l + 2 * 1.21 * l * l) / (6 * l0 * l0));
  near(stretched.variance, 0);
  // Hoppe's ECoN: the two long bonds count less than one each.
  assert.ok(stretched.econ < 6 && stretched.econ > 5);
  // Equatorial ligands turned 10° in their plane, pairwise: four angles of 80° and four of 100° in the plane.
  const t = 40 * Math.PI / 180, u = 50 * Math.PI / 180;
  const twisted = polyhedronMeasures([[Math.cos(t), Math.sin(t), 0], [-Math.cos(t), -Math.sin(t), 0], [Math.cos(t + 80 * Math.PI / 180 + 0 * u), Math.sin(t + 80 * Math.PI / 180), 0],
    [-Math.cos(t + 80 * Math.PI / 180), -Math.sin(t + 80 * Math.PI / 180), 0], [0, 0, 1], [0, 0, -1]]);
  near(twisted.variance, 4 * 100 / 11, 1e-9);
});

test('bond-valence sums: Mn²⁺ in MnF₂ (the valence found), Ti⁴⁺ in SrTiO₃ (given), none without parameters', () => {
  assert.deepEqual(bondParameters('Mn', 2, 'F'), { R0: 1.698, B: 0.37, reference: 'a' });
  const mnf2 = bondValenceSum('Mn', null, [2.10, 2.10, 2.13, 2.13, 2.13, 2.13].map(distance => ({ element: 'F', valence: null, distance })));
  assert.equal(mnf2.valence, 2);
  assert.equal(mnf2.inferred, true);
  near(mnf2.sum, 2 * Math.exp((1.698 - 2.10) / 0.37) + 4 * Math.exp((1.698 - 2.13) / 0.37));
  const ti = bondValenceSum('Ti', 4, Array(6).fill({ element: 'O', valence: -2, distance: 1.9525 }));
  near(ti.sum, 6 * Math.exp((1.815 - 1.9525) / 0.37));
  assert.equal(ti.inferred, false);
  assert.equal(bondValenceSum('Og', null, [{ element: 'O', valence: -2, distance: 2 }]), null);
});
