// Point groups, irreps, Γ_perm and the multipoles' functions: as find-gamma has them for its examples (Γ_perm of every
// site, its parts' spans, the standard copies and their axes; every card of the multipoles), the pins of find-gamma's
// own tests, and every one of the 32 point groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { pointGroup as identify } from '../src/symmetry/pointgroups.js';
import { PointGroup, mullikenTex } from '../src/groups/pointgroup.js';
import { irreducibleSubspaces } from '../src/groups/irreps.js';
import { crystalPointGroup, permutationRepresentations } from '../src/groups/permutation.js';
import { harmonicCards, ROWS } from '../src/groups/harmonics.js';
import * as d from '../src/math/dense.js';
import { moyo } from './helpers/moyo.js';
import { needsReference } from './helpers/reference.js';

const FOLDER = new URL('../examples/', import.meta.url);
const read = file => readStructure(readFileSync(new URL(file, FOLDER), 'utf8'));
const reference = (file, key) => JSON.parse(readFileSync(new URL(`reference/${file}.json`, import.meta.url), 'utf8'))[key];
const span = list => list.reduce((sum, b) => d.add(sum, d.multiply(b, d.transpose(b))), d.zeros(list[0].length));

for (const file of readdirSync(FOLDER).filter(name => name.endsWith('.mcif')).sort()) {
  test(`Γ_perm as find-gamma has it: ${file}`, needsReference, async () => {
    const m = await moyo();
    const structure = read(file);
    const symmetry = crystalSymmetry(m, structure);
    const found = permutationRepresentations(structure, symmetry);
    const theirs = reference(file, 'structure-data');
    // (find-gamma's sites in its own order: matched by their fractional coordinates)
    const match = theirs.sites.map(site => structure.sites.findIndex(o => o.position.every((x, a) => {
      const v = x - site[1 + a];
      return Math.abs(v - Math.round(v)) < 1e-4;
    })));
    theirs.site_info.forEach((info, k) => assert.equal(found.html[symmetry.orbits[match[k]]], info[5], `site ${info[0]}`));
    for (const [orbit, parts] of Object.entries(found.parts)) {
      const k = match.indexOf(Number(orbit));
      const theirParts = theirs.permutations[String(theirs.site_info[k][2])];
      parts.forEach((part, p) => {
        const their = theirParts[p];
        assert.equal(part.label, their.label);
        assert.ok(d.close(span(part.copies), span(their.copies), 1e-4), `${part.label}: its copies' span`);
        if (part.dimension > 1) {
          part.copies.forEach((b, c) => assert.ok(d.close(b, their.copies[c], 1e-4), `${part.label}: standard copy ${c + 1}`));
          assert.ok(d.close(part.axes, their.axes, 1e-4), `${part.label}: axes`);
        }
      });
    }
  });
}

test('the multipoles\' functions as find-gamma\'s, for each point group of its examples (C2h, D2h, D3d, D4h, D6, D6h, Oh, S6)', needsReference, async () => {
  const m = await moyo();
  const seen = new Set();
  for (const file of readdirSync(FOLDER).filter(name => name.endsWith('.mcif')).sort()) {
    const structure = read(file);
    const { pointGroup } = crystalPointGroup(structure, crystalSymmetry(m, structure));
    if (seen.has(pointGroup.schoenflies)) continue;
    const cards = harmonicCards(pointGroup);
    // find-gamma's cards are its spin group's point group's: those that are this one.
    const theirs = reference(file, 'harmonics-data').find(ref => ref && Object.entries(cards).every(([row, card]) =>
      Object.keys(ref[row] ?? {}).sort().join() === Object.keys(card.parts).sort().join()));
    if (!theirs) continue;
    seen.add(pointGroup.schoenflies);
    for (const [row, card] of Object.entries(cards)) assert.deepEqual(card.parts, theirs[row], `${pointGroup.schoenflies} ${row}`);
  }
  assert.deepEqual([...seen].sort(), ['C2h', 'D2h', 'D3d', 'D4h', 'D6', 'D6h', 'Oh', 'S6']);
});

// The 32 point groups, each in a space group's standard setting with a lattice of its system's shape.
const REPRESENTATIVES = [1, 2, 3, 6, 10, 16, 25, 47, 75, 81, 83, 89, 99, 111, 123, 143, 147, 149, 156, 162, 168, 174, 175, 177, 183, 187, 191, 195, 200, 207, 215, 221];
const SHAPES = { Triclinic: [1, 1.1, 1.3, 80, 85, 95], Monoclinic: [1, 1.1, 1.3, 90, 100, 90], Orthorhombic: [1, 1.2, 1.5, 90, 90, 90],
  Tetragonal: [1, 1, 1.5, 90, 90, 90], Trigonal: [1, 1, 1.5, 90, 90, 120], Hexagonal: [1, 1, 1.5, 90, 90, 120], Cubic: [1, 1, 1, 90, 90, 90] };
function frame([a, b, c, alpha, beta, gamma]) {  // a along x, b in the xy plane
  const [ca, cb, cg, sg] = [alpha, beta, gamma, gamma].map((x, i) => (i === 3 ? Math.sin(x * Math.PI / 180) : Math.cos(x * Math.PI / 180)));
  const cx = c * cb, cy = c * (ca - cb * cg) / sg;
  return [[a, 0, 0], [b * cg, b * sg, 0], [cx, cy, Math.sqrt(c * c - cx * cx - cy * cy)]];
}
async function allPointGroups() {
  const m = await moyo();
  return REPRESENTATIVES.map(number => {
    const type = m.space_group_type(number);
    const operations = m.operations_from_number(number, { type: 'Standard' }, false);
    const rotations = operations.map(op => [0, 1, 2].map(i => [0, 1, 2].map(j => op.rotation[i + 3 * j])));  // (column-major)
    const name = identify(rotations).schoenflies;
    return new PointGroup(rotations, frame(SHAPES[type.crystal_system]), name, { orthogonal: ['Cubic', 'Tetragonal', 'Orthorhombic'].includes(type.crystal_system) });
  });
}

test('the 32 point groups: every multipole decomposed in full, each irrep named, its classes a partition', async () => {
  const groups = await allPointGroups();
  assert.equal(new Set(groups.map(g => g.schoenflies)).size, 32);
  for (const group of groups) {
    assert.equal(group.classes.flat().length, group.size);
    const cards = harmonicCards(group);
    for (const [, label, ell] of ROWS) {
      const dimension = ell === null ? 3 : 2 * ell + 1;
      const total = cards[label].decomposition.reduce((sum, { label: irrep, count }) => sum + count * Object.values(cards[label].parts[irrep])[0].length, 0);
      assert.equal(total, dimension, `${group.schoenflies} ${label}`);
    }
  }
});

test('find-gamma\'s pins: D4h\'s quadrupole and hexadecapole, Oh\'s cubic harmonics, a T1u along x, A2g', async () => {
  const groups = await allPointGroups();
  const of = name => harmonicCards(groups.find(g => g.schoenflies === name));
  const d4h = of('D4h'), oh = of('Oh');
  assert.deepEqual(d4h['\\Gamma_2^+'].parts, { 'A_{1g}': [['3z^2 - r^2']], 'B_{1g}': [['x^2 - y^2']], 'B_{2g}': [['xy']], 'E_{g}': [['yz', 'xz']] });
  assert.deepEqual(d4h['\\Gamma_4^+'].parts['A_{1g}'], [['35z^4 - 30z^2r^2 + 3r^4'], ['x^4 - 6x^2y^2 + y^4']]);
  assert.deepEqual(oh['\\Gamma_4^+'].parts['A_{1g}'], [['x^4 + y^4 + z^4 - 3x^2y^2 - 3x^2z^2 - 3y^2z^2']]);
  assert.equal(oh['\\Gamma_5^-'].parts['T_{1u}'][0][0], 'x(63x^4 - 70x^2r^2 + 15r^4)');
  assert.deepEqual(oh['\\Gamma_6^+'].parts['A_{2g}'], [['(x^2 - y^2)(y^2 - z^2)(z^2 - x^2)']]);
});

test('real irreducible subspaces: a complex pair kept together (C3 on x, y), a whole group\'s and a generator\'s alike', async () => {
  const groups = await allPointGroups();
  const c3 = groups.find(g => g.schoenflies === 'C3');
  const polar = c3.standardMatrices()['Γ1-'];
  const parts = irreducibleSubspaces(polar, { wholeGroup: true });
  assert.deepEqual(parts.map(b => b[0].length).sort(), [1, 2]);  // A (z), and E (x, y) as one real irrep
  const labels = parts.map(b => c3.label(polar.map(m => d.trace(d.restrict(m, b))))).sort();
  assert.deepEqual(labels, ['A', 'E']);
  assert.equal(mullikenTex("E''"), "E''");
  const generated = irreducibleSubspaces(polar.slice(0, 2));  // (the identity and one rotation: the commutant's way)
  assert.deepEqual(generated.map(b => b[0].length).sort(), [1, 2]);
});
