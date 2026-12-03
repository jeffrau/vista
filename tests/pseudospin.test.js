// Pseudo-spins (N26: src/groups/spinors.js, src/analysis/pseudospin.js): the doublets of every point group as a site
// group, τ's parts named; and on the pyrochlore (FeF₃'s Fe on 16c, D3d) the nearest bond's exchange for each doublet, as
// the papers count its parameters: a dipolar Kramers doublet four (J_zz, J_±, J_±±, J_z±: Ross et al. 2011, Yb₂Ti₂O₇),
// a dipolar-octupolar one four (XYZ and the two dipolar components' mixing: Huang, Chen and Hermele 2014), a
// non-Kramers one three (J_zz, J_±, J_±±: Onoda and Tanaka 2011, the time-odd τ^z not coupled to τ^x, τ^y), and spins
// four, as the spins' own exchange gives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { interactionModel } from '../src/analysis/interactions.js';
import { pseudoSpins } from '../src/analysis/pseudospin.js';
import { siteRepresentationsOf } from '../src/groups/site.js';
import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperations } from '../src/symmetry/operations.js';
import { crystalPointGroup } from '../src/groups/permutation.js';
import { cellTranslations } from '../src/kspace/wavevectors.js';
import { moyo } from './helpers/moyo.js';
import { complexEntryTex, naturalSphericalTerms } from '../src/viewer/interactions.js';

async function pyrochlore() {
  const m = await moyo();
  const structure = readStructure(readFileSync(new URL('../examples/04_FeF3_pyrochlore_AIAO.mcif', import.meta.url), 'utf8'));
  const symmetry = crystalSymmetry(m, structure);
  const group = crystalOperations(structure, symmetry, '');
  const basis = symmetry.reciprocalBasis;
  const setting = crystalPointGroup(structure, symmetry);
  const model = interactionModel({
    lattice: structure.lattice, sites: structure.sites,
    operations: group.order.flat(2).map(i => group.operations[i]).map(([W, tau]) => ({ W, tau })),
    translations: cellTranslations(basis.transformation, basis.centrings), frame: setting.axes, conventional: setting.pointGroup.lattice,
  });
  const magnetic = structure.sites.flatMap((site, i) => (Math.hypot(...site.moment) > 0 ? [i] : []));
  return { structure, model, magnetic, pseudo: pseudoSpins(model, siteRepresentationsOf(structure, model)) };
}

test('the pyrochlore\'s doublets (D3d): Γ4g dipolar, Γ5gΓ6g dipolar-octupolar (Koster\'s), E_g non-Kramers', async () => {
  const { pseudo, magnetic } = await pyrochlore();
  const doublets = pseudo.doubletsOf(magnetic[0]);
  const G = n => `\\Gamma_{${n}}`;
  assert.deepEqual(doublets.map(dd => [dd.label, dd.kramers]), [[G('4g'), true], [`${G('5g')}${G('6g')}`, true], ['E_{g}', false]]);
  const [dipolar, dipolarOctupolar, nonKramers] = doublets;
  const parts = dd => dd.parts.map(p => `${p.components.map(c => 'xyz'[c]).join('')} ${p.label} ${p.name}`);
  assert.deepEqual(parts(dipolarOctupolar), ['x A_{1g} Octupole', 'y A_{2g} Dipole', 'z A_{2g} Dipole']);
  assert.deepEqual(parts(dipolar), ['xy E_{g} Dipole', 'z A_{2g} Dipole']);
  assert.deepEqual(parts(nonKramers), ['xy E_{g} Quadrupole', 'z A_{2g} Dipole']);
  assert.deepEqual(nonKramers.parity, [1, 1, -1]);  // (non-Kramers: τ^z alone time-odd)
  // g: the dipolar doublet g_xx = g_yy and g_zz; the dipolar-octupolar one only its dipoles' (along z); non-Kramers g_zz.
  const g = dd => pseudo.gTensor(magnetic[0], dd).map(c => c.name);
  assert.deepEqual(g(dipolar), ['g_{xx}', 'g_{zz}']);
  assert.deepEqual(g(dipolarOctupolar), ['g_{zz}', 'g_{zy}']);  // (a field along z alone, on its two dipoles)
  assert.deepEqual(g(nonKramers), ['g_{zz}']);
});

test('the pyrochlore\'s nearest bond: 4, 4 and 3 parameters for its doublets, 4 for spins', async () => {
  const { model, pseudo, magnetic } = await pyrochlore();
  const [first] = model.shells(magnetic, 1);
  const { bond, analysis } = first.orbits[0];
  const doublets = pseudo.doubletsOf(bond.i);
  const count = dd => pseudo.exchange(bond, analysis, [dd, dd]).length;
  assert.deepEqual(doublets.map(count), [4, 4, 3]);
  assert.equal(pseudo.exchange(bond, analysis, [null, null]).length, 4);
  // The dipolar-octupolar doublet: τ^x (the octupole) coupled only to itself; its two dipoles to each other.
  const dipolarOctupolar = doublets.find(dd => dd.label === '\\Gamma_{5g}\\Gamma_{6g}');
  const names = pseudo.exchange(bond, analysis, [dipolarOctupolar, dipolarOctupolar]).map(c => c.name);
  assert.deepEqual(names, ['J_{xx}', 'J_{yy}', 'J_{zz}', 'J_{yz}']);
  // Non-Kramers: no coupling of τ^z with τ^x or τ^y.
  const nk = pseudo.exchange(bond, analysis, [doublets[2], doublets[2]]);
  assert.ok(nk.every(({ matrix }) => [0, 1].every(a => Math.abs(matrix[a][2]) < 1e-9 && Math.abs(matrix[2][a]) < 1e-9)));
});

// In the spherical form's own parameters (the user's), the pyrochlore's nearest bond for the dipolar doublet, Γ4g, the
// j = 1/2 doublet (its τ turning as a spin does: spins in local axes): J_zz, J_± on S^+S^−, J_±± on S^+S^+ and J_±z,
// each with the bond's phase (Ross et al.'s four). Spins themselves (Generic) are in the crystal's axes, global (the
// user's): the same four parameters, in other combinations.
test('the pyrochlore\'s nearest bond in spherical parameters: J_zz, J_±, J_±±, J_±z', async () => {
  const { model, pseudo, magnetic } = await pyrochlore();
  const [first] = model.shells(magnetic, 1);
  const { bond, analysis } = first.orbits[0];
  const dipolar = pseudo.doubletsOf(bond.i).find(dd => dd.label === '\\Gamma_{4g}');
  const couplings = pseudo.exchange(bond, analysis, [dipolar, dipolar]);
  const terms = [0, 1, 2].map(r => [0, 1, 2].map(c => couplings.map(({ name, matrix }) => [matrix[r][c], name])));
  const entries = naturalSphericalTerms(terms);
  const names = [...new Set(entries.flat(2).map(([, name]) => name))].sort();
  assert.deepEqual(names, ['J_{\\pm z}', 'J_{\\pm\\pm}', 'J_{\\pm}', 'J_{zz}']);
  assert.equal(complexEntryTex(entries[0][0]), 'J_{\\pm}');  // (S^+S^−: real)
  assert.match(complexEntryTex(entries[0][1]), /^e\^\{-?\\pi i\/3\}J_\{\\pm\\pm\}$/);  // (S^+S^+: the bond's phase)
  assert.equal(pseudo.exchange(bond, analysis, [null, null]).length, 4);
});
