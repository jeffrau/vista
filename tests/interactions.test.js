// What the symmetry allows between spins (src/analysis/interactions.js): Stevens operators as Sunny.jl has them, the
// anisotropy and g-tensor of known sites, the exchange of known bonds (Moriya's rules), and the orbits' consistency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { interactionModel, stevens } from '../src/analysis/interactions.js';
import { coefficientTex, complexEntryTex, linearTex, naturalSphericalTerms, sphericalTerms } from '../src/viewer/interactions.js';
import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperations } from '../src/symmetry/operations.js';
import { crystalPointGroup } from '../src/groups/permutation.js';
import { cellTranslations } from '../src/kspace/wavevectors.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';

async function model(file) {
  const m = await moyo();
  const structure = readStructure(readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8'));
  const symmetry = crystalSymmetry(m, structure);
  const group = crystalOperations(structure, symmetry, '');
  const basis = symmetry.reciprocalBasis;
  const built = interactionModel({
    lattice: structure.lattice, sites: structure.sites,
    operations: group.order.flat(2).map(i => group.operations[i]).map(([W, tau]) => ({ W, tau })),
    translations: cellTranslations(basis.transformation, basis.centrings),
    ...(setting => ({ frame: setting.axes, conventional: setting.pointGroup.lattice }))(crystalPointGroup(structure, symmetry)),
  });
  const magnetic = structure.sites.flatMap((site, i) => (Math.hypot(...site.moment) > 0 ? [i] : []));
  return { structure, model: built, magnetic };
}
// A rank's basis as {q: coefficient}, each vector apart.
const terms = ({ qs, basis }) => basis.map(row => Object.fromEntries(row.flatMap((c, n) => (Math.abs(c) > 1e-9 ? [[qs[n], Math.round(c * 1e6) / 1e6]] : []))));

test('Stevens operators as Sunny.jl writes them (classical): 𝒪[4,0], 𝒪[4,−3], 𝒪[6,2]', () => {
  const as = p => Object.fromEntries([...p].sort());
  assert.deepEqual(as(stevens(4, 0)), as(new Map([['4,0,0', 3], ['2,2,0', 6], ['0,4,0', 3], ['2,0,2', -24], ['0,2,2', -24], ['0,0,4', 8]])));
  assert.deepEqual(as(stevens(4, -3)), as(new Map([['2,1,1', 3], ['0,3,1', -1]])));
  assert.deepEqual(as(stevens(6, 2)), as(new Map([['6,0,0', 1], ['4,2,0', 1], ['2,4,0', -1], ['0,6,0', -1], ['4,0,2', -16], ['0,4,2', 16], ['2,0,4', 16], ['0,2,4', -16]])));
  assert.deepEqual(as(stevens(2, -2)), as(new Map([['1,1,0', 2]])));
});

test('anisotropy: MnO\'s m3̄m site, 𝒪₄⁰ + 5𝒪₄⁴ and 𝒪₆⁰ − 21𝒪₆⁴, an isotropic g; MnF₂\'s mmm site, 𝒪₂⁰ and 𝒪₂⁻²; CoTa₃S₆\'s 32 site', async () => {
  const mno = await model('07_MnO_typeII_cubic.mcif');
  const cubic = mno.model.anisotropy(mno.magnetic[0]);
  assert.deepEqual(cubic.map(terms), [[], [{ 0: 1, 4: 5 }], [{ 0: 1, 4: -21 }]]);
  const g = mno.model.gTensor(mno.magnetic[0]);
  assert.deepEqual([g.symmetric.length, g.dm.length], [1, 0]);
  assert.deepEqual(g.symmetric[0], [1, 1, 1, 0, 0, 0]);
  const mnf2 = await model('01_MnF2_collinear.mcif');
  assert.deepEqual(terms(mnf2.model.anisotropy(mnf2.magnetic[0])[0]), [{ 0: 1 }, { '-2': 1 }]);
  const cota = await model('05_CoTa3S6_tetrahedral_tripleQ.mcif');
  assert.deepEqual(cota.model.anisotropy(cota.magnetic[0]).map(rank => rank.basis.length), [1, 2, 3]);
});

test('exchange: MnF₂\'s shells (z = 2, 8, 4), no DM where an inversion centre is at the middle, DM normal to a mirror holding the bond', async () => {
  const { model: m, magnetic } = await model('01_MnF2_collinear.mcif');
  const shells = m.shells(magnetic, 3);
  assert.deepEqual(shells.map(shell => [shell.distance, shell.orbits.length, shell.orbits[0].coordination]), [[3.3, 1, 2], [3.821, 1, 8], [4.874, 1, 4]]);
  const [c, diagonal] = shells.map(shell => shell.orbits[0].analysis);
  assert.equal(c.allowed.dm.length, 0);
  assert.equal(c.allowed.gamma.length, 2);
  assert.equal(diagonal.allowed.dm.length, 1);
  assert.equal(diagonal.group.international, 'm');
  // D normal to the mirror that holds the bond: the mirror reverses it.
  const mirror = diagonal.stabilizer.find(s => la.det(s.W) < 0);
  const D = diagonal.allowed.dm[0];
  const reflected = la.apply(mirror.W, D);
  assert.ok(reflected.every((x, i) => Math.abs(x + D[i]) < 1e-9), `D = (${D}) is reversed by the mirror (normal to it)`);
});

test('the kagome bond of Mn₃Ge: D along c only (the mirror z = ¼ holds the bond); every orbit member\'s exchange is its own', async () => {
  const { model: m, magnetic } = await model('03_Mn3Ge_ideal_120deg.mcif');
  const shells = m.shells(magnetic, 4);
  const kagome = shells.flatMap(shell => shell.orbits).filter(orbit => orbit.analysis.group?.international === 'mm2');
  assert.ok(kagome.length >= 1);
  for (const orbit of kagome) assert.deepEqual(orbit.analysis.allowed.dm, [[0, 0, 1]]);
  // Carried to each member, the reference's allowed D and Γ lie in what the member's own symmetry allows.
  for (const orbit of shells.flatMap(shell => shell.orbits)) {
    for (const member of orbit.analysis.orbit) {
      const own = m.analyse(member).allowed;
      assert.equal(own.dm.length, orbit.analysis.allowed.dm.length);
      assert.equal(own.gamma.length, orbit.analysis.allowed.gamma.length);
      for (const v of orbit.analysis.allowed.dm) {
        const carried = la.apply(member.R, v);
        // within the span of own.dm: its part outside the span vanishes
        const rest = own.dm.length ? residual(carried, own.dm) : la.norm(carried);
        assert.ok(rest < 1e-6, `D carried to (${member.i}, ${member.j}, [${member.shift}]) leaves the allowed space by ${rest}`);
      }
    }
  }
});
function residual(v, basis) {  // the length of v less its least-squares fit by the basis
  const q = [];
  for (const b of basis) {
    let w = [...b];
    for (const u of q) { const c = la.dot(u, w); w = w.map((x, i) => x - c * u[i]); }
    const n = la.norm(w);
    if (n > 1e-12) q.push(w.map(x => x / n));
  }
  let r = [...v];
  for (const u of q) { const c = la.dot(u, r); r = r.map((x, i) => x - c * u[i]); }
  return la.norm(r);
}

test('coefficients written exactly: fractions, and roots over or under (√3/2, 1/√3)', () => {
  assert.equal(coefficientTex(0.5), '\\tfrac{1}{2}');
  assert.equal(coefficientTex(Math.sqrt(3) / 2), '\\tfrac{\\sqrt{3}}{2}');
  assert.equal(coefficientTex(-1 / Math.sqrt(3)), '-\\tfrac{1}{\\sqrt{3}}');  // (the user's: not √3/3)
  assert.equal(coefficientTex(3 / Math.sqrt(2)), '\\tfrac{3}{\\sqrt{2}}');
  assert.equal(coefficientTex(-2), '-2');
  assert.equal(linearTex([[1, 'J'], [-2, '\\Gamma_1'], [0, 'D']]), 'J - 2\\Gamma_1');
  assert.equal(linearTex([]), '0');
});

test('a Stevens operator in Cartesian form: 𝒪₄⁴ = J_x⁴ − 6J_x²J_y² + J_y⁴, 𝒪₂⁰ = 2J_z² − J_x² − J_y²', async () => {
  const { stevensCartesianTex } = await import('../src/viewer/interactions.js');
  assert.equal(stevensCartesianTex(4, 4).join(' '), 'J_x^{4} {}-{}6\\overline{J_x^{2}J_y^{2}} {}+{}J_y^{4}');  // (a product of two axes barred: symmetrized)
  assert.equal(stevensCartesianTex(2, 0).join(' '), '2J_z^{2} {}-{}J_x^{2} {}-{}J_y^{2}');
});

test('local axes: MnF₂\'s Mn x ∥ [110], z ∥ [001] (𝒪₂⁰, 𝒪₂²); FeF₃\'s pyrochlore Fe z ∥ ⟨111⟩, as Sunny\'s local forms; carried round the orbit', async () => {
  const mnf2 = await model('01_MnF2_collinear.mcif');
  const f = mnf2.model.siteFrame(mnf2.magnetic[0]);
  assert.equal(f.natural, true);
  assert.deepEqual(mnf2.model.uvw(f.F[0]), [1, 1, 0]);
  assert.deepEqual(mnf2.model.uvw(f.F[2]), [0, 0, 1]);
  assert.deepEqual(terms(mnf2.model.anisotropy(mnf2.magnetic[0], f.F)[0]), [{ 0: 1 }, { 2: 1 }]);
  const fef3 = await model('04_FeF3_pyrochlore_AIAO.mcif');
  const fe = fef3.magnetic;
  const frame = fef3.model.siteFrame(fe[0]);
  assert.deepEqual(fef3.model.uvw(frame.F[2]).map(Math.abs), [1, 1, 1]);
  const local = fef3.model.anisotropy(fe[0], frame.F);
  assert.deepEqual(local.map(rank => rank.basis.length), [1, 2, 3]);
  assert.deepEqual(terms(local[0]), [{ 0: 1 }]);
  assert.deepEqual(local.map(rank => terms(rank).map(t => Object.keys(t).length)), [[1], [1, 1], [1, 1, 1]]);  // each one operator
  const g = fef3.model.gTensor(fe[0], frame.F);
  assert.deepEqual(g.symmetric, [[1, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0]]);  // [A 0 0; 0 A 0; 0 0 B]
  // Every Fe in local axes reads the same; each z along its moment, and the same way along it on every Fe (the axes
  // carried bond by bond: every z into its up tetrahedron, so all-in-all-out is +z everywhere, or −z everywhere).
  const signs = new Set();
  for (const index of fe) {
    assert.deepEqual(fef3.model.anisotropy(index, fef3.model.siteFrame(index).F).map(terms), local.map(terms));
    const z = fef3.model.siteFrame(index).F[2], m = fef3.structure.sites[index].moment;
    const ideal = la.apply(fef3.model.frame, m);
    assert.ok(Math.abs(Math.abs(la.dot(z, ideal)) - la.norm(ideal)) < 1e-3, `site ${index}: z along its moment`);
    signs.add(Math.sign(la.dot(z, ideal)));
  }
  assert.equal(signs.size, 1, 'the moment along z the same way on every Fe');
});

test('the pyrochlore\'s nearest bond, each end in its local axes: four letters', async () => {
  const { localExchange } = await import('../src/viewer/interactions.js');
  const fef3 = await model('04_FeF3_pyrochlore_AIAO.mcif');
  const [first] = fef3.model.shells(fef3.magnetic, 1);
  const { analysis, bond } = first.orbits[0];
  const { letters } = localExchange(analysis.allowed, fef3.model.siteFrame(bond.i).F, fef3.model.siteFrame(bond.j).F);
  assert.equal(letters.length, 4);  // J_zz, J_±, J_±±, J_z± in the pyrochlores' papers
});

test('Flip: an orbit\'s axes turned by a half turn about x, every site alike; the pyrochlore\'s anisotropy unchanged, z reversed', async () => {
  const fef3 = await model('04_FeF3_pyrochlore_AIAO.mcif');
  const fe = fef3.magnetic;
  const before = fe.map(i => fef3.model.siteFrame(i).F);
  const forms = fef3.model.anisotropy(fe[0], before[0]).map(terms);
  fef3.model.flipAxes(fe[3]);  // (any site of the orbit)
  fe.forEach((i, n) => {
    const F = fef3.model.siteFrame(i).F;
    assert.deepEqual(F[0], before[n][0]);
    assert.ok(F[2].every((x, k) => Math.abs(x + before[n][2][k]) < 1e-12), 'z reversed');
    assert.ok(Math.abs(la.det(F) - 1) < 1e-9, 'right-handed');
  });
  assert.deepEqual(fef3.model.anisotropy(fe[0], fef3.model.siteFrame(fe[0]).F).map(terms), forms);
  fef3.model.flipAxes(fe[0]);
  assert.deepEqual(fef3.model.siteFrame(fe[0]).F, before[0]);
});

// A term's shapes at every atom of the orbit are the chosen site's term carried by `carrier` (the rotation from the
// orbit's reference site): where sites have local axes, each one's frame is the reference's carried so.
test('carrier: every pyrochlore Fe\'s local frame is its reference\'s turned by its carrier', async () => {
  const fef3 = await model('04_FeF3_pyrochlore_AIAO.mcif');
  const m = fef3.model;
  const ref = fef3.magnetic.find(i => m.orbitOf(i) === i);
  for (const j of fef3.magnetic) {
    const carried = la.mul(m.siteFrame(ref).F, la.transpose(la.mul(m.carrier(j), la.transpose(m.carrier(ref)))));
    for (const [r, row] of m.siteFrame(j).F.entries()) for (const [c, x] of row.entries()) assert.ok(Math.abs(x - carried[r][c]) < 1e-9, `site ${j}`);
  }
});

// The spherical form of an exchange matrix (the user's): rows S_i^+, S_i^−, S_i^z by columns S_j^−, S_j^+, S_j^z, the
// other side daggered: XXZ diagonal, J/2 on S^+S^− and S^−S^+; a DM vector along z ±iD/2 there; an anisotropy in the
// plane e^{∓πi/3} on S^+S^+ and S^−S^− (a phase written as an exponential), and a shared size taken out.
test('the spherical form: XXZ, DM along z, an anisotropy in the plane as e^{∓πi/3}', () => {
  const blank = () => [[[], [], []], [[], [], []], [[], [], []]];
  const form = terms => sphericalTerms(terms).map(row => row.map(complexEntryTex));
  const xxz = blank(); xxz[0][0] = [[1, 'J']]; xxz[1][1] = [[1, 'J']]; xxz[2][2] = [[1, 'J_z']];
  assert.deepEqual(form(xxz), [['\\tfrac{1}{2}J', '0', '0'], ['0', '\\tfrac{1}{2}J', '0'], ['0', '0', 'J_z']]);
  const dm = blank(); dm[0][1] = [[1, 'D']]; dm[1][0] = [[-1, 'D']];
  assert.deepEqual(form(dm).slice(0, 2).map(row => row.slice(0, 2)), [['\\tfrac{1}{2}iD', '0'], ['0', '-\\tfrac{1}{2}iD']]);
  const plane = blank(); plane[0][0] = [[1, 'A']]; plane[1][1] = [[-1, 'A']]; plane[0][1] = [[Math.sqrt(3), 'A']]; plane[1][0] = [[Math.sqrt(3), 'A']];
  assert.deepEqual([form(plane)[0][1], form(plane)[1][0]], ['e^{-\\pi i/3}A', 'e^{\\pi i/3}A']);
  const two = blank(); two[0][0] = [[1, 'A'], [1, 'B']]; two[1][1] = [[1, 'A'], [1, 'B']];
  assert.equal(form(two)[0][0], '\\tfrac{1}{2}(A + B)');
});

// The spherical form's own parameters (the user's): each named by its entry, J_zz, J_±, J_±±, J_±z, J_z±; XXZ J_± and
// J_zz; a general bond all five complex, their conjugates in the mirrored entries.
test('the spherical form\'s parameters: XXZ J_± and J_zz; a general bond all five, complex', () => {
  const blank = () => [[[], [], []], [[], [], []], [[], [], []]];
  const form = terms => naturalSphericalTerms(terms).map(row => row.map(complexEntryTex));
  const xxz = blank(); xxz[0][0] = [[1, 'J']]; xxz[1][1] = [[1, 'J']]; xxz[2][2] = [[1, 'J_z']];
  assert.deepEqual(form(xxz), [['J_{\\pm}', '0', '0'], ['0', 'J_{\\pm}', '0'], ['0', '0', 'J_{zz}']]);
  const general = blank();
  'ABCDEFGHI'.split('').forEach((L, n) => { general[Math.floor(n / 3)][n % 3] = [[1, L]]; });
  assert.deepEqual(form(general), [['J_{\\pm}', 'J_{\\pm\\pm}', 'J_{\\pm z}'], ['J_{\\pm\\pm}^{*}', 'J_{\\pm}^{*}', 'J_{\\pm z}^{*}'], ['J_{z\\pm}^{*}', 'J_{z\\pm}', 'J_{zz}']]);
});
