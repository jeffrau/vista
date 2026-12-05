// The crystal's Brillouin zone, on the back of the structure's panel (find-gamma's static/kspace.js, for one zone): the
// zone's outline, back edges dashed; its points of symmetry with CDML's letters (src/kspace/zone.js) and its corners;
// for an MCIF the propagation vectors Q the moments have weight on (in the viewer's red), the other arms of their
// stars open, each star its shape (a circle, then a square, a diamond, a triangle, one upside down); a fog fades what
// lies further back, as the viewer's does, and a frame kx, ky, kz turns with the zone in the corner.
//
// It turns with the pointer as the structure's view does (about kz, kept up, and a tilt), and scrolling zooms; the tools
// choose an orthographic or a perspective view, look down kx, ky, kz, reset the view (as a double-click does), save it
// as a PNG with its points and letters drawn in. The key below turns the outline or a star's points off and on. With
// the pointer over it, the viewer's keys work: arrows, + and −, a, b, c, x, y, z and r.
// The sidebar: Selection (up to three points: their cards, distances, differences and angles; one point's star and
// correlation table, as a line's), Display, View, Export Image and Settings; and the Stars page, a card for each star
// of Q.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import { math, escapeHtml } from '../ui/format.js';
import { keepNotation, pointGroupHtml, setNotation } from '../ui/symmetry.js';
import { characterTableEvents, correlationGroups, correlationHtml } from '../ui/charactertables.js';
import { fraction } from '../symmetry/elements.js';
import { savePopover } from '../ui/save.js';
import { tiffOf } from '../viewer/tiff.js';
import { remembered, remember } from '../ui/remember.js';
import { bottomSheet } from '../ui/sheet.js';
import { sideHandle, splitPage } from '../ui/panes.js';
import { numberBox, readNumber } from '../ui/arithmetic.js';
import { lineChart } from '../ui/plot.js';
import { SCHEMES } from '../viewer/colours.js';

const INK = 0x111111;  // (the page's ink)
const RED = '#c62828', BLUE = '#1f62c9';  // (style.css's --red and --blue)
const R_E = 2.8179403262;  // fm: the classical electron radius (CODATA 2018), an X-ray scattering length's unit
const TIP_DELAY = 180;  // ms, as every card of the page's
const ICON = body => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICONS = {
  back: ICON('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
  reset: ICON('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
  save: ICON('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
  left: ICON('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
  right: ICON('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
  up: ICON('<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>'),
  down: ICON('<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>'),
  anticlockwise: ICON('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
  clockwise: ICON('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'),
};

// A wavevector's coordinates as the reports write them: K\,(⅔,−⅓,0), or 0.
export const kTex = (label, conventional) => {
  if (conventional.every(x => Math.abs(x) < 1e-9)) return '\\vec{0}';
  const c = `(${conventional.map(fraction).join(',\\,')})`;
  return label ? `${label}\\,${c}` : c;
};
// A line's points, (\alpha,-2\alpha,0) or (0,0,\tfrac{3}{2}+\gamma), and its range, 0<\alpha<\tfrac{1}{2}.
const SYMBOLS = { alpha: '\\alpha', beta: '\\beta', gamma: '\\gamma' };
export const lineTex = line => {
  const symbol = SYMBOLS[line.parameter];
  const parts = line.origin.map((c, i) => {
    const d = line.direction[i];
    const term = d === 0 ? '' : `${d === 1 ? '' : d === -1 ? '-' : fraction(d)}${symbol}`;
    if (!term) return fraction(c);
    if (Math.abs(c) < 1e-9) return term;
    return `${fraction(c)}${term.startsWith('-') ? term : `+${term}`}`;
  });
  return { coordinates: `(${parts.join(',\\,')})`, range: `0<${symbol}<${fraction(line.extent)}` };
};

// The zone's view, on a panel of its own appended to `container`. data: { name, symbol (TeX), zone
// (src/kspace/zone.js), stars (Q's: src/kspace/wavevectors.js; null for none), axes (the file's a, b, c, rows),
// rotations (the crystal's point operations, Cartesian: its symmetry directions), correlations (a wavevector's little
// co-group's rotations → its correlation table: src/kspace/cogroups.js; null for none) }. options: katex, onBack (the
// arrow).
// Drawn the first time it is shown; the Stars page and the tabs only where there is a Q. Returns { panel, show, dispose }.
export function createZoneView(container, data, options = {}) {
  const katex = options.katex ?? null;
  const tex = t => math(katex, t);
  const panel = document.createElement('section');
  panel.className = 'panel viewer app bz';
  panel.setAttribute('aria-label', 'The Brillouin zone');
  const stars = data.stars ?? [];
  const qName = n => (stars.length > 1 ? `\\vec{Q}_{${n}}` : '\\vec{Q}');
  const keyEntries = [
    `<button type="button" class="bz-entry" data-bz-toggle="zone" aria-pressed="true" title="Show or hide"><span class="bz-swatch"></span><span>${tex(data.symbol)}</span></button>`,
    ...stars.map((star, n) => {
      const present = star.filter(arm => arm.present);
      const value = present.map(arm => tex(kTex(arm.label, arm.conventional))).join(', ');
      return `<button type="button" class="bz-entry" data-bz-toggle="q:${n + 1}" aria-pressed="true" title="Show or hide"><span class="bz-dot q star${n + 1}"></span><span>${tex(qName(n + 1))}<span class="bz-value"> ${tex('=')} ${value}</span></span></button>`;
    }),
  ];
  panel.innerHTML = `
    <div class="viewer-head">
      <span class="viewer-tools"><button type="button" data-turn title="Back to the structure" aria-label="Back to the structure">${ICONS.back}</button></span>
      <span class="viewer-tools" role="group" aria-label="Projection"><button type="button" data-bz-projection="orthographic" class="active" title="Orthographic"><span class="label-long">Orthographic</span><span class="label-short">Ortho</span></button><button type="button" data-bz-projection="perspective" title="Perspective"><span class="label-long">Perspective</span><span class="label-short">Persp</span></button></span>
      <span class="viewer-tools" role="group" aria-label="View"><button type="button" data-bz-view="x" title="View along kx"><i>k</i><sub>x</sub></button><button type="button" data-bz-view="y" title="View along ky"><i>k</i><sub>y</sub></button><button type="button" data-bz-view="z" title="View along kz"><i>k</i><sub>z</sub></button></span>
      <span class="viewer-tools"><button type="button" data-bz-reset title="Reset the view" aria-label="Reset the view">${ICONS.reset}</button><button type="button" data-bz-save title="Save the view as a PNG" aria-label="Save the view as a PNG">${ICONS.save}</button></span>
    </div>
    <div class="viewer-stage bz-stage"></div>
    <aside class="viewer-side bz-side" aria-label="Brillouin-zone controls">
      <div class="side-tabs"><div class="side-pages viewer-tools" role="tablist"><button type="button" role="tab" data-page="zone" class="active" aria-selected="true">Structure</button>${stars.length ? '<button type="button" role="tab" data-page="stars" aria-selected="false">Stars</button>' : ''}${data.diffraction ? '<button type="button" role="tab" data-page="scattering" aria-selected="false">Scattering</button>' : ''}<button type="button" role="tab" data-page="display" aria-selected="false">Display</button></div></div>
      <div class="side-page" data-page="zone"></div>
      <div class="side-page" data-page="display" hidden></div>
      <div class="side-page" data-page="stars" hidden></div>
      <div class="side-page" data-page="scattering" hidden></div>
    </aside>
    <div class="viewer-foot bz-key">${keyEntries.join('')}</div>`;
  container.append(panel);
  const disposal = new AbortController();
  let drawing = null;
  panel.querySelector('[data-turn]').addEventListener('click', () => options.onBack?.());
  return {
    panel,
    show() {
      drawing ??= draw(panel, data, { tex, katex, signal: disposal.signal });
      drawing.resize();
    },
    image: scale => drawing?.image(scale),
    dispose() {
      disposal.abort();
      drawing?.dispose();
      panel.remove();
    },
  };
}

function draw(panel, data, { tex, katex, signal }) {
  const { zone } = data;
  const stars = data.stars ?? [];
  const stage = panel.querySelector('.bz-stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  stage.appendChild(renderer.domElement);
  const overlay = Object.assign(document.createElement('div'), { className: 'bz-labels' });
  stage.appendChild(overlay);
  const scene = new THREE.Scene();
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  const perspective = new THREE.PerspectiveCamera(30, 1, 0.001, 100);
  let camera = ortho;
  const model = new THREE.Group();  // the zone, turned as a whole in front of a fixed camera
  scene.add(model);
  const owned = [];  // what is disposed with the drawing
  const own = thing => { owned.push(thing); return thing; };

  // The zone's edges. It is convex, so an edge is at its back when both of its faces turn away from the eye (each
  // face's normal is the reciprocal-lattice vector it bisects): those are dashed, and sorted again as it turns.
  const off = new Set();  // the key's entries turned off: 'zone', 'q:1', …
  const reach = Math.max(...zone.edges.flatMap(edge => edge.slice(0, 2).map(p => Math.hypot(...p))));
  // (peaks: the Bragg peaks shown, 'hidden', 'xray' or 'neutron', out to sin θ / λ = peakReach, by default four times
  // the zone's reach in |G|)
  const PEAK_REACH = [0.05, 1];
  // (the labels' size at first from the view's (the user's: about 1.8× on a large screen, 1× on a phone): its shorter
  // side over 550 px, between 1 and 2.5; the points 1.4×; the lines shown, dashed and grey; X-rays' peaks, shown on the
  // Scattering page alone)
  const labelsFor = side => Math.min(2.5, Math.max(1, Math.round(side / 550 * 20) / 20));
  const DEFAULTS = { back: true, lineWidth: 1, symmetry: true, labels: true, pointSize: 1.4, axes: false, basis: 'conventional', neighbours: false, lines: true, fog: 1,
    linesWidth: 1, lineStyle: 'dashed', lineColour: 'gray', lineLabels: true, labelSize: labelsFor(Math.min(stage.clientWidth, stage.clientHeight) || 0),
    peaks: 'xray', part: 'both', peakSize: 1, peakReach: Math.min(PEAK_REACH[1], Math.max(PEAK_REACH[0], Math.round(40 * reach) / 20)), layer: 'all' };
  // Defaults of one's own (U11): the display choices, but the peaks' reach (the zone's own), kept by Save as Default.
  const STYLE = Object.keys(DEFAULTS).filter(key => key !== 'peakReach');
  const saved = remembered('zone') ?? {};
  const settings = { ...DEFAULTS, ...Object.fromEntries(STYLE.filter(key => typeof saved[key] === typeof DEFAULTS[key]).map(key => [key, saved[key]])) };
  let depth = reach;  // how far what is drawn reaches from Γ, for the fog
  let peaks = [], peakFit = null, peakMeshes = null, peakSpacing = 1, peakStrongest = 1;  // the Bragg peaks shown (showPeaks)
  let scatteringShown = false, picked = null;  // (the Scattering page shown: the peaks with it; a reflection's peaks picked)
  let lineShown = null;  // a line of symmetry whose orbit is shown (its row in the Structure page's Lines, clicked)
  const facingEye = new THREE.Quaternion(), towardEye = new THREE.Vector3(), placed = new THREE.Matrix4();
  const materials = [];
  const lineMaterial = parameters => {
    const material = own(new LineMaterial(parameters));
    material.fog = true;
    material.userData.width = material.linewidth;  // (times the sidebar's Width)
    materials.push(material);
    return material;
  };
  const solid = lineMaterial({ color: INK, linewidth: 2 });
  const dashed = lineMaterial({ color: INK, linewidth: 1.6, dashed: true, dashSize: 0.0225 * reach, gapSize: 0.0175 * reach });
  const front = new LineSegments2(new LineSegmentsGeometry(), solid), back = new LineSegments2(new LineSegmentsGeometry(), dashed);
  model.add(front, back);
  // The zones across each face (the sidebar's Neighbouring Zones): thin, lighter copies of the outline, one across
  // each face; and how far they reach from Γ, to fit them.
  const across = new Map();
  for (const edge of zone.edges) for (const g of edge.slice(2)) across.set(g.map(v => v.toFixed(5)).join(), g);
  const neighbours = [...across.values()];
  const neighbourZones = new LineSegments2(own(new LineSegmentsGeometry().setPositions(neighbours.flatMap(g => zone.edges.flatMap(([p, q]) =>
    [p[0] + g[0], p[1] + g[1], p[2] + g[2], q[0] + g[0], q[1] + g[1], q[2] + g[2]])))), lineMaterial({ color: INK, linewidth: 1, transparent: true, opacity: 0.35 }));
  neighbourZones.visible = false;
  model.add(neighbourZones);
  const shell = Math.max(...neighbours.map(g => Math.hypot(...g))) + reach;
  // CDML's lines of symmetry (the sidebar's Lines: High Symmetry): dotted at first, each named beside it (Labels).
  const symmetryLines = zone.lines.length ? new LineSegments2(own(new LineSegmentsGeometry().setPositions(zone.lines.flatMap(line => [...line.ends[0], ...line.ends[1]]))),
    lineMaterial({ color: INK, linewidth: 1.5, dashed: true, dashSize: 0.006 * reach, gapSize: 0.012 * reach })) : null;
  if (symmetryLines) {
    symmetryLines.material.transparent = true;
    symmetryLines.computeLineDistances();
    symmetryLines.visible = false;
    model.add(symmetryLines);
  }
  const eye = new THREE.Vector3(), inverse = new THREE.Quaternion();
  const sortEdges = () => {
    eye.set(0, 0, 1).applyQuaternion(inverse.copy(model.quaternion).invert());  // toward the eye, in the zone's frame
    const shown = [], hidden = [];
    for (const [p, q, m, n] of zone.edges) {
      const away = m[0] * eye.x + m[1] * eye.y + m[2] * eye.z < -1e-9 && n[0] * eye.x + n[1] * eye.y + n[2] * eye.z < -1e-9;
      (away ? hidden : shown).push(...p, ...q);
    }
    for (const [line, positions] of [[front, shown], [back, hidden]]) {
      line.visible = positions.length > 0 && !off.has('zone') && (line === front || settings.back);
      if (!positions.length) continue;
      line.geometry.dispose();
      line.geometry = new LineSegmentsGeometry().setPositions(positions);
      line.computeLineDistances();
    }
  };

  // Points, with their labels, as HTML over the drawing. What falls on one place is one point: Q (red) over a point
  // of symmetry (black) over a corner; its letter above it, Q below.
  const places = new Map();
  const add = (at, kind, text, sub = '', star = 1, source = null, image = 0) => {
    const key = at.map(x => x.toFixed(5)).join(',');
    if (!places.has(key)) places.set(key, { at, items: [] });
    places.get(key).items.push({ kind, text, sub, star, source, image });
  };
  const numbered = stars.length > 1;
  for (const p of zone.points) add(p.at, 'point', p.label, '', 1, { ...p, images: [p.at] });
  for (const corner of zone.corners) add(corner.at, 'corner', null, '', 1, { ...corner, images: [corner.at] });
  stars.forEach((star, n) => {
    for (const arm of star) {
      const { arms, cogroup } = zone.describe(arm.at);
      const source = { ...arm, arms, cogroup };
      arm.images.forEach((at, image) => add(at, arm.present ? 'q' : 'open', arm.present ? 'Q' : null, numbered ? String(n + 1) : '', n + 1, source, image));
    }
  });
  const marks = [];
  const element = className => {
    const made = Object.assign(document.createElement('span'), { className });
    overlay.appendChild(made);
    return made;
  };
  // A point and its labels drawn from what is shown at its place: the stars the key has turned off are left out, and
  // the points of symmetry where the zone is (where nothing is left, the point and its labels are hidden).
  const shown = item => !(['q', 'open'].includes(item.kind) && off.has(`q:${item.star}`))
    && !(['point', 'corner'].includes(item.kind) && off.has('zone')) && !(item.kind === 'point' && !settings.symmetry);
  const paint = mark => {
    const { items: all, point, labels: [letters, vector] } = mark;
    const items = all.filter(shown);
    const filled = items.some(item => item.kind === 'q'), open = items.some(item => item.kind === 'open');
    const kind = filled ? 'vector q' : open ? 'vector open' : items.some(item => item.kind === 'point') ? 'symmetry' : 'corner';
    const drawn = items.filter(item => item.kind === (filled ? 'q' : 'open'));
    const star = Math.max(1, ...drawn.map(item => item.star));
    point.className = `bz-point ${kind}${star > 1 ? ` star${star}` : ''}`;
    point.hidden = !items.length;
    const names = [...new Set(items.filter(item => item.kind === 'point').map(item => item.text))];
    letters.textContent = names.join(' ');
    letters.hidden = !names.length || !settings.labels;
    vector.replaceChildren();
    const seen = new Set();
    for (const item of items.filter(each => each.kind === 'q')) {
      if (seen.has(item.sub)) continue;
      if (seen.size) vector.append(', ');
      seen.add(item.sub);
      vector.append(Object.assign(document.createElement('span'), { className: 'q', textContent: 'Q' }));
      if (item.sub) vector.append(Object.assign(document.createElement('sub'), { className: 'q', textContent: item.sub }));
    }
    vector.hidden = !filled || !settings.labels;
    // For the cards: the names drawn, a corner's letter (the point it is equivalent to, not drawn), then Q.
    const cornerLetters = [...new Set(items.filter(item => item.kind === 'corner' && item.source?.label).map(item => item.source.label))].filter(text => !names.includes(text));
    const vectorNames = [...seen].map(sub => `<span class="q">Q</span>${sub ? `<sub class="q">${sub}</sub>` : ''}`);
    mark.name = [...names, ...cornerLetters].map(escapeHtml).concat(vectorNames).join(', ');
    mark.sizes = null;
  };
  for (const [key, { at, items }] of places) {
    const mark = { key, at: new THREE.Vector3(...at), items, point: element('bz-point'), labels: [element('bz-label'), element('bz-label vector')] };
    paint(mark);
    marks.push(mark);
  }
  const extras = [];  // the selection's rings and measures, a star's rings, the axes' names, the lattice points, the lines' names
  const starKeys = new Set();
  let dim = 0, dimFrame = null;

  // The hover's card, as the structure viewer's: what is there, named as its labels name it; its coordinates, little
  // co-group and the number of arms of its star; its Cartesian coordinates and magnitude, in Å⁻¹ with the 2π; the
  // weight at a Q; what a corner or an open point is.
  const tip = Object.assign(document.createElement('div'), { className: 'viewer-tip bz-tip', hidden: true });
  stage.append(tip);
  const number = x => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3).replace('-', '−');
  const coordinatesOf = at => zone.conventionalOf(at);
  for (const mark of marks) {
    const item = mark.items.find(each => each.source);
    const s = item.source;
    const cells = [tex(kTex(null, coordinatesOf(mark.at.toArray()))), s.cogroup ? pointGroupHtml(katex, s.cogroup) : '', String(s.arms ?? '')];
    const k = mark.at.toArray().map(x => 2 * Math.PI * x);
    const kv = [['Cartesian', `(${k.map(number).join(', ')}) Å<sup>−1</sup>`], ['Magnitude', `${number(Math.hypot(...k))} Å<sup>−1</sup>`]];
    const weights = mark.items.filter(each => each.kind === 'q' && each.source?.weight != null).map(each =>
      `<tr data-kinds="q"><th>Weight${numbered ? `, <b><i>Q</i></b><sub>${each.sub}</sub>` : ''}</th><td>${each.source.weight.toFixed(2)} μ<sub>B</sub> (${(100 * each.source.share).toFixed(1)}%)</td></tr>`);
    const notes = [];
    for (const each of mark.items) {
      if (each.kind === 'corner' && each.source?.arm) notes.push(['corner', `An arm of the star of ${escapeHtml(each.source.label)}`]);
      if (each.kind === 'open') notes.push(['open', `An arm of the star of <b><i>Q</i></b>${each.sub ? `<sub>${each.sub}</sub>` : ''} without weight`]);
    }
    mark.card = `<div class="side-card-head"><span class="bz-tip-name"></span></div>`
      + `<table class="side-table"><thead><tr><th>Coordinates</th><th>Little Co-Group</th><th class="r">Arms</th></tr></thead><tbody><tr>${cells.map((cell, i) => `<td${i === 2 ? ' class="r"' : ''}>${cell}</td>`).join('')}</tr></tbody></table>`
      + `<table class="side-kv">${kv.map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`).join('')}</table>`
      + (weights.length ? `<table class="side-kv bz-split">${[...new Set(weights)].join('')}</table>` : '')
      + [...new Map(notes.map(([kind, text]) => [text, kind]))].map(([text, kind]) => `<div class="tip-environment" data-kinds="${kind}">${text}</div>`).join('');
  }
  for (const line of zone.lines) {
    const { coordinates, range } = lineTex(line);
    line.arms = zone.describe(line.ends[0].map((x, i) => (x + line.ends[1][i]) / 2)).arms;  // (a point inside it: its star's)
    line.card = `<div class="side-card-head"><span class="bz-tip-name">${escapeHtml(line.label)}</span></div>`
      + `<table class="side-kv"><tr><th>Coordinates</th><td>${tex(coordinates)}<br>${tex(range)}</td></tr><tr><th>Little Co-Group</th><td>${line.cogroup ? pointGroupHtml(katex, line.cogroup) : ''}</td></tr><tr><th>Arms</th><td>${line.arms}</td></tr></table>`;
  }
  const nearest = event => {  // the point nearest the pointer, within its size, in front where two are; or null
    const box = stage.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const near = marks.filter(mark => !mark.point.hidden && mark.screen && Math.hypot(mark.screen[0] - x, mark.screen[1] - y) < 5 + 4 * pointScale())
      .sort((p, q) => Math.hypot(p.screen[0] - x, p.screen[1] - y) - Math.hypot(q.screen[0] - x, q.screen[1] - y) || q.screen[2] - p.screen[2]);
    return near[0] ?? null;
  };
  const cardFor = mark => {  // its card without what the key has turned off, headed by its names
    const kinds = new Set(mark.items.filter(shown).map(item => item.kind));
    const card = Object.assign(document.createElement('div'), { innerHTML: mark.card });
    for (const row of card.querySelectorAll('[data-kinds]')) if (!kinds.has(row.dataset.kinds)) row.remove();
    const head = card.querySelector('.bz-tip-name');
    head.innerHTML = mark.name;
    if (!head.textContent.trim()) head.parentElement.remove();
    return card;
  };
  const lineScreens = [];
  const nearestLine = (x, y) => {  // the line shown nearest a point of the screen, within 5 px; or null
    let best = null, distance = 5;
    for (const { line, a, b } of lineScreens) {
      const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
      if (d < distance) { best = line; distance = d; }
    }
    return best;
  };
  let tipTimer = 0, tipEvent = null;
  const hideTip = () => { clearTimeout(tipTimer); tipTimer = 0; tip.hidden = true; };
  const hover = (event, now = false) => {  // after a moment, the card of the point (or line) under the pointer; at once, following
    const box = stage.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const mark = nearest(event), line = mark ? null : nearestLine(x, y), peak = mark || line ? null : nearestPeak(x, y);
    if (!mark && !line && !peak) { hideTip(); return; }
    if (tip.hidden && !now) {
      tipEvent = event;
      if (!tipTimer) tipTimer = setTimeout(() => { tipTimer = 0; hover(tipEvent, true); }, TIP_DELAY);
      return;
    }
    tip.replaceChildren(...(mark ? cardFor(mark) : Object.assign(document.createElement('div'), { innerHTML: line ? line.card : peakCard(peak) })).childNodes);
    tip.hidden = false;
    const flipX = x + 16 + tip.offsetWidth > box.width, flipY = y + 16 + tip.offsetHeight > box.height;
    const clamp = (v, size_, room) => Math.max(4, Math.min(v, room - size_ - 4));
    tip.style.left = `${clamp(flipX ? x - 12 - tip.offsetWidth : x + 14, tip.offsetWidth, box.width)}px`;
    tip.style.top = `${clamp(flipY ? y - 12 - tip.offsetHeight : y + 14, tip.offsetHeight, box.height)}px`;
  };

  // The view: the camera fixed on the z axis; the zone turned to be seen from a direction a little off the axes, z up.
  for (const each of [ortho, perspective]) {
    each.position.set(0, 0, 10 * reach);
    each.up.set(0, 1, 0);
    each.lookAt(0, 0, 0);
  }
  const facing = (direction, upward) => {  // the turn that shows the zone from a direction, a direction up the screen
    const toward = direction.clone().normalize();
    const up = upward.clone().addScaledVector(toward, -upward.dot(toward)).normalize();
    const right = new THREE.Vector3().crossVectors(up, toward);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, toward).transpose());
  };
  const home = facing(new THREE.Vector3(0.6, -1.5, 0.55), new THREE.Vector3(0, 0, 1));
  let zoom = 1, fit = 10 * reach;
  // The points' size on the screen: Size times the zoom, as large as the zone is (the user's: a true size, unlike the
  // labels'), and with them their rings, their labels' offsets and where a click finds them.
  const pointScale = () => settings.pointSize * zoom;
  const zoomed = () => {
    ortho.zoom = zoom;
    ortho.updateProjectionMatrix();
    perspective.position.z = Math.max(1.05 * reach, fit / zoom);  // never inside the zone
    // The labels as large as the zone is (the user's: zoomed out, they swamped it): as the zoom out to 0.35×, a little
    // in to 1.6×; the lines' names placed again for their new size.
    stage.style.setProperty('--bz-zoom-scale', String(Math.min(1.6, Math.max(0.35, zoom))));
    stage.style.setProperty('--bz-point-scale', String(pointScale()));
    for (const mark of marks) mark.sizes = null;
  };
  const reset = () => { model.quaternion.copy(home); zoom = 1; zoomed(); };
  // Depth: as the viewer's fog, none at the near side of the zone; the points and labels fade by as much.
  const fog = new THREE.Fog(0xffffff, 1, 2);
  scene.fog = fog;
  const faded = depth => 1 - Math.min(1, Math.max(0, (camera.position.z - depth - fog.near) / (fog.far - fog.near)));

  // The Cartesian frame kx, ky, kz in the lower-left corner, turning with the zone, as the viewer's a, b, c.
  const triad = new THREE.Scene(), axes = new THREE.Group();
  triad.add(axes);
  const triadCamera = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, -10, 10);
  triadCamera.position.set(0, 0, 5);
  triadCamera.lookAt(0, 0, 0);
  const font = getComputedStyle(document.body).fontFamily;
  const letters = [];
  for (const [subscript, direction] of [['x', new THREE.Vector3(1, 0, 0)], ['y', new THREE.Vector3(0, 1, 0)], ['z', new THREE.Vector3(0, 0, 1)]]) {
    axes.add(new THREE.ArrowHelper(direction, new THREE.Vector3(), 1, 0x3a3a3a, 0.28, 0.14));
    const label = document.createElement('canvas');
    label.width = label.height = 128;
    const context = label.getContext('2d');
    const texture = own(new THREE.CanvasTexture(label));
    const letter = () => {
      context.clearRect(0, 0, 128, 128);
      context.fillStyle = '#111111';
      context.textBaseline = 'middle';
      context.font = `italic 92px ${font}`;
      const width = context.measureText('k').width;
      context.font = `italic 58px ${font}`;
      const start = 64 - (width + context.measureText(subscript).width) / 2;
      context.font = `italic 92px ${font}`;
      context.fillText('k', start, 56);
      context.font = `italic 58px ${font}`;
      context.fillText(subscript, start + width + 2, 82);
      texture.needsUpdate = true;
    };
    letter();
    letters.push(letter);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true })));
    sprite.scale.set(0.75, 0.75, 1);
    sprite.position.copy(direction).multiplyScalar(1.38);
    axes.add(sprite);
  }
  document.fonts.load(`italic 92px ${font}`, 'kxyz').then(() => { letters.forEach(letter => letter()); render(); }, () => {});
  const TRIAD = 76;  // px

  const size = new THREE.Vector2();
  const project = vector => {  // a point of the zone on the screen: x, y (px) and its depth
    const turned = vector.clone().applyQuaternion(model.quaternion), p = turned.clone().project(camera);
    return [((p.x + 1) / 2) * size.x, ((1 - p.y) / 2) * size.y, turned.z];
  };
  function render() {
    fog.near = camera.position.z - depth;
    fog.far = fog.near + (10 / 3) * depth / Math.max(settings.fog, 1e-3);  // (the sidebar's Depth Fog: 0 for none)
    sortEdges();
    facePeaks();
    if (symmetryLines) symmetryLines.material.opacity = lineShown ? 1 - 0.7 * dim : 1;  // (the other lines faded with the points)
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.render(scene, camera);
    axes.quaternion.copy(model.quaternion);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.setViewport(4, 4, TRIAD, TRIAD);
    renderer.render(triad, triadCamera);
    renderer.autoClear = true;
    renderer.setViewport(0, 0, size.x, size.y);
    tip.hidden = true;  // (the drawing has moved under it)
    for (const mark of marks) {
      const screen = mark.screen = project(mark.at);
      const dimmed = dim && !starKeys.has(mark.key) && !selection.includes(mark);
      const opacity = String(faded(screen[2]) * (dimmed ? 1 - 0.85 * dim : 1));
      for (const made of [mark.point, ...mark.labels]) {
        made.style.left = `${screen[0]}px`;
        made.style.top = `${screen[1]}px`;
        made.style.opacity = opacity;
      }
    }
    for (const extra of extras) {
      const { at, element: made, fade, line, along, corner } = extra;
      if (line) continue;  // (a line's name: placed below)
      const screen = project(at);
      made.style.left = `${screen[0]}px`;
      made.style.top = `${screen[1]}px`;
      made.style.opacity = fade ? String(faded(screen[2])) : '1';
      if (corner) {
        // A path's angle: inside it on the screen, clear of its vertex; where the path looks straight there, or folds
        // back over itself (its inside a sliver along the line), beside the line, on the side away from the vertex's
        // name (above and to the right of a point).
        const [p, v, q] = corner.map(project);
        const unit = w => { const l = Math.hypot(w[0] - v[0], w[1] - v[1]) || 1; return [(w[0] - v[0]) / l, (w[1] - v[1]) / l]; };
        const [a, b] = [unit(p), unit(q)];
        let d = [a[0] + b[0], a[1] + b[1]];
        const folded = a[0] * b[0] + a[1] * b[1] > 0.85;
        extra.folded = folded;
        if (folded || Math.hypot(...d) < 0.25) d = -a[1] - a[0] > 0 ? [a[1], -a[0]] : [-a[1], a[0]];
        const l = Math.hypot(...d);
        extra.direction = d = [d[0] / l, d[1] / l];
        extra.vertex = v;
        const clear = 0.5 * Math.hypot(made.offsetWidth, made.offsetHeight) + 6;
        const far = folded ? clear : Math.max(Math.hypot(screen[0] - v[0], screen[1] - v[1]), clear);
        made.style.left = `${v[0] + far * d[0]}px`;
        made.style.top = `${v[1] + far * d[1]}px`;
      }
    }
    for (const { at, element: made, along, angle: corner } of extras) {
      if (!along) continue;
      // A path's length: along its segment, upright, beside it, clear of a point's ring on the line: on the side away
      // from the points' names (above and to the right of each), or away from an angle at one of its ends; where the
      // path folds back over itself there, the segment whose middle is nearer the vertex away from the angle, the other
      // on its side.
      const screen = project(at);
      const [p, q] = along.map(project);
      let angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      if (angle > Math.PI / 2) angle -= Math.PI; else if (angle < -Math.PI / 2) angle += Math.PI;
      const above = [Math.sin(angle), -Math.cos(angle)];
      let side = above[0] - above[1] > 0 ? -1 : 1;
      if (corner?.direction) side = corner.direction[0] * above[0] + corner.direction[1] * above[1] > 0 ? -1 : 1;
      if (corner?.folded) {
        const [into, out] = [corner.corner[0], corner.corner[2]].map(w => { const m = project(w.clone().add(corner.corner[1]).multiplyScalar(0.5)); return Math.hypot(m[0] - corner.vertex[0], m[1] - corner.vertex[1]); });
        const mine = along[1] === corner.corner[1] ? into : out, other = along[1] === corner.corner[1] ? out : into;
        if (mine > other) side = -side;
      }
      const ring = 4 * pointScale() + 5.5;  // (.bz-ring's radius and its line)
      const off = side * (0.5 * made.offsetHeight + ring + 2);
      made.style.left = `${screen[0] + off * above[0]}px`;
      made.style.top = `${screen[1] + off * above[1]}px`;
      made.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
      made.dataset.angle = String(angle);
    }
    placeLineNames();
  }
  // The lines' names, placed afresh with each drawing: beside the line, at a place along its middle part and on the
  // side where the name touches nothing (no point, no label, no line, no other name), else where it touches least.
  const placeLineNames = () => {
    lineScreens.length = 0;
    const named = extras.filter(extra => extra.line);
    if (!named.length) return;
    for (const extra of named) {
      [extra.a, extra.b] = extra.line.ends.map(end => project(new THREE.Vector3(...end)));
      lineScreens.push({ line: extra.line, a: extra.a, b: extra.b });
    }
    const boxes = [];
    const scale = pointScale(), grown = 4 * (scale - 1), radius = 4 * scale + 2;
    for (const mark of marks) {
      if (mark.point.hidden || !mark.screen) continue;
      const [x, y] = mark.screen, [letters_, vector] = mark.labels;
      boxes.push([x - radius, y - radius, x + radius, y + radius]);
      mark.sizes ??= [letters_, vector].map(label => [label.offsetWidth, label.offsetHeight]);
      if (!letters_.hidden) { const [w, h] = mark.sizes[0]; boxes.push([x + 4 + grown, y - 3 - grown - h, x + 4 + grown + w, y - 3 - grown]); }
      if (!vector.hidden) { const [w, h] = mark.sizes[1]; boxes.push([x + 6 + grown, y + 3 + grown, x + 6 + grown + w, y + 3 + grown + h]); }
    }
    const touch = (p, q) => p[0] < q[2] + 2 && q[0] < p[2] + 2 && p[1] < q[3] + 2 && q[1] < p[3] + 2;
    const crosses = (a, b, box) => {  // whether a segment of the screen passes through a box (Liang–Barsky)
      let t0 = 0, t1 = 1;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      for (const [p, q] of [[-dx, a[0] - box[0]], [dx, box[2] - a[0]], [-dy, a[1] - box[1]], [dy, box[3] - a[1]]]) {
        if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
        const r = q / p;
        if (p < 0) { if (r > t1) return false; t0 = Math.max(t0, r); } else { if (r < t0) return false; t1 = Math.min(t1, r); }
      }
      return true;
    };
    const placed = [];
    for (const extra of named) {
      const { a, b, element: made } = extra;
      if (!extra.size?.[0]) extra.size = [made.offsetWidth, made.offsetHeight];
      const [w, h] = extra.size, dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
      const [nx, ny] = length > 1 ? [-dy / length, dx / length] : [0, -1];
      const out = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + 4;
      let best = null;
      for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        for (const side of [1, -1]) {
          const cx = a[0] + t * dx + side * nx * out, cy = a[1] + t * dy + side * ny * out;
          const box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          const clashes = boxes.filter(other => touch(box, other)).length + placed.filter(other => touch(box, other)).length
            + lineScreens.filter(other => crosses(other.a, other.b, box)).length;
          if (!best || clashes < best.clashes) best = { clashes, box, t };
          if (!clashes) break;
        }
        if (!best.clashes) break;
      }
      placed.push(best.box);
      made.style.left = `${best.box[0]}px`;
      made.style.top = `${best.box[1]}px`;
      made.style.opacity = String(faded(a[2] + best.t * (b[2] - a[2])));
    }
  };
  // The drawing's size: the canvas's own (clientWidth, clientHeight: the stage's border is not drawn on).
  const resize = () => {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    size.set(width, height);
    renderer.setSize(width, height, false);
    const aspect = width / height, half = 1.12 * reach;
    Object.assign(ortho, aspect >= 1
      ? { left: -half * aspect, right: half * aspect, top: half, bottom: -half }
      : { left: -half, right: half, top: half / aspect, bottom: -half / aspect });
    ortho.updateProjectionMatrix();
    perspective.aspect = aspect;
    fit = half / Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) / Math.min(1, aspect) + 0.3 * reach;
    perspective.updateProjectionMatrix();
    zoomed();
    materials.forEach(material => material.resolution.set(width, height));
    render();
  };

  // Turning, as the structure's view turns (U9: one behaviour in both): across the stage, about kz (kept up the
  // screen, as the structure's c), a whole turn for the stage's height; up and down, a tilt about the screen's
  // horizontal, kz never past the vertical.
  // Two fingers pinch to zoom, as the wheel does (the user's: on a phone); no turn while they do, nor a choice after.
  const canvas = renderer.domElement;
  let last = null, pressed = null;
  const fingers = new Map();  // the touches down: pointerId → [x, y]
  let spread = null;  // their distance apart, while two pinch
  const apart = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') fingers.set(event.pointerId, [event.clientX, event.clientY]);
    canvas.setPointerCapture(event.pointerId);
    if (fingers.size === 2) { spread = apart(); last = pressed = null; return; }
    last = pressed = [event.clientX, event.clientY];
    hideTip();
    still();
  });
  canvas.addEventListener('pointermove', event => {
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (spread) {
      if (fingers.size < 2) return;
      const now = apart();
      zoom = Math.min(8, Math.max(1 / 5, zoom * now / spread));
      spread = now;
      zoomed();
      render();
      return;
    }
    if (!last) { if (event.pointerType === 'mouse') hover(event); return; }
    const dx = event.clientX - last[0], dy = event.clientY - last[1];
    last = [event.clientX, event.clientY];
    if (!dx && !dy) return;
    const turn = 2 * Math.PI / Math.max(size.y, 1);
    model.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), dx * turn));  // about kz
    const tilted = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * turn).multiply(model.quaternion);
    const kz = new THREE.Vector3(0, 0, 1).applyQuaternion(tilted);
    if (kz.y >= -1e-6 || Math.abs(dy) < 1e-9) model.quaternion.copy(tilted);  // (kz kept on the screen's upper half)
    render();
  });
  const lift = event => {  // (a finger up: the pinch over; the other finger turns on from where it is, choosing nothing)
    if (!fingers.delete(event.pointerId) || !spread) return false;
    if (fingers.size < 2) spread = null;
    last = fingers.size ? [...fingers.values()][0] : null;
    pressed = null;
    return true;
  };
  canvas.addEventListener('pointerup', event => {  // a click (no drag) chooses a point; a tap on a touch screen shows its card too
    if (lift(event)) return;
    const click = pressed && Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) < (event.pointerType === 'mouse' ? 4 : 5);
    last = pressed = null;
    if (!click) return;
    if (event.pointerType !== 'mouse') hover(event, true);
    select(event);
  });
  canvas.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hideTip(); });
  canvas.addEventListener('pointercancel', event => { lift(event); fingers.delete(event.pointerId); last = null; });
  canvas.addEventListener('dblclick', () => restart());
  canvas.addEventListener('wheel', event => {  // from a fifth (room for the neighbouring zones) to eight times
    event.preventDefault();
    zoom = Math.min(8, Math.max(1 / 5, zoom * Math.exp(-0.0012 * event.deltaY * (event.deltaMode === 1 ? 33 : 1))));
    zoomed();
    render();
  }, { passive: false });
  // Keys, as in the viewer, with the pointer over the drawing (never while typing): the arrows turn by 15°, + and −
  // zoom by a fifth, a, b, c look down the file's cell vectors, x, y, z down kx, ky, kz, r resets, f fills the window.
  let over = false, gliding = null, aim = null;
  stage.addEventListener('pointerenter', () => { over = true; });
  stage.addEventListener('pointerleave', () => { over = false; });
  function still() { cancelAnimationFrame(gliding); gliding = null; aim = null; }
  const glide = goal => {
    still();
    aim = goal;
    const start = model.quaternion.clone(), began = performance.now();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350;
    const step = now => {
      const t = duration ? Math.min(1, (now - began) / duration) : 1;
      model.quaternion.slerpQuaternions(start, goal, t * t * (3 - 2 * t));
      render();
      if (t < 1) gliding = requestAnimationFrame(step);
      else still();
    };
    gliding = requestAnimationFrame(step);
  };
  const STEP = THREE.MathUtils.degToRad(15);
  const [a, b, c] = (data.axes || []).map(v => new THREE.Vector3(...v));
  const [x, y, z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const along = { x: [x, z], y: [y, z], z: [z, y] };
  panel.querySelectorAll('[data-bz-view]').forEach(button => button.addEventListener('click', () => glide(facing(...along[button.dataset.bzView]))));
  window.addEventListener('keydown', event => {
    if (!over || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const turn = { ArrowLeft: [0, 1, 1], ArrowRight: [0, 1, -1], ArrowUp: [1, 0, 1], ArrowDown: [1, 0, -1] }[key];
    const factor = { '+': 1.2, '=': 1.2, '-': 1 / 1.2, _: 1 / 1.2 }[key];
    const look = along[key] || (c && { a: [a, c], b: [b, c], c: [c, b] }[key]);
    if (turn) glide(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(turn[0], turn[1], 0), turn[2] * STEP).multiply(aim || model.quaternion));
    else if (factor) { zoom = Math.min(8, Math.max(Math.min(1 / 5, 1.12 * reach / (1.05 * depth)), zoom * factor)); zoomed(); render(); }
    else if (look) glide(facing(...look));
    else if (key === 'r') restart();
    else return;
    event.preventDefault();
  }, { signal });

  // The tools: the projection, a reset, and a PNG of the view with its points and letters drawn in.
  const projections = [...panel.querySelectorAll('[data-bz-projection]')];
  projections.forEach(button => button.addEventListener('click', () => {
    camera = button.dataset.bzProjection === 'perspective' ? perspective : ortho;
    projections.forEach(other => other.classList.toggle('active', other === button));
    render();
  }));
  panel.querySelector('[data-bz-reset]').addEventListener('click', () => restart());
  // (the one way: U3; a Raster alone, as a PNG or a TIFF, on white As Shown, or on none)
  const saving = savePopover(panel.querySelector('[data-bz-save]'), ({ scale, background, file }) => save(scale, background === 'shown' ? '#ffffff' : null, file),
    { signal, formats: ['raster'] });
  // The key's entries turn the outline, or a star's points, off and on; a reset turns them all on.
  const entries = [...panel.querySelectorAll('[data-bz-toggle]')];
  const toggle = (entry, on) => {
    if (on) off.delete(entry.dataset.bzToggle);
    else off.add(entry.dataset.bzToggle);
    entry.classList.toggle('off', !on);
    entry.setAttribute('aria-pressed', String(on));
  };
  entries.forEach(entry => entry.addEventListener('click', () => {
    toggle(entry, off.has(entry.dataset.bzToggle));
    marks.forEach(paint);
    render();
  }));
  function restart() {  // the view as it began, and everything shown
    still();
    reset();
    entries.forEach(entry => toggle(entry, true));
    marks.forEach(paint);
    render();
  }

  // The view as an image: the drawing, with the points, rings and words over it drawn in where they are, each run of
  // text in its own font at its own place (at the screen's resolution on white from the tools; at the sidebar's
  // resolution and background from its Export).
  const image = (scale = renderer.getPixelRatio(), background = '#ffffff') => {
    const ratio = renderer.getPixelRatio();
    if (scale !== ratio) { renderer.setPixelRatio(scale); renderer.setSize(size.x, size.y, false); }
    render();
    const box = canvas.getBoundingClientRect();
    const out = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    const context = out.getContext('2d');
    if (background) { context.fillStyle = background; context.fillRect(0, 0, out.width, out.height); }
    context.drawImage(canvas, 0, 0);
    for (const made of overlay.children) {
      if (made.hidden) continue;
      const style = getComputedStyle(made);
      context.globalAlpha = Number(style.opacity);
      if (made.classList.contains('bz-ring')) {
        const r = made.getBoundingClientRect();
        context.beginPath();
        context.arc((r.left + r.width / 2 - box.left) * scale, (r.top + r.height / 2 - box.top) * scale, (r.width / 2 + 0.75) * scale, 0, 2 * Math.PI);
        context.strokeStyle = style.boxShadow.match(/rgba?\([^)]*\)/)?.[0] ?? '#111111';  // (its ring's colour, as the page has it)
        context.lineWidth = 1.5 * scale;
        context.stroke();
      } else if (made.classList.contains('bz-point')) {
        const r = made.getBoundingClientRect(), has = name => made.classList.contains(name);
        const left = (r.left - box.left) * scale, top = (r.top - box.top) * scale, width = r.width * scale, height = r.height * scale;
        const polygon = style.clipPath.match(/polygon\((?:evenodd,\s*)?(.*)\)/);
        const outline = (x0, y0, w, h) => {
          context.beginPath();
          if (polygon) {
            polygon[1].split(',').forEach((pair, i) => {
              const [u, v] = pair.trim().split(/\s+/).map(parseFloat);
              context[i ? 'lineTo' : 'moveTo'](x0 + u / 100 * w, y0 + v / 100 * h);
            });
            context.closePath();
          } else if (parseFloat(style.borderRadius) === 0) context.rect(x0, y0, w, h);
          else context.arc(x0 + w / 2, y0 + h / 2, w / 2, 0, 2 * Math.PI);
        };
        outline(left, top, width, height);
        context.fillStyle = has('q') || has('open') ? RED : style.backgroundColor;
        context.fill();
        if (has('open')) {  // white inside, 1.5px in for a circle or a square, or as far as its ::after is
          const inner = getComputedStyle(made, '::after');
          const [t, rt, bt, l] = inner.content === 'none' ? [1.5, 1.5, 1.5, 1.5] : [inner.top, inner.right, inner.bottom, inner.left].map(parseFloat);
          outline(left + l * scale, top + t * scale, width - (l + rt) * scale, height - (t + bt) * scale);
          context.fillStyle = '#ffffff';
          context.fill();
        }
      } else if (made.dataset.angle) {  // (a path's length, turned: its text about its middle)
        const r = made.getBoundingClientRect();
        context.save();
        context.translate((r.left + r.width / 2 - box.left) * scale, (r.top + r.height / 2 - box.top) * scale);
        context.rotate(Number(made.dataset.angle));
        context.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
        context.fillStyle = style.color;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(made.textContent, 0, 0);
        context.restore();
      } else {
        const walker = document.createTreeWalker(made, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const r = range.getBoundingClientRect(), font_ = getComputedStyle(node.parentElement);
          context.font = `${font_.fontStyle} ${font_.fontWeight} ${parseFloat(font_.fontSize) * scale}px ${font_.fontFamily}`;
          context.fillStyle = font_.color;
          context.textBaseline = 'top';
          context.fillText(node.textContent, (r.left - box.left) * scale, (r.top - box.top) * scale);
        }
      }
    }
    context.globalAlpha = 1;
    if (scale !== ratio) { renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); render(); }
    return out;
  };
  const save = async (scale, background, file = 'png') => {
    const canvas = image(scale, background), name = `${data.name || 'structure'}-brillouin-zone.${file === 'tiff' ? 'tiff' : 'png'}`;
    const blob = file === 'tiff' ? await tiffOf(canvas, 96 * scale) : await new Promise(done => canvas.toBlob(done, 'image/png'));
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  // The selection, as the structure viewer's: a click on a point chooses it (up to three; any number with
  // Multi-Select), a click on a chosen one takes it away, and a click off the points clears them. Each is ringed;
  // between them, in order, a dashed line with each distance, and the angle at each one between two others, in Å⁻¹
  // with the 2π. The sidebar describes them; one point's star can be ringed in grey.
  const TWO_PI = 2 * Math.PI;
  const measures = new THREE.Group(), reciprocalAxes = new THREE.Group();
  model.add(measures, reciprocalAxes);
  const measureMaterial = own(new THREE.LineDashedMaterial({ color: 0x111111, dashSize: 0.02 * reach, gapSize: 0.0125 * reach, depthTest: false, transparent: true, fog: false }));
  const overlayItem = (className, html, at, fade = false) => {
    const made = Object.assign(document.createElement('span'), { className });
    if (html) made.innerHTML = `<span>${html}</span>`;
    overlay.appendChild(made);
    const extra = { at: at.clone(), element: made, fade };
    extras.push(extra);
    return extra;
  };
  const dropExtras = list => {
    for (const extra of list) { extra.element.remove(); extras.splice(extras.indexOf(extra), 1); }
    list.length = 0;
  };
  const sourceOf = mark => mark.items.find(item => item.source && shown(item))?.source;
  const differenceTex = vector => {  // a difference in the conventional reciprocal basis, and whether it is a lattice vector
    const h = zone.conventionalOf(vector.toArray());
    return { tex: kTex(null, h), lattice: zone.contains(vector.toArray()) };
  };
  let selection = [], selectMode = 'default', starShown = false, describe = () => {};
  const selectionExtras = [];
  // A line's orbit: its segment turned by each of the group's rotations, and each image moved by the reciprocal lattice
  // to every place on the zone's surface as near Γ (as a point's star has its images), each segment once.
  const lineOrbit = line => {
    const seen = new Set(), segments = [];
    const turn = (r, v) => r.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
    const keyOf = v => v.map(x => (Math.abs(x) < 5e-6 ? 0 : x).toFixed(5)).join(',');
    for (const r of zone.rotations) {
      const [a, b] = line.ends.map(end => turn(r, end));
      const middle = a.map((x, i) => (x + b[i]) / 2);
      for (const image of zone.images(zone.conventionalOf(middle).map(x => Math.round(x * 1e6) / 1e6))) {
        const ends = [a, b].map(end => end.map((x, i) => x + image[i] - middle[i]));
        const key = ends.map(keyOf).sort().join('|');
        if (!seen.has(key)) { seen.add(key); segments.push(ends); }
      }
    }
    const ends = segments.flat();
    return { segments, keys: new Set(marks.filter(mark => ends.some(end => mark.at.distanceTo(new THREE.Vector3(...end)) < 1e-5)).map(mark => mark.key)) };
  };
  const orbitLines = new LineSegments2(own(new LineSegmentsGeometry()), lineMaterial({ color: INK, linewidth: 2.5 }));
  orbitLines.visible = false;
  model.add(orbitLines);
  const markOf = point => marks.find(mark => mark.items.some(item => item.kind === 'point' && item.text === point.label));
  // The Structure page's rows of what is shown: the point whose star, or the line whose orbit.
  const markRows = () => {
    panel.querySelectorAll('.bz-points tr[data-point]').forEach(row => row.classList.toggle('active', starShown && selection.length === 1 && selection[0] === markOf(zone.points[Number(row.dataset.point)])));
    panel.querySelectorAll('.bz-lines tr[data-line]').forEach(row => row.classList.toggle('active', lineShown === zone.lines[Number(row.dataset.line)]));
  };
  function select(event) {
    lineShown = null;
    const mark = nearest(event);
    const multi = selectMode === 'multi';
    if (!mark) { if (!event.shiftKey) selection = []; }
    else if (selection.includes(mark)) selection = selection.filter(other => other !== mark);
    else if (multi) selection = [...selection, mark];
    else if (event.shiftKey) selection = [...selection, mark].slice(-3);
    else selection = selection.length >= 3 ? [] : [...selection, mark];
    if (selection.length !== 1) starShown = false;
    showSelection();
  }
  function showSelection() {
    dropExtras(selectionExtras);
    for (const child of [...measures.children]) { child.removeFromParent(); child.geometry.dispose(); }
    starKeys.clear();
    orbitLines.visible = Boolean(lineShown);
    if (lineShown) {
      const { segments, keys } = lineOrbit(lineShown);
      orbitLines.geometry.dispose();
      orbitLines.geometry = new LineSegmentsGeometry().setPositions(segments.flat(2));
      for (const key of keys) starKeys.add(key);  // (the points at its ends kept)
    }
    if (starShown && selection.length === 1) {
      const source = sourceOf(selection[0]);
      const images = source ? zone.describe(selection[0].at.toArray()).star.flatMap(arm => arm.images) : [];
      for (const at of images) {
        selectionExtras.push(overlayItem('bz-ring star', '', new THREE.Vector3(...at), true));
        starKeys.add(at.map(v => v.toFixed(5)).join(','));
      }
    }
    fadeRest(starKeys.size ? 1 : 0);
    markRows();
    for (const mark of selection) selectionExtras.push(overlayItem('bz-ring', '', mark.at, true));
    const points = selection.map(mark => mark.at);
    if (points.length >= 2) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), measureMaterial);
      line.computeLineDistances();
      line.renderOrder = 10;
      measures.add(line);
      const lengths = [];
      for (let n = 0; n + 1 < points.length; n++) {
        const [p, q] = [points[n], points[n + 1]];
        // (turned along its segment and set beside it, not over it: the user's; Å⁻¹ one run of text, for the image)
        const extra = overlayItem('bz-measure', `${number(TWO_PI * p.distanceTo(q))} Å⁻¹`, p.clone().add(q).multiplyScalar(0.5));
        extra.along = [p, q];
        selectionExtras.push(extra);
        lengths.push(extra);
      }
      for (let n = 1; n + 1 < points.length; n++) {
        const [p, vertex, q] = points.slice(n - 1, n + 2);
        const u = p.clone().sub(vertex).normalize(), v = q.clone().sub(vertex).normalize();
        const angle = u.angleTo(v), radius = Math.min(0.1 * reach, 0.3 * Math.min(p.distanceTo(vertex), q.distanceTo(vertex)));
        const normal = u.clone().cross(v);
        if (normal.lengthSq() > 1e-10 && angle > 1e-3) {
          normal.normalize();
          const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...Array(25).keys()].map(k => u.clone().applyAxisAngle(normal, angle * k / 24).multiplyScalar(radius).add(vertex))), measureMaterial);
          arc.computeLineDistances();
          arc.renderOrder = 10;
          measures.add(arc);
        }
        const bisector = u.clone().add(v);
        const at = bisector.lengthSq() > 1e-10 ? bisector.normalize().multiplyScalar(1.7 * radius).add(vertex) : vertex.clone();
        const extra = overlayItem('bz-measure', `${THREE.MathUtils.radToDeg(angle).toFixed(2)}°`, at);
        extra.corner = [p, vertex, q];
        selectionExtras.push(extra);
        // (each length on the side of its segment away from an angle at one of its ends)
        lengths[n - 1].angle ??= extra;
        lengths[n].angle ??= extra;
      }
    }
    describe();
    render();
  }
  function fadeRest(target) {  // dim toward 0 or 1, drawing as it goes
    cancelAnimationFrame(dimFrame);
    const start = dim, began = performance.now();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250;
    const step = now => {
      const t = duration ? Math.min(1, (now - began) / duration) : 1;
      dim = start + (target - start) * t * t * (3 - 2 * t);
      render();
      dimFrame = t < 1 ? requestAnimationFrame(step) : null;
    };
    if (start !== target) dimFrame = requestAnimationFrame(step);
  }
  const upFor = direction => {  // looking down a direction, the file's c up (b where c is along it)
    const up = c || z;
    return Math.abs(direction.clone().normalize().dot(up.clone().normalize())) > 0.99 ? (b || y) : up;
  };
  // (the lines of symmetry their own width, Lines' Width; every other line the zone's, Zone's Width)
  const widths = () => materials.forEach(material => {
    material.linewidth = material.userData.width * (material === symmetryLines?.material ? settings.linesWidth : settings.lineWidth);
  });
  // The lines of symmetry as Lines' Style and Colour say (the user's): dotted (as they were), dashed (as the back
  // edges), or solid; in ink, the page's grey or its red (the tokens', read from style.css).
  const LINE_STYLES = { dotted: [0.006, 0.012], dashed: [0.0225, 0.0175], solid: null };  // dash and gap, times the reach
  const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const styleLines = () => {
    if (!symmetryLines) return;
    const material = symmetryLines.material, pattern = settings.lineStyle in LINE_STYLES ? LINE_STYLES[settings.lineStyle] : LINE_STYLES.dotted;
    material.dashed = Boolean(pattern);
    if (pattern) [material.dashSize, material.gapSize] = pattern.map(x => x * reach);
    if (settings.lineColour === 'gray') material.color.setStyle(token('--mid'));
    else if (settings.lineColour === 'red') material.color.setStyle(token('--red'));
    else material.color.set(INK);
    material.needsUpdate = true;
    stage.dataset.lineColour = settings.lineColour;  // (their names the same colour: style.css)
    render();
  };
  const lineExtras = [];
  const showLines = () => {
    if (symmetryLines) symmetryLines.visible = settings.lines;
    dropExtras(lineExtras);
    if (settings.lines && settings.lineLabels) {
      for (const line of zone.lines) {
        const middle = new THREE.Vector3(...line.ends[0]).add(new THREE.Vector3(...line.ends[1])).multiplyScalar(0.5);
        const extra = overlayItem('bz-line-name', escapeHtml(line.label), middle, true);
        extra.line = line;
        lineExtras.push(extra);
      }
    }
    render();
  };
  let zoomBefore = null, zoomFrame = null;
  const zoomTo = target => {
    cancelAnimationFrame(zoomFrame);
    const start = zoom, began = performance.now();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350;
    const step = now => {
      const t = duration ? Math.min(1, (now - began) / duration) : 1;
      zoom = start + (target - start) * t * t * (3 - 2 * t);
      zoomed();
      render();
      zoomFrame = t < 1 ? requestAnimationFrame(step) : null;
    };
    zoomFrame = requestAnimationFrame(step);
  };
  const showNeighbours = () => {  // shown, the view glides out until they fit; hidden, back to where it was
    neighbourZones.visible = settings.neighbours;
    if (settings.neighbours) {
      zoomBefore ??= zoom;
      zoomTo(Math.max(1 / 5, Math.min(zoom, 1.12 * reach / (1.05 * shell))));
    } else if (zoomBefore !== null) {
      zoomTo(zoomBefore);
      zoomBefore = null;
    }
    render();
  };
  const latticeExtras = [];
  const PRIMITIVE_NAMES = zone.primitive.map(row => `(${row.map(v => (v < 0 ? `${-v}̄` : `${v}`)).join('')})`);
  const showLattice = () => {  // the basis vectors a*, b*, c* (or a primitive basis), and the neighbouring zones' centres
    for (const child of [...reciprocalAxes.children]) { child.removeFromParent(); child.dispose?.(); }
    dropExtras(latticeExtras);
    if (settings.axes) {
      const primitive = settings.basis === 'primitive';
      const rows = primitive ? zone.primitive.map(row => zone.cartesian(row)) : zone.reciprocal;
      rows.forEach((row_, n) => {
        const vector = new THREE.Vector3(...row_), length = vector.length();
        reciprocalAxes.add(new THREE.ArrowHelper(vector.clone().normalize(), new THREE.Vector3(), length, INK, 0.035 * reach, 0.017 * reach));
        latticeExtras.push(overlayItem(`bz-axis${primitive ? ' miller' : ''}`, primitive ? PRIMITIVE_NAMES[n] : `${'abc'[n]}*`, vector.clone().multiplyScalar(1 + 0.08 * reach / length), true));
      });
    }
    if (settings.neighbours) for (const g of neighbours) latticeExtras.push(overlayItem('bz-point lattice', '', new THREE.Vector3(...g), true));
    render();
  };
  // Bragg peaks (the Scattering page's Bragg Peaks, shown with it): the reciprocal lattice's points weighted by |F|²
  // (data.diffraction, from src/analysis/diffraction.js), each a disc facing the eye, as a precession photograph's
  // spots, its area its weight against the strongest. The colours the user's: nuclear scattering (X-rays', neutrons')
  // blue, magnetic red; neutrons' Part (where there are moments) Nuclear, Magnetic or Both, Both a blue disc with a red
  // core, the core's area the magnetic part (all red where it is all magnetic). A reflection picked (the Reflections
  // table), its peaks keep their colours and the rest fade. Shown, the view glides out until they fit.
  const peaksGroup = new THREE.Group();
  model.add(peaksGroup);
  const disc = own(new THREE.CircleGeometry(1, 40));
  const showPeaks = () => {
    for (const child of [...peaksGroup.children]) { child.removeFromParent(); child.material.dispose(); }
    peaks = [];
    peakMeshes = null;
    picked = null;
    const all = settings.peaks !== 'hidden' && scatteringShown && data.diffraction ? data.diffraction(settings.peaks, settings.peakReach) : [];
    const part = partShown();
    const weightOf = peak => (part === 'nuclear' ? peak.nuclear : part === 'magnetic' ? peak.magnetic : peak.nuclear + peak.magnetic);
    const spacing = Math.min(...all.map(peak => Math.hypot(...peak.at)));  // the nearest lattice point's distance
    const strongest = Math.max(0, ...all.map(weightOf));
    if (strongest > 0) {
      peaks = all.filter(peak => weightOf(peak) > 1e-4 * strongest);
      const largest = 0.12 * spacing * settings.peakSize;  // the strongest's radius
      peakSpacing = spacing;
      peakStrongest = strongest;
      for (const peak of peaks) {
        const weight = weightOf(peak);
        peak.share = weight / strongest;
        peak.radius = Math.max(0.12, Math.sqrt(peak.share)) * largest;
        peak.core = part === 'both' && peak.magnetic > 1e-4 * strongest ? peak.radius * Math.sqrt(peak.magnetic / weight) : 0;
        peak.point = new THREE.Vector3(...peak.at);
      }
      const cored = peaks.filter(peak => peak.core > 0);
      const make = count => {  // (white, each instance its colour: paintPeaks)
        const mesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
        mesh.frustumCulled = false;
        peaksGroup.add(mesh);
        return mesh;
      };
      peakMeshes = { discs: make(peaks.length), cores: cored.length ? make(cored.length) : null, cored, colour: part === 'magnetic' ? RED : BLUE };
      paintPeaks();
    }
    const out = Math.max(0, ...peaks.map(peak => peak.point.length() + peak.radius));
    depth = Math.max(reach, out);
    if (peaks.length) {
      peakFit ??= zoom;
      zoomTo(Math.min(peakFit, 1.12 * reach / (1.05 * depth)));
    } else if (peakFit !== null) {
      zoomTo(peakFit);
      peakFit = null;
    }
    showScattering();
    render();
  };
  let showScattering = () => {};  // (the Scattering page's reflections and form factors: made with its sections)
  // Neutrons' part shown where there are moments (Nuclear, Magnetic or Both); else the nuclear alone.
  function partShown() {
    return settings.peaks === 'neutron' && data.diffraction?.magnetic ? settings.part : settings.peaks === 'neutron' ? 'nuclear' : 'xray';
  }
  // Each peak its colour, or faded nearly to white where a reflection is picked and it is not among its peaks.
  function paintPeaks() {
    if (!peakMeshes) return;
    const { discs, cores, cored, colour } = peakMeshes;
    const white = new THREE.Color(0xffffff);
    const tone = (base, peak) => (picked && !picked.has(peak) ? base.clone().lerp(white, 0.85) : base);
    const [disc_, core_] = [new THREE.Color(colour), new THREE.Color(RED)];
    peaks.forEach((peak, n) => discs.setColorAt(n, tone(disc_, peak)));
    discs.instanceColor.needsUpdate = true;
    if (cores) {
      cored.forEach((peak, n) => cores.setColorAt(n, tone(core_, peak)));
      cores.instanceColor.needsUpdate = true;
    }
    render();
  }
  // The discs turned to face the eye, as the zone turns (render); each core a hair nearer the eye than its disc.
  function facePeaks() {
    if (!peakMeshes) return;
    facingEye.copy(model.quaternion).invert();
    towardEye.set(0, 0, 1).applyQuaternion(facingEye);
    const { discs, cores, cored } = peakMeshes;
    // Zero Layer: only the peaks in the plane through Γ that faces the eye (a precession photograph's, looking down a
    // direction of the lattice).
    for (const peak of peaks) peak.hidden = settings.layer === 'zero' && Math.abs(peak.point.dot(towardEye)) > 0.02 * peakSpacing;
    const sized = peak => new THREE.Vector3().setScalar(peak.hidden ? 0 : peak.radius);
    peaks.forEach((peak, n) => discs.setMatrixAt(n, placed.compose(peak.point, facingEye, sized(peak))));
    discs.instanceMatrix.needsUpdate = true;
    if (!cores) return;
    cored.forEach((peak, n) => cores.setMatrixAt(n, placed.compose(peak.point.clone().addScaledVector(towardEye, 1e-3 * reach), facingEye, new THREE.Vector3().setScalar(peak.hidden ? 0 : peak.core))));
    cores.instanceMatrix.needsUpdate = true;
  }
  const nearestPeak = (x, y) => {  // the peak under a point of the screen, in front where two are; or null
    let best = null;
    for (const peak of peaks.filter(each => !each.hidden)) {
      const [px, py, z] = project(peak.point);
      const edge = project(peak.point.clone().add(new THREE.Vector3(peak.radius, 0, 0).applyQuaternion(model.quaternion.clone().invert())));
      const r = Math.max(4, Math.hypot(edge[0] - px, edge[1] - py));
      if (Math.hypot(px - x, py - y) <= r && (!best || z > best.z)) best = { peak, z };
    }
    return best?.peak ?? null;
  };
  const indices = h => tex(`(${h.map(v => (v < 0 && Number.isInteger(Math.round(v * 1e6) / 1e6) ? `\\bar{${fraction(-v)}}` : fraction(v))).join('\\,')})`);
  const peakCard = peak => {
    const file = peak.hkl.some((v, i) => Math.abs(v - peak.conventional[i]) > 1e-9);
    const rows = [['<i>d</i>', `${peak.d.toFixed(4)} Å`], ['sin <i>θ</i> / <i>λ</i>', `${peak.s.toFixed(4)} Å<sup>−1</sup>`]];
    if (file) rows.push(['In the File\u2019s Cell', indices(peak.hkl)]);
    const weight = v => (v < 1e-9 * peakStrongest ? '0' : String(Number(v.toPrecision(4))));  // (rounding's noise: 0)
    if (settings.peaks === 'xray') rows.push(['|<i>F</i>|<sup>2</sup>', `${weight(peak.nuclear)} <i>e</i><sup>2</sup>`]);
    else {
      rows.push(['|<i>F</i><sub>N</sub>|<sup>2</sup>', `${weight(peak.nuclear)} fm<sup>2</sup>`]);
      if (data.diffraction.magnetic) rows.push(['|<b><i>M</i></b><sub>⊥</sub>|<sup>2</sup>', `${weight(peak.magnetic)} fm<sup>2</sup>`]);
    }
    rows.push(['Relative', `${(100 * peak.share).toFixed(peak.share < 0.01 ? 2 : 1)}%`]);
    return `<div class="side-card-head"><span>${indices(peak.conventional)}</span></div>${kvTable(rows)}`;
  };
  let spinning = false, spinFrame = null, spinTime = 0, autoButton = null;
  const spin = on => {  // a slow turn about the screen's vertical (the sidebar's Auto)
    spinning = on;
    autoButton?.classList.toggle('active', on);
    autoButton?.setAttribute('aria-pressed', String(on));
    if (!on || spinFrame) return;
    spinTime = performance.now();
    const loop = now => {
      spinFrame = spinning ? requestAnimationFrame(loop) : null;
      const dt = Math.min(0.1, (now - spinTime) / 1000);
      spinTime = now;
      if (spinning && !gliding && !last) {
        model.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(y, 0.4 * dt));
        render();
      }
    };
    spinFrame = requestAnimationFrame(loop);
  };

  // The sidebar, as the structure viewer's: Selection, Display, View, Export Image and Settings; and Stars.
  const aside = panel.querySelector('.bz-side');
  const resets = [];
  // Its pages as the structure's (U1): Zone, what it is (its points) and the selection; Display, how it is drawn and
  // the view; Stars, where there are propagation vectors.
  const zonePage = aside.querySelector('.side-page[data-page="zone"]');
  const displayPage = aside.querySelector('.side-page[data-page="display"]');
  const starsPage = aside.querySelector('.side-page[data-page="stars"]');
  const pageTabs = [...aside.querySelectorAll('.side-pages [data-page]')];
  pageTabs.forEach(tab => tab.addEventListener('click', () => {
    pageTabs.forEach(other => {
      other.classList.toggle('active', other === tab);
      other.setAttribute('aria-selected', String(other === tab));
    });
    aside.querySelectorAll('.side-page').forEach(page => { page.hidden = page.dataset.page !== tab.dataset.page; });
    // (the Bragg peaks drawn while the Scattering page is shown, and only then: the user's)
    if ((tab.dataset.page === 'scattering') !== scatteringShown) {
      scatteringShown = !scatteringShown;
      showPeaks();
    }
  }));
  const control = (tag, attributes = {}, children = []) => {
    const made = Object.assign(document.createElement(tag), attributes);
    made.append(...children);
    return made;
  };
  const section = (title, open = true, on = displayPage) => {  // (on the Display page, unless another is given)
    const details = control('details', { className: 'side-section', open });
    details.append(control('summary', { textContent: title }));
    on.append(details);
    return details;
  };
  const groupBox = (parent, title) => parent.appendChild(control('fieldset', { className: 'side-group' }, [control('legend', { textContent: title })]));
  const row = (parent, label, ...controls) => {
    const made = control('div', { className: 'side-row' }, [control('span', { className: 'side-label', innerHTML: label }), ...controls]);
    parent.append(made);
    return made;
  };
  // Each control starts at its setting (a saved default, U11) and goes back to the page's own.
  const slider = (min, max, step, value, format, onInput, initial = value) => {  // with its own reset, at the far right
    const input = control('input', { type: 'range', min, max, step, value: initial });
    const output = control('output', { textContent: format(initial) });
    const show = v => { input.value = v; output.textContent = format(v); };
    input.addEventListener('input', () => { show(Number(input.value)); onInput(Number(input.value)); });
    const back_ = control('button', { type: 'button', className: 'side-slider-reset', innerHTML: ICONS.reset, title: 'Back to the default' });
    back_.setAttribute('aria-label', 'Back to the default');
    back_.addEventListener('click', () => { show(value); onInput(value); });
    resets.push(() => show(value));
    return control('span', { className: 'side-slider' }, [input, output, back_]);
  };
  const choice = (options, value, onChange, initial = value) => {  // a segmented switch: [[value, label], ...]
    const group = control('span', { className: 'viewer-tools' });
    for (const [option_, text] of options) {
      const button = control('button', { type: 'button', innerHTML: text });
      button.classList.toggle('active', option_ === initial);
      button.addEventListener('click', () => {
        group.querySelectorAll('button').forEach(other => other.classList.toggle('active', other === button));
        onChange(option_);
      });
      group.append(button);
    }
    resets.push(() => group.querySelectorAll('button').forEach((button, n) => button.classList.toggle('active', options[n][0] === value)));
    return group;
  };
  const option = (label, checked, onChange, initial = checked) => {  // a labelled checkbox, for two columns of switches
    const input = control('input', { type: 'checkbox', checked: initial });
    input.addEventListener('change', () => onChange(input.checked));
    resets.push(() => { input.checked = checked; });
    return control('label', { className: 'check side-option' }, [input, control('span', { innerHTML: label })]);
  };
  const action = (text, onClick, title = '') => {
    const button = control('button', { type: 'button', className: 'side-button', innerHTML: text, title });
    button.addEventListener('click', onClick);
    return button;
  };
  const numbers = count => {
    const inputs = Array.from({ length: count }, (_, n) => numberBox({ value: n === count - 1 ? 1 : 0 }));  // (fractions too: U15)
    resets.push(() => inputs.forEach((input, n) => { input.value = n === count - 1 ? 1 : 0; }));
    return inputs;
  };
  const kvTable = rows => `<table class="side-kv">${rows.map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`).join('')}</table>`;

  // Selection, with the mode at its heading's right: one point's card and its star (Show Star rings it; Look Along
  // looks from Γ toward it), and its correlation table (the crystal's irreps as its little co-group's, as a site's: a
  // line's too); for two or more, the distance between each two in order, their difference in the conventional
  // reciprocal basis (marked where it is a lattice vector) and the angle at each middle one.
  // The zone's facts: its group, and its points of symmetry with their coordinates (in the conventional reciprocal
  // basis, as the cards write them).
  // The zone: its group; its points of symmetry and its lines, each in a box (the user's), with what their hover cards
  // say: a point's coordinates, little co-group and arms; a line's coordinates and their range, and its co-group.
  const facts = section('Zone', true, zonePage);
  facts.insertAdjacentHTML('beforeend', `<table class="side-kv structure-rows"><tr><th>Space Group</th><td>${tex(data.symbol)}</td></tr></table>`);
  // A row clicked picks out its orbit (the user's): a point's star (as Show Star rings it), a line's images; again,
  // nothing.
  groupBox(facts, 'Points').insertAdjacentHTML('beforeend', `<table class="side-table rows-table bz-points"><thead><tr><th>Point</th><th>Coordinates</th><th>Co-Group</th><th class="r">Arms</th></tr></thead><tbody>${
    zone.points.map((p, n) => {
      const { cogroup, arms } = zone.describe(p.at);
      return `<tr data-point="${n}"><td>${escapeHtml(p.label)}</td><td>${tex(`(${p.conventional.map(fraction).join(',\\,')})`)}</td><td>${cogroup ? pointGroupHtml(katex, cogroup) : ''}</td><td class="r">${arms ?? ''}</td></tr>`;
    }).join('')}</tbody></table>`);
  facts.querySelector('.bz-points').addEventListener('click', event => {
    const row = event.target.closest('tr[data-point]');
    const mark = row && markOf(zone.points[Number(row.dataset.point)]);
    if (!mark) return;
    const again = starShown && selection.length === 1 && selection[0] === mark;
    lineShown = null;
    selection = again ? [] : [mark];
    starShown = !again;
    showSelection();
  });
  if (zone.lines.length) {
    groupBox(facts, 'Lines').insertAdjacentHTML('beforeend', `<table class="side-table rows-table bz-lines"><thead><tr><th>Line</th><th>Coordinates</th><th>Range</th><th>Co-Group</th></tr></thead><tbody>${
      zone.lines.map((line, n) => {
        const { coordinates, range } = lineTex(line);
        return `<tr data-line="${n}"><td>${escapeHtml(line.label)}</td><td>${tex(coordinates)}</td><td>${tex(range)}</td><td>${line.cogroup ? pointGroupHtml(katex, line.cogroup) : ''}</td></tr>`;
      }).join('')}</tbody></table>`);
    facts.querySelector('.bz-lines').addEventListener('click', event => {
      const row = event.target.closest('tr[data-line]');
      if (!row) return;
      const line = zone.lines[Number(row.dataset.line)];
      lineShown = lineShown === line ? null : line;
      selection = [];
      starShown = false;
      showSelection();
    });
  }
  const selecting = section('Selection', true, zonePage);
  selecting.classList.add('side-selecting');  // (in a pane of its own, at the top: src/ui/panes.js)
  const modeButtons = [['default', 'Default'], ['multi', 'Multi-Select']].map(([mode, name]) => {
    const button = action(name, event => {
      event.preventDefault();  // (which would otherwise fold the section)
      if (selectMode === mode) return;
      selectMode = mode;
      showMode();
      if (selection.length > 3) selection = selection.slice(-3);
      showSelection();
    });
    button.dataset.mode = mode;
    return button;
  });
  const showMode = () => modeButtons.forEach(button => {
    button.classList.toggle('active', button.dataset.mode === selectMode);
    button.setAttribute('aria-pressed', String(button.dataset.mode === selectMode));
  });
  showMode();
  selecting.querySelector('summary').append(control('span', { className: 'viewer-tools side-head-tools' }, modeButtons));
  const details = control('div', { className: 'side-selection' });
  selecting.append(details);
  characterTableEvents(details, { katex });  // (a correlation table too wide for the sidebar: its button, the tables' face's)
  const correlationCard = (fixed, label) => {  // (its button the tables' face's, at this wavevector's co-group: the list's, or one added)
    try {
      const made = data.correlations?.(fixed);
      const extra = { signature: data.signatureOf?.(fixed) ?? null, fixed, label, names: made?.cogroup ?? null };
      return made ? `<div class="side-card"><div class="side-card-head"><span>Correlation Table</span>${correlationGroups(made.crystal, made.cogroup, { katex })}</div>`
        + `${correlationHtml(made.rows, { katex, key: 'k', extra })}</div>` : '';
    } catch (error) {
      console.error(error);
      return '';
    }
  };
  describe = () => {
    if (lineShown) {
      details.replaceChildren(control('div', { className: 'side-card', innerHTML: lineShown.card }));
      details.insertAdjacentHTML('beforeend', correlationCard(lineShown.fixed, escapeHtml(lineShown.label)));
      return;
    }
    if (!selection.length) {
      details.innerHTML = `<p class="side-hint">${selectMode === 'multi' ? 'Click any number of points.' : 'Click up to three points.'}</p>`;
      return;
    }
    if (selection.length === 1) {
      const mark = selection[0];
      details.replaceChildren(control('div', { className: 'side-card' }, [...cardFor(mark).childNodes]));
      const { star: arms, fixed } = zone.describe(mark.at.toArray());
      const star = arms.map(arm => tex(kTex(null, arm.conventional))).join(', ');
      details.insertAdjacentHTML('beforeend', `<div class="side-card"><div class="side-card-head"><span>Star</span></div><p class="bz-arms">${star}</p></div>`);
      details.append(control('div', { className: 'side-actions' }, [
        action(`${starShown ? 'Hide' : 'Show'} Star`, () => { starShown = !starShown; showSelection(); }),
        action('Look Along', () => { if (mark.at.lengthSq() > 1e-12) glide(facing(mark.at, upFor(mark.at))); }, 'Look from Γ toward this point'),
      ]));
      const name = mark.items?.find(item => item.kind === 'point')?.text;
      details.insertAdjacentHTML('beforeend', correlationCard(fixed, name ? escapeHtml(name) : tex(kTex(null, coordinatesOf(mark.at.toArray())))));
    } else {
      const p = selection.map(mark => mark.at), rows = [];
      for (let n = 0; n + 1 < p.length; n++) {
        const pair = `${n + 1}–${n + 2}`, difference = p[n + 1].clone().sub(p[n]);
        rows.push([`Distance ${pair}`, `${number(TWO_PI * difference.length())} Å<sup>−1</sup>`]);
        const part = differenceTex(difference);
        rows.push([`Difference ${pair}`, `${tex(part.tex)}${part.lattice ? ' <span class="muted">(lattice vector)</span>' : ''}`]);
      }
      for (let n = 1; n + 1 < p.length; n++) {
        const angle = THREE.MathUtils.radToDeg(p[n - 1].clone().sub(p[n]).angleTo(p[n + 1].clone().sub(p[n])));
        rows.push([`Angle ${n}–${n + 1}–${n + 2}`, `${angle.toFixed(2)}°`]);
      }
      const nameOf = mark => mark.name || tex(kTex(null, zone.conventionalOf(mark.at.toArray())));
      const names = selection.map((mark, n) => `<span class="muted">${n + 1}</span> ${nameOf(mark)}`).join(' – ');
      details.innerHTML = `<div class="side-card"><div class="side-card-head"><span class="bz-tip-name">${names}</span></div>${kvTable(rows)}</div>`;
    }
  };

  // Display: the zone's back edges and its lines' width; the points' size, the points of high symmetry and their
  // labels; the lines of high symmetry's width, style and colour, the lines and their names; the reciprocal lattice's
  // basis vectors and its neighbouring zones; the Bragg peaks; the fog.
  const display = section('Display');
  const zoneBox = groupBox(display, 'Zone');
  row(zoneBox, 'Back Edges', choice([[true, 'Dashed'], [false, 'Hidden']], DEFAULTS.back, v => { settings.back = v; render(); }, settings.back)).classList.add('side-right');
  row(zoneBox, 'Width', slider(0.5, 3, 0.05, DEFAULTS.lineWidth, v => `${v.toFixed(2)}×`, v => { settings.lineWidth = v; widths(); render(); }, settings.lineWidth));
  // Points and Lines alike (the user's: a box for the lines, as the points have): the size or width first, then how
  // they look, then which are shown, High Symmetry, and their names, Labels. (The points no colour: red is Q's, grey
  // the lattice's.)
  const pointsBox = groupBox(display, 'Points');
  row(pointsBox, 'Size', slider(0.5, 2.5, 0.05, DEFAULTS.pointSize, v => `${v.toFixed(2)}×`, v => { settings.pointSize = v; stage.style.setProperty('--bz-point-scale', String(pointScale())); render(); }, settings.pointSize));
  pointsBox.append(control('div', { className: 'side-options' }, [
    option('High Symmetry', DEFAULTS.symmetry, on => { settings.symmetry = on; marks.forEach(paint); render(); }, settings.symmetry),
    option('Labels', DEFAULTS.labels, on => { settings.labels = on; marks.forEach(paint); render(); }, settings.labels),
  ]));
  if (symmetryLines) {
    const linesBox = groupBox(display, 'Lines');
    row(linesBox, 'Width', slider(0.5, 3, 0.05, DEFAULTS.linesWidth, v => `${v.toFixed(2)}×`, v => { settings.linesWidth = v; widths(); render(); }, settings.linesWidth));
    row(linesBox, 'Style', choice([['dotted', 'Dotted'], ['dashed', 'Dashed'], ['solid', 'Solid']], DEFAULTS.lineStyle, v => { settings.lineStyle = v; styleLines(); }, settings.lineStyle)).classList.add('side-right');
    row(linesBox, 'Colour', choice([['black', 'Black'], ['gray', 'Gray'], ['red', 'Red']], DEFAULTS.lineColour, v => { settings.lineColour = v; styleLines(); }, settings.lineColour)).classList.add('side-right');
    linesBox.append(control('div', { className: 'side-options' }, [
      option('High Symmetry', DEFAULTS.lines, on => { settings.lines = on; showLines(); }, settings.lines),
      option('Labels', DEFAULTS.lineLabels, on => { settings.lineLabels = on; showLines(); }, settings.lineLabels),
    ]));
  }
  const latticeBox = groupBox(display, 'Reciprocal Lattice');
  // (Conventional: a*, b*, c*, the axes every coordinate here is written in, which for a centred lattice are not
  // lattice vectors; Primitive: a primitive basis of the lattice, named by its conventional coordinates.)
  row(latticeBox, 'Basis Vectors', choice([[false, 'Hidden'], [true, 'Shown']], DEFAULTS.axes, v => { settings.axes = v; showLattice(); }, settings.axes)).classList.add('side-right');
  row(latticeBox, '', choice([['conventional', 'Conventional'], ['primitive', 'Primitive']], DEFAULTS.basis, v => { settings.basis = v; showLattice(); }, settings.basis)).classList.add('side-right');
  row(latticeBox, 'Neighbouring Zones', choice([[false, 'Hidden'], [true, 'Shown']], DEFAULTS.neighbours, v => { settings.neighbours = v; showNeighbours(); showLattice(); }, settings.neighbours)).classList.add('side-right');
  // Bragg Peaks, a box of its own: the scatterer (none, X-rays, neutrons), then, while they are shown, their size, reach
  // (sin θ / λ) and layers. (The points of high symmetry under Points, High Symmetry; the scatterer Scatterer: the user's.)
  // Scattering, a page of its own (the user's: not the display's): the Bragg peaks shown (the scatterer, their size,
  // reach and layers), the reflections they are (a list), and the form factors the scatterer sees.
  const scatteringPage = aside.querySelector('.side-page[data-page="scattering"]');
  if (data.diffraction) {
    const peaksBox = section('Bragg Peaks', true, scatteringPage);
    let peakRows = [];
    let partRow = null;
    row(peaksBox, 'Scatterer', choice([['hidden', 'None'], ['xray', 'X-Ray'], ['neutron', 'Neutron']], DEFAULTS.peaks, v => {
      settings.peaks = v;
      peakRows.forEach(each => { each.hidden = v === 'hidden'; });
      if (partRow) partRow.hidden = v !== 'neutron';
      showPeaks();
    }, settings.peaks)).classList.add('side-right');
    // Neutrons' Part, where there are moments (the user's): the nuclear scattering, the magnetic, or both.
    if (data.diffraction.magnetic) {
      partRow = row(peaksBox, 'Part', choice([['nuclear', 'Nuclear'], ['magnetic', 'Magnetic'], ['both', 'Both']], DEFAULTS.part, v => { settings.part = v; showPeaks(); }, settings.part));
      partRow.classList.add('side-right');
      partRow.hidden = settings.peaks !== 'neutron';
      resets.push(() => { partRow.hidden = DEFAULTS.peaks !== 'neutron'; });
    }
    const sizeRow = row(peaksBox, 'Size', slider(0.25, 3, 0.05, DEFAULTS.peakSize, v => `${v.toFixed(2)}×`, v => { settings.peakSize = v; showPeaks(); }, settings.peakSize));
    const reachRow = row(peaksBox, 'Cutoff', slider(PEAK_REACH[0], PEAK_REACH[1], 0.01, DEFAULTS.peakReach, v => `${v.toFixed(2)} Å⁻¹`, v => { settings.peakReach = v; showPeaks(); }));
    reachRow.title = 'sin θ / λ';
    const layerRow = row(peaksBox, 'Layers', choice([['all', 'All'], ['zero', 'Zero Layer']], DEFAULTS.layer, v => { settings.layer = v; render(); }, settings.layer));
    layerRow.classList.add('side-right');
    layerRow.title = 'The plane of the reciprocal lattice through Γ that faces you';
    peakRows = [sizeRow, reachRow, layerRow];
    peakRows.forEach(each => { each.hidden = settings.peaks === 'hidden'; });
    resets.push(() => peakRows.forEach(each => { each.hidden = DEFAULTS.peaks === 'hidden'; }));
    // The reflections (a list of the peaks shown, the user's): each set of equivalent ones (one s, one weight) a row,
    // its indices the most positive of them, in the conventional cell; how many; d; |F|² (X-rays', in e²; neutrons',
    // |F_N|² and the magnetic |M⊥|², as Part has them, in fm²); the strongest first ones by d, at most 60. A row
    // clicked, its peaks keep their colours and the rest fade (as the structure's atoms do); again, all as they were.
    const reflections = section('Reflections', true, scatteringPage);
    const factors = section('Form Factors', true, scatteringPage);
    // (a satellite's indices fractions, (½ 0 ½), as a peak's card writes them: a whole one barred, a fraction signed;
    // rounded, two families of satellites at one d both read (101): the user's)
    const whole = x => Math.abs(x - Math.round(x)) < 1e-6;
    const component = x => (x < -1e-9 && whole(x) ? `\\bar{${Math.round(-x)}}` : fraction(whole(x) ? Math.round(x) : x));
    const indices = hkl => tex(hkl.some(x => Math.abs(x) > 9 || !whole(x)) ? `(${hkl.map(component).join('\\,')})` : `(${hkl.map(component).join('')})`);
    showScattering = () => {
      const kind = settings.peaks;
      reflections.hidden = factors.hidden = kind === 'hidden' || !peaks.length;
      reflections.querySelector(':scope > :not(summary)')?.remove();
      factors.querySelectorAll(':scope > :not(summary)').forEach(each => each.remove());
      if (reflections.hidden) return;
      const groups = new Map();
      for (const peak of peaks) {
        // (weights compared against the strongest: a weight of 1e-12 is none, not another reflection)
        const key = `${peak.s.toFixed(6)}|${Math.round(1e5 * peak.nuclear / peakStrongest)}|${Math.round(1e5 * peak.magnetic / peakStrongest)}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(peak);
      }
      const order = hkl => [-hkl.filter(x => x < 0).length, ...hkl];
      const part = partShown(), withNuclear = part !== 'magnetic', withMagnetic = part === 'magnetic' || part === 'both';
      const listed = [...groups.values()].sort((p, q) => p[0].s - q[0].s).slice(0, 60);
      const rows = listed.map((members, n) => {
        const best = members.map(peak => peak.conventional.map(x => (whole(x) ? Math.round(x) : x))).sort((p, q) => {
          const [a_, b_] = [order(p), order(q)];
          const n = a_.findIndex((x, i) => x !== b_[i]);
          return n < 0 ? 0 : b_[n] - a_[n];
        })[0];
        const [peak] = members;
        const cells = [withNuclear && peak.nuclear, withMagnetic && peak.magnetic].filter(x => x !== false).map(x => `<td class="r">${x.toFixed(1)}</td>`).join('');
        return `<tr data-group="${n}"><td>${indices(best)}</td><td class="r">${members.length}</td><td class="r">${peak.d.toFixed(3)}</td>${cells}</tr>`;
      });
      const heads = [withNuclear && (kind === 'xray' ? '|<i>F</i>|<sup>2</sup> (e<sup>2</sup>)' : '|<i>F</i><sub>N</sub>|<sup>2</sup> (fm<sup>2</sup>)'),
        withMagnetic && '|<b><i>M</i></b><sub>⊥</sub>|<sup>2</sup> (fm<sup>2</sup>)'].filter(Boolean).map(head => `<th class="r">${head}</th>`).join('');
      reflections.insertAdjacentHTML('beforeend', `<div class="side-scroll"><table class="side-table rows-table bz-reflections"><thead><tr><th><i>hkl</i></th><th class="r">Mult.</th><th class="r"><i>d</i> (Å)</th>${heads}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
      const table = reflections.querySelector('.bz-reflections');
      table.addEventListener('click', event => {
        const row = event.target.closest('tr[data-group]');
        if (!row) return;
        const again = row.classList.contains('active');
        table.querySelectorAll('tr.active').forEach(each => each.classList.remove('active'));
        row.classList.toggle('active', !again);
        picked = again ? null : new Set(listed[Number(row.dataset.group)]);
        paintPeaks();
      });
      // The form factors the scatterer sees (the user's), against Q = 4π s up to the peaks' reach, squared: X-rays',
      // each element's or ion's f(Q)², after a table of f(0) and the length r_e f(0) (as b, to compare: the user's);
      // neutrons', each element's b (a length, the same at every Q: a table) and each magnetic ion's ⟨j0⟩(Q)², as
      // Part has them. Each curve its element's colour, as the structure's key has it.
      const { nuclear, magnetic } = data.diffraction.scatterers(kind);
      const qMax = 4 * Math.PI * settings.peakReach;
      const colour = element => SCHEMES.jmol[element] ?? 0x808080;
      // (squared, as the intensity has them: the user's)
      const curves = list => list.map(each => ({ label: each.label, colour: colour(each.element), f: q => each.f(q / (4 * Math.PI)) ** 2 }));
      const Q = { xMax: qMax, xName: '<i>Q</i>', xUnit: 'Å<sup>−1</sup>' };
      if (kind === 'xray') {
        factors.insertAdjacentHTML('beforeend', `<table class="side-table rows-table bz-factors"><thead><tr><th>Element</th><th class="r"><i>f</i>(0) (e)</th><th class="r"><i>r</i><sub>e</sub><i>f</i>(0) (fm)</th></tr></thead><tbody>${
          nuclear.map(each => `<tr><td>${each.label}</td><td class="r">${each.f(0).toFixed(2)}</td><td class="r">${(R_E * each.f(0)).toFixed(2)}</td></tr>`).join('')}</tbody></table>`);
        factors.append(lineChart({ series: curves(nuclear), ...Q, yName: '<i>f</i><sup>2</sup>', yUnit: 'e<sup>2</sup>', value: y => y.toFixed(1) }));
      } else {
        if (withNuclear) {
          factors.insertAdjacentHTML('beforeend', `<table class="side-table rows-table bz-factors"><thead><tr><th>Element</th><th class="r"><i>b</i> (fm)</th></tr></thead><tbody>${
            nuclear.map(each => `<tr><td>${each.label}</td><td class="r">${each.b === null ? '' : each.b.toFixed(3).replace('-', '−')}</td></tr>`).join('')}</tbody></table>`);
        }
        if (magnetic.length && withMagnetic) {
          factors.append(lineChart({ series: curves(magnetic), ...Q, yName: '⟨<i>j</i><sub>0</sub>⟩<sup>2</sup>', value: y => y.toFixed(3) }));
        }
      }
    };
    showScattering();
  }
  // The labels' size, every one's (the points', the lines', the basis vectors', the measures'): the user's.
  row(display, 'Label Size', slider(0.5, 3, 0.05, DEFAULTS.labelSize, v => `${v.toFixed(2)}×`, v => {
    settings.labelSize = v;
    stage.style.setProperty('--bz-label-scale', String(v));
    for (const mark of marks) mark.sizes = null;
    render();
  }, settings.labelSize));
  row(display, 'Depth Fog', slider(0, 3, 0.05, DEFAULTS.fog, v => (v ? `${v.toFixed(2)}×` : 'Off'), v => { settings.fog = v; render(); }, settings.fog)).classList.add('side-last');

  // View: along a direction [uvw] of the file's cell or normal to its planes (hkl), as the viewer's; turns of 15° and
  // Auto; the crystal's symmetry directions.
  const viewing = section('View');
  const uvw = numbers(3), hkl = numbers(3);
  const lookDown = direction => { if (direction.lengthSq() > 1e-12) glide(facing(direction, upFor(direction))); };
  const cellVector = ([u, v, w]) => a.clone().multiplyScalar(u).add(b.clone().multiplyScalar(v)).add(c.clone().multiplyScalar(w));
  if (a && b && c) {
    row(viewing, 'Along [<i>uvw</i>]', control('span', { className: 'side-inputs' }, [...uvw, action('Go', () => lookDown(cellVector(uvw.map(input => readNumber(input.value) || 0))))])).classList.add('side-right');
    const volume = a.dot(b.clone().cross(c));
    const starred = [b.clone().cross(c), c.clone().cross(a), a.clone().cross(b)].map(vector => vector.divideScalar(volume));
    row(viewing, 'Normal to (<i>hkl</i>)', control('span', { className: 'side-inputs' }, [...hkl, action('Go', () => {
      const [h, k, l] = hkl.map(input => readNumber(input.value) || 0);
      lookDown(starred[0].clone().multiplyScalar(h).add(starred[1].clone().multiplyScalar(k)).add(starred[2].clone().multiplyScalar(l)));
    })])).classList.add('side-right');
  }
  const turnBy = (axis, angle) => glide(new THREE.Quaternion().setFromAxisAngle(axis, angle).multiply(aim || model.quaternion));
  autoButton = action('Auto', () => spin(!spinning), 'Turn slowly about the vertical');
  autoButton.setAttribute('aria-pressed', 'false');
  row(viewing, 'Rotate', control('span', { className: 'side-inputs' }, [autoButton, control('span', { className: 'viewer-tools turns' }, [
    action(ICONS.left, () => turnBy(y, STEP), 'Left 15°'), action(ICONS.right, () => turnBy(y, -STEP), 'Right 15°'),
    action(ICONS.up, () => turnBy(x, STEP), 'Up 15°'), action(ICONS.down, () => turnBy(x, -STEP), 'Down 15°'),
    action(ICONS.anticlockwise, () => turnBy(z, STEP), 'Anticlockwise 15°'), action(ICONS.clockwise, () => turnBy(z, -STEP), 'Clockwise 15°'),
  ])])).classList.add('side-right', 'side-nowrap');
  // The crystal's symmetry directions, as the viewer finds them: the axes of its rotations and rotoinversions and the
  // normals of its mirrors, u and −u one, as [uvw] in the file's cell.
  const directions = [];
  if (a && b && c && data.rotations) {
    const toFractional = new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert();
    const found = new Map();
    for (const r of data.rotations) {
      const det = r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0])
        + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
      const rot = r.map(row_ => row_.map(value => Math.sign(det) * value));
      const cos = (rot[0][0] + rot[1][1] + rot[2][2] - 1) / 2;
      if (cos > 0.999) continue;
      const columns = [0, 1, 2].map(j => new THREE.Vector3(...[0, 1, 2].map(i => rot[i][j] + rot[j][i] - (i === j ? 2 * cos : 0))));
      const axis = columns.reduce((best, column) => (column.lengthSq() > best.lengthSq() ? column : best)).normalize();
      const f = axis.applyMatrix3(toFractional);
      const largest = Math.max(Math.abs(f.x), Math.abs(f.y), Math.abs(f.z));
      let indices = null;
      for (let k = 1; k <= 12 && !indices; k++) {
        const scaled = [f.x, f.y, f.z].map(value => (k * value) / largest);
        if (scaled.every(value => Math.abs(value - Math.round(value)) < 2e-3)) indices = scaled.map(Math.round);
      }
      if (!indices) continue;
      const divisor = indices.reduce((g, value) => { let [m, n] = [Math.abs(g), Math.abs(value)]; while (n) [m, n] = [n, m % n]; return m; }, 0);
      indices = indices.map(value => value / divisor);
      if (indices.find(value => value !== 0) < 0) indices = indices.map(value => -value);
      found.set(indices.join(','), indices);
    }
    const order = indices => [indices.reduce((sum, value) => sum + Math.abs(value), 0), ...indices.map(value => -Math.abs(value)), ...indices.map(value => -value)];
    directions.push(...[...found.values()].sort((p, q) => {
      const [kp, kq] = [order(p), order(q)];
      const n = kp.findIndex((value, i) => value !== kq[i]);
      return n === -1 ? 0 : kp[n] - kq[n];
    }));
  }
  if (directions.length) {
    groupBox(viewing, 'Crystal Symmetry Directions').append(control('div', { className: 'side-axes' }, directions.map(indices => {  // (in a box of their own, as the structure's)
      const name = `[${indices.map(value => (value < 0 ? `${-value}̄` : `${value}`)).join('')}]`;
      return action(name, () => {
        uvw.forEach((input, n) => { input.value = indices[n]; });
        lookDown(cellVector(indices));
      }, `View along ${name}`);
    })));
  }

  // Save as Default and Reset All at the sidebar's foot (U4, U11): the display choices kept for every later file, and
  // every setting here, the selection, the key and the view as they began, what was saved left as it is.
  const asSaid = () => {  // the drawing as the settings say
    widths();
    styleLines();
    stage.style.setProperty('--bz-point-scale', String(pointScale()));
    stage.style.setProperty('--bz-label-scale', String(settings.labelSize));
    marks.forEach(paint);
    showPeaks();
    showNeighbours();
    showLattice();
    showLines();
  };
  const keep = action('Save as Default', () => {
    remember('zone', Object.fromEntries(STYLE.map(key => [key, settings[key]])));
    remember('save', saving.choices());
    keepNotation();
    keep.textContent = 'Saved';
    setTimeout(() => { keep.textContent = 'Save as Default'; }, 1200);
  }, 'Start every file with these display choices');
  displayPage.append(control('div', { className: 'side-foot' }, [keep, action('Reset All', () => {
    saving.reset();
    setNotation('international');
    Object.assign(settings, DEFAULTS);
    resets.forEach(back_ => back_());
    selection = [];
    starShown = false;
    selectMode = 'default';
    showMode();
    spin(false);
    widths();
    styleLines();
    stage.style.setProperty('--bz-point-scale', String(pointScale()));
    stage.style.setProperty('--bz-label-scale', String(settings.labelSize));
    camera = ortho;
    projections.forEach(button => button.classList.toggle('active', button.dataset.bzProjection === 'orthographic'));
    zoomBefore = null;
    peakFit = null;
    showPeaks();
    showNeighbours();
    cancelAnimationFrame(zoomFrame);
    restart();
    showLattice();
    showLines();
    marks.forEach(paint);
    showSelection();
  })]));
  asSaid();  // (the defaults too: the labels', the points' and the lines' are not the drawing's own)
  bottomSheet(aside, { signal });  // (on a phone)

  // The Stars page: a card for each star of Q, numbered as the key numbers them: its little co-group, then its arms,
  // each with its coordinates and the structure's weight there (a moment's size at that arm, and its share of the
  // order); the arms without weight are grey. Clicking an arm chooses its point in the drawing.
  const arms = [];
  starsPage.innerHTML = stars.map((star, n) => {
    const first = star.find(arm => arm.present) ?? star[0];
    const cogroup = zone.describe(first.at).cogroup;
    const name = `<span class="bz-tip-name"><span class="q">Q</span>${numbered ? `<sub class="q">${n + 1}</sub>` : ''}</span>`;
    const head = `<div class="side-card-head"><span>${name}</span><span class="muted">${cogroup ? pointGroupHtml(katex, cogroup) : ''}</span></div>`;
    const rows = star.map(arm => {
      arms.push(arm);
      const weight = arm.weight != null ? `<td class="r">${arm.weight.toFixed(2)} μ<sub>B</sub></td><td class="r">${(100 * arm.share).toFixed(1)}%</td>` : '<td class="r">–</td><td class="r">–</td>';
      return `<tr data-arm="${arms.length - 1}"${arm.present ? '' : ' class="open"'}><td>${tex(kTex(arm.label, arm.conventional))}</td>${weight}</tr>`;
    });
    return `<div class="side-card bz-star">${head}<table class="side-table"><thead><tr><th>Arm</th><th class="r">Weight</th><th class="r">Share</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }).join('');
  starsPage.addEventListener('click', event => {
    const tr = event.target.closest('tr[data-arm]');
    const arm = tr && arms[Number(tr.dataset.arm)];
    const mark = arm && marks.find(each => each.items.some(item => item.source?.conventional === arm.conventional && item.image === 0));
    if (!mark) return;
    selection = [mark];
    starShown = false;
    showSelection();
  });
  describe();

  const observer = new ResizeObserver(() => resize());
  observer.observe(stage);
  aside.querySelectorAll('.side-page').forEach(splitPage);  // (the Zone page's selection in a pane of its own)
  sideHandle(panel);
  reset();
  return {
    resize,
    image,
    dispose() {
      observer.disconnect();
      still();
      spin(false);
      cancelAnimationFrame(dimFrame);
      cancelAnimationFrame(zoomFrame);
      clearTimeout(tipTimer);
      for (const thing of owned) thing.dispose?.();
      for (const line of [front, back]) line.geometry.dispose();
      renderer.dispose();
    },
  };
}
