// The frames of a GIF (film.js), in order. Each frame's colours, from the whole frame (255 at most, the 256th clear:
// gifenc's quantizer, on RGB 5-6-5); then, of its pixels, only those that the GIF does not show already (to within NEAR
// in each of red, green and blue) given the nearest of them, the others clear (what shows staying); and the frame's
// bytes (LZW), sent back by its number. What shows is kept here, so that no colour's rounding lasts past the next frame
// by more than NEAR, and a still frame is a few bytes. The first frame carries the file's header, its colours as the
// file's and the loop; the others their own colours. (A worker has no import map: gifenc by its address.)
import { GIFEncoder, applyPalette, quantize } from 'https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js';

const NEAR = 4;  // of 255
let shown = null;  // what the GIF shows after the last frame (RGBA words, as the canvas has them)

self.onmessage = ({ data: { n, rgba, width, height, delay, first } }) => {
  const pixels = new Uint8Array(rgba), words = new Uint32Array(rgba);
  if (first) shown = new Uint32Array(words.length);
  const palette = quantize(pixels, first ? 256 : 255, { format: 'rgb565' });
  const index = applyPalette(pixels, palette, 'rgb565');
  const packed = palette.map(([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
  const far = (p, q) => Math.abs((p & 255) - (q & 255)) > NEAR || Math.abs(((p >>> 8) & 255) - ((q >>> 8) & 255)) > NEAR
    || Math.abs(((p >>> 16) & 255) - ((q >>> 16) & 255)) > NEAR;
  const clear = palette.length;
  for (let i = 0; i < words.length; i++) {
    if (first || (far(words[i], shown[i]) && packed[index[i]] !== shown[i])) shown[i] = packed[index[i]];
    else index[i] = clear;
  }
  if (!first) palette.push([0, 0, 0]);
  const gif = GIFEncoder({ auto: false });
  if (first) gif.writeHeader();
  gif.writeFrame(index, width, height, { palette, delay, first, repeat: 0, transparent: !first, transparentIndex: clear, dispose: 1 });
  const bytes = gif.bytes();
  self.postMessage({ n, bytes }, [bytes.buffer]);
};
