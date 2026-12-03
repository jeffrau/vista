// The groups the Symmetry page plays: every operation, as the page will play it (x -> W x + tau, a moment -> U m), maps
// the structure onto itself (the crystal's group: the atoms; the magnetic group: the moments too); each group has its
// order; and the operations are named as International Tables and BCS name them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperations, magneticOperations, parseTransform } from '../src/symmetry/operations.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';

const FOLDER = new URL('../examples/', import.meta.url);
const files = readdirSync(FOLDER).filter(name => /\.m?cif$/.test(name)).sort();
const read = file => readStructure(readFileSync(new URL(file, FOLDER), 'utf8'));

// Does x -> W x + tau take every site to a site of its species (and its moment, by U, to that site's)?
function maps(structure, [W, tau, U], moments) {
  const A = la.transpose(structure.lattice);
  const Ainv = la.inverse(A);
  return structure.sites.every(site => {
    const x = la.add(la.apply(W, la.apply(A, site.position)), tau);
    const f = la.apply(Ainv, x);
    const target = structure.sites.find(other => other.species === site.species
      && la.norm(la.apply(A, la.sub(f, other.position).map(v => v - Math.round(v)))) < 0.02);
    if (!target) return false;
    return !moments || la.norm(la.sub(la.apply(U, site.moment), target.moment)) < 0.02;
  });
}

for (const file of files) {
  test(`every operation of the crystal's group maps its atoms: ${file}`, async () => {
    const m = await moyo();
    const structure = read(file);
    const group = crystalOperations(structure, crystalSymmetry(m, structure), '');
    group.operations.forEach((op, i) => assert.ok(maps(structure, op, false), `{${group.names[i].r.i}|${group.names[i].t.i}}`));
  });
}

const ORDERS = { '01': [0, 16], '02': [1, 8], '03': [1, 8], '04': [3, 48], '05': [0, 6], '06': [2, 12], '07': [3, 4], '08': [1, 4], '09': [1, 16], '10': [3, 4],
  '11': [3, 4], '12': [2, 12], '13': [5, 12], '14': [1, 16], '15': [1, 8], '16': [2, 12], '17': [2, 6] };
for (const file of files.filter(name => name.endsWith('.mcif'))) {
  test(`every operation of the magnetic group maps the moments too: ${file}`, () => {
    const structure = read(file);
    const group = magneticOperations(structure, '');
    group.operations.forEach((op, i) => assert.ok(maps(structure, op, true), `{${group.names[i].r.i}|${group.names[i].t.i}}`));
    const [centrings, points] = ORDERS[file.slice(0, 2)];
    assert.equal(group.translations.length - 3, centrings, 'centrings');
    assert.equal(group.order.flat(2).length, points, 'point operations');
  });
}

test('named as International Tables and BCS name them', async () => {
  const seitz = (group, i) => `{${group.names[i].r.i}|${group.names[i].t.i}}`;
  const named = group => [...group.translations, ...group.order.flat(2)].map(i => seitz(group, i));
  const mno = named(magneticOperations(read('07_MnO_typeII_cubic.mcif'), ''));
  for (const name of ['{1|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,0}', "{1'|0,\\,0,\\,\\tfrac{1}{2}}", '{2_{010}|0,\\,0,\\,\\tfrac{1}{2}}', '{m_{010}|0,\\,0,\\,\\tfrac{1}{2}}']) {
    assert.ok(mno.includes(name), name);
  }
  const gd = named(magneticOperations(read('08_Gd3_Ru095Rh005_4_Al12_circular_helix.mcif'), ''));
  for (const name of ["{1'|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,0}", '{2_{001}|\\tfrac{1}{2},\\,0,\\,\\tfrac{1}{2}}', '{2_{010}|0,\\,\\tfrac{1}{2},\\,\\tfrac{1}{2}}', '{2_{100}|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,0}']) {
    assert.ok(gd.includes(name), name);
  }
  const m = await moyo();
  const mnf2 = read('01_MnF2_collinear.mcif');
  const crystal = named(crystalOperations(mnf2, crystalSymmetry(m, mnf2), ''));
  for (const name of ['{4^{+}_{001}|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,\\tfrac{1}{2}}', '{2_{110}|0}', '{\\bar{4}^{-}_{001}|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,\\tfrac{1}{2}}', '{m_{001}|0}']) {
    assert.ok(crystal.includes(name), name);
  }
  const magnetic = named(magneticOperations(mnf2, ''));
  assert.ok(magnetic.includes("{4^{+\\prime}_{001}|\\tfrac{1}{2},\\,\\tfrac{1}{2},\\,\\tfrac{1}{2}}"));
});

test('transformations as magnetic CIFs write them', () => {
  assert.deepEqual(parseTransform('a,a+2b,c;0,0,0'), { P: [[1, 1, 0], [0, 2, 0], [0, 0, 1]], p: [0, 0, 0] });
  const { P, p } = parseTransform('-1/4a-1/4b+1/2c,1/4a-1/4b,1/2a+1/2b;0,0,-1/2');
  assert.deepEqual(P, [[-0.25, 0.25, 0.5], [-0.25, -0.25, 0.5], [0.5, 0, 0]]);
  assert.deepEqual(p, [0, 0, -0.5]);
});

test('the crystal\'s operations that keep MnF2\'s moments are its magnetic group\'s unprimed half', async () => {
  const m = await moyo();
  const structure = read('01_MnF2_collinear.mcif');
  const crystal = crystalOperations(structure, crystalSymmetry(m, structure), '');
  const magnetic = magneticOperations(structure, '');
  const keep = crystal.order.flat(2).filter(i => maps(structure, crystal.operations[i], true));
  const unprimed = magnetic.order.flat(2).filter(i => !magnetic.names[i].primed);
  assert.equal(keep.length, 8);
  const Ainv = la.inverse(la.transpose(structure.lattice));  // (the translations compared in the cell, modulo its edges)
  const key = ([W, tau]) => [...W.flat(), ...la.apply(Ainv, tau).map(x => x - Math.floor(x + 1e-6))].map(x => (x + 0).toFixed(3)).join();
  assert.deepEqual(keep.map(i => crystal.operations[i]).map(key).sort(), unprimed.map(i => magnetic.operations[i]).map(key).sort());
});

test('a plain CIF\'s operations have no part for moments (U = 1), an MCIF\'s crystal group turns them as axial vectors', async () => {
  const m = await moyo();
  const nacl = read('COD_1000041_NaCl.cif');
  const plain = crystalOperations(nacl, crystalSymmetry(m, nacl), '');
  assert.ok(plain.operations.every(([, , U]) => U.every((row, i) => row.every((x, j) => x === (i === j ? 1 : 0)))));
  const mnf2 = read('01_MnF2_collinear.mcif');
  const axial = crystalOperations(mnf2, crystalSymmetry(m, mnf2), '');
  assert.ok(axial.operations.every(([W, , U]) => {
    const k = Math.sign(la.det(W));
    return U.every((row, i) => row.every((x, j) => Math.abs(x - k * W[i][j]) < 1e-9));
  }));
});
