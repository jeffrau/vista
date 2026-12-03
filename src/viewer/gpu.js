// What this device's GPU draws smoothly (the user's, 26 October: Shadows and Occlusion on by themselves where the device
// can afford them, not by the structure: "on mobile, I don't know how reasonable it is to have both of these on"). A
// frame is timed as it is drawn, plain, with Shadows, and with Occlusion too, once on each GPU, the first time a
// structure is shown; the verdict is kept in this browser under the GPU's name (another GPU is timed anew) and is the
// default from then on (a Save as Default's choice first). Never timed under automation, so that the tests' pictures
// stay as they were. Frames are timed as the browser draws them, several back to back and one wait for the GPU at the
// end (the first way, waiting after each, added the processor's time to the GPU's and the wait's, and turned both off
// on the user's laptop), the middle of three such batches, less an empty frame's (the wait alone); kept with METHOD, so
// that a verdict timed another way is timed anew. (Occlusion not timed where Shadows is already over: null.) Clearcoat
// too (the user's, 30 October: on by itself where the device affords it): a frame with what the device affords of the
// two, its atoms, bonds and arrows coated, within the budget too.
import { remembered, remember } from '../ui/remember.js';

export const BUDGET = 12;  // ms a frame may take with them: 60 frames a second is 16.7 ms, with some to spare
export const METHOD = 5;  // (the way of timing: 1 waited after every frame; 2 the sharp shadows, before the soft; 3 the soft, 2° at first;
                          // 4 the sharp again; 5 Clearcoat timed too)

// (each on where a frame with it, less the wait, is within the budget: Occlusion only with Shadows, timed together)
export function verdict({ empty = 0, shadows, both, coat }) {
  return { shadows: shadows - empty <= BUDGET, occlusion: Number.isFinite(both) && both - empty <= BUDGET, clearcoat: Number.isFinite(coat) && coat - empty <= BUDGET };
}

export function gpuName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || 'unknown');
}

// The verdict kept for this GPU, or null (none yet, or another GPU's).
export function knownVerdict(name) {
  const kept = remembered('gpu');
  return kept.name === name && kept.method === METHOD && typeof kept.shadows === 'boolean' && typeof kept.occlusion === 'boolean' && typeof kept.clearcoat === 'boolean'
    ? { shadows: kept.shadows, occlusion: kept.occlusion, clearcoat: kept.clearcoat } : null;
}

// The times (ms a frame: empty, plain, shadows, both, coat) judged and kept with the GPU's name; the verdict.
export function keepVerdict(name, times) {
  const found = verdict(times);
  remember('gpu', { name, method: METHOD, ...found, times: Object.fromEntries(Object.entries(times).map(([key, ms]) => [key, ms === null ? null : Math.round(100 * ms) / 100])) });
  return found;
}
