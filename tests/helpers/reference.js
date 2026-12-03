// The reference JSON written by tools/oracle/examples.py from find-gamma's code, one file per example. It is made on
// the development machine and kept there (tests/reference/ is in no repository): in a copy without it, the tests that
// compare with it are skipped, each saying so (needsReference: a test's options), and one test here says it once.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const FOLDER = new URL('../reference/', import.meta.url);
export const missing = !existsSync(FOLDER);
export const needsReference = missing ? { skip: 'the reference data (tests/reference/) is not in this copy' } : {};
if (missing) test('the reference data (tests/reference/) is not in this copy: the comparisons with it are skipped', { skip: true }, () => {});

// (sources: every one; references: those find-gamma read, the rest having only their source and why: olivine's sites
// shared by two species)
export const sources = (missing ? [] : readdirSync(FOLDER))
  .filter(name => name.endsWith('.json'))
  .sort()
  .map(name => JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8')))
  .filter(reference => reference.source);  // (the examples' own: the folder holds other tools' references too, spin-names.json)
export const references = sources.filter(reference => !reference.unreadable);

// A partition of the sites (an orbit index per site) written canonically: each class numbered in order of first
// appearance, so that two labellings of the same orbits compare equal.
export function canonical(labels) {
  const seen = new Map();
  return labels.map(label => {
    if (!seen.has(label)) seen.set(label, seen.size);
    return seen.get(label);
  });
}
