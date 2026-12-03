// The 230 (230/): one crystal for each space group, after Frank Hoffmann's Space Group List Project. Each file is
// read as the page reads it, and its group, as vista finds it, is the one it stands for; each has its thumbnail (made by
// tools/thumbnails-230.mjs) for the 230's page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { operationsFromSymbol } from '../src/symmetry/groups.js';
import { moyo } from './helpers/moyo.js';

const FOLDER = new URL('../230/', import.meta.url);
const { entries } = JSON.parse(readFileSync(new URL('index.json', FOLDER), 'utf8'));

test('the index: the 230 groups in order, each with its own file and thumbnail', () => {
  assert.deepEqual(entries.map(e => e.number), Array.from({ length: 230 }, (_, i) => i + 1));
  const files = readdirSync(new URL('cif/', FOLDER)).filter(name => name.endsWith('.cif')).sort();
  assert.deepEqual(entries.map(e => e.file.replace(/^cif\//, '')), files);
  const thumbs = readdirSync(new URL('thumbs/', FOLDER)).sort();
  assert.deepEqual(thumbs, files.map(name => name.replace(/\.cif$/, '.webp')));
  for (const e of entries) {
    assert.ok(e.file.startsWith(`cif/${String(e.number).padStart(3, '0')}_`), e.file);
    assert.ok(['poster', 'isotype', 'parent', 'substitute', 'famous'].includes(e.relation), `${e.number}: ${e.relation}`);
    assert.ok(e.relation === 'poster' || e.poster, `${e.number}: the poster's compound`);
    assert.ok(e.formula && e.reference && e.source?.url, `${e.number}: formula, reference, source`);
  }
});

test('every file is in the group it stands for', async () => {
  const m = await moyo();
  const wrong = [];
  for (const e of entries) {
    const structure = readStructure(readFileSync(new URL(e.file, FOLDER), 'utf8'), {
      spaceGroupSymbol: n => m.space_group_type(n).hm_short, operationsFromSymbol: block => operationsFromSymbol(m, block),
    });
    const found = crystalSymmetry(m, structure)?.number;
    if (found !== e.number) wrong.push(`${e.file}: ${found}`);
  }
  assert.deepEqual(wrong, []);
});
