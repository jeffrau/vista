// One setting to a group (SETTINGS.md; the user's, 11 November 2026): what is shown together is written in one
// setting. For every example, and some of the 230's crystals: the crystal's operations, its Wyckoff letters, its zone
// and its point group's labels on one basis and one origin (src/symmetry/crystal.js's Q and shift); the file's own
// axes where they are a standard setting of the group; the spin group's list in its symbol's setting, its spin parts
// named on that cell's axes as the symbol's are, and that setting the crystal's own where the group is the crystal's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import * as la from '../src/math/linalg.js';
import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperationsInFile } from '../src/symmetry/magnetic.js';
import { symmetryGroups } from '../src/symmetry/operations.js';
import { spinSymmetry } from '../src/symmetry/spin.js';
import { operationsFromSymbol } from '../src/symmetry/groups.js';
import { crystalPointGroup } from '../src/groups/permutation.js';
import { brillouinZone } from '../src/kspace/zone.js';
import { propagationVectors } from '../src/kspace/wavevectors.js';
import { moyo } from './helpers/moyo.js';

const examples = new URL('../examples/', import.meta.url), list = new URL('../230/cif/', import.meta.url);
const same = (P, Q, tol = 1e-6) => P.every((row, i) => row.every((x, j) => Math.abs(x - Q[i][j]) < tol));
const diagonal = Q => Q.every((row, i) => row.every((x, j) => (i === j ? x > 0 : Math.abs(x) < 1e-9)));
async function read(url) {
  const m = await moyo();
  const structure = readStructure(readFileSync(url, 'utf8'), {
    spaceGroupSymbol: n => m.space_group_type(n).hm_short, operationsFromSymbol: block => operationsFromSymbol(m, block) });
  const symmetry = crystalSymmetry(m, structure);
  const A = la.transpose(structure.lattice), Ainv = la.inverse(A);
  return { m, structure, symmetry, basisOf: lattice => la.mul(Ainv, la.transpose(lattice)) };  // (a cell's edges, rows, in the file's fractions)
}

for (const file of readdirSync(examples).filter(name => /\.m?cif$/.test(name)).sort()) {
  test(`${file}: its operations, zone and labels in the crystal's one setting; its spin list in its symbol's`, async () => {
    const { m, structure, symmetry, basisOf } = await read(new URL(file, examples));
    if (!symmetry) return;  // (no crystal group found: nothing written in one)
    const groups = symmetryGroups(m, structure, symmetry);
    assert.ok(same(basisOf(groups.crystal.lattice), symmetry.Q), 'the operations listed on the setting\'s basis');
    assert.ok(same(symmetry.reciprocalBasis.transformation, symmetry.Q), 'the zone on it');
    assert.ok(same(basisOf(crystalPointGroup(structure, symmetry).lattice), symmetry.Q), 'the point group\'s labels on it');
    // (its origin the lists': the lattice's arrows start there)
    assert.ok(la.norm(la.sub(groups.crystal.origin, la.apply(la.transpose(structure.lattice), symmetry.shift))) < 1e-9);
    const spin = groups.spin;
    if (!spin?.symbols) return;
    const chosen = spin.symbols.type === 'k' ? spin.symbols.settings.L : spin.symbols.settings.G;
    assert.ok(same(basisOf(spin.lattice), chosen.Q), 'the spin list on its symbol\'s basis');
    assert.ok(la.norm(la.sub(spin.origin, la.apply(la.transpose(structure.lattice), chosen.s))) < 1e-9, 'and about its origin');
    // (the crystal's group whole: the crystal's own setting)
    const candidates = crystalOperationsInFile(symmetry, { all: true });
    if (spin.symbols.type !== 'k' && spinSymmetry(structure, candidates).operations.length === candidates.length) {
      assert.ok(same(chosen.Q, symmetry.Q) && la.norm(la.sub(chosen.s, symmetry.shift)) < 1e-9, 'the crystal\'s own setting');
    }
  });
}

test('a file in a standard setting is written in its own cell: MnF₂, FeF₃ (origin choice 2), chalcanthite\'s own P-1 cell', async () => {
  for (const [file, letters] of [['01_MnF2_collinear.mcif', ['2a', '4f']], ['04_FeF3_pyrochlore_AIAO.mcif', ['16c', '48f']],
    ['COD_9008253_CuSO4_5H2O.cif', null]]) {
    const { symmetry } = await read(new URL(file, examples));
    assert.ok(same(symmetry.Q, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]), `${file}: the file's own axes`);
    assert.ok(la.norm(symmetry.shift) < 1e-9, `${file}: the file's own origin`);
    if (letters) assert.deepEqual([...new Set(symmetry.sites.map(site => site.wyckoff))], letters);
  }
});

test('the 230: the file\'s own axes where they are a standard setting (P1, P-1, an orthorhombic group however its axes are ordered)', async () => {
  // (gilmarite, P1, the 230's until 15 November 2026: its kaolinite's file is in C1, a centred cell, which is no standard
  // setting, and P1 is named on the primitive cell, half its volume)
  const fixtures = new URL('fixtures/', import.meta.url);
  for (const url of [new URL('001_Gilmarite.cif', fixtures), ...['002_Chalcanthite.cif', '022_NaAgNO22.cif', '023_NaFeS2.cif', '025_Ta2O5.cif', '216_Sphalerite.cif'].map(file => new URL(file, list))]) {
    const file = url.pathname.split('/').pop();
    const { m, structure, symmetry, basisOf } = await read(url);
    assert.ok(diagonal(symmetry.Q), `${file}: Q = ${JSON.stringify(symmetry.Q)}`);
    assert.ok(same(symmetry.reciprocalBasis.transformation, symmetry.Q) && same(basisOf(crystalPointGroup(structure, symmetry).lattice), symmetry.Q), file);
    void m;
  }
});

test('a file whose own cell is no standard setting: the shortest standard cell, then the nearest the file\'s (glycine\'s P2₁/n, La₂NiO₄\'s Pban)', async () => {
  // (glycine, P2₁/n, β 111.8°: of P2₁/c's cells as short as moyo's (5.10, 11.94, 5.93 Å), a, b, a + c, its b the file's
  // b, where moyo's cell turned had it reversed (a, −b, −a − c); c − a, nearer in angle but 8.75 Å, is not taken)
  const glycine = await read(new URL('COD_2103307_glycine.cif', examples));
  assert.ok(same(glycine.symmetry.Q, [[1, 0, 1], [0, 1, 0], [0, 0, 1]]), JSON.stringify(glycine.symmetry.Q));
  const edges = la.transpose(la.mul(la.transpose(glycine.structure.lattice), glycine.symmetry.Q)).map(v => la.norm(v));
  assert.deepEqual(edges.map(x => +x.toFixed(2)), [5.1, 11.94, 5.93]);
  // (La₂NiO₄ in the 230, Pban on axes c, a, b of the file: relabelled, the file's b kept)
  const nickelate = await read(new URL('050_La2NiO4.cif', list));
  assert.ok(same(nickelate.symmetry.Q, [[0, 0, 1], [0, 1, 0], [-1, 0, 0]]), JSON.stringify(nickelate.symmetry.Q));
  // (every setting right-handed, the file's hand)
  for (const { symmetry } of [glycine, nickelate]) assert.ok(la.det(symmetry.Q) > 0);
});

test('the origin the file\'s own along a direction the group leaves free: KTiOPO₄ (Pna2₁), β-NbO₂ (I4₁), nepheline (P6₃), YMnO₃ (P6₃cm)', async () => {
  // (a polar axis: an origin may lie anywhere along it, no operation or letter changing; the file's own there, where
  // moyo's was half or a quarter of a cell up it)
  for (const file of ['033_KTiOPO4.cif', '080_beta-NbO2.cif', '173_Nepheline.cif', '185_YMnO3.cif']) {
    const { symmetry } = await read(new URL(file, list));
    assert.ok(same(symmetry.Q, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]), `${file}: the file's own axes`);
    assert.ok(Math.abs(symmetry.shift[2]) < 1e-9, `${file}: its origin along c the file's, ${symmetry.shift}`);
  }
  // (and in every example: along each standard axis that every rotation of the group keeps, the origin is the file's)
  for (const file of readdirSync(examples).filter(name => /\.m?cif$/.test(name))) {
    const { symmetry } = await read(new URL(file, examples));
    if (!symmetry) continue;
    const sigma = la.apply(la.inverse(symmetry.Q), symmetry.shift);
    const rotations = symmetry.reciprocalBasis.integer;
    for (const k of [0, 1, 2]) {
      if (rotations.every(R => [0, 1, 2].every(i => Math.round(R[i][k]) === (i === k ? 1 : 0)))) assert.ok(Math.abs(sigma[k]) < 1e-9, `${file}: axis ${k}`);
    }
  }
});

test('Mn₃Ge: the spin parts named on the cell\'s axes, in the list as in the symbol; MnO: the list in the symbol\'s R-3m cell', async () => {
  const mn3ge = await read(new URL('03_Mn3Ge_ideal_120deg.mcif', examples));
  const spin = symmetryGroups(mn3ge.m, mn3ge.structure, mn3ge.symmetry).spin;
  const parts = new Set(spin.names.map(name => name.u.i));
  for (const part of ['3^{+}_{001}', '3^{-}_{001}', '2_{210}', '2_{120}', '2_{1\\bar{1}0}']) assert.ok(parts.has(part), `${part} among ${[...parts].join(' ')}`);
  assert.match(spin.symbols.linear, /2_\{210\}\|m 2_\{120\}\|c/);  // (the symbol's own: the same axes)
  assert.ok(spin.names.some(name => name.u.i === '2_{210}' && name.r.i === '2_{100}'));
  const mno = await read(new URL('07_MnO_typeII_cubic.mcif', examples));
  const kType = symmetryGroups(mno.m, mno.structure, mno.symmetry).spin;
  assert.equal(kType.symbols.type, 'k');
  assert.equal(kType.title, 'R-3m');
  assert.ok(same(mno.basisOf(kType.lattice), kType.symbols.settings.L.Q));
  // (its spin translation, the symbol's -1|(0,0,1/2), listed so)
  assert.ok(kType.translations.some(i => kType.names[i].u.i === '\\bar{1}' && kType.names[i].t.i === '0,\\,0,\\,\\tfrac{1}{2}'));
});

test('a k letter names its point in the operations\' axes: 1.222-like, a tetragonal crystal\'s X on the file\'s own a*', async () => {
  // (an example with a wavevector off Γ: MnO's L, KCeS₂'s, RuCl₃'s: each arm's coordinates are in the basis the
  // operations are written in, the zone's being that basis)
  for (const file of ['07_MnO_typeII_cubic.mcif', '10_KCeS2_stripe.mcif', '11_RuCl3_zigzag.mcif']) {
    const { structure, symmetry } = await read(new URL(file, examples));
    const basis = symmetry.reciprocalBasis;
    const zone = brillouinZone({ lattice: basis.conventional, centrings: basis.centrings, number: symmetry.number, rotations: basis.rotations });
    const found = propagationVectors(structure, zone, basis.transformation, basis.centrings);
    assert.ok(found.stars.length > 0, file);
    assert.ok(same(basis.transformation, symmetry.Q), file);
  }
});
