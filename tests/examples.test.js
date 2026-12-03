// The examples: every file in examples/ is offered on the page and has its reference JSON, made from that very file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

import { EXAMPLES } from '../src/examples.js';
import { needsReference, sources as references } from './helpers/reference.js';

const FOLDER = new URL('../examples/', import.meta.url);
const files = readdirSync(FOLDER).filter(name => /\.m?cif$/.test(name)).sort();

test('the page offers every example, once', () => {
  assert.deepEqual(EXAMPLES.map(e => e.file).sort(), files);
  assert.equal(new Set(EXAMPLES.map(e => e.name)).size, EXAMPLES.length);
});

test('every example has reference JSON made from it as it is now', needsReference, () => {
  assert.deepEqual(references.map(r => r.source.file), files);
  for (const reference of references) {
    const sha256 = createHash('sha256').update(readFileSync(new URL(reference.source.file, FOLDER))).digest('hex');
    assert.equal(reference.source.sha256, sha256, `${reference.source.file} changed: run tools/oracle/examples.py`);
  }
});
