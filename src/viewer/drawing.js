// The Save card's Drawing (the user's, 5 December: "an old-timey kind of drafted crystal drawing… There's some really
// beautiful drawings out there in the literature"; "a mode that sits alongside SVG. It'll produce an SVG… a variant of
// it. It'll ignore many of the settings completely"): the view drawn as the plates of the older literature draw a
// structure, in ink on white. The SVG's own geometry (src/viewer/vector.js: the order things are painted in, each
// atom's and stick's outline, where a face or an atom cuts them), drawn otherwise:
// - an atom: a white disc, its outline the heavier the nearer it is (the user's drawings: fluorite and rutile); its
//   species told by its fill, which a key beside the drawing names: hatched in circles (arcs about its middle where
//   its picture is dark, the wider the darker, none where the light falls), each species darker or lighter: black
//   (white arcs on black), dark, mid, light, open (one thin arc at its rim); past five, ruled, cross-ruled, shadowed
//   (a black crescent on its dark side). The species with moments the darkest, then the fewer. Flat (the Save card's
//   Shading), each evenly: ruled one way, sparse or close, ruled both ways, black. Stippled (its Fill), dots as many
//   as cover as much as the lines would, where they would: marks().
// - a bond: one line, wider at its nearer end; a hydrogen bond, dashed; an arrow (a moment): a band and a head, its
//   cone's outline.
// - a line or a bond before another: a white margin along it, so that the one behind is broken where it passes.
// - the cells' edges: solid, but dashed where the box hides them.
// - a polyhedron's face: ruled, its lines the heavier the darker it is, from none where the light falls full on;
//   opaque where the screen's are, else only the faces towards the eye ruled; lit as the atoms are. Stippled, dots
//   spread evenly, as many as cover as much. A plane: finely ruled, seen through.
// - the axes: arrows, their letters italic.
// Colours, shading, highlights, outlines, the background and the light are the screen's and are not used.
import { ordered, prepared, pictured, written, coneOutline, ballPicture, banded, rimStretches, newell, aheadOf, LIGHT, SUN } from './vector.js';

const add = (a, b, s = 1) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const apply = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];  // m: rows
const fixed = n => String(Number(n.toFixed(2))).replace(/^(-?)0\./, '$1.');  // (two places, no zero before the point)
const tenth = n => String(Number(n.toFixed(1))).replace(/^(-?)0\./, '$1.');
const escaped = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const INK = '#111111', PAPER = '#ffffff';
// Each species' fill, by how many there are: hatched in circles, from the darkest down (TONES), open the lightest;
// past five, ruled, cross-ruled and shadowed too. Black and solid are black discs.
const LADDERS = [[], ['mid'], ['dark', 'light'], ['dark', 'mid', 'light'], ['black', 'dark', 'mid', 'light'], ['black', 'dark', 'mid', 'light', 'open']];
export const STYLES = [...LADDERS[5], 'ruled', 'crossed', 'shadowed'];
const black = style => style === 'black' || style === 'solid';

// A sequence of numbers in [0, 1) from a seed, the same each time (mulberry32): a drawing saved twice is one file.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A stippled sphere's ink: at (x, y) from the middle of its picture (px, y down), R its radius, how much of the paper
// the dots cover there: none where the light falls (lit 0.92 or more, the sphere lit as the SVG's flat ends are),
// half on its dark side, the shade between taken a little darker than the light alone would make it.
const DOT_ = 0.5;  // (a dot's radius, px, at the weight of the screen)
export const covered = (x, y, R) => {
  const u = x / R, v = -y / R, w = 1 - u * u - v * v;
  const lit = w > 0 ? Math.max(0, u * SUN[0] + v * SUN[1] + Math.sqrt(w) * SUN[2]) : 0;
  return 0.5 * Math.max(0, (0.92 - lit) / 0.92) ** 1.6;
};

// The dots of a stippled sphere of radius R (px), within R − 0.75 of its middle so that its outline is clear of them:
// as many as cover the paper as covered() asks, placed where it is dark as often as it is dark, then spread evenly
// by Lloyd's relaxation, each dot moved to the middle of the paper nearer it than any other, weighted by how dark
// that is (as Secord's stippling does), 24 times. The paper as a grid of squares about a sixtieth of the sphere
// across (0.35 px at least); a square's nearest dot looked for in buckets 2.5 px across, ring by ring out. Written
// as one path of dots, each a line of no length with round ends (M x y h0), row by row, each from the last.
export function stipple(R, seed, cover = (x, y) => covered(x, y, R), most_ = 0.5, k = 1) {
  const edge = R - 0.75 * k, DOT = DOT_ * k;
  if (edge < 1) return '';
  // (the grid a sixth of the dots' spacing where they are closest, a sixtieth of the sphere at the most, a 150th or
  // 0.2 px at the least)
  const closest = Math.sqrt(Math.PI * DOT * DOT / Math.max(0.01, most_));
  const next = random(seed), step = Math.max(0.2 * k, edge / 150, Math.min(edge / 60, closest / 6)), xs = [], ys = [], ws = [];
  let total = 0, most = 0;
  for (let y = -edge + step / 2; y < edge; y += step) {
    for (let x = -edge + step / 2; x < edge; x += step) {
      if (x * x + y * y > edge * edge) continue;
      const c = cover(x, y);
      if (c <= 0) continue;
      xs.push(x); ys.push(y); ws.push(c);
      total += c; most = Math.max(most, c);
    }
  }
  const count = Math.round(total * step * step / (Math.PI * DOT * DOT));
  if (!count) return '';
  // (begun from a Poisson-disc spread, each dot at least √(0.63 π DOT² / ink) from those before it, the ink where it
  // is (as scattered() spreads them evenly), so that none starts against another; topped up or cut to `count`)
  const start = [], reach = (x, y) => { const c = cover(x, y); return c > 0.004 ? Math.sqrt(0.63 * Math.PI * DOT * DOT / Math.min(0.8, c)) : 0; };
  const least = Math.sqrt(0.63 * Math.PI * DOT * DOT / Math.min(0.8, Math.max(0.004, most))), cell = least / Math.SQRT2, side = Math.ceil(2 * edge / cell) + 1;
  const taken = new Int32Array(side * side).fill(-1), at = v => Math.min(side - 1, Math.max(0, Math.floor((v + edge) / cell)));
  const clear = (x, y, r) => {
    const span = Math.ceil(r / cell), [cx, cy] = [at(x), at(y)];
    for (let j = Math.max(0, cy - span); j <= Math.min(side - 1, cy + span); j++) for (let i = Math.max(0, cx - span); i <= Math.min(side - 1, cx + span); i++) {
      const k = taken[j * side + i];
      if (k >= 0 && (start[k][0] - x) ** 2 + (start[k][1] - y) ** 2 < r * r) return false;
    }
    return true;
  };
  const active = [], put = (x, y) => { start.push([x, y]); taken[at(y) * side + at(x)] = start.length - 1; active.push(start.length - 1); };
  const place = (x, y) => { if (x * x + y * y > edge * edge) return false; const r = reach(x, y); if (!r || !clear(x, y, r)) return false; put(x, y); return true; };
  for (let tries = 0; tries < 400; tries++) {
    place((2 * next() - 1) * edge, (2 * next() - 1) * edge);
    while (active.length) {
      const k = Math.floor(next() * active.length), [ax, ay] = start[active[k]], r = reach(ax, ay);
      let found = false;
      for (let t = 0; t < 30 && !found; t++) { const a = 2 * Math.PI * next(), d = r * (1 + next()); found = place(ax + d * Math.cos(a), ay + d * Math.sin(a)); }
      if (!found) active.splice(k, 1);
    }
  }
  while (start.length > count) start.splice(Math.floor(next() * start.length), 1);
  while (start.length < count) {
    const x = (2 * next() - 1) * edge, y = (2 * next() - 1) * edge;
    if (x * x + y * y <= edge * edge && next() * most <= cover(x, y)) start.push([x, y]);
  }
  const px = Float64Array.from(start, p => p[0]), py = Float64Array.from(start, p => p[1]);
  const SIZE = 2.5 * k, cols = Math.ceil(2 * edge / SIZE) + 1, bucketOf = v => Math.min(cols - 1, Math.max(0, Math.floor((v + edge) / SIZE)));
  const head = new Int32Array(cols * cols), link = new Int32Array(count), sx = new Float64Array(count), sy = new Float64Array(count), sw = new Float64Array(count);
  for (let round = 0; round < 24; round++) {
    head.fill(-1);
    for (let n = 0; n < count; n++) { const b = bucketOf(py[n]) * cols + bucketOf(px[n]); link[n] = head[b]; head[b] = n; }
    sx.fill(0); sy.fill(0); sw.fill(0);
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k], y = ys[k], bx = bucketOf(x), by = bucketOf(y);
      let best = -1, near = Infinity;
      for (let ring = 0; ring < cols; ring++) {
        for (let j = Math.max(0, by - ring); j <= Math.min(cols - 1, by + ring); j++) {
          for (let i = Math.max(0, bx - ring); i <= Math.min(cols - 1, bx + ring); i++) {
            if (Math.max(Math.abs(i - bx), Math.abs(j - by)) !== ring) continue;
            for (let n = head[j * cols + i]; n >= 0; n = link[n]) {
              const d = (px[n] - x) ** 2 + (py[n] - y) ** 2;
              if (d < near) { near = d; best = n; }
            }
          }
        }
        if (best >= 0 && near <= (ring * SIZE) ** 2) break;
      }
      if (best < 0) continue;
      sx[best] += ws[k] * x; sy[best] += ws[k] * y; sw[best] += ws[k];
    }
    for (let n = 0; n < count; n++) if (sw[n] > 0) { px[n] = sx[n] / sw[n]; py[n] = sy[n] / sw[n]; }
  }
  return dotPath(Array.from({ length: count }, (_, n) => [px[n], py[n]]));
}

// Dots as a path: each a line of no length with round ends (M x y h0), to 0.1 px, row by row, 3 px high, each row the
// other way from the last, each dot written from the one before (short).
function dotPath(points) {
  if (!points.length) return '';
  const dots = points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  dots.sort((p, q) => { const [r, s] = [Math.floor(p[1] / 3), Math.floor(q[1] / 3)]; return r - s || (r % 2 ? q[0] - p[0] : p[0] - q[0]); });
  let d = `M${tenth(dots[0][0])} ${tenth(dots[0][1])}h0`;
  for (let n = 1; n < dots.length; n++) {
    const [dx, dy] = [dots[n][0] - dots[n - 1][0], dots[n][1] - dots[n - 1][1]], y = tenth(dy);
    d += `m${tenth(dx)}${y.startsWith('-') ? '' : ' '}${y}h0`;
  }
  return d;
}

// Whether (x, y) is within a convex outline on the picture, `inset` from each of its edges at least (sign: which way
// round it goes, +1 or −1; found where not given).
function within(outline, x, y, inset = 0, sign = Math.sign(outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0))) {
  return outline.every((p, i) => {
    const q = outline[(i + 1) % outline.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return L < 1e-9 || sign * ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / L >= inset;
  });
}

// Dots spread evenly over a convex outline on the picture (a polyhedron's face), as many as cover `cover` of it, clear
// of its edges by `inset`: Poisson-disc sampled (Bridson's), each at least r from every other, r = √(0.63 / n) for n
// dots to the px² (so that they come within about 5 % of `cover`); from a seed, the same each time.
export function scattered(outline, cover, seed, k = 1, inset = (DOT_ + 0.25) * k) {
  const count = outline.length, next = random(seed), DOT = DOT_ * k;
  let area = 0;
  for (let i = 0; i < count; i++) { const [p, q] = [outline[i], outline[(i + 1) % count]]; area += p[0] * q[1] - q[0] * p[1]; }
  const sign = Math.sign(area);
  if (!sign || cover <= 0) return [];
  const inside = (x, y) => within(outline, x, y, inset, sign);
  const r = Math.sqrt(0.63 * Math.PI * DOT * DOT / Math.min(0.8, cover)), cell = r / Math.SQRT2;
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const cols = Math.ceil((x1 - x0) / cell) + 1, rows = Math.ceil((y1 - y0) / cell) + 1;
  const grid = new Int32Array(cols * rows).fill(-1), points = [], active = [];
  const put = (x, y) => { points.push([x, y]); grid[Math.floor((y - y0) / cell) * cols + Math.floor((x - x0) / cell)] = points.length - 1; active.push(points.length - 1); };
  const free = (x, y) => {
    const [cx, cy] = [Math.floor((x - x0) / cell), Math.floor((y - y0) / cell)];
    for (let j = Math.max(0, cy - 2); j <= Math.min(rows - 1, cy + 2); j++) for (let i = Math.max(0, cx - 2); i <= Math.min(cols - 1, cx + 2); i++) {
      const k = grid[j * cols + i];
      if (k >= 0 && (points[k][0] - x) ** 2 + (points[k][1] - y) ** 2 < r * r) return false;
    }
    return true;
  };
  for (let tries = 0; tries < 60 && !points.length; tries++) { const [x, y] = [x0 + next() * (x1 - x0), y0 + next() * (y1 - y0)]; if (inside(x, y)) put(x, y); }
  while (active.length) {
    const k = Math.floor(next() * active.length), [px, py] = points[active[k]];
    let found = false;
    for (let t = 0; t < 30 && !found; t++) {
      const a = 2 * Math.PI * next(), d = r * (1 + next()), [x, y] = [px + d * Math.cos(a), py + d * Math.sin(a)];
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside(x, y) && free(x, y)) { put(x, y); found = true; }
    }
    if (!found) active.splice(k, 1);
  }
  return points;
}

// A sphere hatched in circles (the user's, 5 December: "Could we do like a circular hatching instead of a stipple for
// the atoms?"; the stippling above kept, not used; and every species so, told apart by how dark: "Is it possible to do
// it on all of the atoms?… different levels of circular hatching to get the same darkness effect"): arcs about its
// middle, `gap` apart from just within its outline in, each drawn where the sphere is darker than the tone's `from`
// and as wide as it is darker than that, to `width` gaps where it is darkest. Dark here runs evenly with the light,
// from 0 where the light falls full on (lit 0.92, the SVG's light) to 1 on the rim on the dark side (lit −0.75): on a
// ring about the middle the light is a constant and a cosine of the angle from the dark side (towards −LIGHT), lit =
// −0.75 s cos φ + 0.66 √(1 − s²), s the ring's radius over R; so the dark stretch runs to ±φ₀ from the dark side, and
// a line as wide as the dark is beyond `from` is the crescent between two circles through its ends, their middles δ / 2
// either way along the dark side (width δ (cos φ − cos φ₀) to first order): tapered to nothing at its ends, as an
// engraver's line is. Filled, with a hairline round it. Each circle written as two arcs, to the dark side and on: one
// arc of nearly half a circle would be found from its radius poorly (written to 0.01 px, its middle 0.3 px off).
// The tones (ink over the disc, at R 20 px): open one thin line at the rim, for which way the light is (the user's,
// 5 December: "I would actually still have a single thin line sort of at the edge… there's still an indication of
// direction"); light 0.06, mid 0.13; dark 0.27, a second line between each two where it is darker than 0.25 (an
// engraver's interlining); black a black disc with white arcs where it is lighter than 0.88, 0.83. `from` above the
// middle's own dark (0.16; its light 0.84), so that no line closes into a ring.
export const TONES = {
  open: { from: 0.45, width: 0.4, rings: 1 },
  light: { from: 0.38, width: 0.6 },
  mid: { from: 0.22, width: 0.8 },
  dark: { from: 0.2, width: 0.95, between: 0.25 },
  black: { from: 0.88, width: 0.7, white: true },
};
export function hatching(R, tone = TONES.mid, k = 1) {
  const gap = Math.max(1.5 * k, R / 7.5), way = tone.white ? LIGHT : [-LIGHT[0], -LIGHT[1]], towards = Math.atan2(way[1], way[0]);
  const lines = (first, from) => {
    const W = tone.width * gap;
    let d = '';
    for (let ring = R - first * gap, n = 0; ring > 0.5 * gap && n < (tone.rings ?? Infinity); ring -= gap, n++) {
      // (how far past `from` it is along the ring: shade + A cos φ, φ from `way`)
      const s = ring / R, A = 0.75 * s / 1.67, steady = 0.66 * Math.sqrt(1 - s * s), shade = (tone.white ? 0.75 + steady : 0.92 - steady) / 1.67 - from;
      const end = -shade / A;  // (cos φ₀)
      if (end >= 1 || end <= -1 || W * A * (1 - end) / (1 - from) < 0.12 * k) continue;
      const spread = Math.acos(end), delta = W * A / (1 - from);
      const P = [ring * Math.cos(towards + spread), ring * Math.sin(towards + spread)], Q = [ring * Math.cos(towards - spread), ring * Math.sin(towards - spread)];
      // (round the outer circle from P to Q through the dark side, the angle going down; back round the inner, up)
      const point = p => `${fixed(p[0])} ${fixed(p[1])}`, circle = shift => {
        const r = Math.hypot(P[0] - shift * way[0], P[1] - shift * way[1]);
        return { r: fixed(r), middle: [(shift + r) * way[0], (shift + r) * way[1]] };
      };
      const [outer, inner] = [circle(delta / 2), circle(-delta / 2)];
      d += `M${point(P)}A${outer.r} ${outer.r} 0 0 0 ${point(outer.middle)}A${outer.r} ${outer.r} 0 0 0 ${point(Q)}`
        + `A${inner.r} ${inner.r} 0 0 1 ${point(inner.middle)}A${inner.r} ${inner.r} 0 0 1 ${point(P)}z`;
    }
    return d;
  };
  return lines(0.55, tone.from) + (tone.between === undefined ? '' : lines(1.05, tone.between));
}

// Chords across a disc of radius R (px), at `angle` (degrees, from the picture's x, down positive), `gap` apart,
// within R − 0.5 of its middle.
function ruling(R, angle, gap, k = 1) {
  const edge = R - 0.5 * k, a = angle * Math.PI / 180, [c, s] = [Math.cos(a), Math.sin(a)];
  let d = '';
  for (let k = -Math.floor(edge / gap); k <= Math.floor(edge / gap); k++) {
    const off = k * gap, half = Math.sqrt(Math.max(0, edge * edge - off * off));
    if (half < 0.3) continue;
    const [mx, my] = [-s * off, c * off];
    d += `M${fixed(mx - c * half)} ${fixed(my - s * half)}L${fixed(mx + c * half)} ${fixed(my + s * half)}`;
  }
  return d;
}

// A shadowed sphere's crescent: the disc of radius R less the same disc moved towards the light by 0.28 R.
function crescent(R) {
  const D = 0.28 * R, o = [LIGHT[0] * D, LIGHT[1] * D], h = Math.sqrt(R * R - D * D / 4), n = [-LIGHT[1], LIGHT[0]];
  const m = [o[0] / 2, o[1] / 2], P = [m[0] + n[0] * h, m[1] + n[1] * h], Q = [m[0] - n[0] * h, m[1] - n[1] * h];
  // (round the disc's far side from P to Q, the long way; back round the moved disc's near side, the short way. The
  // turn that passes the far side: by angles, on the picture, y down)
  const turn = (from, to, through, centre) => {
    const angle = p => Math.atan2(p[1] - centre[1], p[0] - centre[0]), TAU = 2 * Math.PI, wrap = t => ((t % TAU) + TAU) % TAU;
    return wrap(angle(through) - angle(from)) < wrap(angle(to) - angle(from)) ? 1 : 0;
  };
  const far = [-LIGHT[0] * R, -LIGHT[1] * R], inner = [o[0] - LIGHT[0] * R, o[1] - LIGHT[1] * R];
  return `M${fixed(P[0])} ${fixed(P[1])}A${fixed(R)} ${fixed(R)} 0 1 ${turn(P, Q, far, [0, 0])} ${fixed(Q[0])} ${fixed(Q[1])}`
    + `A${fixed(R)} ${fixed(R)} 0 0 ${turn(Q, P, inner, o)} ${fixed(P[0])} ${fixed(P[1])}z`;
}

// How dark a sphere's picture of radius R is at (x, y) from its middle (px, y down), as hatching() takes it: 0 where the
// light falls full on (lit 0.92), 1 on the rim on the dark side (lit −0.75), evenly.
export const darkness = (x, y, R) => {
  const u = x / R, v = -y / R, lit = u * SUN[0] + v * SUN[1] + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * SUN[2];
  return Math.min(1, Math.max(0, (0.92 - lit) / 1.67));
};
// A tone's ink where the sphere is as dark as D, as its hatching lays it (a line as wide, in gaps, as `width` times how
// far D is past `from`; interlined, a second): stippled (the user's, 5 December: "if you pick stipple, you do dots to
// show shading of the atoms... adapt it to the different shades that you have now"), dots as many as cover that, 0.75
// at the most. Black's, its white: how far it is lighter than `from`.
export function toneInk(tone, D) {
  const past = from => tone.width * Math.max(0, (D - from) / (1 - from));
  if (tone.white) return tone.width * Math.max(0, (1 - D - tone.from) / (1 - tone.from));
  return Math.min(0.75, past(tone.from) + (tone.between === undefined ? 0 : past(tone.between)));
}
// Flat (the user's, 5 December: "Flat just means you don't do shading... When it's flat, you just hatch the atoms...
// some regular diagonal hatching... that is consistent with the... circular hatches"): each species evenly, in its
// tone's order, as an engraver's tints go: open none; light ruled one way (/), the lines 2 gaps apart and 0.2 of a gap
// wide (0.1 of the disc); mid the same 1 gap apart, 0.26 (0.26); dark ruled both ways, 0.24 (0.42); black a black
// disc. Past five, ruled across, ruled square, ruled up and down. Each [angle (degrees, on the picture, y down),
// apart, wide], in gaps. Stippled, dots as many as cover as much.
const FLAT = { light: [[-45, 2, 0.2]], mid: [[-45, 1, 0.26]], dark: [[-45, 1, 0.24], [45, 1, 0.24]], ruled: [[0, 1, 0.2]], crossed: [[0, 1, 0.16], [90, 1, 0.16]], shadowed: [[90, 1, 0.2]] };
export const flatInk = style => (black(style) ? 1 : 1 - (FLAT[style] ?? []).reduce((left, [, apart, wide]) => left * (1 - wide / apart), 1));

// Lines on a grid too fine to print (wide under `least`, px): every m-th kept, m times as wide, the ink the same; m.
// Three at the most (the user's, 5 December: "I think you can still spread out the lines. I was just worried about the
// lines being too spread out. There should be a cap"): lighter still, every third, the least line (heavier than its
// tone, not further apart). And the width of every m-th line, the least at the least.
const PRINT_SPREAD = 3;
const printable = (wide, least) => (wide > 0 && wide < least ? Math.min(PRINT_SPREAD, Math.ceil(least / wide - 1e-9)) : 1);
const printWidth = (wide, m, least) => Math.max(m * wide, least);

// The Save card's Size (the user's, 5 December, of a weight for print: "Do #1"): a Drawing as wide as a journal's
// figure, APS's (Physical Review's) two widths, a page's (7 in, 17.8 cm) and a column's (3⅜ in, 8.6 cm), or the
// screen's. Printed so, a pixel of it is that width over the picture's in points; its marks are made heavier (k, at
// least 1) so that a pixel of the screen's weight prints at 0.5 pt: a dot 0.5 pt across, a cell's edge 0.45, the
// finest ruling 0.75 pt apart; and no ruled line under 0.25 pt (`least`, px): thinner, every m-th line kept, m
// times as wide (printable()). The screen's, k 1 and nothing held back. The file's width and height in cm.
export const PRINT_WIDTHS = { page: 17.8, column: 8.6 };
export function printWeight(width, size) {
  const cm = PRINT_WIDTHS[size];
  if (!cm) return { k: 1, least: 0, cm: null };
  const pt = cm / 2.54 * 72, perPx = pt / width;
  return { k: Math.max(1, 0.5 / perPx), least: 0.25 / perPx, cm };
}

// A species' fill as a shape drawn once (defs) and placed on each of its atoms: its marks for an atom of radius R.
// flat: the same all over (FLAT), else shaded by the light; dots: stippled, else hatched or ruled. Past five, ruled
// (shaded: ruled, cross-ruled, shadowed) stippled or not. Stippled, three of each, placed in turn, so that no two
// atoms side by side are dotted alike.
export function marks(style, R, id, seed, { flat = false, dots = false, k = 1, least = 0 } = {}) {
  const tone = TONES[style], line = tone?.white ? PAPER : INK, gap = Math.max(1.5 * k, R / 7.5);
  const dotted = (cover, most, ink = INK) => [0, 1, 2].map(n => `<path id="${id}${'abc'[n]}" d="${stipple(R, seed + 97 * n, cover, most, k)}" stroke="${ink}" stroke-width="${fixed(2 * DOT_ * k)}" stroke-linecap="round" fill="none"/>`);
  if (flat) {
    if (black(style) || !FLAT[style]) return [];
    if (dots && tone) return dotted(() => flatInk(style), flatInk(style));
    const ruled = FLAT[style].map(([angle, apart, wide]) => { const m = printable(wide * gap, least); return `<path d="${ruling(R, angle, m * apart * gap, k)}" stroke="${INK}" stroke-width="${fixed(printWidth(wide * gap, m, least))}" fill="none"/>`; });
    return [ruled.length > 1 ? `<g id="${id}">${ruled.join('')}</g>` : ruled[0].replace('<path ', `<path id="${id}" `)];
  }
  if (tone && dots) {
    // (a fifth more than the lines' ink, the dots kept clear of the rim and with no hairline round them: as dark as the
    // hatching to the eye, 0.8 at the most; open, its one line's band at the rim alone)
    const inner = tone.rings ? R - (tone.rings + 0.05) * gap : 0, ink = D => Math.min(0.8, 1.2 * toneInk(tone, D));
    return dotted((x, y) => (x * x + y * y < inner * inner ? 0 : ink(darkness(x, y, R))), ink(tone.white ? 0 : 1), line);
  }
  if (tone) return [`<path id="${id}" d="${hatching(R, tone, k)}" fill="${line}" stroke="${line}" stroke-width="${fixed(0.25 * k)}" stroke-linejoin="round"/>`];
  if (style === 'stippled') return [0, 1, 2].map(n => `<path id="${id}${'abc'[n]}" d="${stipple(R, seed + 97 * n)}" stroke="${INK}" stroke-width="${fixed(2 * DOT_)}" stroke-linecap="round" fill="none"/>`);
  const across = Math.max(1.8 * k, R / 9);
  if (style === 'ruled') return [`<path id="${id}" d="${ruling(R, -45, across, k)}" stroke="${INK}" stroke-width="${fixed(0.6 * k)}" fill="none"/>`];
  if (style === 'crossed') return [`<path id="${id}" d="${ruling(R, -45, across, k)}${ruling(R, 45, across, k)}" stroke="${INK}" stroke-width="${fixed(0.55 * k)}" fill="none"/>`];
  if (style === 'shadowed') return [`<path id="${id}" d="${crescent(R)}" fill="${INK}"/>`];
  if (style === 'solid') return [`<circle id="${id}" cx="${fixed(0.45 * R * LIGHT[0])}" cy="${fixed(0.45 * R * LIGHT[1])}" r="${fixed(0.16 * R)}" fill="${PAPER}"/>`];
  return [];
}

// A polyhedron's face: how much of it the ink covers, by how dark it is (the user's, 5 December: "the hatching on the
// polyhedra goes from 0 to 60 too quickly. The variations in intensity for the different polyhedra is fairly subtle
// in the renderer"; then, of the screen's own light, tried for it: "it shouldn't follow the screen light, because if
// it follows the screen light, it'll be inconsistent with the atoms. So it should be fixed, and it should be fixed by
// the atoms"; and of its opacity, tried with it: "I don't think you can use opacity for the hatching. This is supposed
// to be a line drawing"; nor its colour, then). Dark as the atoms' hatching takes it (hatching()), by the same light:
// 0 where the light falls full on (lit 0.92), 1 where it grazes from behind (lit −0.75), evenly; a face as dark as the
// point of a sphere that faces its way. The ink 0.3 of that: lines on one grid, FACE_GAP f px apart, from none (where
// they would be under 0.12 px) to 0.3 of the gap, evenly (a face square to the eye 0.05 of it, one turned right and
// down from it by 45° 0.18).
const FACE_GAP = 2.8, FACE_INK = 0.3;
export function faceInk(normal, view) {
  const lit = SUN[0] * dot(normal, view.right) + SUN[1] * dot(normal, view.up) + SUN[2] * dot(normal, view.eye);
  return FACE_INK * Math.min(1, Math.max(0, (0.92 - lit) / 1.67));
}

// The cells' box, from their edges: its six faces (normal, offset; outwards), where the edges run three ways; none else.
function boxOf(lines) {
  const ways = [];
  for (const line of lines) {
    const d = sub(line.b, line.a);
    if (len(d) < 1e-9) continue;
    const u = unit(d);
    if (!ways.some(w => Math.abs(dot(w, u)) > 0.999)) ways.push(u);
  }
  if (ways.length !== 3) return null;
  const faces = [];
  for (let i = 0; i < 3; i++) {
    const normal = unit(cross(ways[(i + 1) % 3], ways[(i + 2) % 3])), along = lines.flatMap(line => [dot(normal, line.a), dot(normal, line.b)]);
    const [low, high] = [Math.min(...along), Math.max(...along)];
    faces.push({ normal, offset: high, tolerance: 1e-4 * (high - low + 1) }, { normal: normal.map(x => -x), offset: -low, tolerance: 1e-4 * (high - low + 1) });
  }
  return faces;
}

// The drawing. As vectorImage() takes it (src/viewer/vector.js), each piece with what it is: an atom its species
// (its number in names); a stick its role, 'bond', 'hbond' or 'arrow' (an arrow's, its atom's species too); a head's
// 'arrow'; a line's 'cell' (the cells' edges) or 'edge' (a polyhedron's); a face's 'polyhedron' or 'plane'. names:
// the species' names, for the key.
export function drawingImage({ width, height, view, pieces, texts = [], title = '', names = [], limit, shading = 'gradient', fill = 'hatching', size = 'screen' }) {
  const { k, least, cm } = printWeight(width, size), mode = { flat: shading === 'flat', dots: fill === 'stipple', k, least };
  const flat = pieces.filter(piece => piece.flat);
  const given = pieces.filter(piece => !piece.flat).flatMap(aheadOf(view));
  const ready = prepared(given), { order } = ordered(ready, view, { limit });
  const defs = [], body = [];
  let serial = 0, faces = 0;
  // (a face's dots, spread once over the whole of it and shared among the pieces the order cut it into, each those
  // within it: no margin along a cut, where there is no edge (the user's, 5 December: "Error in FeF3 stipple, white
  // gap"), and a sliver its share)
  const wholes = new Map(ready.filter(piece => piece.kind === 'face').map(piece => [piece.id, piece])), spreads = new Map();
  // (the species drawn: those with moments first, then the fewer (the darker, so that the many are drawn light), then
  // the larger, then as the file has them; each its style)
  const balls = order.filter(piece => piece.kind === 'ball'), pictures = new Map(balls.map(ball => [ball.id, ballPicture(ball, view)]));
  const present = [...new Set(balls.map(ball => ball.species ?? 0))], magnetic = new Set(given.filter(piece => piece.role === 'arrow' && piece.species !== undefined).map(piece => piece.species));
  const sizeOf = species => Math.max(...balls.filter(ball => (ball.species ?? 0) === species).map(ball => pictures.get(ball.id).rx));
  const countOf = species => balls.filter(ball => (ball.species ?? 0) === species).length;
  const ranked = present.sort((p, q) => (magnetic.has(q) - magnetic.has(p)) || (countOf(p) - countOf(q)) || (sizeOf(q) - sizeOf(p)) || (p - q));
  const ladder = LADDERS[ranked.length] ?? STYLES, styleOf = new Map(ranked.map((species, n) => [species, ladder[n % ladder.length]]));
  // (how near the eye, 1 the nearest atom, 0 the furthest; the lines' weights by it, all a little heavier where the
  // atoms are drawn large)
  const depths = balls.map(ball => view.depth(ball.centre)), [near, far] = depths.length ? [Math.min(...depths), Math.max(...depths)] : [0, 1];
  const nearness = point => (far - near < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (far - view.depth(point)) / (far - near))));
  const radii = balls.map(ball => pictures.get(ball.id).rx).sort((p, q) => p - q), f = k * (radii.length ? Math.max(0.6, Math.min(1.5, radii[Math.floor(radii.length / 2)] / 16)) : 1);
  // (the white margins' unit: the screen's, not k times it, for print (the user's, 5 December: "The white outlines seem
  // a little aggressive in column mode"); a margin (0.7 of it) none under the least line, 0.25 pt)
  const paper = Math.max(f / k, least / 0.7);
  // (each species' marks, at the size of its largest atom; each atom's placed by its own size)
  const symbols = new Map();
  for (const species of ranked) {
    const R = sizeOf(species), id = `m${species}`, made = marks(styleOf.get(species), R, id, 1 + 7919 * species, mode);
    defs.push(...made);
    symbols.set(species, { R, ids: made.length === 3 ? ['a', 'b', 'c'].map(v => id + v) : made.length ? [id] : [] });
  }
  const placedAt = (ball, { x, y, rx, ry, angle }) => {
    const symbol = symbols.get(ball.species ?? 0);
    if (!symbol?.ids.length) return '';
    const id = symbol.ids[ball.id % symbol.ids.length], [sx, sy] = [rx / symbol.R, ry / symbol.R];
    if (Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005) return `<use xlink:href="#${id}" x="${fixed(x)}" y="${fixed(y)}"/>`;
    // (stretched along its own axes, not turned: the light stays where it is)
    const a = angle * Math.PI / 180, [c, s] = [Math.cos(a), Math.sin(a)];
    const [m11, m12, m22] = [c * c * sx + s * s * sy, c * s * (sx - sy), s * s * sx + c * c * sy];
    return `<use xlink:href="#${id}" transform="matrix(${[m11, m12, m12, m22, x, y].map(fixed).join(' ')})"/>`;
  };
  // (a line's white margin, under it: 0.7 of `paper` either side, as a head's is (the user's, 5 December: "how thick
  // that white thing is around the bond and how it goes over the atom, and it doesn't even go to the end"); along it, a
  // to b in space (p to q on the picture), but not within an atom it ends in or passes through: up to its outline, so
  // that the outline is whole where a bond, an arrow or a cell's edge leaves it. To its other ends (the user's, 5
  // December: "The white outline of the cell seems to stop": it had stopped 2 f short of each), short only of a corner,
  // as far as clears the lines that meet there (clear()); of q by `end`, where an arrow's head is)
  const margin = 0.7 * paper, short = 2 * f;
  const atoms = [...new Map(balls.map(ball => [ball.id, ball])).values()];
  // (whether a to b meets an atom in space: within its ellipsoid somewhere)
  const meets = (ball, a, b) => {
    const u = apply(ball.inverse, sub(a, ball.centre)), v = apply(ball.inverse, sub(b, a)), vv = dot(v, v);
    return len(add(u, v, vv < 1e-12 ? 0 : Math.max(0, Math.min(1, -dot(u, v) / vv)))) <= 1 + 1e-6;
  };
  // (where along p to q, 0 to 1, the line is within an atom's picture and its outline: [from, to], or none)
  const inAtom = (ball, p, q) => {
    const { x, y, rx, ry, angle } = pictures.get(ball.id), w = f * (0.6 + 1.2 * nearness(ball.centre)), turn = -angle * Math.PI / 180;
    const local = ([px, py]) => [(Math.cos(turn) * (px - x) - Math.sin(turn) * (py - y)) / (rx + w), (Math.sin(turn) * (px - x) + Math.cos(turn) * (py - y)) / (ry + w)];
    const [u, v] = [local(p), local(q)], d = [v[0] - u[0], v[1] - u[1]];
    const A = d[0] * d[0] + d[1] * d[1], B = 2 * (u[0] * d[0] + u[1] * d[1]), C = u[0] * u[0] + u[1] * u[1] - 1, D = B * B - 4 * A * C;
    if (A < 1e-12 || D <= 0) return null;
    const [t0, t1] = [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)];
    return t1 > 0 && t0 < 1 ? [t0, t1] : null;
  };
  const halo = (a, b, p, q, wide, end = null) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1) return '';
    let runs = [[0, 1]];
    const cut = ([t0, t1]) => { runs = runs.flatMap(([s, e]) => [[s, Math.min(e, t0)], [Math.max(s, t1), e]].filter(([from, to]) => to > from)); };
    const within_ = atoms.filter(ball => meets(ball, a, b)).map(ball => inAtom(ball, p, q)).filter(Boolean);
    within_.forEach(cut);
    const reach = wide / 2 + margin;
    if (!within_.some(([t0]) => t0 <= 0)) cut([-1, clear(a, p, q, reach) / L]);
    if (end !== null) cut([1 - end / L, 2]);
    else if (!within_.some(([, t1]) => t1 >= 1)) cut([1 - clear(b, q, p, reach) / L, 2]);
    const at = t => `${fixed(p[0] + t * (q[0] - p[0]))} ${fixed(p[1] + t * (q[1] - p[1]))}`;
    const d = runs.filter(([s, e]) => (e - s) * L >= 1).map(([s, e]) => `M${at(s)}L${at(e)}`).join('');
    return d ? `<path d="${d}" stroke="${PAPER}" stroke-width="${fixed(wide + 2 * margin)}"/>` : '';
  };
  // (a stick's axis where its planes keep it: [from, to] along it, or none)
  const kept = piece => {
    let [lo, hi] = [0, 1];
    const d = sub(piece.b, piece.a);
    for (const plane of piece.planes ?? []) {
      const at = plane.sign * (dot(plane.normal, piece.a) - plane.offset), rate = plane.sign * dot(plane.normal, d);
      if (Math.abs(rate) < 1e-12) { if (at < 0) return null; continue; }
      if (rate > 0) lo = Math.max(lo, -at / rate); else hi = Math.min(hi, -at / rate);
    }
    return hi - lo > 1e-6 ? [add(piece.a, d, lo), add(piece.a, d, hi)] : null;
  };
  // (chords of a convex outline on the picture across lines at `angle` (degrees), `gap` apart from the picture's
  // corner, so that two faces ruled alike are ruled as one)
  const ruled = (outline, angle, gap) => {
    const a = angle * Math.PI / 180, n = [-Math.sin(a), Math.cos(a)], offsets = outline.map(p => p[0] * n[0] + p[1] * n[1]);
    let d = '';
    for (let k = Math.ceil(Math.min(...offsets) / gap); k * gap <= Math.max(...offsets); k++) {
      const level = k * gap, meets = [];
      outline.forEach((p, i) => {
        const j = (i + 1) % outline.length, [o1, o2] = [offsets[i] - level, offsets[j] - level];
        if ((o1 < 0) !== (o2 < 0)) { const t = o1 / (o1 - o2), q = outline[j]; meets.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      });
      if (meets.length >= 2) d += `M${fixed(meets[0][0])} ${fixed(meets[0][1])}L${fixed(meets[1][0])} ${fixed(meets[1][1])}`;
    }
    return d;
  };
  const box = boxOf(given.filter(piece => piece.kind === 'line' && piece.role === 'cell'));
  // (a cell's edge the box hides: on its faces, none of them towards the eye; one within the box, none)
  const behind = line => {
    if (!box) return false;
    const m = add(line.a, sub(line.b, line.a), 0.5), on = box.filter(face => Math.abs(dot(face.normal, m) - face.offset) < face.tolerance);
    return on.length > 0 && !on.some(face => view.facing(face.normal, face.offset));
  };
  // (an arrow's shaft by where it meets its head, its radius (0.3 of the head's, as the screen's are, where none is
  // found); a head's white margin round its outline's steps, but not those its shaft crosses (`crossed`, of a step's
  // two ends): an open path round the rest, or closed where none are)
  const keyOf = point => point.map(v => v.toFixed(4)).join(' ');
  const shafts = new Map(given.filter(piece => piece.kind === 'rod' && piece.role === 'arrow').map(piece => [keyOf(piece.b), piece.radius]));
  // (a line's width; each end where lines meet, a cell's corner: the lines that leave it, their far ends and widths)
  const lineWide = piece => (piece.role === 'edge' ? f * (0.5 + 0.7 * nearness(add(piece.a, sub(piece.b, piece.a), 0.5)))
    : piece.role === 'cell' ? (behind(piece) ? 0.7 : 0.9) * f : k * Math.max(0.5, 0.8 * (piece.width ?? 1)));
  const joints = new Map();
  for (const line of given.filter(piece => piece.kind === 'line')) for (const [end, away] of [[line.a, line.b], [line.b, line.a]]) {
    if (!joints.has(keyOf(end))) joints.set(keyOf(end), []);
    joints.get(keyOf(end)).push({ away, wide: lineWide(line) });
  }
  // (how far short of its end at p (a in space; q its other end, on the picture) a margin `reach` either side of a line
  // stops, so as not to cross the lines that meet there, each w wide and θ from it: reach cot θ + w / (2 sin θ) within a
  // right angle, w sin θ / 2 past it; 6 f at the most; none where none meet)
  const clear = (a, p, q, reach) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), e = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    let most = 0;
    for (const { away, wide: w } of joints.get(keyOf(a)) ?? []) {
      const r = view.at(away), M = Math.hypot(r[0] - p[0], r[1] - p[1]);
      if (M < 1e-6) continue;  // (one seen end on)
      const cos = (e[0] * (r[0] - p[0]) + e[1] * (r[1] - p[1])) / M, sin = Math.abs(e[0] * (r[1] - p[1]) - e[1] * (r[0] - p[0])) / M;
      if (sin < 1e-3) continue;  // (itself, or one along it)
      most = Math.max(most, cos > 0 ? reach * cos / sin + w / (2 * sin) : w * sin / 2);
    }
    return Math.min(most, 6 * f);
  };
  // (each head by where its shaft meets it: a shaft's margin stops short of its head's base, as far back along the
  // shaft as the base reaches on the picture and the margin past that, so that a shaft painted after its head (the
  // arrow turned away from the eye) leaves no white within the head (the user's, 5 December: "Weird white dots in
  // MnF2 render"))
  const heads = new Map(given.filter(piece => piece.kind === 'cone' && piece.role === 'arrow').map(piece => [keyOf(piece.a), piece]));
  const baseReach = (head, q, back) => {
    const [curve] = coneOutline({ ...head, radius: 0.75 * head.radius }, view).curves;
    let most = 0;
    for (let n = 0; n < 48; n++) { const [x, y] = curve.at(n * Math.PI / 24); most = Math.max(most, (x - q[0]) * back[0] + (y - q[1]) * back[1]); }
    return most;
  };
  const haloOf = (outline, crossed) => {
    const count = outline.length, out = outline.map((p, n) => crossed(p, outline[(n + 1) % count])), start = out.indexOf(true);
    const point = p => `${fixed(p[0])} ${fixed(p[1])}`;
    let d = '';
    if (start < 0) d = `M${outline.map(point).join('L')}z`;
    else {
      let run = [];
      for (let n = 1; n <= count; n++) {
        const k = (start + n) % count;
        if (out[k]) { if (run.length) d += `M${[...run, outline[k]].map(point).join('L')}`; run = []; } else run.push(outline[k]);
      }
    }
    return d ? `<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="${fixed(1.4 * paper)}" stroke-linejoin="round"/>` : '';
  };
  for (const piece of order) {
    if (piece.kind === 'ball') {
      const picture = pictures.get(piece.id), { x, y, rx, ry, angle } = picture, style = styleOf.get(piece.species ?? 0);
      // (its outline a band just outside its rim, as wide as its weight: the line along the ellipse half that much
      // further out; a whole atom's filled too, under it, so that the atom is one shape)
      const w = f * (0.6 + 1.2 * nearness(piece.centre)), fill = black(style) ? INK : PAPER;
      const ring = fillIt => (Math.abs(rx - ry) < 0.01 ? `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(rx + w / 2)}"`
        : `<ellipse cx="${fixed(x)}" cy="${fixed(y)}" rx="${fixed(rx + w / 2)}" ry="${fixed(ry + w / 2)}" transform="rotate(${fixed(angle)} ${fixed(x)} ${fixed(y)})"`)
        + ` fill="${fillIt}" stroke="${INK}" stroke-width="${fixed(w)}"/>`;
      const marked = placedAt(piece, picture);
      if (!piece.planes.length) { body.push(`${ring(fill)}${marked}`); continue; }
      // (a piece of an atom a face cut: white, its marks within it, its outline round the stretches of its rim that are
      // its own (rimStretches(), as the SVG's outline is), outside it, so that a piece painted later leaves it whole. A
      // solid one's edge a little out, so that it meets its band with no paper between)
      const cut = pictured(piece, view);
      if (!cut) continue;
      const d = written(cut.outline, cut.curves), stretches = rimStretches(piece, cut, view);
      let inside = '';
      if (marked) { defs.push(`<clipPath id="c${++serial}"><path d="${d}"/></clipPath>`); inside = `<g clip-path="url(#c${serial})">${marked}</g>`; }
      const edge = stretches === null ? ring('none') : stretches.length ? `<path d="${banded(cut.curves[0], stretches, w / 2)}" fill="none" stroke="${INK}" stroke-width="${fixed(w)}"/>` : '';
      body.push(`<path d="${d}" fill="${fill}"${black(style) ? ` stroke="${INK}"` : ''}/>${inside}${edge}`);
    } else if (piece.kind === 'rod' && (piece.role === 'bond' || piece.role === 'hbond')) {
      const span = kept(piece);
      if (!span) continue;
      const [p, q] = span.map(view.at), L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 0.3) continue;
      if (piece.role === 'hbond') { body.push(`${halo(...span, p, q, 0.8 * f)}<path d="M${fixed(p[0])} ${fixed(p[1])}L${fixed(q[0])} ${fixed(q[1])}" stroke="${INK}" stroke-width="${fixed(0.8 * f)}" stroke-dasharray="${fixed(2 * f)} ${fixed(2 * f)}"/>`); continue; }
      // (wider at its nearer end: a band from one width to the other)
      const [wa, wb] = span.map(point => f * (0.8 + 2.4 * nearness(point))), n = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L];
      const band = [[p, wa, 1], [q, wb, 1], [q, wb, -1], [p, wa, -1]].map(([at, w, side]) => [at[0] + side * n[0] * w / 2, at[1] + side * n[1] * w / 2]);
      body.push(`${halo(...span, p, q, Math.max(wa, wb))}<path d="M${band.map(([bx, by]) => `${fixed(bx)} ${fixed(by)}`).join('L')}z" fill="${INK}"/>`);
    } else if (piece.kind === 'rod') {
      // (an arrow's shaft: a band 0.75 as wide as its picture, as its head is (the user's, 5 December: "the tails of the
      // arrows are probably too narrow"; a line 1.3 f px wide had been a quarter of the screen's), 1.3 f px at the
      // least; with a white margin where it passes over something)
      const span = kept(piece);
      if (!span) continue;
      const [p, q] = span.map(view.at), L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 0.3) continue;
      const [wa, wb] = span.map(point => Math.max(1.3 * f, 1.5 * piece.radius * view.scaleAt(point))), n = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L];
      const band = [[p, wa, 1], [q, wb, 1], [q, wb, -1], [p, wa, -1]].map(([at, w, side]) => [at[0] + side * n[0] * w / 2, at[1] + side * n[1] * w / 2]);
      const head = heads.get(keyOf(span[1]));
      const end = head ? Math.max(short, baseReach(head, q, [(p[0] - q[0]) / L, (p[1] - q[1]) / L]) + margin) : null;
      body.push(`${halo(...span, p, q, Math.max(wa, wb), end)}<path d="M${band.map(([bx, by]) => `${fixed(bx)} ${fixed(by)}`).join('L')}z" fill="${INK}"/>`);
    } else if (piece.kind === 'cone') {
      // (an arrow's head: the outline of a cone 0.75 as wide as its own, as its shaft is, its base round as the eye sees
      // it (the user's, 5 December: "There's some weird squashing going on, the way you're drawing them": a flat
      // triangle had been as wide and as square at its base seen end on as side on). A white margin round it but not
      // where its shaft leaves it (the user's, 5 December: "they have a white line between the head and the tail,
      // which they shouldn't have"): not on the outline within the shaft's band, back from its base)
      const outline = coneOutline({ ...piece, radius: 0.75 * piece.radius }, view);
      if (outline.length < 3) continue;
      const [base, tip] = [view.at(piece.a), view.at(piece.b)], L = Math.hypot(tip[0] - base[0], tip[1] - base[1]);
      const shaft = shafts.get(keyOf(piece.a)) ?? 0.3 * piece.radius, reach = 0.7 * paper + 0.5, band = Math.max(1.3 * f, 1.5 * shaft * view.scaleAt(piece.a)) / 2 + reach;
      const back = L < 1e-6 ? null : [(base[0] - tip[0]) / L, (base[1] - tip[1]) / L];
      // (a step the shaft's band crosses, or comes within the margin's reach of: either end within it, or the two either
      // side of its line; back from the base, where the shaft is)
      const crossed = (p, q) => {
        if (!back) return false;
        const [ap, aq] = [p, q].map(r => (r[0] - base[0]) * back[0] + (r[1] - base[1]) * back[1]);
        const [cp, cq] = [p, q].map(r => (r[0] - base[0]) * back[1] - (r[1] - base[1]) * back[0]);
        if ((ap > -reach && Math.abs(cp) < band) || (aq > -reach && Math.abs(cq) < band)) return true;
        return (cp < 0) !== (cq < 0) && ap + (aq - ap) * cp / (cp - cq) > -reach;
      };
      body.push(`${haloOf(outline, crossed)}<path d="${written(outline, outline.curves)}" fill="${INK}"/>`);
    } else if (piece.kind === 'face') {
      const points = piece.points.map(view.at);
      if (piece.role === 'polyhedron') {
        // (its side towards the eye; ruled by how far that is turned from the light)
        let normal = newell(piece.points);
        const towards = view.facing(normal, dot(normal, piece.points[0]));
        const opaque = (piece.opacity ?? 1) > 0.999;
        if (!opaque && !towards) continue;
        if (!towards) normal = normal.map(v => -v);
        // (ruled across, every face on the one grid, its lines as heavy as it is dark: see faceInk(); stippled, dots as
        // many as cover as much (the user's, 5 December: "you'll have to figure out how to do the same kind of
        // stippling to shade in the polyhedra"), from as light: where the lines would be under 0.12 px, none)
        const ink = faceInk(normal, view), wide = ink * FACE_GAP * f, paper = opaque ? `<path d="M${points.map(([px, py]) => `${fixed(px)} ${fixed(py)}`).join('L')}z" fill="${PAPER}"/>` : '';
        if (mode.dots) {
          let dots = '';
          if (wide >= 0.12 * k) {
            const whole = wholes.get(piece.id) ?? piece;
            if (!spreads.has(piece.id)) spreads.set(piece.id, scattered(whole.points.map(view.at), ink, 5 + 7919 * ++faces, k));
            const spread = spreads.get(piece.id);
            dots = dotPath(whole.points.length === piece.points.length && whole.points.every((p, n) => p === piece.points[n]) ? spread : spread.filter(([x, y]) => within(points, x, y, 0)));
          }
          body.push(`${paper}${dots ? `<path d="${dots}" stroke="${INK}" stroke-width="${fixed(2 * DOT_ * k)}" stroke-linecap="round" fill="none"/>` : ''}`);
          continue;
        }
        // (too fine to print, every m-th line of the grid, m times as wide; every third at the most (the user's, 5
        // December, of Sr2RuO4 a page wide: "Flat hatching at this spacing is not really hatching": a light face had kept
        // every fourth or more, stripes beside the next face's hatching), the least line)
        const m = printable(wide, least), lines = wide >= 0.12 * k ? ruled(points, 0, m * FACE_GAP * f) : '';
        body.push(`${paper}${lines ? `<path d="${lines}" stroke="${INK}" stroke-width="${fixed(printWidth(wide, m, least))}"/>` : ''}`);
      } else {
        const m = printable(0.35 * f, least), lines = ruled(points, 60, m * 2.4 * f);
        if (lines) body.push(`<path d="${lines}" stroke="${INK}" stroke-width="${fixed(printWidth(0.35 * f, m, least))}"/>`);
      }
    } else if (piece.kind === 'line') {
      const [p, q] = [view.at(piece.a), view.at(piece.b)];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) continue;
      const middle = add(piece.a, sub(piece.b, piece.a), 0.5);
      const wide = lineWide(piece);
      let dash = piece.dash ? piece.dash.map(v => v * 0.8 * k) : null;
      if (piece.role === 'cell' && behind(piece)) dash = [3.5 * f, 2.5 * f];
      // (dashes carried on from where the line began, as the SVG's are)
      const offset = dash ? ((piece.start ?? 0) * view.scaleAt(middle)) % (dash[0] + dash[1]) : 0;
      const line = `<path d="M${fixed(p[0])} ${fixed(p[1])}L${fixed(q[0])} ${fixed(q[1])}" stroke="${INK}" stroke-width="${fixed(wide)}"${dash ? ` stroke-dasharray="${dash.map(fixed).join(' ')}"${offset > 0.005 ? ` stroke-dashoffset="${fixed(offset)}"` : ''}` : ''}/>`;
      body.push(`${piece.role === 'edge' ? '' : halo(piece.a, piece.b, p, q, wide)}${line}`);
    }
  }
  // (the axes in the corner: arrows; printed, k times as large, from the picture's corner (the lower left), and so
  // their letters (`corner`); every other word k times as large about where it was)
  const cornered = ([x, y]) => [k * x, height - k * (height - y)];
  // (and the selection's marks where they were, in ink, as heavy as the lines (lineWide()): a ring about a chosen atom;
  // the dashed path through the chosen atoms, an angle's arc)
  const over = flat.map(({ kind, flat, mark = false, radius = 0, width: wide_ = 1, dash = null, offset = 0 }) => {
    if (kind === 'ring') return radius > 0.05 ? `<circle cx="${fixed(flat[0][0])}" cy="${fixed(flat[0][1])}" r="${fixed(radius)}" fill="none" stroke="${INK}" stroke-width="${fixed(k * Math.max(0.5, 0.8 * wide_))}"/>` : '';
    if (mark) {
      const [from, to] = flat;
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.05) return '';
      const dashes = dash && dash[0] > 0.01 ? ` stroke-dasharray="${dash.map(v => fixed(v * 0.8 * k)).join(' ')}"${offset > 0.005 ? ` stroke-dashoffset="${fixed(offset * 0.8 * k)}"` : ''}` : '';
      return `<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(to[0])} ${fixed(to[1])}" stroke="${INK}" stroke-width="${fixed(k * Math.max(0.5, 0.8 * wide_))}"${dashes}/>`;
    }
    const [from, to] = flat.map(cornered), L = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (L < 8 * k) return '';
    const [ux, uy] = [(to[0] - from[0]) / L, (to[1] - from[1]) / L], base = [to[0] - 7 * k * ux, to[1] - 7 * k * uy], h = 2.6 * k;
    const tip = [[to[0], to[1]], [base[0] - h * uy, base[1] + h * ux], [base[0] + h * uy, base[1] - h * ux]];
    return `<path d="M${fixed(from[0])} ${fixed(from[1])}L${fixed(base[0])} ${fixed(base[1])}" stroke="${INK}" stroke-width="${fixed(0.9 * k)}"/><path d="M${tip.map(([hx, hy]) => `${fixed(hx)} ${fixed(hy)}`).join('L')}z" fill="${INK}"/>`;
  }).filter(Boolean);
  const words = texts.map(({ x, y, text, size = 16, italic = false, bold = false, anchor = 'middle', halo: haloed = false, corner = false, angle = 0 }) => {
    // (a word's y its baseline, 0.34 of its size below its middle; a distance's turned along its line, about its middle)
    [x, y] = corner ? cornered([x, y - 0.34 * size]) : [x, y - 0.34 * size];
    return `<text x="${fixed(x)}" y="${fixed(y + 0.34 * size * k)}" font-size="${fixed(size * k)}" fill="${INK}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}`
      + `${angle ? ` transform="rotate(${fixed(angle)} ${fixed(x)} ${fixed(y)})"` : ''}`
      + `${haloed ? ` stroke="${PAPER}" stroke-width="${fixed(3 * k)}" stroke-linejoin="round" paint-order="stroke"` : ''}>${escaped(text)}</text>`;
  });
  // (the key, at the lower right: each species' mark on a small atom, its name beside it, upright (the user's, 5
  // December: "Can you not italicize the element names?"); printed, k times as large)
  const KEY_R = 7 * k, rows = ranked.filter(species => names[species] !== undefined);
  const longest = Math.max(0, ...rows.map(species => String(names[species]).length)), keyX = width - k * (24 + 8.5 * longest + 14 + 8);
  const key = rows.map((species, n) => {
    const y = height - k * (24 + (rows.length - 1 - n) * 26), style = styleOf.get(species), id = `k${species}`;
    const made = marks(style, KEY_R, id, 3 + 7919 * species, mode);
    defs.push(...made);
    const mark = made.length ? `<use xlink:href="#${made.length === 3 ? `${id}a` : id}" x="${fixed(keyX)}" y="${fixed(y)}"/>` : '';
    return `<circle cx="${fixed(keyX)}" cy="${fixed(y)}" r="${fixed(KEY_R)}" fill="${black(style) ? INK : PAPER}" stroke="${INK}" stroke-width="${fixed(k)}"/>${mark}`
      + `<text x="${fixed(keyX + KEY_R + 8 * k)}" y="${fixed(y + 5 * k)}" font-size="${fixed(15 * k)}" fill="${INK}">${escaped(names[species])}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${fixed(width)} ${fixed(height)}" width="${cm ? `${cm}cm` : fixed(width)}" height="${cm ? `${fixed(cm * height / width)}cm` : fixed(height)}" font-family="'STIX Two Text', 'Times New Roman', serif">
${title ? `<title>${escaped(title)}</title>\n` : ''}<defs>${defs.join('\n')}</defs>
<rect width="100%" height="100%" fill="${PAPER}"/>
<g id="drawing">
${body.join('\n')}
</g>
${key.length ? `<g id="key">\n${key.join('\n')}\n</g>\n` : ''}${over.length || words.length ? `<g id="text">\n${[...over, ...words].join('\n')}\n</g>\n` : ''}</svg>
`;
  return { svg, styles: Object.fromEntries(ranked.map(species => [names[species] ?? species, styleOf.get(species)])) };
}
