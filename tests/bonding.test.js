// Bonds, molecules, hydrogen bonds and contacts (src/analysis/bonding.js, A9). α-Glycine (COD 2103307, neutrons): four
// molecules of ten in the cell, and three N–H···O bonds from each, as the file's own _geom_hbond lists them (the two it
// lists past 2.5 Å or under 120° left out). CuSO₄·5H₂O (COD 9008253, neutrons): [Cu(H₂O)₄]²⁺, SO₄²⁻ and the lattice water
// as molecules (the Jahn–Teller Cu–O, 2.4 Å, beyond the bonds' reach), every water H donating. The examples' oxides and
// fluorides: one periodic piece, no molecules, no contacts. A disordered part's alternatives are never bonded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { bonding, partsOf } from '../src/analysis/bonding.js';

const analyse = text => {
  const s = readStructure(text, { name: 'test' });
  const sites = s.sites.map(site => ({ frac: site.position.map(v => v - Math.floor(v)), name: site.species, disorder: site.disorder ? { ...site.disorder, op: site.op } : null, occupancy: site.occupancy }));
  return { s, result: bonding({ lattice: s.lattice, sites }) };
};
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('α-glycine: four molecules of ten, three N–H···O bonds each, as the file lists them', () => {
  const { s, result } = analyse(file('../examples/COD_2103307_glycine.cif'));
  const molecules = result.pieces.filter(piece => !piece.periodic && piece.sites.length > 1);
  assert.deepEqual(molecules.map(piece => piece.sites.length), [10, 10, 10, 10]);
  assert.equal(result.hbonds.length, 12);
  const label = i => s.sites[i].label;
  const found = new Map(result.hbonds.map(hb => [`${label(hb.d.site)}-${label(hb.h)}···${label(hb.a.site)}`, hb]));
  for (const [name, ha, da, angle] of [['N3-H6···O1', 1.7293, 2.7713, 169.23], ['N3-H7···O2', 1.820, 2.8474, 168.8], ['N3-H8···O2', 2.101, 3.0650, 154.26]]) {
    const hb = found.get(name);
    assert.ok(hb, name);
    assert.ok(Math.abs(hb.ha - ha) < 0.002 && Math.abs(hb.da - da) < 0.002 && Math.abs(hb.angle - angle) < 0.1, `${name}: ${hb.ha} ${hb.da} ${hb.angle}`);
  }
  assert.equal(found.size, 3);  // (N3–H6···O2, 2.642 Å, and N3–H8···O1, 114.9°, left out)
  assert.ok(result.contacts.length > 0 && result.contacts.every(c => c.distance < c.sum));
  // (no contact is a hydrogen bond's H···A or D···A: the hydrogen bond shows those)
  assert.ok(!result.contacts.some(c => result.hbonds.some(hb => Math.abs(c.distance - hb.ha) < 1e-9 || Math.abs(c.distance - hb.da) < 1e-9)));
});

test('CuSO₄·5H₂O: the cation, the anion and the lattice water as molecules; every water H a donor', () => {
  const { s, result } = analyse(file('../examples/COD_9008253_CuSO4_5H2O.cif'));
  const molecules = result.pieces.filter(piece => !piece.periodic && piece.sites.length > 1);
  const formula = piece => piece.sites.map(i => s.sites[i].species).sort().join('');
  assert.deepEqual(molecules.map(formula).sort(), ['CuHHHHHHHHOOOO', 'CuHHHHHHHHOOOO', 'HHO', 'HHO', 'OOOOS', 'OOOOS']);
  const donors = new Set(result.hbonds.map(hb => hb.h));
  assert.equal(donors.size, s.sites.filter(site => site.species === 'H').length);  // (all 20 H of the cell)
  assert.ok(result.hbonds.every(hb => hb.ha < 2.5 && hb.angle > 120));
});

// Ice Ih (COD 9015208, neutrons): its H half there, two on each O–O line, 0.76 Å apart: never bonded to each other
// (the file states no disorder groups); each O bonded to its four near H, each H to its O.
test('ice Ih: each O bonded to its four near H, each H to its O, no H–H', () => {
  const { s, result } = analyse(file('../examples/COD_9015208_ice_Ih.cif'));
  const species = i => s.sites[i].species;
  assert.equal(result.bonds.filter(b => species(b.i) === 'H' && species(b.j) === 'H').length, 0);
  s.sites.forEach((site, i) => assert.equal(result.neighbours[i].length, site.species === 'O' ? 4 : 1, `${site.label} ${i}`));
});

test('the examples\' oxides and fluorides: one periodic piece each, no molecules, no contacts', () => {
  for (const name of ['../examples/01_MnF2_collinear.mcif', '../examples/06_Cr2O3_collinear.mcif', '../examples/COD_1526860_SiO2_quartz.cif', 'fixtures/COD_7212245_SrTiO3.cif']) {
    const { result } = analyse(file(name));
    assert.equal(result.pieces.length, 1, name);
    assert.ok(result.pieces[0].periodic, name);
    assert.equal(result.contacts.length, 0, name);
    assert.equal(result.hbonds.length, 0, name);
  }
});

test('a disordered part: its alternatives (two groups, or a negative group\'s images) never bonded', () => {
  const cif = (rows, ops = ['x,y,z']) => `data_t
_cell_length_a 10
_cell_length_b 10
_cell_length_c 10
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
loop_
_space_group_symop_operation_xyz
${ops.map(op => `'${op}'`).join('\n')}
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_disorder_group
${rows.join('\n')}
`;
  // C2A and C2B, 0.6 Å apart, each bonded to C1 but not to the other.
  const two = analyse(cif(['C1 C 0.5 0.5 0.5 1 .', 'C2A C 0.65 0.5 0.5 0.5 1', 'C2B C 0.65 0.56 0.5 0.5 2'])).result;
  const pairs = two.bonds.map(({ i, j }) => [i, j].sort().join('-')).sort();
  assert.deepEqual(pairs, ['0-1', '0-2']);
  // A negative group across an inversion centre: an atom and its own image (1.2 Å apart) are alternatives.
  const negative = analyse(cif(['C1 C 0.06 0 0 0.5 -1'], ['x,y,z', '-x,-y,-z'])).result;
  assert.equal(negative.bonds.length, 0);
  const plain = analyse(cif(['C1 C 0.06 0 0 0.5 .'], ['x,y,z', '-x,-y,-z'])).result;
  assert.equal(plain.bonds.length, 1);
  assert.deepEqual(partsOf('Cr0.5Mn0.5'), [['Cr', 0.5], ['Mn', 0.5]]);
});
