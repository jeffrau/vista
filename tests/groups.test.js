// A CIF that gives its space group by name or number only: the operations from moyo's tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { hallNumber, operationsFromSymbol } from '../src/symmetry/groups.js';
import { moyo } from './helpers/moyo.js';

const NACL = readFileSync(new URL('../examples/COD_1000041_NaCl.cif', import.meta.url), 'utf8');
// NaCl without its list of operations: only its symbols are left.
const withoutOperations = NACL.replace(/loop_\s*\n_symmetry_equiv_pos_as_xyz\s*\n(?:(?!loop_)[^_\n][^\n]*\n)+/, '');

test('a space group named, not listed: its operations from the tables', async () => {
  const m = await moyo();
  assert.ok(!/_symmetry_equiv_pos_as_xyz/.test(withoutOperations), 'the operations are gone');
  const options = { operationsFromSymbol: block => operationsFromSymbol(m, block) };
  const s = readStructure(withoutOperations, options);
  assert.equal(s.operations.length, 192);
  assert.equal(s.sites.length, 8);
  assert.match(s.warnings[0], /no operations listed: those of F m -3 m/);
  const full = readStructure(NACL);
  const key = st => st.sites.map(site => `${site.species} ${site.position.map(x => x.toFixed(4))}`).sort().join('|');
  assert.equal(key(s), key(full));
});

test('settings by Hall symbol, by symbol with its origin choice, by number', async () => {
  const m = await moyo();
  assert.equal(hallNumber(m, { symbol: 'F d -3 m :1' }), 525);
  assert.equal(hallNumber(m, { symbol: 'F d -3 m :2' }), 526);
  assert.equal(hallNumber(m, { symbol: 'P b n m' }), m.hall_symbol_entries_from_number(62).find(e => e.hm_short.replace(/ /g, '') === 'Pbnm').hall_number);
  assert.equal(hallNumber(m, { number: '227' }), 526);
  assert.equal(hallNumber(m, { hall: '-P 2c 2ab' }), m.hall_symbol_entries_from_number(62).find(e => e.hall_symbol === '-P 2c 2ab').hall_number);
  assert.equal(hallNumber(m, { symbol: 'X 9' }), null);
});
