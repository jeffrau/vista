// moyo-wasm for the Node tests: the npm copy (npm install), initialised from its own wasm file. The page loads the
// same version from the CDN instead (src/symmetry/moyo.js, index.html's import map).
import { existsSync, readFileSync } from 'node:fs';

const MODULE = new URL('../../node_modules/@spglib/moyo-wasm/moyo_wasm.js', import.meta.url);
let loaded = null;

export function moyo() {
  if (!existsSync(MODULE)) throw new Error('moyo-wasm is missing: run npm install');
  loaded ??= import(MODULE).then(module => {
    module.initSync({ module: readFileSync(new URL('moyo_wasm_bg.wasm', MODULE)) });
    return module;
  });
  return loaded;
}
