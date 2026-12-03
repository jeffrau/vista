// A wavevector's correlation table (src/kspace/cogroups.js): the textbook O_h → D4h at X of the cubic lattices (T1u as
// A2u ⊕ Eu, Γ8g as Γ6g ⊕ Γ7g), O_h → C4v along Δ and → D3d at L; and on every example, every point's, line's and
// corner's little co-group found and its table with it, its operations those of the crystal's table that keep the
// wavevector (checked in the crystal's own frame, apart from the zone's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { brillouinZone } from '../src/kspace/zone.js';
import { crystalPointGroup } from '../src/groups/permutation.js';
import { cogroupCorrelations } from '../src/kspace/cogroups.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';
import { readExample } from './helpers/examples.js';

async function setUp(structure) {
  const symmetry = crystalSymmetry(await moyo(), structure);
  const basis = symmetry.reciprocalBasis;
  const zone = brillouinZone({ lattice: basis.conventional, centrings: basis.centrings, number: symmetry.number, rotations: basis.rotations });
  const setting = crystalPointGroup(structure, symmetry);
  return { symmetry, zone, setting, of: cogroupCorrelations({ setting, basis, lattice: structure.lattice }) };
}
const written = parts => parts.map(({ irrep, count }) => `${count > 1 ? count : ''}${irrep.label}`).join(' + ');
const as = (made, label) => written(made.rows.find(r => r.irrep.label === label).parts);

test('O_h at X of the simple and face-centred cubic lattices, along Δ and at L: the textbook tables', async () => {
  for (const structure of [readStructure(readFileSync(new URL('fixtures/COD_7212245_SrTiO3.cif', import.meta.url), 'utf8')), await readExample('07_MnO_typeII_cubic.mcif')]) {
    const { zone, of } = await setUp(structure);
    const at = label => of([...zone.points, ...zone.lines].find(p => p.label === label).fixed);
    const X = at('X');
    assert.equal(X.crystal.schoenflies, 'Oh');
    assert.equal(X.cogroup.schoenflies, 'D4h');
    assert.equal(as(X, 'T_{1u}'), 'A_{2u} + E_{u}');
    assert.equal(as(X, 'E_{g}'), 'A_{1g} + B_{1g}');
    assert.equal(as(X, 'T_{2g}'), 'B_{2g} + E_{g}');
    assert.equal(as(X, 'A_{2g}'), 'B_{1g}');
    assert.equal(as(X, '\\Gamma_{6g}'), '\\Gamma_{6g}');
    assert.equal(as(X, '\\Gamma_{8g}'), '\\Gamma_{6g} + \\Gamma_{7g}');
    assert.equal(as(X, '\\Gamma_{8u}'), '\\Gamma_{6u} + \\Gamma_{7u}');
    const delta = at('Δ');
    assert.equal(delta.cogroup.schoenflies, 'C4v');
    assert.equal(as(delta, 'T_{1u}'), 'A_{1} + E');
    assert.equal(as(delta, 'A_{2u}'), 'B_{2}');
    assert.equal(as(delta, '\\Gamma_{8g}'), '\\Gamma_{6} + \\Gamma_{7}');
    // Γ: the group itself, each irrep as itself
    const gamma = at('Γ');
    assert.ok(gamma.rows.every(r => r.parts.length === 1 && r.parts[0].count === 1 && r.parts[0].irrep.label === r.irrep.label));
  }
  const { zone, of } = await setUp(await readExample('07_MnO_typeII_cubic.mcif'));
  const L = of(zone.points.find(p => p.label === 'L').fixed);
  assert.equal(L.cogroup.schoenflies, 'D3d');
  assert.equal(as(L, 'T_{1u}'), 'A_{2u} + E_{u}');
  assert.equal(as(L, '\\Gamma_{8g}'), '\\Gamma_{4g} + \\Gamma_{5g} + \\Gamma_{6g}');
});

const FILES = readdirSync(new URL('../examples/', import.meta.url)).filter(name => /\.m?cif$/.test(name)).sort();

test('every example: each point\'s, line\'s and corner\'s co-group and table found, its operations the crystal\'s keeping k', async () => {
  for (const file of FILES) {
    const { zone, setting, of } = await setUp(await readExample(file));
    const A = setting.axes;  // (rows: the crystal's frame's axes in the file's, where the zone's k are)
    const midpoint = line => line.ends[0].map((x, i) => (x + line.ends[1][i]) / 2);
    const places = [...zone.points.map(p => [p.label, p.at, p.fixed]), ...zone.lines.map(l => [l.label, midpoint(l), l.fixed]),
      ...zone.corners.map(c => [`a corner (${c.label})`, c.at, c.fixed])];
    for (const [label, k, fixed] of places) {
      const made = of(fixed);
      const where = `${file}: ${label}`;
      assert.equal(made.cogroup.schoenflies, zone.describe(k).cogroup.schoenflies, where);
      assert.equal(made.table.order, fixed.length, where);
      // Each operation of the co-group's table, in the crystal's frame (Fᵀ h F) and then the file's, keeps k.
      const F = made.axes;
      for (const e of made.table.group.elements) {
        const W = la.mul(la.mul(la.transpose(A), la.mul(la.mul(la.transpose(F), e.cartesian), F)), A);
        const moved = la.sub(la.apply(W, k), k);
        assert.ok(zone.contains(moved), `${where}: ${e.name} moves k by ${zone.conventionalOf(moved).map(x => x.toFixed(6))}`);
      }
      // Every irrep of the crystal's as the co-group's, of its own dimension.
      for (const { irrep, parts } of made.rows) {
        assert.equal(parts.reduce((s, p) => s + p.count * p.irrep.dim, 0), irrep.dim, `${where}: ${irrep.label}`);
      }
    }
  }
});
