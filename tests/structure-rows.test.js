// The Structure section's rows (src/ui/structure.js): the transition's temperature T_C where the order has a net moment
// (a ferro- or ferrimagnet), else T_N.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { structureRows } from '../src/ui/structure.js';

const temperatures = file => {
  const structure = readStructure(readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8'), { name: file });
  return structureRows(structure, { sites: [] }).find(([key]) => key === 'Temperatures')?.[1] ?? '';
};

test('T_C for a ferromagnet, a ferrimagnet and an ordered spin ice; T_N where the moments cancel', () => {
  for (const file of ['16_Co3Sn2S2_kagome_ferromagnet.mcif', '12_Fe3O4_ferrimagnet.mcif', '14_Tb2Sn2O7_ordered_spin_ice.mcif']) {
    assert.match(temperatures(file), /T_\\mathrm\{C\}/, file);
  }
  for (const file of ['10_KCeS2_stripe.mcif', '15_La2CuO4_weak_ferromagnet.mcif', '09_Er2Ti2O7_psi2.mcif', '13_MnBi2Te4_Atype.mcif']) {
    assert.match(temperatures(file), /T_\\mathrm\{N\}/, file);
  }
});
