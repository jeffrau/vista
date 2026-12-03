// Γ_mag = Γ_perm ⊗ the axial vector (src/groups/permutation.js, N8): its parts, against the decompositions worked by
// hand, and the pyrochlore's A2g as FeF3's all-in-all-out order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { permutationRepresentations } from '../src/groups/permutation.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';

async function represent(file) {
  const m = await moyo();
  const structure = readStructure(readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8'));
  const symmetry = crystalSymmetry(m, structure);
  return { structure, symmetry, found: permutationRepresentations(structure, symmetry) };
}
const plain = html => html.replace(/<\/?sub>/g, '');

test('Γ_mag: MnF2\'s Mn A2g ⊕ B1g ⊕ 2Eg (A1g ⊕ B2g times A2g ⊕ Eg); NaCl T1g; FeF3\'s Fe A2g ⊕ Eg ⊕ 2T1g ⊕ T2g', async () => {
  assert.equal(plain((await represent('01_MnF2_collinear.mcif')).found.magnetic.html[0]), 'A2g ⊕ B1g ⊕ 2Eg');
  assert.equal(plain((await represent('COD_1000041_NaCl.cif')).found.magnetic.html[0]), 'T1g');
  const fef3 = (await represent('04_FeF3_pyrochlore_AIAO.mcif')).found;
  assert.equal(plain(fef3.magnetic.html[0]), 'A2g ⊕ Eg ⊕ 2T1g ⊕ T2g');
  const dimensions = fef3.magnetic.parts[0].reduce((sum, part) => sum + part.copies.length * part.dimension, 0);
  assert.equal(dimensions, 3 * fef3.parts[0].reduce((sum, part) => sum + part.copies.length * part.dimension, 0));
});

test('the pyrochlore\'s A2g is FeF3\'s order: each Fe\'s picture along its real moment', async () => {
  const { structure, symmetry, found } = await represent('04_FeF3_pyrochlore_AIAO.mcif');
  const a2g = found.magnetic.parts[0].find(part => part.tex === 'A2g');
  const A = la.transpose(structure.lattice);
  structure.sites.forEach((site, i) => {
    if (symmetry.orbits[i] !== 0) return;
    const place = found.places[i];
    const picture = [0, 1, 2].map(k => [0, 1, 2].reduce((sum, a) => sum + a2g.copies[0][3 * place + a][0] * found.axes[a][k], 0));
    const real = la.apply(A, site.moment.map((x, k) => x / la.norm(structure.lattice[k])));
    assert.ok(Math.abs(la.dot(picture, real) / (la.norm(picture) * la.norm(real))) > 0.999, `site ${i}`);
  });
});

// Γ_mag and Γ_disp counted from their characters, their copies split only when first asked for (src/groups/permutation.js):
// on every example, each orbit's parts fill its 3n dimensions, each copy there when asked for, of its irrep's dimension.
test('Γ_mag and Γ_disp: the parts counted by characters are the split\'s, each copy made when asked for', async () => {
  const { readdirSync } = await import('node:fs');
  for (const file of readdirSync(new URL('../examples/', import.meta.url)).filter(name => /\.m?cif$/.test(name) && !name.startsWith('PDB'))) {
    const { found } = await represent(file);
    for (const kind of ['magnetic', 'displacement']) {
      for (const [orbit, parts] of Object.entries(found[kind].parts)) {
        const n = found.parts[orbit].reduce((sum, part) => sum + part.copies.length * part.dimension, 0);
        assert.equal(parts.reduce((sum, part) => sum + part.copies.length * part.dimension, 0), 3 * n, `${file} ${kind} ${orbit}`);
        for (const part of parts) {
          for (const copy of part.copies) assert.ok(copy && copy.length === 3 * n && copy[0].length === part.dimension, `${file} ${kind} ${orbit} ${part.tex}`);
        }
      }
    }
  }
});
