// moyo, spglib's Rust symmetry finder, in WebAssembly (@spglib/moyo-wasm). The page loads it from the CDN through
// the import map ("moyo"); the wasm comes from beside the module. The symmetry code never imports it: it is handed the
// module, so that the tests can hand in the npm copy instead (tests/helpers/moyo.js).
let loading = null;

export function loadMoyo() {
  loading ??= import('moyo').then(async moyo => {
    await moyo.default();
    return moyo;
  });
  return loading;
}
