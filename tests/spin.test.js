// The spin space group's operations (src/symmetry/spin.js, SPIN-PLAN.md) against spinspg's own on the examples
// (tests/reference/spin/, tools/oracle/spin.py, as find-gamma runs it): the same operations, and each U the same on the
// moments' span (where a spin-only operation does nothing, so that the two conventions cannot differ). Then, for each,
// what makes them a group: every operation maps every moment onto its image's, the identity is there, and the
// operations' products are among them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import * as la from '../src/math/linalg.js';
import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperationsInFile } from '../src/symmetry/magnetic.js';
import { spinNames, spinOnlyGroup, spinOnlyOperation, spinSymmetry } from '../src/symmetry/spin.js';
import { moyo } from './helpers/moyo.js';
import { needsReference } from './helpers/reference.js';

const examples = new URL('../examples/', import.meta.url);
const references = new URL('./reference/spin/', import.meta.url);
const files = readdirSync(examples).filter(name => name.endsWith('.mcif'));
const near = (P, Q, tol = 1e-4) => P.every((row, i) => row.every((x, j) => Math.abs(x - Q[i][j]) < tol));
const GEOMETRY = { collinear: 'collinear', coplanar: 'coplanar', noncoplanar: 'non-coplanar' };

async function spinGroupOf(file) {
  const m = await moyo();
  const structure = readStructure(readFileSync(new URL(file, examples), 'utf8'));
  const found = spinSymmetry(structure, crystalOperationsInFile(crystalSymmetry(m, structure), { all: true }));
  return { structure, found };
}

// The moments' span: the directions on which two U's must agree (spin-only operations act on the rest).
function span(only) {
  if (only.kind === 'collinear') return [only.axis];
  if (only.kind === 'coplanar') {
    const n = only.axis, e = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = la.cross(n, e), e2 = la.cross(n, e1);
    return [la.scale(e1, 1 / la.norm(e1)), la.scale(e2, 1 / la.norm(e2))];
  }
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
}

for (const file of files) {
  test(`${file}: its spin group's operations are spinspg's, each U the same on the moments`, needsReference, async () => {
    const reference = JSON.parse(readFileSync(new URL(`${file}.json`, references), 'utf8'));
    const { structure, found } = await spinGroupOf(file);
    assert.ok(found, 'its moments found');
    assert.equal(GEOMETRY[found.spinOnly.kind], reference.geometry);
    // (the two readings of the file in one Cartesian frame: the same cell, row for row)
    assert.ok(near(structure.lattice, reference.lattice, 1e-6), 'the same Cartesian frame as find-gamma\'s');
    // Each operation in Cartesian form, its translation modulo spinspg's cell (the magnetic lattice's primitive one).
    const A = la.transpose(structure.lattice), Ainv = la.inverse(A), C = la.transpose(reference.cell), Cinv = la.inverse(C);
    const keyOf = (W, tau) => `${W.flat().map(x => Math.round(x * 1e4) + 0).join()}|${la.apply(Cinv, tau).map(x => {
      const w = x - Math.floor(x + 1e-6); return Math.round((Math.abs(w) < 1e-6 ? 0 : w) * 1e4) % 1e4; }).join()}`;
    const directions = span(found.spinOnly);
    const ours = new Map();
    for (const { R, t, U } of found.operations) {
      const W = la.mul(la.mul(A, R), Ainv), key = keyOf(W, la.apply(A, t));
      const action = directions.map(d => la.apply(U, d));
      if (ours.has(key)) assert.ok(near(ours.get(key), action), `${key}: one U to an operation, modulo the magnetic lattice`);
      else ours.set(key, action);
    }
    const theirs = new Map(reference.operations.map(([W, tau, U]) => [keyOf(W, tau), directions.map(d => la.apply(U, d))]));
    assert.equal(ours.size, theirs.size, `${ours.size} operations modulo the magnetic lattice, spinspg's ${theirs.size}`);
    for (const [key, action] of theirs) {
      assert.ok(ours.has(key), `spinspg's ${key} found`);
      assert.ok(near(ours.get(key), action, 1e-3), `${key}: U the same on the moments`);
    }
  });

  test(`${file}: a group: each operation keeps the moments, the identity is there, products are among them`, async () => {
    const { structure, found } = await spinGroupOf(file);
    const A = la.transpose(structure.lattice), Ainv = la.inverse(A);
    const ops = found.operations.map(({ R, t, U }) => ({ W: la.mul(la.mul(A, R), Ainv), f: t, R, U }));
    const isOne = M => near(M, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 1e-6);
    assert.ok(found.operations.some(op => isOne(op.R) && op.t.every(x => Math.abs(x) < 1e-6) && isOne(op.U)), 'the identity');
    // (the paper's representatives: ±1 for collinear order; det U = +1 for coplanar order)
    if (found.spinOnly.kind === 'collinear') assert.ok(ops.every(({ U }) => isOne(U) || isOne(U.map(row => row.map(x => -x)))));
    if (found.spinOnly.kind === 'coplanar') assert.ok(ops.every(({ U }) => Math.abs(la.det(U) - 1) < 1e-6));
    // Products, modulo the file's lattice, their U on the moments' span (a spin-only operation away at most).
    const wrap = v => v.map(x => { const w = x - Math.floor(x + 1e-6); return Math.round((Math.abs(w) < 1e-6 ? 0 : w) * 1e4) % 1e4; }).join();
    const directions = span(found.spinOnly);
    const index = new Map(ops.map(op => [`${op.W.flat().map(x => Math.round(x * 1e4) + 0).join()}|${wrap(op.f)}`, op]));
    const sample = ops.filter((_, n) => n % Math.max(1, Math.floor(ops.length / 24)) === 0);
    for (const g of sample) for (const h of sample) {
      const W = la.mul(g.W, h.W), f = la.add(la.apply(g.R, h.f), g.f), U = la.mul(g.U, h.U);
      const product = index.get(`${W.flat().map(x => Math.round(x * 1e4) + 0).join()}|${wrap(f)}`);
      assert.ok(product, 'the product an operation');
      assert.ok(near(directions.map(d => la.apply(product.U, d)), directions.map(d => la.apply(U, d)), 1e-4), 'its U the product\'s');
    }
  });
}

test('the spin-only group, the spin-only operation, and U\'s names', () => {
  assert.deepEqual(spinOnlyGroup([[0, 0, 4.6], [0, 0, -4.6]]), { kind: 'collinear', axis: [0, 0, 1] });
  assert.equal(spinOnlyGroup([[1, 0, 0], [-0.5, 0.866, 0], [-0.5, -0.866, 0]]).kind, 'coplanar');
  assert.equal(spinOnlyGroup([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]).kind, 'noncoplanar');
  assert.equal(spinOnlyGroup([[0, 0, 0.001]]).kind, 'nonmagnetic');
  // (collinear along z: a half turn about x, then time reversal, 1 − 2 x̂ x̂ᵀ, fixing the moments)
  const only = spinOnlyOperation({ kind: 'collinear', axis: [0, 0, 1] });
  assert.ok(near(only.U, [[-1, 0, 0], [0, 1, 0], [0, 0, 1]]) && only.across);
  const c3 = [[-0.5, -Math.sqrt(3) / 2, 0], [Math.sqrt(3) / 2, -0.5, 0], [0, 0, 1]];
  assert.deepEqual(spinNames(c3), { schoenflies: 'C_{3z}^{+}', international: '3^{+}_{z}' });
  assert.deepEqual(spinNames([[-1, 0, 0], [0, -1, 0], [0, 0, -1]]), { schoenflies: '\\bar{1}', international: '\\bar{1}' });
  assert.deepEqual(spinNames([[1, 0, 0], [0, 1, 0], [0, 0, -1]]), { schoenflies: '\\sigma_{z}', international: 'm_{z}' });
  assert.deepEqual(spinNames([[0, 1, 0], [1, 0, 0], [0, 0, -1]]), { schoenflies: 'C_{2[110]}', international: '2_{[110]}' });
  // (an axis that is no simple direction: left out)
  const t = 0.3, odd = la.scale([1, Math.cos(t) * 2.3, Math.sin(t)], 1);
  const n = la.scale(odd, 1 / la.norm(odd)), half = [0, 1, 2].map(i => [0, 1, 2].map(j => 2 * n[i] * n[j] - (i === j ? 1 : 0)));
  assert.deepEqual(spinNames(half), { schoenflies: 'C_{2}', international: '2' });
});
