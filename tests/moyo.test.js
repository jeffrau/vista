// moyo (the npm copy of what the page loads) against spglib on the examples' structures, as find-gamma reads them:
// the same space group, Hall setting, site symmetries and orbits, and equivalent Wyckoff positions.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { moyo } from './helpers/moyo.js';
import { canonical, needsReference, references } from './helpers/reference.js';

async function analyse(reference) {
  const m = await moyo();
  const { lattice, positions, numbers } = reference.cell;
  const cell = JSON.stringify({ lattice: { basis: lattice.flat() }, positions, numbers });
  return { m, found: m.analyze_cell(cell, reference.source.symprec, 'Spglib') };
}

for (const reference of references) {
  test(`moyo finds spglib's space group: ${reference.source.file}`, async () => {
    const { m, found } = await analyse(reference);
    const spglib = reference.spglib;
    assert.equal(found.number, spglib.number);
    assert.equal(found.hall_number, spglib.hall_number);
    assert.deepEqual(found.site_symmetry_symbols, spglib.site_symmetry_symbols);
    assert.deepEqual(canonical(found.orbits), canonical(spglib.crystallographic_orbits));
    // A structure's Wyckoff letters are defined only up to the Euclidean normalizer (an origin shift can turn 16c
    // into 16d in Fd-3m): each site's letter must name a position of the same multiplicity and site symmetry.
    const positions = new Map(m.wyckoff_positions(found.hall_number).map(w => [w.letter, w]));
    found.wyckoffs.forEach((letter, i) => {
      const [ours, theirs] = [positions.get(letter), positions.get(spglib.wyckoffs[i])];
      assert.equal(ours.multiplicity, theirs.multiplicity, `site ${i}: ${letter} vs ${spglib.wyckoffs[i]}`);
      assert.equal(ours.site_symmetry, theirs.site_symmetry, `site ${i}: ${letter} vs ${spglib.wyckoffs[i]}`);
    });
  });
}

test('the ITA standard setting differs from spglib\'s only by its origin choice', needsReference, async () => {
  const m = await moyo();
  const fef3 = references.find(r => r.source.file.startsWith('04_FeF3'));
  const { lattice, positions, numbers } = fef3.cell;
  const cell = JSON.stringify({ lattice: { basis: lattice.flat() }, positions, numbers });
  assert.equal(fef3.spglib.hall_number, 525);  // Fd-3m, origin choice 1
  assert.equal(m.analyze_cell(cell, 1e-2, 'Standard').hall_number, 526);  // origin choice 2
  assert.equal(m.hall_symbol_entry(526).setting, '2');
});
