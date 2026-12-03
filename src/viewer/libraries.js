// three.js and the viewer's add-ons (the import map's, on the CDN), all asked for together and once (the user's, 10
// November: "speed it up": each was asked for only once the last had come, five requests one after another, 1.8 s of a
// first file's wait on a line of 0.35 s a request). ConvexHull is ConvexGeometry's own import, asked for beside it and
// not after it. src/main.js asks as the page loads, before any file is opened; index.html asks for the same list from
// its head on a structure's address (tests/loading.test.js keeps the two one). A failed load is asked for again.
// Apart from the viewer's code, which needs a page: this module the tests can read.
export const THREE_MODULES = ['three', 'three/addons/controls/OrbitControls.js', 'three/addons/geometries/ConvexGeometry.js',
  'three/addons/math/ConvexHull.js', 'three/addons/environments/RoomEnvironment.js', 'three/addons/renderers/CSS2DRenderer.js',
  'three/addons/lines/LineSegments2.js', 'three/addons/lines/LineSegmentsGeometry.js', 'three/addons/lines/LineMaterial.js'];
let loading = null;
export function loadThree() {
  loading ??= Promise.all(THREE_MODULES.map(name => import(name))).catch(error => { loading = null; throw error; });
  return loading;
}
