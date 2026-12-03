// The page's text: formulas, group symbols as the tables write them, references.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { composition, displayFormula, fileSpaceGroup, formulaHtml, formulaParts, nameHtml, referenceHtml, sameComposition, settingOf, spaceGroupTex } from '../src/ui/format.js';
import { moyo } from './helpers/moyo.js';

test('formulas: their parts, and databases\' alphabetical order made electropositive first', () => {
  assert.deepEqual(formulaParts('Ca3Co2-xMnxO6'), [['Ca', '3'], ['Co', '2-x'], ['Mn', 'x'], ['O', '6']]);
  assert.deepEqual(formulaParts('KyFe2-xSe2'), [['K', 'y'], ['Fe', '2-x'], ['Se', '2']]);
  assert.equal(formulaHtml('Mn F2'), 'MnF<sub>2</sub>');
  const cases = { 'O3 Sr Ti': 'SrTiO3', 'Cl Na': 'NaCl', 'O2 Ti': 'TiO2', 'Mn F2': 'MnF2', 'Gd3 Ru3.8 Rh0.2 Al12': 'Gd3Ru3.8Rh0.2Al12',
    'Cr2 O3': 'Cr2O3', 'C2 H6 O': 'C2H6O', 'Fe Mg O4 Si': 'MgFeSiO4' };
  for (const [sum, shown] of Object.entries(cases)) assert.equal(displayFormula(sum), shown, sum);
});

test('formulas break after a count, never inside a bracket\'s close; a composition, whatever its order and scale', () => {
  assert.equal(formulaHtml('K0.01Na0.88'), 'K<sub>0.01</sub><wbr>Na<sub>0.88</sub>');  // (#160's file formula: the user's)
  assert.equal(nameHtml('Al6(BO3)3Si6'), 'Al<sub>6</sub><wbr>(BO<sub>3</sub>)<sub>3</sub><wbr>Si<sub>6</sub>');
  assert.deepEqual(composition('NaFe3Al6(BO3)3Si6O18(OH)4'), { Na: 1, Fe: 3, Al: 6, B: 3, O: 31, Si: 6, H: 4 });
  assert.deepEqual(composition('CuSO4·5H2O'), { Cu: 1, S: 1, O: 9, H: 10 });
  assert.ok(sameComposition('SrS2O6·4H2O', 'H8 O10 S2 Sr'));
  assert.ok(sameComposition('[C(NH2)3]2SO4', 'C2 H12 N6 O4 S'));
  assert.ok(!sameComposition('NaFe3Al6(BO3)3Si6O18(OH)4', 'K0.01 Na0.88 Fe3 Al6 B3 Si6 O31 H4'));
});

test('a symbol\'s setting in International Tables\' words', () => {
  assert.deepEqual(settingOf('R3m:H'), { symbol: 'R3m', words: 'hexagonal axes' });
  assert.deepEqual(settingOf('R-3c:R'), { symbol: 'R-3c', words: 'rhombohedral axes' });
  assert.deepEqual(settingOf('Fd-3m:2'), { symbol: 'Fd-3m', words: 'origin choice 2' });
  assert.deepEqual(settingOf('P2_1/c'), { symbol: 'P2_1/c', words: null });
});

test('group symbols as the tables write them (find-gamma web/render.py, file_space_group)', async () => {
  const m = await moyo();
  const cases = [['P 63 2 2', '182', 'P6_322'], ['R 32', '155', 'R32'], ['P 321', '150', 'P321'], ['P 42/m n m', '136', 'P4_2/mnm'],
    ['P 1 21/c 1', '14', 'P12_1/c1'], ['P 21/n', '14', 'P2_1/n'], ['F d -3 m :2', '227', 'Fd-3m:2'], ['P 31 2 1', '152', 'P3_121'],
    ['P 42/m n m', undefined, 'P42/mnm']];
  for (const [written, number, read] of cases) assert.equal(fileSpaceGroup(written, number, m), read, written);
  assert.equal(spaceGroupTex('P4_2/mnm'), 'P4_{2}/mnm');
  assert.equal(spaceGroupTex("P4_2'/mnm'"), "P4_{2}'/mnm'");
  assert.equal(spaceGroupTex('Fd-3m:2'), 'Fd\\bar{3}m{:}2');
  assert.equal(spaceGroupTex('P\\input{x}'), 'Pinputx');  // a file's text never reaches TeX as commands
});

test('references: journal, volume, page, year, linked to the DOI', () => {
  assert.equal(referenceHtml({ journal: 'PHYSICAL REVIEW LETTERS', volume: '100', page: '047601', year: '2008', doi: '10.1103/PhysRevLett.100.047601' }),
    '<a href="https://doi.org/10.1103/PhysRevLett.100.047601" rel="noopener" target="_blank">Physical Review Letters <b>100</b>, 047601 (2008)</a>');
  assert.equal(referenceHtml({ journal: 'Nature', year: '2025', doi: 'not a doi' }), 'Nature (2025)');
});
