// Symmetry elements as International Tables draw them, in one cell: P2_1/c's screws, glides and centres, and Pm-3m's
// axes along c (4/m at the corners and centre, 2/m at the edges' middles).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperations } from '../src/symmetry/operations.js';
import { elementsInBlock, symmetryElements } from '../src/symmetry/geometry.js';
import * as la from '../src/math/linalg.js';
import { moyo } from './helpers/moyo.js';

// An example, or a test's own file (SrTiO3's, no longer an example: the user's).
const source = file => [new URL(`../examples/${file}`, import.meta.url), new URL(`fixtures/${file}`, import.meta.url)].find(url => existsSync(url));

async function elements(file, repeat = [1, 1, 1]) {
  const m = await moyo();
  const structure = readStructure(readFileSync(source(file), 'utf8'));
  const group = crystalOperations(structure, crystalSymmetry(m, structure), '');
  const points = group.order.flat(2).map(i => group.operations[i]);
  const operations = points.flatMap(([W, tau]) => group.centerings.map(c => ({ W, tau: la.add(tau, c) })));
  const translations = [];
  for (const c of group.centerings) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
    translations.push(la.add(c, la.apply(la.transpose(group.lattice), [i, j, k])));
  }
  return { structure, block: elementsInBlock(symmetryElements(operations, translations, group.lattice, group.lattice), structure.lattice, repeat, group.lattice) };
}
const frac = (structure, p) => la.apply(la.inverse(la.transpose(structure.lattice)), p).map(x => Math.round(x * 1e4) / 1e4 + 0);

test('P2_1/c (baddeleyite): 2_1 screws along b, c glides normal to b, inversion centres at the half-integers', async () => {
  const { structure, block } = await elements('COD_2300296_ZrO2_baddeleyite.cif');
  assert.ok(block.axes.every(axis => axis.order === 2 && axis.screw === 1));
  const feet = block.axes.map(axis => frac(structure, axis.ends[0])).map(([x, , z]) => `${x},${z}`).sort();
  assert.deepEqual(feet, ['0,0.25', '0,0.75', '0.5,0.25', '0.5,0.75', '1,0.25', '1,0.75']);
  assert.deepEqual(block.planes.map(plane => plane.glide).sort(), ['c', 'c']);
  assert.deepEqual(block.planes.map(plane => frac(structure, plane.corners[0])[1]).sort(), [0.25, 0.75]);
  assert.equal(block.centres.length, 27);
});

test('Pm-3m (SrTiO3) along c: 4/m at the corners and the centre, 2/m at the middles of the edges', async () => {
  const { structure, block } = await elements('COD_7212245_SrTiO3.cif');
  const alongC = block.axes.filter(axis => Math.abs(axis.direction[2]) > 0.999);
  const symbol = axis => `${axis.order}${axis.screw ? `_${axis.screw}` : ''}${axis.centred ? '/m' : ''}`;
  const at = Object.fromEntries(alongC.map(axis => [frac(structure, axis.ends[0]).slice(0, 2).join(), symbol(axis)]));
  for (const corner of ['0,0', '1,0', '0,1', '1,1', '0.5,0.5']) assert.equal(at[corner], '4/m', corner);
  for (const middle of ['0.5,0', '0,0.5', '1,0.5', '0.5,1']) assert.equal(at[middle], '2/m', middle);
});

// The planes of one cell by how they are drawn: mirrors (m), and glides by kind (axial, n, d, e), as International
// Tables' diagrams show them.
async function planes(file) {
  const { block } = await elements(file);
  const counts = {};
  for (const plane of block.planes) {
    const kind = plane.glide ? plane.kind : 'm';
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return { block, counts };
}

test('planes by kind, one cell each: Pm-3m, P4_2/mnm, Fm-3m (and in a 2a magnetic cell), Fd-3m, R-3c', async () => {
  // Pm-3m: mirrors at 0, ½, 1 normal to each axis and on six face diagonals (9 + 6; none that only touches an edge),
  // and g glides (½(a + b) along [110]) between them (12), dashed.
  assert.deepEqual((await planes('COD_7212245_SrTiO3.cif')).counts, { m: 15, axial: 12 });
  // P4_2/mnm: n at x, y = ¼, ¾ (dash-dotted); g on the inner diamond; mirrors at z = 0, ½, 1 and on two diagonals.
  assert.deepEqual((await planes('COD_1534781_TiO2_rutile.cif')).counts, { m: 5, n: 4, axial: 4 });
  // Fm-3m: e at ¼ and ¾ normal to each axis; (¼, ¼, ½) glides on the diagonals x ± y = ¼, ¾, ... (dash-dotted).
  assert.deepEqual((await planes('COD_1000041_NaCl.cif')).counts, { m: 27, e: 6, n: 24 });
  // MnO's file cell is 2a: the conventional cell's planes, each a translation of the crystal's (four e per axis).
  assert.equal((await planes('07_MnO_typeII_cubic.mcif')).counts.e, 12);
  // Fd-3m: d planes at every quarter normal to each axis, their glides (0, ¼, ±¼) alternating.
  const fd = await planes('04_FeF3_pyrochlore_AIAO.mcif');
  assert.equal(fd.counts.d, 15);
  const alongA = fd.block.planes.filter(p => p.kind === 'd' && Math.abs(p.normal[0]) > 0.999)
    .map(p => [Math.round(Math.abs(p.corners[0][0]) / 10.325 * 4) / 4, Math.sign(p.glideVector[1] * p.glideVector[2])]).sort((p, q) => p[0] - q[0]);
  assert.deepEqual(alongA.map(([, s]) => s), [1, -1, 1, -1, 1]);
  // R-3c: c glides, and n between them; no e (c/2 and (⅔, ⅓, −⅙) are one reflection a centring apart).
  assert.deepEqual((await planes('06_Cr2O3_collinear.mcif')).counts, { n: 8, axial: 5 });
});

test('a block given as ranges: [0, 1] is one cell, as 1 is; [−1, 1] along a holds twice the centres of [0, 1] and more', async () => {
  const one = await elements('COD_7212245_SrTiO3.cif');
  const ranged = await elements('COD_7212245_SrTiO3.cif', [[0, 1], [0, 1], [0, 1]]);
  for (const kind of ['axes', 'planes', 'centres']) assert.equal(ranged.block[kind].length, one.block[kind].length, kind);
  const two = await elements('COD_7212245_SrTiO3.cif', [[-1, 1], [0, 1], [0, 1]]);
  // Pm-3m's centres in a cell, faces included: 3 per edge (corners, middle) cubed, 27; two cells along a: 5 × 3 × 3.
  assert.equal(one.block.centres.length, 27);
  assert.equal(two.block.centres.length, 45);
  assert.ok(two.block.centres.every(centre => { const f = frac(two.structure, centre.point); return f[0] >= -1 && f[0] <= 1; }));
});

// Each element keeps the operations that lie on it (a card lists them): an axis's rotations and screws leave its line
// where it is and its rotoinversions have their centre on the segment drawn; a plane's reflection keeps its plane; a
// centre's inversion fixes it. Rutile's 4_2 axes hold 4_2⁺, 4_2⁻, 2 and 4̄ (P4_2/mnm).
test('each element keeps the operations that lie on it: every example; rutile\'s 4_2 axes', async () => {
  const files = ['COD_2300296_ZrO2_baddeleyite.cif', 'COD_7212245_SrTiO3.cif', 'COD_1534781_TiO2_rutile.cif', 'COD_1000041_NaCl.cif', 'COD_1526860_SiO2_quartz.cif'];
  const near = (p, q) => la.norm(la.sub(p, q)) < 1e-4;  // Å
  for (const file of files) {
    const { block } = await elements(file);
    for (const axis of block.axes) {
      assert.ok(axis.operations.length, `${file}: an axis with no operations`);
      const span = la.sub(axis.ends[1], axis.ends[0]);
      for (const { W, tau } of axis.operations) {
        if (la.det(W) > 0) {  // the line onto itself: W p + τ − p along it
          const moved = la.sub(la.add(la.apply(W, axis.ends[0]), tau), axis.ends[0]);
          assert.ok(la.norm(la.sub(moved, la.scale(axis.direction, la.dot(moved, axis.direction)))) < 1e-4, `${file}: a rotation off its axis`);
        } else {  // its centre (the one fixed point) on the segment
          const centre = la.apply(la.inverse(W.map((row, i) => row.map((x, j) => (i === j ? 1 : 0) - x))), tau);  // (1 − W) x = τ
          const s = la.dot(la.sub(centre, axis.ends[0]), span) / la.dot(span, span);
          assert.ok(s > -1e-4 && s < 1 + 1e-4 && near(la.add(axis.ends[0], la.scale(span, s)), centre), `${file}: a rotoinversion centred off its segment`);
        }
      }
    }
    for (const plane of block.planes) {
      assert.ok(plane.operations.length, `${file}: a plane with no operations`);
      for (const { W, tau } of plane.operations) {
        const p = plane.corners[0], q = la.add(la.apply(W, p), tau);
        assert.ok(Math.abs(la.dot(la.sub(q, p), plane.normal)) < 1e-4, `${file}: a reflection off its plane`);
      }
    }
    for (const centre of block.centres) {
      const [{ W, tau }] = centre.operations;
      assert.ok(near(la.add(la.apply(W, centre.point), tau), centre.point), `${file}: an inversion that moves its centre`);
    }
  }
  const { structure, block } = await elements('COD_1534781_TiO2_rutile.cif');
  const screws = block.axes.filter(axis => axis.order === 4 && axis.screw === 2);
  assert.ok(screws.length);
  for (const axis of screws) {
    assert.ok(Math.abs(Math.abs(axis.direction[2]) - 1) < 1e-9);
    const kinds = axis.operations.map(({ W }) => Math.round(la.det(W)) * Math.round(2 * Math.PI / Math.acos(Math.max(-1, Math.min(1, (la.det(W) * (W[0][0] + W[1][1] + W[2][2]) - 1) / 2)))));
    assert.deepEqual([...new Set(kinds)].sort(), [-4, 2, 4], frac(structure, axis.ends[0]).join());
  }
});
