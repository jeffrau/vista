// The CIF/MCIF reader: its syntax, its operations and elements, find-gamma's fixes for malformed files, and the
// examples' structures against find-gamma's (pymatgen's) reading of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { number, parseCif } from '../src/io/cif.js';
import { parseElement } from '../src/io/elements.js';
import { readStructure } from '../src/io/structure.js';
import { parseOperation } from '../src/io/symop.js';
import { moyo } from './helpers/moyo.js';
import { references } from './helpers/reference.js';
import { readExample } from './helpers/examples.js';

const example = name => readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8');
const MNF2 = example('01_MnF2_collinear.mcif');

test('values: quotes closed only before white space, text fields, lists, comments', () => {
  const { blocks, warnings } = parseCif([
    'data_x', "_a 'P 4'/n b m''", '_b "it\'s"  # a comment', '_c', ';', 'two', 'lines', ';', '_d [1/2 0 0 ]', '_e #x',
  ].join('\n'));
  const block = blocks[0];
  assert.equal(block.name, 'x');
  assert.equal(block.value('_a'), "P 4'/n b m'");
  assert.equal(block.value('_b'), "it's");
  assert.equal(block.value('_c'), 'two\nlines');
  assert.equal(block.value('_d'), '[1/2 0 0 ]');
  assert.equal(block.value('_e'), '?');
  assert.deepEqual(warnings, ['line 10: _e has no value']);
});

test('white space: Unicode spaces separate values too', () => {
  const { blocks } = parseCif('data_x\nloop_\n_p\n_q\na  0.66(3)  \nb 1\n');
  assert.deepEqual(blocks[0].column('_q'), ['0.66(3)', '1']);
});

test('tags: any case, and "." the same as "_"', () => {
  const { blocks } = parseCif('data_x\nloop_\n_space_group_symop.magn_operation_xyz\nx,y,z,+1\n-x,-y,-z,+1\n');
  assert.deepEqual(blocks[0].column('_Space_Group_Symop_Magn_Operation.xyz'), ['x,y,z,+1', '-x,-y,-z,+1']);
});

test('loops: short rows padded, a stray text field left out, a text field never closed closed', () => {
  const short = parseCif('data_x\nloop_\n_p\n_q\n_r\na 1 2\nb 3\nc 4 5\n');
  assert.deepEqual(short.blocks[0].column('_r'), ['2', '?', '5']);
  assert.match(short.warnings[0], /1 row with fewer values than tags, padded/);
  // Short rows that happen to add up to whole rows (MAGNDATA 1.858: three of six values and six of five).
  const even = parseCif('data_x\nloop_\n_p\n_q\n_r\na 1 2\nb 3\nc 4\n');
  assert.deepEqual(even.blocks[0].column('_p'), ['a', 'b', 'c']);
  assert.deepEqual(even.blocks[0].column('_r'), ['2', '?', '?']);
  // Rows over several lines, and several rows to a line, are rows as written.
  assert.deepEqual(parseCif('data_x\nloop_\n_p\n_q\n_r\na 1\n2\nb 3\n4\n').blocks[0].column('_r'), ['2', '4']);
  assert.deepEqual(parseCif('data_x\nloop_\n_p\n_q\na 1 b 2\nc 3 d 4\n').blocks[0].column('_q'), ['1', '2', '3', '4']);
  const stray = parseCif('data_x\nloop_\n_p\n_q\na 1\nb 2\n;\nsome text\n;\n_z 3\n');
  assert.deepEqual(stray.blocks[0].column('_p'), ['a', 'b']);
  assert.equal(stray.blocks[0].value('_z'), '3');
  const open = parseCif('data_x\n_t\n;\nnever closed\n_z 3\n');
  assert.equal(open.blocks[0].value('_t'), 'never closed');
  assert.equal(open.blocks[0].value('_z'), '3');
});

test('numbers: uncertainties (closed or not), typographic minus signs', () => {
  assert.equal(number('0.30464(5)'), 0.30464);
  assert.equal(number('3.84(15'), 3.84);
  assert.equal(number('-4.7(3)(1)'), -4.7);
  for (const dash of ['−', '–', '‐']) assert.equal(number(`${dash}0.30464`), -0.30464);
  assert.equal(number('?'), undefined);
  assert.equal(number('5.6lS(2)'), undefined);
});

test('operations: every way of writing them', () => {
  assert.deepEqual(parseOperation('-x+y,y,-z+1/2'), { R: [[-1, 1, 0], [0, 1, 0], [0, 0, -1]], t: [0, 0, 0.5], theta: 1 });
  assert.deepEqual(parseOperation('1/2+X, -y , z-0.25, -1'), { R: [[1, 0, 0], [0, -1, 0], [0, 0, 1]], t: [0.5, 0, -0.25], theta: -1 });
  assert.deepEqual(parseOperation('x−y,2z,+x').R, [[1, -1, 0], [0, 0, 2], [1, 0, 0]]);
  assert.throws(() => parseOperation('x,y'));
  assert.throws(() => parseOperation('x,y,z,2'));
});

test('elements from type symbols and labels', () => {
  const cases = { 'Fe3+': 'Fe', 'O2-': 'O', Mn1: 'Mn', la1: 'La', MN: 'Mn', N1: 'N', Ow: 'O', Hw: 'H', D: 'D', Xx: undefined };
  for (const [symbol, element] of Object.entries(cases)) assert.equal(parseElement(symbol), element, symbol);
});

test('a shared site is one species with both elements, and the moment weighted by occupancy', () => {
  const shared = MNF2.replace(/^Mn1 Mn 2 (\S+ \S+ \S+) 1\.00000000$/m, 'Mn1 Mn 2 $1 0.5\nFe1 Fe 2 $1 0.5');
  const s = readStructure(shared);
  assert.deepEqual([...new Set(s.sites.map(site => site.species))].sort(), ['F', 'Fe0.5Mn0.5']);
  const mixed = s.sites.filter(site => site.species === 'Fe0.5Mn0.5');
  assert.equal(mixed.length, 2);
  assert.deepEqual(mixed.map(site => site.occupancy), [1, 1]);
  assert.deepEqual(mixed.map(site => site.moment[2]), [2.3, -2.3]);  // only Mn's moment is given: half of it
  assert.deepEqual(s.warnings, []);
});

test('a partner with no occupancy is absent', () => {
  const s = readStructure(MNF2.replace(/^(Mn1 Mn 2 (\S+ \S+ \S+) 1\.00000000)$/m, '$1\nZn1 Zn 2 $2 0'));
  assert.deepEqual([...new Set(s.sites.map(site => site.species))], ['Mn', 'F']);
  assert.match(s.warnings[0], /Zn1: occupancy 0; left out/);
});

test('an atom listed twice is listed once', () => {
  const twice = MNF2.replace(/^(Mn1 Mn 2 .*)$/m, '$1\nMn2 Mn 2 0.5 0.5 0.5 1')
    .replace(/^(Mn1 -0\.0+ -0\.0+ 4\.6\S* 4\.6\S*)$/m, '$1\nMn2 0 0 -4.6 4.6');
  const s = readStructure(twice);
  assert.equal(s.sites.length, 6);
  assert.deepEqual(s.warnings, ['Mn2 repeats Mn1; left out']);
});

test('a typographic minus in a coordinate is a minus', () => {
  const ascii = MNF2.replace('F1 F 4 0.304640000000', 'F1 F 4 -0.304640000000');
  const key = s => s.sites.map(site => site.position.map(x => x.toFixed(6)).join(' ')).sort().join('|');
  for (const dash of ['−', '–', '‐']) {
    assert.equal(key(readStructure(ascii.replace('F1 F 4 -0.3', `F1 F 4 ${dash}0.3`))), key(readStructure(ascii)));
  }
  assert.notEqual(key(readStructure(ascii)), key(readStructure(MNF2)));
});

test('the magnetic space group label made regular (find-gamma tests/test_io.py)', async () => {
  const m = await moyo();
  const spaceGroupSymbol = n => m.space_group_type(n).hm_short;
  const cases = [
    [['_space_group_magn.number_BNS 14.75', '_space_group_magn.name_BNS "P 21/c"'], 'P 2_1/c', '14.75'],
    [['_space_group_magn.number_BNS 157.53', '_space_group_magn.name_BNS "P  31m"'], 'P 31m', '157.53'],
    [['_space_group_magn.number_BNS 155.48', '_space_group_magn.name_BNS "R_I  32"'], 'R_I 32', '155.48'],
    [['_space_group_magn.number_BNS 62.441', '_space_group_magn.name_BNS "Pnma.1"'], 'Pnma', '62.441'],
    [['_space_group_magn.number_BNS 198.9', '_space_group_magn.name_BNS "P 2_1 3 . 1"'], 'P 2_1 3', '198.9'],
    [['_space_group_magn.number_BNS 127.393', '_space_group_magn.name_BNS "P4/mb’m’"'], "P4/mb'm'", '127.393'],
    [['_space_group_magn.number_BNS 56.374', '_space_group_magn.name_BNS "\'P_A c c n\' "'], 'P_A c c n', '56.374'],
    [['_space_group_magn.number_BNS "No. 160.67"', '_space_group_magn.name_BNS "R 3 m\'"'], "R 3 m'", '160.67'],
    [['_space_group.magn_number_BNS  125.367', '_space_group.magn_name_BNS  "P  4\'/n  b  m\'"'], "P 4'/n b m'", '125.367'],
  ];
  for (const [lines, bns, bnsNumber] of cases) {
    const text = ['data_x', ...lines, '_chemical_formula_sum "Nd Ba Mn2⁢ O6"', '_cell_length_a 4', '_cell_length_b 4',
      '_cell_length_c 4', '_cell_angle_alpha 90', '_cell_angle_beta 90', '_cell_angle_gamma 90',
      'loop_', '_atom_site_label', '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z', 'Mn1 0 0 0'].join('\n');
    const { metadata } = readStructure(text, { spaceGroupSymbol });
    assert.deepEqual([metadata.magneticGroup.bns, metadata.magneticGroup.bnsNumber], [bns, bnsNumber]);
    assert.equal(metadata.formula, 'Nd Ba Mn2 O6');
  }
});

// The examples as find-gamma reads them (pymatgen and its fixes): the same cell, and the same sites (matched by
// place, since pymatgen sorts them) with the same species, occupancies and moments.
for (const reference of references) {
  test(`the example read as find-gamma reads it: ${reference.source.file}`, async () => {
    const s = await readExample(reference.source.file);
    const cell = reference.cell;
    s.lattice.forEach((row, i) => row.forEach((x, j) => assert.ok(Math.abs(x - cell.lattice[i][j]) < 1e-9, `lattice ${i},${j}`)));
    assert.equal(s.sites.length, cell.positions.length);
    const unmatched = new Set(s.sites.keys());
    cell.positions.forEach((position, i) => {
      const k = [...unmatched].find(j => s.sites[j].position.every((x, a) => {
        const d = x - position[a];
        return Math.abs(d - Math.round(d)) < 1e-6;
      }));
      assert.ok(k !== undefined, `no site at ${position}`);
      unmatched.delete(k);
      const site = s.sites[k];
      assert.equal(site.species, cell.elements[i]);
      assert.ok(Math.abs(site.occupancy - cell.occupancies[i]) < 1e-9, `occupancy at ${position}`);
      site.moment.forEach((x, a) => assert.ok(Math.abs(x - cell.magmoms[i][a]) < 1e-6, `moment at ${position}`));
    });
    // (no notes, but that a file naming its group without its operations was given them: BaTiO3's COD 2100858)
    assert.deepEqual(s.warnings.filter(note => !/^no operations listed: those of /.test(note)), []);
  });
}

// A tetragonal cell (P4/m), one atom on the 4-fold axis and one off it, with anisotropic U (and B, β) and U_iso.
const ADP = (aniso, extra = '') => `data_adp
_cell_length_a 4
_cell_length_b 4
_cell_length_c 6
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
loop_
_space_group_symop_operation_xyz
x,y,z
-y,x,z
-x,-y,z
y,-x,z
-x,-y,-z
y,-x,-z
x,y,-z
-y,x,-z
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_U_iso_or_equiv
Fe1 Fe3+ 0 0 0 0.01
O1 O-2 0.3 0 0 0.02
H1 H 0.3 0.3 0.25 0.04
${aniso}${extra}`;

test('displacement parameters: U_ij, B_ij and β_ij to Cartesian U, turned onto each image as R U Rᵀ; U_iso where no U_ij', () => {
  const close = (p, q) => p.flat().every((x, i) => Math.abs(x - q.flat()[i]) < 1e-9);
  const star = [1 / 4, 1 / 4, 1 / 6], pairs = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];  // (the reciprocal lengths)
  for (const [kind, factor] of [['U', () => 1], ['B', () => 8 * Math.PI ** 2], ['beta', ([i, j]) => 2 * Math.PI ** 2 * star[i] * star[j]]]) {
    const write = values => values.map((x, n) => x * factor(pairs[n])).join(' ');
    const s = readStructure(ADP(`loop_\n_atom_site_aniso_label\n${['11', '22', '33', '12', '13', '23'].map(ij => `_atom_site_aniso_${kind}_${ij}`).join('\n')}\nFe1 ${write([0.01, 0.01, 0.03, 0, 0, 0])}\nO1 ${write([0.01, 0.02, 0.03, 0, 0, 0])}\n`));
    const fe = s.sites.find(site => site.label === 'Fe1');
    assert.ok(close(fe.displacement.U, [[0.01, 0, 0], [0, 0.01, 0], [0, 0, 0.03]]), kind);
    assert.equal(fe.displacement.isotropic, false);
    // O1 at (0.3, 0, 0): U_xx 0.01, U_yy 0.02; its image by the 4-fold at (0, 0.3, 0): the two swapped.
    const at = (x, y) => s.sites.find(site => site.label === 'O1' && Math.abs(site.position[0] - x) < 1e-6 && Math.abs(site.position[1] - y) < 1e-6);
    assert.ok(close(at(0.3, 0).displacement.U, [[0.01, 0, 0], [0, 0.02, 0], [0, 0, 0.03]]), kind);
    assert.ok(close(at(0, 0.3).displacement.U, [[0.02, 0, 0], [0, 0.01, 0], [0, 0, 0.03]]), kind);
    const h = s.sites.find(site => site.label === 'H1');
    assert.ok(close(h.displacement.U, [[0.04, 0, 0], [0, 0.04, 0], [0, 0, 0.04]]));
    assert.equal(h.displacement.isotropic, true);
  }
  const npd = readStructure(ADP('loop_\n_atom_site_aniso_label\n_atom_site_aniso_U_11\n_atom_site_aniso_U_22\n_atom_site_aniso_U_33\n_atom_site_aniso_U_12\n_atom_site_aniso_U_13\n_atom_site_aniso_U_23\nFe1 0.01 0.01 -0.01 0 0 0\n'));
  assert.deepEqual(npd.warnings, ['Fe1: its displacement parameters are not positive definite; left out']);
  assert.equal(npd.sites.find(site => site.label === 'Fe1').displacement.isotropic, true);  // (its U_iso instead)
});

test('oxidation states: from the type symbols (Fe3+, O-2), or the atom types\' oxidation numbers; none where neither says', () => {
  const s = readStructure(ADP(''));
  assert.deepEqual([...new Set(s.sites.map(site => `${site.label}:${site.oxidation}`))], ['Fe1:3', 'O1:-2', 'H1:null']);
  const typed = readStructure(ADP('', 'loop_\n_atom_type_symbol\n_atom_type_oxidation_number\nH 1\n'));
  assert.equal(typed.sites.find(site => site.label === 'H1').oxidation, 1);
  assert.equal(readStructure(MNF2).sites[0].oxidation, null);
});
