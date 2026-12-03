// The viewer's data against find-gamma's (its report page's structure-data) for its own examples: the cell, each
// site's species, moment and occupancy, which sites count as magnetic (nodes of an order included, by the crystal's
// orbits), and the moments' geometry and axis. Sites are matched by place (find-gamma's are in pymatgen's order).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { spinGeometry, viewerData } from '../src/viewer/data.js';
import { moyo } from './helpers/moyo.js';
import { references } from './helpers/reference.js';

const close = (a, b, tol) => Math.abs(a - b) <= tol;

for (const reference of references.filter(r => r['structure-data'])) {
  test(`the viewer's data are find-gamma's: ${reference.source.file}`, async () => {
    const m = await moyo();
    const structure = readStructure(readFileSync(new URL(`../examples/${reference.source.file}`, import.meta.url), 'utf8'));
    const ours = viewerData(structure, { orbits: crystalSymmetry(m, structure).orbits });
    const theirs = reference['structure-data'];
    ours.lattice.forEach((row, i) => row.forEach((x, j) => assert.ok(close(x, theirs.lattice[i][j], 1e-5), `lattice ${i},${j}`)));
    assert.deepEqual([...ours.species].sort(), [...theirs.species].sort());
    assert.equal(ours.sites.length, theirs.sites.length);
    const unmatched = new Set(ours.sites.keys());
    for (const site of theirs.sites) {
      const k = [...unmatched].find(i => [1, 2, 3].every(a => {
        const d = ours.sites[i][a] - site[a];
        return Math.abs(d - Math.round(d)) < 1e-4;
      }));
      assert.ok(k !== undefined, `no site at ${site.slice(1, 4)}`);
      unmatched.delete(k);
      const mine = ours.sites[k];
      assert.equal(ours.species[mine[0]], theirs.species[site[0]], `species at ${site.slice(1, 4)}`);
      [4, 5, 6].forEach(a => assert.ok(close(mine[a], site[a], 1e-3), `moment at ${site.slice(1, 4)}`));
      assert.equal(mine[7], site[7], `magnetic at ${site.slice(1, 4)}`);
      assert.ok(close(mine[8], site[8], 1e-4), `occupancy at ${site.slice(1, 4)}`);
    }
    assert.equal(ours.spin.geometry, theirs.spin.geometry);
    if (theirs.spin.axis) ours.spin.axis.forEach((x, a) => assert.ok(close(x, theirs.spin.axis[a], 1e-4), `axis ${ours.spin.axis} vs ${theirs.spin.axis}`));
  });
}

test('the moments\' geometry', () => {
  assert.deepEqual(spinGeometry([[0, 0, 0]]), { geometry: 'nonmagnetic', axis: null });
  assert.deepEqual(spinGeometry([[0, 0, 4.6], [0, 0, -4.6]]), { geometry: 'collinear', axis: [0, 0, 1] });
  const triangle = [0, 1, 2].map(k => [Math.cos(2 * Math.PI * k / 3), Math.sin(2 * Math.PI * k / 3), 0]);
  assert.deepEqual(spinGeometry(triangle), { geometry: 'coplanar', axis: [0, 0, 1] });
  assert.equal(spinGeometry([[1, 0, 0], [0, 1, 0], [0, 0, 1]]).geometry, 'non-coplanar');
  // Within the tolerance (0.01 μB) of a line, a line.
  assert.equal(spinGeometry([[0, 0, 3], [0.001, 0, -3]]).geometry, 'collinear');
});
