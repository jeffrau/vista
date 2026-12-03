// The page's address (src/ui/address.js): what is shown, its side's page and its zone, written and read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addressOf, parseAddress, sameKey } from '../src/ui/address.js';

test('an example by its file, a recent file by its name; the first pages left out', () => {
  assert.equal(addressOf({ key: { kind: 'example', name: '09_Er2Ti2O7_psi2.mcif' } }), '#09_Er2Ti2O7_psi2.mcif');
  assert.equal(addressOf({ key: { kind: 'example', name: '01_MnF2_collinear.mcif' }, page: 'symmetry' }), '#01_MnF2_collinear.mcif/symmetry');
  assert.equal(addressOf({ key: { kind: 'example', name: '01_MnF2_collinear.mcif' }, zone: true }), '#01_MnF2_collinear.mcif/zone');
  assert.equal(addressOf({ key: { kind: 'recent', name: 'my salt/2.cif' }, page: 'display', zone: true, zonePage: 'scattering' }),
    '#recent/my%20salt%2F2.cif/display/zone/scattering');
  assert.equal(addressOf({ key: { kind: 'list', name: '014_VO2.cif' }, zone: true }), '#230/014_VO2.cif/zone');
  assert.equal(addressOf({ key: null }), '');
  // the group tables: after the zone where opened from it; their table and group where not the first
  assert.equal(addressOf({ key: { kind: 'example', name: '07_MnO_typeII_cubic.mcif' }, page: 'representations', tables: true }), '#07_MnO_typeII_cubic.mcif/representations/tables');
  assert.equal(addressOf({ key: { kind: 'example', name: '07_MnO_typeII_cubic.mcif' }, zone: true, tables: true, tablesTab: 'correlation', tablesGroup: 'k-X' }),
    '#07_MnO_typeII_cubic.mcif/zone/tables/correlation/k-X');
});

const PLAIN = { tables: false, tablesTab: 'character', tablesGroup: 'crystal' };
test('read back as written; what is not known passed over', () => {
  for (const view of [{ page: 'structure', zone: false, zonePage: 'zone', ...PLAIN }, { page: 'interactions', zone: true, zonePage: 'display', ...PLAIN },
    { page: 'display', zone: false, zonePage: 'zone', ...PLAIN }, { page: 'structure', zone: true, zonePage: 'stars', ...PLAIN },
    { page: 'representations', zone: false, zonePage: 'zone', tables: true, tablesTab: 'product', tablesGroup: 'site-3' },
    { page: 'structure', zone: true, zonePage: 'zone', tables: true, tablesTab: 'correlation', tablesGroup: 'k-Δ' },
    { page: 'representations', zone: false, zonePage: 'zone', tables: true, tablesTab: 'character', tablesGroup: 'crystal' }]) {
    for (const key of [{ kind: 'example', name: '04_FeF3_pyrochlore_AIAO.mcif' }, { kind: 'recent', name: 'a b/c#d.cif' }, { kind: 'list', name: '227_Silicon.cif' }]) {
      assert.deepEqual(parseAddress(addressOf({ key, ...view })), { key, ...view });
    }
  }
  assert.deepEqual(parseAddress('#01_MnF2_collinear.mcif/nowhere/zone/elsewhere'),
    { key: { kind: 'example', name: '01_MnF2_collinear.mcif' }, page: 'structure', zone: true, zonePage: 'zone', ...PLAIN });
  assert.equal(parseAddress(''), null);
  assert.equal(parseAddress('#'), null);
  assert.equal(parseAddress('#recent'), null);
  assert.equal(parseAddress('#recent/%E0%A4%A'), null);  // (a malformed escape)
  assert.ok(sameKey({ kind: 'recent', name: 'x' }, { kind: 'recent', name: 'x' }));
  assert.ok(!sameKey({ kind: 'recent', name: 'x' }, { kind: 'example', name: 'x' }));
  assert.ok(!sameKey(null, { kind: 'example', name: 'x' }));
});
