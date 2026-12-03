// The GPU's verdict (src/viewer/gpu.js): Shadows and Occlusion each on where a frame with them is within the budget;
// Clearcoat where a frame with what the device affords of them, coated, is too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUDGET, verdict } from '../src/viewer/gpu.js';

test('the verdict: each on within the budget, Occlusion only where both are', () => {
  assert.equal(BUDGET, 12);
  assert.deepEqual(verdict({ plain: 2, shadows: 3, both: 6, coat: 7 }), { shadows: true, occlusion: true, clearcoat: true });  // (a desktop's)
  assert.deepEqual(verdict({ plain: 6, shadows: 9, both: 20, coat: 11 }), { shadows: true, occlusion: false, clearcoat: true });  // (a phone's, say)
  assert.deepEqual(verdict({ plain: 6, shadows: 9, both: 20, coat: 14 }), { shadows: true, occlusion: false, clearcoat: false });  // (a slower one's)
  assert.deepEqual(verdict({ plain: 10, shadows: 14, both: 30, coat: 13 }), { shadows: false, occlusion: false, clearcoat: false });
  assert.deepEqual(verdict({ plain: 4, shadows: 12, both: 12, coat: 12 }), { shadows: true, occlusion: true, clearcoat: true });  // (at the budget: on)
});

test('the verdict: the wait for the GPU alone not counted', () => {
  // (a laptop's, say: 9 ms of waiting in every frame; the frames themselves well within the budget)
  assert.deepEqual(verdict({ empty: 9, plain: 11, shadows: 12, both: 16, coat: 18 }), { shadows: true, occlusion: true, clearcoat: true });
  assert.deepEqual(verdict({ plain: 11, shadows: 12, both: 16, coat: 18 }), { shadows: true, occlusion: false, clearcoat: false });  // (counted: off)
  assert.deepEqual(verdict({ empty: 2, plain: 36, shadows: 45, both: null, coat: 60 }), { shadows: false, occlusion: false, clearcoat: false });  // (software)
  assert.deepEqual(verdict({ plain: 2, shadows: 3, both: 6 }), { shadows: true, occlusion: true, clearcoat: false });  // (not timed: off)
});
