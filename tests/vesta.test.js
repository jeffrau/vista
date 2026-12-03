// VESTA's own files (src/io/vesta.js): a .vesta written in VESTA's layout (tests/fixtures/MnF2.vesta: MnF₂, with
// uncertainties, displacements, a second phase; VESTA itself reads it, its Mn–F octahedra drawn) read as vista reads a
// CIF, and its look kept apart; a label with a space read whole; a cell that does not fit its own operations made to,
// as VESTA does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { isVesta, parseVesta, readVesta } from '../src/io/vesta.js';
import { ReadError } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { moyo } from './helpers/moyo.js';

const MNF2 = readFileSync(new URL('fixtures/MnF2.vesta', import.meta.url), 'utf8');

test('a .vesta is told by its first line', () => {
  assert.ok(isVesta(MNF2));
  assert.ok(!isVesta('data_x\n_cell_length_a 1\n'));
});

test("MnF₂: its cell, operations and sites as a CIF's, its group found; the first phase only", async () => {
  const structure = await readVesta(MNF2, { name: 'MnF2.vesta' });
  assert.deepEqual(['a', 'b', 'c', 'alpha', 'beta', 'gamma'].map(k => structure.parameters[k]), [4.8736, 4.8736, 3.3, 90, 90, 90]);
  assert.ok(Math.abs(structure.parameters.sigma.a - 0.0004) < 1e-9 && Math.abs(structure.parameters.sigma.c - 0.0003) < 1e-9, 'the cell\'s uncertainties');
  assert.equal(structure.operations.length, 16);
  const count = element => structure.sites.filter(site => site.species === element).length;
  assert.deepEqual([count('Mn'), count('F'), structure.sites.length], [2, 4, 6]);
  assert.equal(structure.source.format, 'vesta');
  assert.equal((await moyo().then(m => crystalSymmetry(m, structure))).number, 136);
  // (F's row: its place, and its formal charge, F⁻, as an oxidation state)
  const f = structure.sites.find(site => site.species === 'F');
  assert.deepEqual(f.position.map(x => Number(x.toFixed(5))), [0.30464, 0.30464, 0]);
  assert.equal(f.oxidation, -1);
  assert.equal(structure.sites.find(site => site.species === 'Mn').oxidation, 2);
});

test('a label with a space read whole (VESTA writes them, "Long bond", and drops their lines as it reads them back)', async () => {
  const spaced = MNF2.replace(/ {8}F1/g, '     F one');
  const { sites } = parseVesta(spaced);
  assert.deepEqual(sites.map(site => [site.label, site.occupancy, site.position]), [['Mn1', 1, [0, 0, 0]], ['F one', 1, [0.30464, 0.30464, 0]]]);
  assert.equal((await readVesta(spaced)).sites.length, 6);
});

test("displacements: Mn's U as written, F's row of zeros none; an uncertainty of a whole cell none", async () => {
  const structure = await readVesta(MNF2);
  const mn = structure.sites.find(site => site.species === 'Mn' && site.position.every(x => x === 0));
  assert.ok(mn.displacement && !mn.displacement.isotropic);
  assert.ok(Math.abs(mn.displacement.U[2][2] - 0.012) < 1e-9 && Math.abs(mn.displacement.U[0][1] - 0.001) < 1e-9, JSON.stringify(mn.displacement.U));
  assert.equal(structure.sites.find(site => site.species === 'F').displacement, null);
  const { sites } = parseVesta(MNF2);
  assert.deepEqual(sites[1].sigma, [0.00005, 0.00005, 0]);
});

test('operations written as a CIF writes them: 6₃ as x-y,x,z+1/2, a transformed cell\'s near-whole entries whole', () => {
  const hexagonal = MNF2.replace('136 1 P 42/m n m', '194 1 P 63/m m c')
    .replace(/SYMOP\n[\s\S]*?\n -1\.0[^\n]*\n/, 'SYMOP\n 0.0 0.0 0.0  1 0 0  0 1 0  0 0 1  1\n 0.0 0.0 0.5  1 -1 0  1 0 0  0 0 1  1\n 0.0 0.0 0.0  -3.09448e-7 1 0  -1 3.09448e-7 0  0 0 -1  1\n -1.0 -1.0 -1.0  0 0 0  0 0 0  0 0 0\n')
    .replace('4.873600   4.873600   3.300000  90.000000  90.000000  90.000000', '4.873600   4.873600   3.300000  90.000000  90.000000 120.000000');
  const { cif } = parseVesta(hexagonal);
  assert.ok(cif.includes('\nx-y,x,z+1/2\n') && cif.includes('\ny,-x,-z\n'), cif);
});

test('a cell its own operations do not fit, made to as VESTA does (b = a in P-62m), and told', async () => {
  const ops = ['x,y,z', '-y,x-y,z', '-x+y,-x,z', 'x,y,-z', '-y,x-y,-z', '-x+y,-x,-z', 'y,x,-z', 'x-y,-y,-z', '-x,-x+y,-z', 'y,x,z', 'x-y,-y,z', '-x,-x+y,z'];
  const row = op => {
    const R = op.split(',').map(part => ['x', 'y', 'z'].map(a => (part.match(new RegExp(`([+-]?)${a}`)) ? (part.match(new RegExp(`([+-]?)${a}`))[1] === '-' ? -1 : 1) : 0)));
    return ` 0.0 0.0 0.0  ${R.flat().join(' ')}  1`;
  };
  const file = MNF2.replace('136 1 P 42/m n m', '189 1 P -6 2 m')
    .replace(/SYMOP\n[\s\S]*?\n -1\.0[^\n]*\n/, `SYMOP\n${ops.map(row).join('\n')}\n -1.0 -1.0 -1.0  0 0 0  0 0 0  0 0 0\n`)
    .replace('4.873600   4.873600   3.300000  90.000000  90.000000  90.000000', '6.606750   6.067500   3.657000  90.000000  90.000000 120.000000');
  const structure = await readVesta(file);
  assert.equal(structure.parameters.b, 6.60675);
  assert.ok(structure.warnings.some(w => w.includes('b 6.0675 → 6.60675 Å')), structure.warnings.join('; '));
});

test("its look: each site's radius, colours and polyhedron's opacity, the bond rule, the boundary, the model, the view", () => {
  const { look } = parseVesta(MNF2);
  assert.deepEqual(look.sites.map(({ label, radius, colour, opacity }) => [label, radius, colour, opacity]), [['Mn1', 1.2, '#a8089e', 0.8], ['F1', 0.6, '#90e050', 0.8]]);
  assert.deepEqual(look.bonds, [{ a: 'Mn', b: 'F', min: 0, max: 2.3, search: 0, boundary: 1, polyhedra: true, byLabel: false, radius: 0.25, colour: '#7f7f7f' }]);
  assert.deepEqual(look.bounds, [[0, 1], [0, 1], [-0.1, 1.1]]);
  assert.equal(look.cutoffs, 1);
  assert.equal(look.style, 2);
  // (no POLYS or BONDS: VESTA's defaults, atoms, bonds and polyhedra, and bicolor cylinders; no vectors, no arrows)
  assert.deepEqual([look.polyhedraStyle, look.bondStyle, look.arrows], [1, 1, null]);
  assert.deepEqual(parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nBONDS   0\nPOLYS   2')).look.polyhedraStyle, 2);
  // (atoms as balls, no ATOMS; ATOMS's second number 1, displacement ellipsoids, at ATOMP's probability: the user's K₂IrCl₆)
  assert.deepEqual([look.ellipsoids, look.probability], [false, null]);
  const ellipsoids = parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nATOMS   0  1  1\nATOMP\n100 100   1  50  2.0   0')).look;
  assert.deepEqual([ellipsoids.ellipsoids, ellipsoids.probability], [true, 0.5]);
  // (the atoms' finish, ATOMM, and the first light's ambient and diffuse, LIGHT0: VESTA's usual; an older file's fractions)
  assert.deepEqual([look.finish, look.light], [null, null]);
  const light = rows => `LIGHT0 1\n${' 1 0 0 0\n 0 1 0 0\n 0 0 1 0\n 0 0 0 1\n 0 0 20 0\n 0 0 -1\n'}${rows}`;
  const lit = parseVesta(MNF2.replace('MODEL   2  1  0', `MODEL   2  1  0\n${light(' 26 26 26 255\n 179 179 179 255\n 255 255 255 255')}\nATOMM\n 204 204 204 255\n  25.600\nBONDM\n 255 255 255 255\n 128.000`)).look;
  assert.deepEqual([lit.finish, lit.light].map(x => JSON.stringify(x, (k, v) => (typeof v === 'number' ? Number(v.toFixed(4)) : v))),
    ['{"specular":0.8,"shininess":0.2}', '{"ambient":0.102,"diffuse":0.702,"ambientColour":"#ffffff","diffuseColour":"#ffffff","toward":[0,0,1]}']);
  // (a tinted light: its colours' hues at full strength, their strength in ambient and diffuse)
  const tinted = parseVesta(MNF2.replace('MODEL   2  1  0', `MODEL   2  1  0\n${light(' 40 30 20 255\n 0 90 180 255\n 255 255 255 255')}`)).look.light;
  assert.deepEqual([tinted.ambientColour, tinted.diffuseColour, tinted.ambient.toFixed(4), tinted.diffuse.toFixed(4)], ['#ffbf80', '#0080ff', '0.1176', '0.3529']);
  // (the light turned by its matrix: from its third column, in the view's frame; VESTA, turned about y, lit from the right)
  const turned = `LIGHT0 1\n 0.707107 0 0.707107 0\n 0 1 0 0\n -0.707107 0 0.707107 0\n 0 0 0 1\n 0 0 20 0\n 0 0 -1\n 26 26 26 255\n 179 179 179 255\n 255 255 255 255`;
  assert.deepEqual(parseVesta(MNF2.replace('MODEL   2  1  0', `MODEL   2  1  0\n${turned}`)).look.light.toward, [0.707107, 0, 0.707107]);
  assert.deepEqual(lit.bondFinish, { specular: 1, shininess: 1 });  // (BONDM, the bonds' finish: VESTA's usual)
  // (DPTHQ, depth-cueing: on or off, its starting and ending depths; none where the file has none)
  assert.equal(look.depth, null);
  assert.deepEqual(parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nDPTHQ 1 -0.5000  3.5000')).look.depth, { on: true, start: -0.5, end: 3.5 });
  assert.deepEqual(parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nDPTHQ 0  0.2500  2.0000')).look.depth, { on: false, start: 0.25, end: 2 });
  // (POLYP: the polyhedra's edges, shown, width (px), colour; UCOLP: the cells' lines, style, which cells, width,
  // colour (an older file's without the style); LABEL: the site's or the element's, size; LBLAT: any labelled; an absent
  // list none, not atom 0)
  assert.deepEqual([look.edges, look.cell, look.label, look.labelled, look.deletedAtoms], [{ on: true, width: 1, colour: '#b4b4b4' }, null, null, false, []]);
  const styled = parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nLABEL 1    12  1.000 0\nPOLYP\n 204 1  5.000 255   0   0\nUCOLP\n   0   2  3.000 128 128 128')
    .replace('\nSPLAN\n', '\nLBLAT\n 0 1 2 -1\nSPLAN\n')).look;
  assert.deepEqual([styled.edges, styled.cell, styled.label, styled.labelled],
    [{ on: true, width: 5, colour: '#ff0000' }, { style: 0, show: 2, width: 3, colour: '#808080' }, { site: true, size: 12 }, true]);
  assert.deepEqual(parseVesta(MNF2.replace('MODEL   2  1  0', 'MODEL   2  1  0\nUCOLP\n   1  1.000   0   0 255')).look.cell, { style: 0, show: 1, width: 1, colour: '#0000ff' });
  const older = parseVesta(MNF2.replace('MODEL   2  1  0', `MODEL   2  1  0\n${light(' 0.100 0.100 0.100 1.000\n 0.700 0.700 0.700 1.000\n 1 1 1 1')}\nATOMM\n 1.000 1.000 1.000 1.000\n 1.000 1.000 1.000 1.000`)).look;
  assert.deepEqual([older.finish, older.light.ambient.toFixed(4), older.light.diffuse.toFixed(4)], [null, '0.1000', '0.7000']);
  // (the view: the screen's up and out in the cell's coordinates; c up, a toward the eye, in VESTA's a-along-x axes)
  const scene = '\nSCENE\n 0.000000  1.000000  0.000000  0.000000\n 0.000000  0.000000  1.000000  0.000000\n 1.000000  0.000000  0.000000  0.000000\n 0 0 0 1\n';
  const { view } = parseVesta(MNF2.replace('\nSPLAN\n', `${scene}SPLAN\n`)).look;
  assert.deepEqual([...view.up, ...view.out].map(x => Number(x.toFixed(6)) + 0), [0, 0, 1 / 3.3, 1 / 4.8736, 0, 0].map(x => Number(x.toFixed(6))));
});

test('no crystal: a molecule, a file with no sites, refused', async () => {
  await assert.rejects(readVesta(MNF2.replace('\nCRYSTAL\n', '\nMOLECULE\n')), ReadError);
  await assert.rejects(readVesta(MNF2.replace(/STRUC\n[\s\S]*?\n {2}0 0 0 0 0 0 0\n/, 'STRUC\n  0 0 0 0 0 0 0\n')), /no sites/);
});

// MnF₂'s moments as VESTA keeps them: vectors pinned to atoms (the copy, the operation's number: 1, the identity; 3, the
// 4₂ screw, which takes the corner's Mn to the middle's), or on the whole site of a magnetic crystal.
const PINNED = MNF2.replace('VECTR\n 0 0 0 0 0\nVECTT\n 0 0 0 0 0\n',
  'VECTR\n   1    0.00000    0.00000    4.60000 0\n    1   1    0    0    0\n 0 0 0 0 0\n   2    0.00000    0.00000   -4.60000 0\n    1   3    0    0    0\n 0 0 0 0 0\n 0 0 0 0 0\n'
  + 'VECTT\n   1  0.500 255   0   0 1\n   2  0.500 255   0   0 1\n 0 0 0 0 0\n');

test("moments pinned to atoms: each where VESTA puts it, the group that keeps them found and named (MnF₂'s P4₂'/mnm')", async () => {
  assert.notEqual(PINNED, MNF2);
  const structure = await readVesta(PINNED, { moyo: await moyo() });
  const mn = structure.sites.filter(site => site.species === 'Mn');
  const z = position => mn.find(site => site.position.every((x, k) => Math.abs(x - position[k]) < 1e-6)).moment[2];
  assert.deepEqual([z([0, 0, 0]), z([0.5, 0.5, 0.5])].map(x => Number(x.toFixed(6))), [4.6, -4.6]);
  assert.equal(structure.metadata.magneticGroup.bns, "P4_2'/mnm'");
  assert.equal(structure.metadata.magneticGroup.bnsNumber, '136.499');
  assert.equal(structure.magneticLists.operations.length, 16);
  // (its arrows' look: the vectors' radius and colour, VECTS's length to the moment, 1 where none is given)
  // (and each species' own, its vectors': Mn's; through its atom, VECTT's flags' first bit)
  assert.deepEqual(structure.source.look.arrows, { radius: 0.5, colour: '#ff0000', scale: 1, through: true, species: { Mn: { radius: 0.5, colour: '#ff0000' } } });
  assert.ok(structure.sites.filter(site => site.species === 'F').every(site => Math.hypot(...site.moment) === 0));
});

test("a magnetic crystal's moments on its sites: its own operations' time reversals, its own BNS group", async () => {
  // (the first vector on Mn's site, not one atom; the second gone)
  const magnetic = PINNED.replace('\nCRYSTAL\n', '\nMAGNETIC_CRYSTAL\n').replace('136 1 P 42/m n m', "136 499 P4_2'/mnm'")
    .replace(/\n {4}1 {3}3 {4}0 {4}0 {4}0\n/, '\n')
    .replace('    1   1    0    0    0\n', '    1   0    0    0    0\n');
  // (the 4₂ screws and the glides through the middle reversing time: P4₂'/mnm')
  const timed = magnetic.replace(/^( 0\.500000  0\.500000  0\.500000 .*  )1$/gm, '$1-1');
  const structure = await readVesta(timed);
  assert.equal(structure.metadata.magneticGroup.bns, "P4_2'/mnm'");
  const mn = structure.sites.filter(site => site.species === 'Mn');
  assert.deepEqual(mn.map(site => Number(site.moment[2].toFixed(6))).sort(), [-4.6, 4.6]);
});
