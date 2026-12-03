// The Brillouin zone: the CDML table, and each example's zone as find-gamma draws it (its edges, its points of
// symmetry with the sizes of their stars, its lines and its corners, all at the same places within 2e-4 Å⁻¹).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { brillouinZone, snapped } from '../src/kspace/zone.js';
import { LATTICE, SETS } from '../src/kspace/cdml.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';
import { needsReference } from './helpers/reference.js';

const FOLDER = new URL('../examples/', import.meta.url);
const read = file => readStructure(readFileSync(new URL(file, FOLDER), 'utf8'));
const near = (p, q) => p.every((x, i) => Math.abs(x - q[i]) < 2e-4);
const matched = (ours, theirs, same) => ours.length === theirs.length && (() => {
  const left = [...theirs];
  return ours.every(item => {
    const i = left.findIndex(other => same(item, other));
    return i >= 0 && left.splice(i, 1);
  });
})();

async function zoneOf(file) {
  const m = await moyo();
  const symmetry = crystalSymmetry(m, read(file));
  const basis = symmetry.reciprocalBasis;
  return { symmetry, zone: brillouinZone({ lattice: basis.conventional, centrings: basis.centrings, number: symmetry.number, rotations: basis.rotations }) };
}

test('the CDML table: 16 sets, every group in one, each with Γ', () => {
  assert.equal(Object.keys(SETS).length, 16);
  assert.equal(LATTICE.length, 231);
  for (let n = 1; n <= 230; n++) assert.ok(SETS[LATTICE[n]], `group ${n}`);
  for (const [name, entries] of Object.entries(SETS)) assert.deepEqual(entries[0], ['GM', ['0', '0', '0']], name);
  const fcc = Object.fromEntries(SETS.cF.filter(e => e.length === 2));
  assert.deepEqual(fcc, { GM: ['0', '0', '0'], X: ['0', '1', '0'], L: ['1/2', '1/2', '1/2'], W: ['1/2', '1', '0'] });
});

test('snapping to 48ths, within 1e-4', () => {
  assert.deepEqual(snapped([0.50003, 1 / 3 + 5e-5, 0.0002]), [0.5, 1 / 3, 0.0002]);
});

for (const file of readdirSync(FOLDER).filter(name => name.endsWith('.mcif')).sort()) {
  test(`the crystal's zone as find-gamma draws it: ${file}`, needsReference, async () => {
    const reference = JSON.parse(readFileSync(new URL(`reference/${file}.json`, import.meta.url), 'utf8'))['kspace-data'][0];
    const theirs = reference.zones.find(z => z.group === 'crystal');
    const { zone } = await zoneOf(file);
    assert.ok(matched(zone.edges, theirs.edges, (e, f) => (near(e[0], f[0]) && near(e[1], f[1])) || (near(e[0], f[1]) && near(e[1], f[0]))), 'edges');
    assert.ok(matched(zone.points, theirs.points, (p, q) => p.label === q.label && near(p.at, q.at) && p.arms === q.arms), 'points');
    // (each star's size |G| / |G_k| too: find-gamma counted too many in long rhombohedral cells, MnBi2Te4's F and T,
    // CrI3's L, until its c8b517f)
    const order = group => group.counts.reduce((sum, n) => sum + n, 0);
    for (const point of zone.points) assert.equal(point.arms, order(zone.points.find(p => p.label === 'Γ').cogroup) / order(point.cogroup), point.label);
    assert.ok(matched(zone.lines, theirs.lines, (l, k) => l.label === k.label && near(l.ends[0], k.ends[0]) && near(l.ends[1], k.ends[1])), 'lines');
    assert.ok(matched(zone.corners, theirs.corners, (c, d) => c.label === d.label && c.arm === d.arm && near(c.at, d.at)), 'corners');
  });
}

test('the fcc zone: a truncated octahedron, L\'s star of 4 with D3d, Γ to X along Δ', async () => {
  const { zone } = await zoneOf('07_MnO_typeII_cubic.mcif');
  assert.equal(zone.edges.length, 36);
  assert.equal(zone.corners.length, 24);
  const L = zone.points.find(p => p.label === 'L');
  assert.equal(L.arms, 4);
  assert.equal(L.cogroup.schoenflies, 'D3d');
  const delta = zone.lines.find(l => l.label === 'Δ');
  const X = zone.points.find(p => p.label === 'X');
  assert.ok(near(delta.ends[0], [0, 0, 0]) && near(delta.ends[1], X.at));
  assert.ok(zone.corners.every(c => c.label === 'W'));
  // Every edge's ends are on both its faces: k·g = |g|²/2.
  for (const [p, q, g, h] of zone.edges) for (const end of [p, q]) for (const face of [g, h]) {
    assert.ok(Math.abs(la.dot(end, face) - la.dot(face, face) / 2) < 1e-9);
  }
});

test('the zone is the ideal lattice\'s: its rotations orthogonal, R-3m\'s T fixed by all twelve (Cr2O3, R-3c: T alone too)', async () => {
  const { symmetry, zone } = await zoneOf('06_Cr2O3_collinear.mcif');
  for (const r of symmetry.reciprocalBasis.rotations) {
    const rrt = la.mul(r, la.transpose(r));
    assert.ok(rrt.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-12)));
  }
  assert.deepEqual(Object.fromEntries(zone.points.map(p => [p.label, p.arms])), { Γ: 1, F: 3, L: 3, T: 1 });
});

// Q: each star the moments have weight on, each arm with its letter, whether the structure has weight there, and that
// weight (μB) and share, as find-gamma finds them (the arms as a set: the order of the rotations differs).
import { propagationVectors, cellTranslations } from '../src/kspace/wavevectors.js';

for (const file of readdirSync(FOLDER).filter(name => name.endsWith('.mcif')).sort()) {
  test(`Q as find-gamma finds it: ${file}`, needsReference, async () => {
    const reference = JSON.parse(readFileSync(new URL(`reference/${file}.json`, import.meta.url), 'utf8'))['kspace-data'][0].q;
    const { symmetry, zone } = await zoneOf(file);
    const found = propagationVectors(read(file), zone, symmetry.reciprocalBasis.transformation, symmetry.reciprocalBasis.centrings);
    const ours = found.stars.flatMap((star, n) => star.map(arm => ({ ...arm, star: n + 1 })));
    const key = a => `${a.star} ${a.label} ${a.conventional.map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join(',')} ${a.present}`;
    assert.deepEqual(ours.map(key).sort(), reference.map(key).sort());
    for (const arm of ours.filter(a => a.present)) {
      const theirs = reference.find(a => key(a) === key(arm));
      assert.ok(Math.abs(arm.weight - theirs.weight) < 1e-3 && Math.abs(arm.share - theirs.share) < 1e-3, key(arm));
    }
  });
}

test('the crystal\'s translations in a magnetic cell: MnO\'s 2a cell holds 8 cells of 4 F translations each', async () => {
  const { symmetry } = await zoneOf('07_MnO_typeII_cubic.mcif');
  assert.equal(cellTranslations(symmetry.reciprocalBasis.transformation, symmetry.reciprocalBasis.centrings).length, 32);
});
