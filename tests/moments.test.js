// The moments a magnetic group allows at each site (src/analysis/moments.js, N4), against Bilbao's MWYCKPOS and
// MAGNDATA's entries: along a, b, c, each orbit's first site in letters, the others as its moment carried there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { allowedMoments } from '../src/analysis/moments.js';

const read = file => readStructure(readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8'));
const forms = (structure, species) => {
  const allowed = allowedMoments(structure);
  return structure.sites.flatMap((site, i) => (site.species === species ? [allowed[i].form.join(',')] : []));
};

test('MnF2 (P4_2\'/mnm\'): Mn along c, the second reversed; Cr2O3 (R-3\'c\'): Cr along c, ± round the orbit', () => {
  assert.deepEqual(forms(read('01_MnF2_collinear.mcif'), 'Mn'), ['0,0,m_z', '0,0,-m_z']);
  assert.deepEqual([...new Set(forms(read('06_Cr2O3_collinear.mcif'), 'Cr'))].sort(), ['0,0,-m_z', '0,0,m_z']);
});

test('FeF3 (Fd-3m\'): Fe along ⟨111⟩ (all in, all out); MnO: no moment on O; a plain CIF: none to say', () => {
  const fe = forms(read('04_FeF3_pyrochlore_AIAO.mcif'), 'Fe');
  assert.equal(fe[0], 'm_x,m_x,m_x');
  assert.ok(fe.every(f => /^-?m_x,-?m_x,-?m_x$/.test(f)));
  const mno = read('07_MnO_typeII_cubic.mcif');
  const allowed = allowedMoments(mno);
  assert.ok(mno.sites.every((site, i) => site.species !== 'O' || allowed[i].none));
  assert.equal(allowedMoments(read('COD_1000041_NaCl.cif')), null);
});
