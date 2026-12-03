// Standard uncertainties (src/analysis/uncertainty.js, A12): read as CIFs write them, carried to distances and angles,
// written back by IUCr's rule. Baddeleyite's (COD 2300296) Zr–O bonds, 2.04 to 2.26 Å as published, each to about
// 0.005 Å from its O coordinates' 0.001; a tetragonal cell's a = b one parameter (σ(a)/√2 for a face diagonal's half).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { number, uncertainty } from '../src/io/cif.js';
import { readStructure } from '../src/io/structure.js';
import { measure, uncertaintyOf, written } from '../src/analysis/uncertainty.js';

const close = (x, y, tolerance = 1e-9) => assert.ok(Math.abs(x - y) < tolerance, `${x} ≠ ${y}`);

test('uncertainties read in units of the number\'s last digit, none where none is written', () => {
  for (const [text, value, su] of [['3.8418(2)', 3.8418, 2e-4], ['0.30(15)', 0.3, 0.15], ['1234(5)', 1234, 5], ['1.5e-3(2)', 1.5e-3, 2e-4],
    ['3.84(15', 3.84, 0.15], ['−0.0680(10)', -0.068, 1e-3], ['90', 90, 0], ['0.5', 0.5, 0]]) {
    close(number(text), value);
    close(uncertainty(text), su, 1e-12);
  }
  assert.equal(uncertainty('?'), undefined);
});

test('a value written with its uncertainty: two digits up to 19, else one', () => {
  assert.equal(written(2.10134, 0.00037), '2.1013(4)');
  assert.equal(written(2.10134, 0.00015), '2.10134(15)');
  assert.equal(written(93.214, 0.023), '93.21(2)');
  assert.equal(written(5.1477, 0.0001), '5.14770(10)');
  assert.equal(written(12.34, 1.2), '12.3(12)');
  assert.equal(written(2.1, 0), null);
});

test('cell lengths written alike are one parameter: a tetragonal cell\'s face diagonal', () => {
  const cell = { a: 4, b: 4, c: 6, alpha: 90, beta: 90, gamma: 90 };
  const model = { cell, sigma: { a: 0.1, b: 0.1, c: 0, alpha: 0, beta: 0, gamma: 0 }, rows: [[0, 0, 0]] };
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const atoms = [{ row: 0, R: I, f: [0, 0, 0] }, { row: 0, R: I, f: [0.5, 0.5, 0] }];
  close(measure(cell, atoms.map(atom => atom.f)), 2 * Math.SQRT2);
  close(uncertaintyOf(model, atoms), 0.1 / Math.SQRT2, 1e-7);
});

test('baddeleyite\'s Zr–O bonds: 2.037(5) to 2.261(5) Å, from the file\'s uncertainties', () => {
  const s = readStructure(readFileSync(new URL('../examples/COD_2300296_ZrO2_baddeleyite.cif', import.meta.url), 'utf8'));
  assert.deepEqual(s.parameters.sigma, { a: 0.0001, b: 0.0002, c: 0.0002, alpha: 0, beta: 0.002, gamma: 0 });
  const p = s.parameters, model = { cell: p, sigma: p.sigma, rows: s.rows.map(row => row.sigma) };
  const zr = s.sites.find(site => site.species.startsWith('Zr'));
  const centre = { row: zr.row, R: zr.R, f: zr.position };
  const bonds = [];
  for (const o of s.sites.filter(site => site.species.startsWith('O'))) {
    for (const n of [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => [-1, 0, 1].map(k => [i, j, k])))) {
      const ligand = { row: o.row, R: o.R, f: o.position.map((x, k) => x + n[k]) };
      const d = measure(p, [centre.f, ligand.f]);
      if (d < 2.4) bonds.push(written(d, uncertaintyOf(model, [centre, ligand])));
    }
  }
  bonds.sort();
  assert.deepEqual(bonds, ['2.037(5)', '2.062(5)', '2.136(5)', '2.179(5)', '2.184(5)', '2.258(5)', '2.261(5)']);
});
