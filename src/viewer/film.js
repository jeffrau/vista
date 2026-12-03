// Films of the Symmetry page's animations (BRAINSTORMING's A21): the clock the viewer's animations run on while one is
// made, stepped a frame at a time, so that every frame is drawn whatever the machine and the film is as long as the
// animation; and the file written from the frames, a GIF (gifenc, in a worker: each frame with its own 256 colours), an
// MP4 (H.264 from WebCodecs, in its box by mp4-muxer; VP9 where H.264 cannot be written) or an animated WebP (each frame
// the browser's own WebP still, the frames put in WebP's animation container: the user's).
const MUXER = 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/build/mp4-muxer.mjs';

// A clock stepped by hand: its time, the callbacks waiting for its next frame and its timers, each by an id of its own
// (negative: never one of the page's own, which a callback made before the switch may still hold).
export function steppedClock(start = performance.now()) {
  let time = start, last = 0;
  const frames = new Map(), timers = new Map();
  return {
    now: () => time,
    frame: callback => { frames.set(--last, callback); return last; },
    cancel: id => { frames.delete(id); },
    later: (callback, ms = 0) => { timers.set(--last, [time + ms, callback]); return last; },
    clear: id => { timers.delete(id); },
    // On by ms: the timers due, in their order, then the frame's callbacks (those they ask for wait for the next).
    advance(ms) {
      time += ms;
      for (const [id, [at, callback]] of [...timers].sort((p, q) => p[1][0] - q[1][0])) {
        if (at > time || !timers.has(id)) continue;
        timers.delete(id);
        callback();
      }
      const due = [...frames.values()];
      frames.clear();
      for (const callback of due) callback(time);
    },
    idle: () => !frames.size && !timers.size,
    stop() { frames.clear(); timers.clear(); },
  };
}

// (a WebP only where this browser writes one: Safari's canvas writes a PNG instead)
const writesWebP = (() => {
  try {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch { return false; }
})();
export const FORMATS = [['gif', 'GIF'], ...(typeof VideoEncoder === 'function' ? [['mp4', 'MP4']] : []), ...(writesWebP ? [['webp', 'WebP']] : [])];
export const GIF_RATE = 25;  // frames a second (a GIF's delays are in hundredths: 4 each); an MP4's or a WebP's as chosen

// A film's frame rate, a second: a GIF's always 25; an MP4's or a WebP's as chosen (30 or 60).
export const rateOf = (format, rate) => (format === 'gif' ? GIF_RATE : rate);

// A film's size in pixels, its shorter side as chosen (720, 1080, 1440, 2160: a phone's 9:16 at 1080, 1080 × 1920), its
// sides even (H.264's).
export function filmSize(aspect, side) {
  const even = x => 2 * Math.round(x / 2);
  return aspect >= 1 ? [even(side * aspect), side] : [side, even(side / aspect)];
}

// Each writer: add(canvas) a frame (waiting while the encoders are behind), finish() the file as a Blob, cancel().
export function writer(format, width, height, fps) {
  if (format === 'mp4') return mp4Writer(width, height, fps);
  if (format === 'webp') return webpWriter(width, height, fps);
  return gifWriter(width, height, GIF_RATE);
}

// An animated WebP (Google's container specification): each frame the canvas's own WebP still (lossy, quality 0.9),
// its image chunks (VP8 or VP8L, and ALPH where it has one) taken from its file into an ANMF frame (whole, not blended
// with the one before, its duration in milliseconds, rounded so that they add up), after VP8X (animated, the film's
// size) and ANIM (a white background, looping). Each chunk its four-letter name, its size (little-endian) and its bytes,
// padded to an even length.
async function webpWriter(width, height, fps) {
  const frames = [];
  const at = n => Math.round(n * 1000 / fps);  // (in milliseconds)
  const word = (n, bytes) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 255);
  const chunk = (name, body) => {
    const out = new Uint8Array(8 + body.length + (body.length & 1));
    out.set([...name].map(c => c.charCodeAt(0)), 0);
    out.set(word(body.length, 4), 4);
    out.set(body, 8);
    return out;
  };
  const join = parts => {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let offset = 0;
    for (const p of parts) { out.set(p, offset); offset += p.length; }
    return out;
  };
  // The image chunks of a WebP still: those after RIFF…WEBP but VP8X (whole, with their headers and padding).
  const imageChunks = bytes => {
    const out = [];
    for (let i = 12; i + 8 <= bytes.length;) {
      const name = String.fromCharCode(...bytes.subarray(i, i + 4)), size = (bytes[i + 4] | (bytes[i + 5] << 8) | (bytes[i + 6] << 16) | (bytes[i + 7] << 24)) >>> 0;
      const end = i + 8 + size + (size & 1);
      if (['ALPH', 'VP8 ', 'VP8L'].includes(name)) out.push(bytes.subarray(i, end));
      i = end;
    }
    if (!out.some(c => c[3] === 0x20 || c[3] === 0x4c)) throw new Error('This browser cannot write a WebP');
    return out;
  };
  return {
    async add(canvas) {
      const blob = await new Promise(done => canvas.toBlob(done, 'image/webp', 0.9));
      if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot write a WebP');
      const n = frames.length;
      const image = join(imageChunks(new Uint8Array(await blob.arrayBuffer())));
      const header = [...word(0, 3), ...word(0, 3), ...word(width - 1, 3), ...word(height - 1, 3), ...word(at(n + 1) - at(n), 3), 0b10];
      frames.push(chunk('ANMF', join([Uint8Array.from(header), image])));
    },
    async finish() {
      const vp8x = chunk('VP8X', Uint8Array.from([0b10, 0, 0, 0, ...word(width - 1, 3), ...word(height - 1, 3)]));
      const anim = chunk('ANIM', Uint8Array.from([255, 255, 255, 255, 0, 0]));
      const body = join([new TextEncoder().encode('WEBP'), vp8x, anim, ...frames]);
      return new Blob([join([new TextEncoder().encode('RIFF'), Uint8Array.from(word(body.length, 4)), body])], { type: 'image/webp' });
    },
    cancel() { frames.length = 0; },
  };
}

// A GIF: its frames made in a worker (gif-worker.js), in order (each frame gives only what changed from what the GIF
// shows by then, which the worker keeps), two at most waiting for it; their bytes put together, after GIF89a (the
// first frame's) and before the trailer. It loops.
async function gifWriter(width, height, fps) {
  const worker = new Worker(new URL('./gif-worker.js', import.meta.url), { type: 'module' });
  const parts = [];
  let sent = 0, done = 0, failed = null;
  const waiting = [];
  const wake = () => waiting.splice(0).forEach(go => go());
  worker.onmessage = ({ data }) => { parts[data.n] = data.bytes; done++; wake(); };
  worker.onerror = event => { failed = new Error(event.message || 'The GIF could not be written'); wake(); };
  const until = async test => { while (!test() && !failed) await new Promise(go => waiting.push(go)); };
  const at = n => Math.round(n * 100 / fps);  // (in hundredths of a second)
  return {
    async add(canvas) {
      await until(() => sent - done < 2);
      if (failed) throw failed;
      const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
      const n = sent++;
      worker.postMessage({ n, rgba: data.buffer, width, height, delay: 10 * (at(n + 1) - at(n)), first: n === 0 }, [data.buffer]);
    },
    async finish() {
      await until(() => done === sent);
      worker.terminate();
      if (failed) throw failed;
      return new Blob([...parts, new Uint8Array([0x3b])], { type: 'image/gif' });
    },
    cancel: () => worker.terminate(),
  };
}

// An MP4: H.264 where this browser writes it (Baseline first: no B-frames, and it plays anywhere; then High and
// Main), else VP9; about 0.2 bits a pixel at 30 frames a second (at 60, √2 times the bits a second: each frame much
// like the one before), a key frame every two seconds; its sides even (H.264's). H.264's level 5.1 up to 983,040
// macroblocks a second (2160p at 30 a second), 5.2 beyond (2160p at 60, 1,944,000 of its 2,073,600). The chunks are
// kept until the end, as the encoder gives them, in the order they are decoded; an encoder's B-frames (Firefox's H.264
// High has them) take that out of the order they are shown, and the box must have both: each chunk decoded at its
// turn's time and shown at its own, both late by as much as the chunk most ahead of its time. (mp4-muxer refuses a
// decoding time that goes back: the chunks given it as they came, Firefox's film lost two frames in three.) And where
// the first key frame carries its parameter sets (Firefox's do), the box's decoder configuration is made from them:
// Firefox's own repeats each one's first byte, which ffmpeg gets past and stricter players may not.
async function mp4Writer(width, height, fps) {
  const { Muxer, ArrayBufferTarget } = await import(MUXER);
  const base = { width, height, bitrate: Math.round(0.2 * width * height * 30 * Math.sqrt(fps / 30)), framerate: fps, latencyMode: 'quality' };
  const level = Math.ceil(width / 16) * Math.ceil(height / 16) * fps <= 983040 ? '33' : '34';
  let found = null;
  for (const [codec, kind] of [[`avc1.42e0${level}`, 'avc'], [`avc1.6400${level}`, 'avc'], [`avc1.4d00${level}`, 'avc'], ['vp09.00.51.08', 'vp9']]) {
    const config = { ...base, codec, ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => ({}))).supported) { found = { config, kind }; break; }
  }
  if (!found) throw new Error('This browser cannot write an MP4');
  const chunks = [];
  let failed = null, n = 0;
  const encoder = new VideoEncoder({ output: (chunk, meta) => chunks.push([chunk, meta]), error: error => { failed = error; } });
  encoder.configure(found.config);
  return {
    async add(canvas) {
      if (failed) throw failed;
      while (encoder.encodeQueueSize > 4) await new Promise(go => encoder.addEventListener('dequeue', go, { once: true }));
      const frame = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: n % (2 * fps) === 0 });
      frame.close();
      n++;
    },
    async finish() {
      await encoder.flush();
      encoder.close();
      if (failed) throw failed;
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({ target, video: { codec: found.kind, width, height, frameRate: fps }, fastStart: 'in-memory' });
      const shown = chunks.map(([chunk]) => chunk.timestamp).sort((p, q) => p - q);
      const late = Math.max(0, ...chunks.map(([chunk], k) => shown[k] - chunk.timestamp));
      const description = found.kind === 'avc' ? avcConfiguration(chunks.find(([chunk]) => chunk.type === 'key')?.[0]) : null;
      chunks.forEach(([chunk, meta], k) => {
        const given = description && meta?.decoderConfig ? { ...meta, decoderConfig: { ...meta.decoderConfig, description } } : meta;
        muxer.addVideoChunk(chunk, given, chunk.timestamp + late, chunk.timestamp + late - shown[k]);
      });
      muxer.finalize();
      return new Blob([target.buffer], { type: 'video/mp4' });
    },
    cancel() { if (encoder.state !== 'closed') encoder.close(); },
  };
}

// An H.264 decoder configuration (ISO 14496-15's avcC) from a key frame's own sequence and picture parameter sets (its
// units each after its length in four bytes), or null where it has none.
function avcConfiguration(chunk) {
  if (!chunk) return null;
  const bytes = new Uint8Array(chunk.byteLength);
  chunk.copyTo(bytes);
  const units = [];
  for (let at = 0; at + 4 <= bytes.length;) {
    const length = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
    units.push(bytes.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  const sps = units.find(unit => (unit[0] & 31) === 7), pps = units.find(unit => (unit[0] & 31) === 8);
  if (!sps || !pps || sps.length < 4) return null;
  const high = [100, 110, 122, 144].includes(sps[1]);  // (its chroma and depth after: 4:2:0, 8 bits)
  return Uint8Array.from([1, sps[1], sps[2], sps[3], 0xff, 0xe1, sps.length >> 8, sps.length & 255, ...sps,
    1, pps.length >> 8, pps.length & 255, ...pps, ...(high ? [0xfd, 0xf8, 0xf8, 0] : [])]);
}
