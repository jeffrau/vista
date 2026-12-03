// An example read as the page reads it (src/main.js): a file that names its group without listing its operations
// (BaTiO3's COD 2100858: its Hall symbol alone) given them by moyo.
import { readFileSync } from 'node:fs';

import { readStructure } from '../../src/io/structure.js';
import { operationsFromSymbol } from '../../src/symmetry/groups.js';
import { moyo } from './moyo.js';

export const exampleText = file => readFileSync(new URL(`../../examples/${file}`, import.meta.url), 'utf8');

export async function readExample(file, text = exampleText(file)) {
  const m = await moyo();
  return readStructure(text, { operationsFromSymbol: block => operationsFromSymbol(m, block) });
}
