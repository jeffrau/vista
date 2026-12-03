// Numbers typed as VESTA takes them (src/ui/arithmetic.js): fractions and a little arithmetic, and how a box shows one.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readNumber, showNumber } from '../src/ui/arithmetic.js';

test('fractions and sums are read; anything else is not a number', () => {
  const read = { '1/3': 1 / 3, '-2/3': -2 / 3, '−1/2': -0.5, '0.5+1/4': 0.75, '2*(1/3)': 2 / 3, '2×3': 6, '.5': 0.5, '1.1': 1.1, ' 1 / 4 ': 0.25, '3e-1': 0.3, '-(1/2-1)': 0.5 };
  for (const [text, value] of Object.entries(read)) assert.ok(Math.abs(readNumber(text) - value) < 1e-12, text);
  for (const text of ['', 'abc', '1/0', '(1', '1+', '1..2', 'x', '1/3)']) assert.ok(Number.isNaN(readNumber(text)), text);
});

test('a number shown: a short decimal where there is one, else a fraction, else four places', () => {
  assert.deepEqual([0.5, -0.1, 1.25, 1 / 3, -2 / 3, 5 / 12, Math.PI, 10].map(showNumber), ['0.5', '-0.1', '1.25', '1/3', '-2/3', '5/12', '3.1416', '10']);
});
