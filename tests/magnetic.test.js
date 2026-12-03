// A magnetic structure's group found from its moments and named (src/symmetry/magnetic.js): for each example MCIF, the
// crystal's operations that keep its moments are its file's magnetic group, every one, and its type the file's (BNS
// number and symbol), types I, III and IV among them. (Over MAGNDATA's files, outside the repository, the same.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperationsInFile, identifyMagnetic, keepingOperations } from '../src/symmetry/magnetic.js';
import { BNS_NAMES } from '../src/symmetry/magnetic-names.js';
import { moyo } from './helpers/moyo.js';

const folder = new URL('../examples/', import.meta.url);
const files = readdirSync(folder).filter(name => name.endsWith('.mcif'));

test('the table of BNS symbols: all 1,651, as the MCIFs write them', () => {
  assert.equal(BNS_NAMES.size, 1651);
  assert.equal(BNS_NAMES.get('136.499'), "P4_2'/mnm'");
  assert.equal(BNS_NAMES.get('15.90'), 'C_c2/c');
  assert.equal(BNS_NAMES.get('1.2'), "P11'");
});

for (const file of files) {
  test(`${file}: its magnetic group found from its moments, and named as the file names it`, async () => {
    const m = await moyo();
    const structure = readStructure(readFileSync(new URL(file, folder), 'utf8'));
    const found = keepingOperations(structure, crystalOperationsInFile(crystalSymmetry(m, structure)));
    const own = new Set();
    for (const op of structure.magneticLists.operations) {
      for (const c of structure.magneticLists.centrings) own.add(`${op.R.flat()}|${op.t.map((x, i) => ((((x + c.t[i]) % 1) + 1) % 1).toFixed(3))}|${op.theta * c.theta}`);
    }
    assert.equal(found.length, own.size, 'as many operations as the file');
    const id = identifyMagnetic(m, structure, found);
    assert.equal(id?.bns, structure.metadata.magneticGroup.bnsNumber);
    assert.equal(id.name, structure.metadata.magneticGroup.bns.replace(/\s/g, ''));
  });
}
