// The polyhedra's ligands (src/analysis/coordination.js; BRAINSTORMING's B1–B5, B7): the 230's and the examples' sites
// that showed each rule, each with its ligands as the rules give them; and the hydrogen bonds and disorder's
// alternatives (src/analysis/bonding.js's B4, B5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { bonding } from '../src/analysis/bonding.js';
import { centreLike, coordination, extraLigands } from '../src/analysis/coordination.js';
import { LIGANDS } from '../src/analysis/polyhedra.js';
import { operationsFromSymbol } from '../src/symmetry/groups.js';
import { moyo } from './helpers/moyo.js';

const read = async path => {
  const m = await moyo();
  const structure = readStructure(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), {
    spaceGroupSymbol: n => m.space_group_type(n).hm_short, operationsFromSymbol: block => operationsFromSymbol(m, block),
  });
  const species = [...new Set(structure.sites.map(site => site.species))];
  const sites = structure.sites.map(site => ({ frac: site.position, species: species.indexOf(site.species), oxidation: site.oxidation ?? null, occupancy: site.occupancy ?? 1 }));
  const bonded = bonding({ lattice: structure.lattice, sites: structure.sites.map(site => ({ frac: site.position, name: site.species, occupancy: site.occupancy, disorder: site.disorder ?? null })) });
  return { structure, species, sites, bonded };
};
// Each distinct site of a species: its ligands as "O1.97" words (element, distance to 0.01 Å), sorted, and the rule.
async function ligandsOf(path, element) {
  const { structure, species, sites, bonded } = await read(path);
  const extra = extraLigands({ sites, species, bonded });
  const elements = new Set(species.flatMap(name => [...name.matchAll(/[A-Z][a-z]?/g)].map(([e]) => e)));
  const ligands = new Set([...elements].filter(e => LIGANDS.has(e) || extra.has(e)));
  const centres = new Set(centreLike({ sites, species, bonded }).flatMap((yes, index) => (yes ? [index] : [])));
  const found = coordination({ lattice: structure.lattice, sites, species, bonded, centres, ligands });
  const seen = new Map();
  sites.forEach((site, i) => {
    if (species[site.species] !== element || !found[i]) return;
    const words = found[i].neighbours.map(({ j, distance }) => `${species[sites[j].species]}${distance.toFixed(2)}`).sort();
    seen.set(words.join(' '), { words, byValence: found[i].byValence });
  });
  return [...seen.values()];
}
const counts = words => Object.fromEntries([...new Set(words.map(w => w.replace(/[\d.]+$/, '')))].map(e => [e, words.filter(w => w.replace(/[\d.]+$/, '') === e).length]));

test('B1: by bond valence, the Jahn–Teller Cu²⁺\'s and the uranyl\'s long bonds; a large ion\'s whole shell, no more', async () => {
  for (const { words, byValence } of await ligandsOf('examples/COD_9008253_CuSO4_5H2O.cif', 'Cu')) {
    assert.deepEqual(counts(words), { O: 6 });
    assert.ok(byValence && words.some(w => parseFloat(w.slice(1)) > 2.35), words.join(' '));  // (its long bonds, 2.39 and 2.44 Å)
  }
  for (const { words } of await ligandsOf('examples/15_La2CuO4_weak_ferromagnet.mcif', 'Cu')) assert.deepEqual(counts(words), { O: 6 });
  const [uranyl] = await ligandsOf('230/cif/126_Torbernite.cif', 'U');
  assert.deepEqual(uranyl.words, ['O1.76', 'O1.78', 'O2.30', 'O2.30', 'O2.30', 'O2.30']);
  for (const { words } of await ligandsOf('230/cif/103_VSe2O6.cif', 'V')) assert.deepEqual(counts(words), { O: 6 });  // (its trans O at 2.31)
  for (const { words } of await ligandsOf('230/cif/017_Cs2B18O28.cif', 'Cs')) assert.deepEqual(counts(words), { O: 10 });  // (to 3.43 Å)
  assert.deepEqual((await ligandsOf('230/cif/090_BaVOCu4P4O16.cif', 'Ba')).map(({ words }) => counts(words)), [{ O: 8 }]);  // (not its four at 3.41)
  assert.deepEqual((await ligandsOf('230/cif/188_Benitoite.cif', 'Ba')).map(({ words }) => counts(words)), [{ O: 6 }]);  // (not its six at 3.43)
  assert.deepEqual((await ligandsOf('230/cif/054_AgClO2.cif', 'Ag')).map(({ words }) => counts(words)), [{ O: 6 }]);  // (chlorite's Cl no anion)
  assert.deepEqual((await ligandsOf('230/cif/008_Gerstleyite.cif', 'Na')).map(({ words }) => counts(words)), [{ O: 2, S: 4 }]);
  assert.deepEqual((await ligandsOf('230/cif/056_Valentinite.cif', 'Sb')).map(({ words }) => words), [['O1.98', 'O2.02', 'O2.02', 'O2.52', 'O2.62']]);
  for (const { words } of await ligandsOf('examples/01_MnF2_collinear.mcif', 'Mn')) assert.deepEqual(counts(words), { F: 6 });
  for (const { words } of await ligandsOf('examples/COD_2100858_BaTiO3.cif', 'Ti')) assert.deepEqual(counts(words), { O: 6 });
});

test('BaFe₂As₂: FeAs₄ by distance (no valence found for Fe), BaAs₈ by bond valence (Ba–As at 3.37–3.38 Å)', async () => {
  assert.deepEqual((await ligandsOf('230/cif/069_BaFe2As2.cif', 'Fe')).map(({ words, byValence }) => [counts(words), byValence]), [[{ As: 4 }, false]]);
  assert.deepEqual((await ligandsOf('230/cif/069_BaFe2As2.cif', 'Ba')).map(({ words, byValence }) => [counts(words), byValence]), [[{ As: 8 }, true]]);
});

test('B2, B3: a cyanide\'s carbon, not the N behind it; a hydride\'s hydrogen', async () => {
  assert.deepEqual((await ligandsOf('230/cif/132_NiZnCN4.cif', 'Ni')).map(({ words }) => words), [['C1.92', 'C1.92', 'C1.92', 'C1.92']]);
  assert.deepEqual((await ligandsOf('230/cif/208_Cs2ZnFeCN6.cif', 'Fe')).map(({ words }) => counts(words)), [{ C: 6 }]);
  assert.deepEqual((await ligandsOf('tests/fixtures/088_NaAlH4.cif', 'Al')).map(({ words }) => counts(words)), [{ H: 4 }]);  // (the 230's until 15 November 2026)
});

test('B4: hydrogen bonds to an anion\'s Cl, none to a sulfate\'s S', async () => {
  const acceptors = async path => {
    const { species, sites, bonded } = await read(path);
    return new Set(bonded.hbonds.map(({ a }) => species[sites[a.site].species]));
  };
  assert.ok((await acceptors('230/cif/228_CrNH36CuCl5.cif')).has('Cl'));
  assert.ok(!(await acceptors('tests/fixtures/213_Guanidinium_sulfate.cif')).has('S'));
  assert.ok(!(await acceptors('examples/COD_9008253_CuSO4_5H2O.cif')).has('S'));
});

test('B5: a disordered site\'s impossible pairs are no bonds (zeolite A\'s Na and its water at 1.16 Å, Na and Na at 1.53)', async () => {
  const { species, sites, bonded } = await read('tests/fixtures/226_Zeolite_A.cif');
  const short = bonded.bonds.filter(({ i, j, distance }) => distance < 1.6 && [i, j].some(k => species[sites[k].species] === 'Na'));
  assert.deepEqual(short, []);
  const sixes = (await ligandsOf('tests/fixtures/226_Zeolite_A.cif', 'Na')).map(({ words }) => words.join(' '));
  assert.ok(sixes.includes('O2.33 O2.33 O2.33 O2.93 O2.93 O2.93'), sixes.join(' | '));
});
