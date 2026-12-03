// The crystal's symmetry from moyo against spglib's and find-gamma's on the examples: the space group, each site's
// oriented site symmetry, orbit and Wyckoff multiplicity, each site group's Schoenflies name, the crystal's cell where
// it is finer than the file's, and the point operations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { POINT_GROUPS, pointGroup } from '../src/symmetry/pointgroups.js';
import { moyo } from './helpers/moyo.js';
import { readExample } from './helpers/examples.js';
import { canonical, references } from './helpers/reference.js';

const read = file => readExample(file);

// Our site i for each of the reference's sites (pymatgen's order), matched by place.
function matching(structure, positions) {
  const unmatched = new Set(structure.sites.keys());
  return positions.map(position => {
    const k = [...unmatched].find(i => structure.sites[i].position.every((x, a) => {
      const d = x - position[a];
      return Math.abs(d - Math.round(d)) < 1e-4;
    }));
    unmatched.delete(k);
    return k;
  });
}

for (const reference of references) {
  test(`the crystal's symmetry is spglib's: ${reference.source.file}`, async () => {
    const m = await moyo();
    const structure = await read(reference.source.file);
    const symmetry = crystalSymmetry(m, structure);
    const spglib = reference.spglib;
    assert.equal(symmetry.number, spglib.number);
    const order = matching(structure, reference.cell.positions);
    assert.deepEqual(order.map(i => symmetry.sites[i].oriented), spglib.site_symmetry_symbols);
    assert.deepEqual(canonical(order.map(i => symmetry.orbits[i])), canonical(spglib.crystallographic_orbits));
    // The multiplicity in the conventional cell: the orbit's size scaled to that cell (find-gamma's reckoning).
    const scale = Math.abs(spglib.std_lattice[0][0] * (spglib.std_lattice[1][1] * spglib.std_lattice[2][2] - spglib.std_lattice[1][2] * spglib.std_lattice[2][1])
      - spglib.std_lattice[0][1] * (spglib.std_lattice[1][0] * spglib.std_lattice[2][2] - spglib.std_lattice[1][2] * spglib.std_lattice[2][0])
      + spglib.std_lattice[0][2] * (spglib.std_lattice[1][0] * spglib.std_lattice[2][1] - spglib.std_lattice[1][1] * spglib.std_lattice[2][0]));
    const volume = Math.abs(reference.cell.lattice[0][0] * (reference.cell.lattice[1][1] * reference.cell.lattice[2][2] - reference.cell.lattice[1][2] * reference.cell.lattice[2][1])
      - reference.cell.lattice[0][1] * (reference.cell.lattice[1][0] * reference.cell.lattice[2][2] - reference.cell.lattice[1][2] * reference.cell.lattice[2][0])
      + reference.cell.lattice[0][2] * (reference.cell.lattice[1][0] * reference.cell.lattice[2][1] - reference.cell.lattice[1][1] * reference.cell.lattice[2][0]));
    const sizes = new Map();
    for (const orbit of spglib.crystallographic_orbits) sizes.set(orbit, (sizes.get(orbit) ?? 0) + 1);
    order.forEach((i, n) => {
      const multiplicity = Math.round(sizes.get(spglib.crystallographic_orbits[n]) * scale / volume);
      assert.equal(symmetry.sites[i].wyckoff, `${multiplicity}${symmetry.sites[i].letter}`, `site ${n}`);
    });
  });
}

for (const reference of references.filter(r => r['structure-data'])) {
  test(`site groups, crystal cell and point operations are find-gamma's: ${reference.source.file}`, async () => {
    const m = await moyo();
    const structure = await read(reference.source.file);
    const symmetry = crystalSymmetry(m, structure);
    const theirs = reference['structure-data'];
    const order = matching(structure, theirs.sites.map(site => site.slice(1, 4)));
    order.forEach((i, n) => assert.equal(symmetry.sites[i].group.schoenflies, theirs.site_info[n][4], `site ${n}`));
    if (theirs.crystal === null) assert.equal(symmetry.crystalCell, null);
    else symmetry.crystalCell.forEach((row, i) => row.forEach((x, j) => assert.ok(Math.abs(x - theirs.crystal[i][j]) < 1e-4, `crystal ${i},${j}`)));
    const key = r => r.flat().map(x => (Math.abs(x) < 5e-7 ? 0 : x).toFixed(5)).join();
    assert.deepEqual(symmetry.rotations.map(key).sort(), theirs.crystal_rotations.map(key).sort());
  });
}

test('the 32 point groups, told apart by their rotations', async () => {
  const m = await moyo();
  // Each group's own operations (its holohedral or other representative space group's) are found as that group.
  const representatives = { 1: 1, 2: 2, 3: 3, 4: 6, 5: 10, 6: 16, 7: 25, 8: 47, 9: 75, 10: 81, 11: 83, 12: 89, 13: 99, 14: 111,
    15: 123, 16: 143, 17: 147, 18: 149, 19: 156, 20: 162, 21: 168, 22: 174, 23: 175, 24: 177, 25: 183, 26: 187, 27: 191,
    28: 195, 29: 200, 30: 207, 31: 215, 32: 221 };
  for (const [n, number] of Object.entries(representatives)) {
    const ops = m.operations_from_number(number, { type: 'Standard' }, true);
    const unique = new Map(ops.map(op => [op.rotation.join(), [0, 1, 2].map(i => [0, 1, 2].map(j => op.rotation[i + 3 * j]))]));
    assert.equal(pointGroup([...unique.values()]).number, Number(n), `#${number}`);
    assert.equal(POINT_GROUPS[n - 1].international, m.space_group_type(number).geometric_crystal_class, `#${number}`);
  }
});

// vista's rule for the letters: the file's own origin where the normalizer allows it, else the earliest letters. So
// a file that states its letters keeps them, and the MCIFs' are spglib's but where the file's origin differs from
// spglib's choice: FeF3's Fe on 16c (the file's origin; spglib 16d), CoTa3S6's Co on 2c (spglib 2d), Er2Ti2O7's Er
// on 16c, Ti on 16d and O on 8a (the file's origin choice 2; spglib's origin choice 1, 16d, 16c and 8b), Fe3O4's Fe on
// 8a and 16d (origin choice 2, the spinel's own; spglib 8b and 16c). And where the file's own axes are a standard
// setting they are the setting's (SETTINGS.md), whatever cell spglib reduces to: chalcanthite's Cu at ½ ½ 0 of its own
// P-1 cell on 1e (spglib's cell: 1g). And the file's own origin is known for one a centring away from the normalizer's
// listed translation: Tb2Sn2O7's own, the pyrochlore's usual description, Tb on 16d (½ ½ ½), Sn on 16c (0 0 0), O′ on 8b
// (it was taken for no origin of the setting's, and given the earliest letters, 16c, 16d and 8a: spglib's too).
const DIFFER = { '04_FeF3_pyrochlore_AIAO.mcif': { d: 'c' }, '05_CoTa3S6_tetrahedral_tripleQ.mcif': { d: 'c' },
  '09_Er2Ti2O7_psi2.mcif': { d: 'c', c: 'd', b: 'a' }, '12_Fe3O4_ferrimagnet.mcif': { b: 'a', c: 'd' },
  '14_Tb2Sn2O7_ordered_spin_ice.mcif': { c: 'd', d: 'c', a: 'b' }, 'COD_9008253_CuSO4_5H2O.cif': { g: 'e' } };
for (const reference of references) {
  test(`the Wyckoff letters by vista's rule: ${reference.source.file}`, async () => {
    const m = await moyo();
    const text = readFileSync(new URL(`../examples/${reference.source.file}`, import.meta.url), 'utf8');
    const structure = await readExample(reference.source.file, text);
    const symmetry = crystalSymmetry(m, structure);
    const order = matching(structure, reference.cell.positions);
    const expected = reference.spglib.wyckoffs.map(letter => DIFFER[reference.source.file]?.[letter] ?? letter);
    assert.deepEqual(order.map(i => symmetry.sites[i].letter), expected);
    // Where the file states its letters, they are vista's.
    const stated = [...text.matchAll(/^(\S+)\s+\S+\s+(\d+)\s+([a-zα])\s/gm)];
    if (/_atom_site_Wyckoff_symbol/.test(text)) {
      for (const [, label, multiplicity, letter] of stated) {
        const site = structure.sites.findIndex(s => s.label === label);
        if (site >= 0) assert.equal(symmetry.sites[site].wyckoff, `${multiplicity}${letter}`, label);
      }
    }
  });
}
