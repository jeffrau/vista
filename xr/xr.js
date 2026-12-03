// vista in a headset (WEBXR-PLAN.md; the user's: kept apart from vista's code). xr/index.html is the start page itself
// (tools/xr-page.mjs writes it) with this module besides. It changes nothing of vista's; it reaches what it needs from
// outside: the structure viewer's renderer and scene from its own renders (three.js is the same module, by the import
// map), and the page's own DOM and events.
// X0, the room: Enter VR in the viewer's head (or Enter AR: the room left out, the real one seen through the headset's
// cameras); the scene the view draws stands in the room at table size, drawn every
// frame by the session; a controller's grip takes hold of it, to move and turn it; the headset's own exit ends it, and
// the page is as it was.
// X1, the panel: the rest of the page (the sidebar and its pages, the foot's legend and switches; the head's tools are
// the 2D view's, and are left out) laid out as one column to its whole height and drawn (xr/panel.js) in bands on a
// floating panel to the left, which shows a window onto it, the bar, the tabs and the Symmetry page's player fixed
// above; the grip moves it as it moves the crystal. A controller's ray on it is the mouse: the trigger is clicking
// (held, dragging), the thumbstick moves the window. The page's animation frames run on the session's.
// X2, pointing into the crystal: the ray off the panel is the mouse on the view. The viewer's own camera is held along
// the ray (and given back as it was), and the view's canvas, laid out out of sight, gets the mouse at its middle: so
// vista picks what the ray meets as it picks under the mouse (an atom, a bond, an element), its card drawn beside the
// ray's point, and the trigger chooses an atom as a click does. Operations chosen on the panel play in the room.
// X3, the Brillouin zone: turned to on the bar (or the panel's own), the zone's scene stands in the room in the
// crystal's place, held and scaled as it is; its points and their letters (HTML over the zone's 2D view) as sprites at
// their places, from the zone made again by vista's own modules and paired with the view's own marks, so that what the
// panel shows or hides there is shown or hidden here; the trigger near a point chooses it and shows its card.
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { drawPage, forget, startDrawing } from './panel.js';
import './stay.js';
import { brillouinZone } from '../src/kspace/zone.js';
import { propagationVectors } from '../src/kspace/wavevectors.js';  // (its links and forms to the headset's pages: the user's, "if we start in VR, we stay in VR")

const SIZE = 0.6;  // m: the crystal's largest extent in the room
const AHEAD = 0.65, BELOW = 0.25;  // m: its middle, from the eyes as the session starts (seated or standing)
const PLACE = new THREE.Vector3(0, 1.3, -AHEAD);  // m: until the headset is first seen (from the floor: local-floor)
const VIEWER = '.viewer:not(.bz, .tv)';  // (the structure's, not the zone's or the group tables')
const COLUMN = [400, 640];  // px: the panel, its bar (Exit VR) the first BAR of it
const BAR = 40;  // px
const PX = 0.0015;  // m to the px: the column 60 by 96 cm
const SHARP = 2;  // the panel's pixels to the px
const PANEL_AWAY = 0.72, PANEL_TURN = 48 * Math.PI / 180;  // m, rad: its middle from the eyes, to the left
const STILL = 2;  // px: the pointer's moves less than this, the hand's tremor, not told to the page
const POINTING = 6;  // frames: the dot where the ray meets the crystal placed at most once in so many (12 times a second at 72),
// and only where the hand has moved (3 mm, or half a degree)
// The headset's pixels to the screen's (fewer, faster): a Quest 1 (its browser's name for it: "Quest)") has half a
// Quest 2's power.
const FRAMEBUFFER = /Quest\)/.test(navigator.userAgent) ? 0.7 : 0.9;
const SCROLL = 1400;  // px a second, the thumbstick pushed all the way (as the square of the push: a little, slowly)
const GROUNDS = [['White', 0xffffff, 0xc4c4c4], ['Grey', 0x9a9a9a, 0x7c7c7c], ['Black', 0x161616, 0x3c3c3c]];  // name, sky, floor's lines
const GROUND_KEY = 'vista-xr-ground';
const TAG = 0.028;  // a label's height in the room, to its distance from the eyes (1.6°, one size to the eye)
const STRETCH = 12;  // the crystal's scale by both hands, at most this much larger or smaller than at first

// The structure viewer's renderer and scene, seen as it renders: its main render, of the whole drawing (the triad's
// corner is scissored, the common origin's drawn in a corner's viewport). A renderer's render is its own (three.js makes
// it in its constructor), but a scene's onBeforeRender is its class's, and is handed the renderer: so each renderer is
// found there, and its render wrapped. While a session draws, the viewer's own renders are skipped: the session draws
// its scene every frame, and the viewer's corners are the screen's.
let seen = null;  // { renderer, scene, camera }
let seenZone = null;  // the zone's, likewise (X3)
let room = null;  // the session, while it lasts
let drawing = false;
const renders = new WeakMap();  // renderer -> its own render
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (!renders.has(renderer)) {
    const own = renderer.render;
    renders.set(renderer, own);
    // (the zone's renders too, once its scene is in the room)
    renderer.render = (scene, camera) => (room && (renderer === room.renderer || renderer === room.zoneRenderer) && !drawing ? undefined : own.call(renderer, scene, camera));
  }
  const zone = renderer.domElement.closest('.viewer.bz');
  if (drawing || renderer.getScissorTest() || !(zone || renderer.domElement.closest(VIEWER))) return;
  // (the whole drawing's: the common origin's sphere is drawn in a corner's viewport)
  renderer.getViewport(viewport);
  renderer.getSize(size);
  if (!(viewport.x === 0 && viewport.y === 0 && viewport.z === size.x && viewport.w === size.y)) return;
  if (zone) seenZone = { renderer, scene: this, camera }; else seen = { renderer, scene: this, camera };
};
const viewport = new THREE.Vector4(), size = new THREE.Vector2();

// The extent of what the scene draws (its visible meshes and lines), in its own frame (Å).
function extent(scene) {
  const box = new THREE.Box3(), part = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    if (!(object.isMesh || object.isLine || object.isPoints) || !object.geometry) return;
    if (object.isInstancedMesh) {
      if (!object.count) return;
      object.computeBoundingBox();
      part.copy(object.boundingBox);
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      part.copy(object.geometry.boundingBox);
    }
    if (!part.isEmpty()) box.union(part.applyMatrix4(object.matrixWorld));
  });
  return box;
}

// The page in a session: the face shown (the viewer's, the zone's, the group tables') one column at the window's
// corner, as tall as it is, so that nothing in it scrolls (the panel's window moves over it: makePanel), its top set as
// the window moves; the 3D stage and the head's tools out of it (the structure's stage out of sight, square, to be
// pointed into: X2), the faces not shown out of sight as well. The head fixed above it: the bar, the face's tabs, and
// the player, the stage's, while the Symmetry page shows it (the user's: "the play, pause, stop, record… needs to be
// there"), each where the one above it ends (--xr-tabs, --xr-player); the legend and switches at the column's foot.
const STAGE = 600;  // px
const SESSION_STYLE = `
body.xr-session .turning { position: fixed !important; left: 0; width: ${COLUMN[0]}px; height: auto !important; min-height: 0 !important;
  display: block !important; flex: none !important; z-index: 40; }
body.xr-session .viewer-labels { display: none !important; }
.xr-bar { position: fixed; left: 0; top: var(--xr-top, 0px); width: ${COLUMN[0]}px; height: ${BAR}px; box-sizing: border-box; z-index: 41; display: flex;
  align-items: center; gap: 6px; padding: 0 10px; background: var(--light); border-radius: var(--radius-box) var(--radius-box) 0 0; }
.xr-bar .viewer-tools { flex: none; }
.xr-bar .viewer-tools button { padding: 0 7px; font-size: var(--text); white-space: nowrap; }
.xr-bar .viewer-tools[role="group"] { margin-left: auto; }
body.xr-session .turning > .face.shown { position: relative !important; inset: auto !important; display: flex !important; flex-direction: column; gap: 8px;
  height: auto !important; min-height: 0 !important; flex: none !important; padding-bottom: 12px; }
body.xr-session .turning > .face:not(.shown) { position: fixed !important; inset: auto !important; left: -${4 * STAGE}px; top: ${2 * STAGE + 40}px; width: ${COLUMN[0]}px;
  height: auto !important; }
body.xr-session .turning > .face > .viewer-stage, body.xr-session .turning > .face > .side-width { display: none !important; }
body.xr-session .turning > .face:not(.bz, .tv) > .viewer-stage { display: block !important; position: fixed !important; left: -${4 * STAGE}px; top: 0;
  width: ${STAGE}px; height: ${STAGE}px; }
body.xr-session .turning > .face:not(.bz, .tv) > .viewer-head { display: none !important; }
body.xr-session .turning > .face.bz > .viewer-stage { display: block !important; position: fixed !important; left: -${4 * STAGE}px; top: ${STAGE + 20}px;
  width: ${STAGE}px; height: ${STAGE}px; }
body.xr-session .turning > .face.bz > .viewer-head > .viewer-tools:not(:first-child) { display: none !important; }
body.xr-session .turning > .face > .viewer-side { flex: none !important; height: auto !important; max-height: none !important; min-height: 0 !important;
  overflow: visible !important; width: auto !important; max-width: none !important; scrollbar-gutter: auto !important; }
body.xr-session .turning > .face > .viewer-side > .side-page { flex: none !important; }
body.xr-session .turning > .face > .viewer-side > .side-page > .side-pane { flex: none !important; height: auto !important; overflow: visible !important;
  scrollbar-gutter: auto !important; }
body.xr-session .turning > .face .side-split { display: none !important; }
body.xr-session .turning > .face .side-pane-top > .side-section > summary { position: static !important; }
body.xr-session .turning > .face.shown > .viewer-side > .side-tabs:not(.sheet-only) { position: fixed !important; left: 0; top: var(--xr-tabs, ${BAR}px);
  width: ${COLUMN[0]}px; box-sizing: border-box; margin: 0 !important; z-index: 41; }
body.xr-session .turning > .face.shown > .viewer-stage > .viewer-player:not([hidden]) { position: fixed !important; left: 0 !important; right: auto !important;
  bottom: auto !important; top: var(--xr-player, ${2 * BAR}px); width: ${COLUMN[0]}px; box-sizing: border-box; padding: 0 12px 8px;
  background: var(--paper); z-index: 41; }
body.xr-session .turning > .face > .viewer-foot { flex-wrap: wrap; }`;

// The crystal's materials made lighter in a session (the user's: a Quest's frames were "choppy"): the polyhedra's
// glossy faces (physical: clear coat, reflections, each drawn twice) as plain Lambert, their colour, opacity and sides
// kept; given back, as the session left them, when it ends. Looked for again as the view rebuilds.
const lighter = new WeakMap();  // heavy material -> its light stand-in
function lighten(scene) {
  scene.traverse(object => {
    const heavy = object.material;
    if (!heavy?.isMeshPhysicalMaterial) return;
    let light = lighter.get(heavy);
    if (!light) {
      light = new THREE.MeshLambertMaterial({ color: heavy.color, flatShading: heavy.flatShading, side: heavy.side });
      light.userData = { ...heavy.userData, heavy };
      lighter.set(heavy, light);
    }
    Object.assign(light, { opacity: heavy.opacity, transparent: heavy.transparent, depthWrite: heavy.depthWrite });
    object.material = light;
  });
}
// The page's Floor (its disc, userData.floor) shown or left out, as the session begins and ends.
function floorsShown(scene, shown) {
  scene.traverse(object => { if (object.userData.floor) object.visible = shown; });
}
function unlighten(scene) {
  scene.traverse(object => {
    const heavy = object.material?.userData?.heavy;
    if (!heavy) return;
    Object.assign(heavy, { opacity: object.material.opacity, transparent: object.material.transparent, depthWrite: object.material.depthWrite });
    heavy.needsUpdate = true;
    object.material = heavy;
  });
}

// The page's animation frames, on the session's where the page's stop while it runs (a headset pauses them; an emulated
// one runs its own frames on them, so they are left alone while they come). Stopped: none for 0.3 s while the session
// has drawn twenty frames of its own. The time alone will not do: where the session's frames run on the page's, a
// hitch of 0.3 s (a first frame's shaders) looked like a stop, the page's frames were put on the session's, and each
// then waited for the other (the session stood still at its sixth frame, one test run in four).
const pageFrame = window.requestAnimationFrame.bind(window), pageCancel = window.cancelAnimationFrame.bind(window);
const waiting = new Map();
let lastFrame = 0, routed = false, pageBeat = 0, sinceBeat = 0;
function heartbeat() {
  pageBeat = performance.now();
  sinceBeat = 0;
  if (room) pageFrame(heartbeat);
}
function routeFrames(on) {
  if (on === routed) return;
  routed = on;
  if (on) {
    window.requestAnimationFrame = callback => { waiting.set(--lastFrame, callback); return lastFrame; };
    window.cancelAnimationFrame = id => { if (!waiting.delete(id)) pageCancel(id); };
    return;
  }
  window.requestAnimationFrame = pageFrame;
  window.cancelAnimationFrame = pageCancel;
  const left = [...waiting.values()];
  waiting.clear();
  for (const callback of left) pageFrame(callback);
}
// The page's timers likewise, where they lag while a session runs (a page out of sight has its timers held back, to a
// second or more: the user's, the panel answering "seconds later, if at all"): a probe each second; late by more than
// a quarter of a second, the page's timers run on the session's frames until it ends.
const pageTimeout = window.setTimeout.bind(window), pageClearTimeout = window.clearTimeout.bind(window);
const pageInterval = window.setInterval.bind(window), pageClearInterval = window.clearInterval.bind(window);
const timers = new Map();
let lastTimer = 0, timed = false, probing = null;
function routeTimers(on) {
  if (on === timed) return;
  timed = on;
  if (on) {
    window.setTimeout = (callback, delay = 0, ...args) => { timers.set(--lastTimer, { callback, args, at: performance.now() + (Number(delay) || 0) }); return lastTimer; };
    window.setInterval = (callback, delay = 0, ...args) => {
      const every = Math.max(4, Number(delay) || 0);
      timers.set(--lastTimer, { callback, args, at: performance.now() + every, every });
      return lastTimer;
    };
    window.clearTimeout = window.clearInterval = id => { if (!timers.delete(id)) { pageClearTimeout(id); pageClearInterval(id); } };
    return;
  }
  Object.assign(window, { setTimeout: pageTimeout, setInterval: pageInterval, clearTimeout: pageClearTimeout, clearInterval: pageClearInterval });
  const now = performance.now();
  for (const { callback, args, at, every } of timers.values()) {
    if (typeof callback !== 'function') continue;
    if (every) pageInterval(callback, every, ...args); else pageTimeout(callback, Math.max(0, at - now), ...args);
  }
  timers.clear();
}
function runTimers() {
  const now = performance.now();
  for (const [id, timer] of timers) {
    if (timer.at > now) continue;
    if (timer.every) timer.at = now + timer.every; else timers.delete(id);
    try { if (typeof timer.callback === 'function') timer.callback(...timer.args); } catch (error) { console.error(error); }
  }
}
function probeTimers() {
  if (timed || probing !== null) return;
  const asked = performance.now();
  probing = pageTimeout(() => {
    probing = null;
    if (room && performance.now() - asked > 250) routeTimers(true);
  }, 0);
}

function runFrames(now) {
  const due = [...waiting.values()];
  waiting.clear();
  for (const callback of due) {
    try { callback(now); } catch (error) { console.error(error); }
  }
}

// The pointer: the page sees a mouse where the ray meets the panel. Its events as a mouse's (pointerType 'mouse',
// vista's hover cards asking for that): over, out, enter and leave as it crosses elements, move, down, up and click.
const pointer = { target: null, x: 0, y: 0, buttons: 0, down: null, downAt: null };
function fire(type, target, x, y, related = null, kind = 'mouse', buttons = pointer.buttons) {
  const bubbles = !/enter|leave/.test(type);
  const init = { bubbles, cancelable: bubbles, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y,
    button: /down|up|click/.test(type) ? 0 : type.startsWith('pointer') ? -1 : 0, buttons, relatedTarget: related,
    pointerId: kind === 'mouse' ? 1 : 2, pointerType: kind, isPrimary: true, width: 1, height: 1, pressure: buttons ? 0.5 : 0 };
  target.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, init) : new MouseEvent(type, init));
}
const chain = node => { const list = []; for (; node; node = node.parentElement) list.push(node); return list; };
function point(at) {  // at: { x, y, target } on the page, or null (the ray off the panel)
  const next = at?.target ?? null, previous = pointer.target;
  const [x, y] = at ? [at.x, at.y] : [pointer.x, pointer.y];
  if (next !== previous) {
    const was = chain(previous), now = chain(next);
    if (previous) {
      fire('pointerout', previous, x, y, next);
      fire('mouseout', previous, x, y, next);
      for (const node of was.filter(node => !now.includes(node))) { fire('pointerleave', node, x, y, next); fire('mouseleave', node, x, y, next); }
    }
    if (next) {
      fire('pointerover', next, x, y, previous);
      fire('mouseover', next, x, y, previous);
      for (const node of now.filter(node => !was.includes(node)).reverse()) { fire('pointerenter', node, x, y, previous); fire('mouseenter', node, x, y, previous); }
    }
    pointer.target = next;
  }
  if (at && (next !== previous || at.moved || Math.abs(at.x - pointer.x) >= STILL || Math.abs(at.y - pointer.y) >= STILL)) {
    fire('pointermove', next, at.x, at.y);
    fire('mousemove', next, at.x, at.y);
    if (isSlider(pointer.down)) slide(pointer.down, at.x);  // (a slider held: it follows the ray, wherever on the panel)
  }
  if (at && (next !== previous || at.moved || Math.abs(at.x - pointer.x) >= STILL || Math.abs(at.y - pointer.y) >= STILL)) { pointer.x = at.x; pointer.y = at.y; }
}
// A slider (the browser's own, which takes no made-up events): set from where the ray is along it, as a drag would,
// the page told ('input' as it moves, 'change' as it is let go). The user's: in the headset, "sliders… don't work".
function slide(input, x) {
  const box = input.getBoundingClientRect(), knob = Math.min(8, box.height / 2);
  const [min, max, step] = [Number(input.min || 0), Number(input.max || 100), input.step === 'any' ? 0 : Number(input.step || 1)];
  let value = min + (max - min) * Math.min(1, Math.max(0, (x - box.left - knob) / Math.max(1, box.width - 2 * knob)));
  if (step) value = Math.min(max, Math.max(min, min + Math.round((value - min) / step) * step));
  if (String(value) === input.value || Number(input.value) === value) return;
  input.value = String(value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  room?.panel.change(input);
}
const isSlider = el => el instanceof HTMLInputElement && el.type === 'range';

function press() {
  if (!pointer.target) return;
  pointer.buttons = 1;
  pointer.down = pointer.target;
  pointer.downAt = [pointer.x, pointer.y];
  if (isSlider(pointer.down)) slide(pointer.down, pointer.x);
  fire('pointerdown', pointer.target, pointer.x, pointer.y);
  fire('mousedown', pointer.target, pointer.x, pointer.y);
}
function release() {
  if (!pointer.down) return;
  const down = pointer.down, at = pointer.target ?? down;
  if (isSlider(down)) {  // (a slider let go: its change told, and no click)
    pointer.buttons = 0;
    pointer.down = null;
    fire('pointerup', at, pointer.x, pointer.y);
    down.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  pointer.buttons = 0;
  pointer.down = null;
  fire('pointerup', at, pointer.x, pointer.y);
  fire('mouseup', at, pointer.x, pointer.y);
  // (a click where it was pressed, the ray not gone far: a hand is not as still as a mouse)
  const near = pointer.downAt && Math.hypot(pointer.x - pointer.downAt[0], pointer.y - pointer.downAt[1]) < 16;
  if (pointer.target && (pointer.target === down || down.contains(pointer.target) || pointer.target.contains(down))) fire('click', pointer.target, pointer.x, pointer.y);
  else if (near && down.isConnected) fire('click', down, pointer.x, pointer.y);
}
// A box that scrolls in the panel (a menu's list, a list with a height of its own), from an element in it, or null: the
// column itself does not scroll, the panel's window moves over it.
function scroller(target, within) {
  for (let node = target; node && within(node); node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

// The deepest element at a point of the page where the browser's own hit test does not reach (outside the window, which
// may be shorter than the panel): its box holding the point, its later children over its earlier.
function deepest(el, x, y) {
  const box = el.getBoundingClientRect();
  const inside = x >= box.left && x < box.right && y >= box.top && y < box.bottom;
  if (!inside && box.width * box.height > 0) return null;
  const style = getComputedStyle(el);
  if (style.display === 'none') return null;
  if (!(el instanceof SVGElement)) {
    for (let i = el.children.length - 1; i >= 0; i--) {
      const found = deepest(el.children[i], x, y);
      if (found) return found;
    }
  }
  return inside && style.visibility === 'visible' && style.pointerEvents !== 'none' ? el : null;
}

const transparent = colour => !colour || colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour);

// The panel (the user's, of the headset: scrolling it was "incredibly slow… completely unusable"). The column, laid out
// to its whole height (SESSION_STYLE), is drawn in bands of BAND px, each on a texture of its own (SLOTS of them, the
// bands about the window), a few a frame (BUDGET), those in view first; the panel shows a window onto it, which the
// thumbstick moves, so that nothing is drawn again to scroll. A band is drawn a few elements at a time, so that no
// frame waits for a whole one. The column is moved up as the window moves down (between bands, or at once for a
// click), so that what the window shows is where the page has it (its clicks, and the cards and lists that open
// there). Fixed above the
// window, the head (the bar, the tabs, the player); over it all, whatever opens over the page (a card, a menu's list)
// where it opens: both on a plane in front, drawn again in parts where they change. Where the page changes, the bands
// it is in are drawn again; where its layout moves (its sections', panes', tables' boxes), all from there down.
const BAND = 128;  // px
const SLOTS = 12;  // the bands drawn about the window (1536 px of the column)
const FRONT = [560, 800];  // px: the head and what opens over the page (a menu's list may hang past the column)
const BUDGET = 4;  // ms a frame for drawing bands
// (the column's main boxes, whose moves are its layout's: the face's parts, its page's and panes' parts, and the
// sections' parts; a few dozen, found at once)
const PAGE = ':scope > .viewer-side > .side-page:not([hidden])';
const LAYOUT = `:scope > *, ${PAGE} > *, ${PAGE} > .side-pane > *, ${PAGE} .side-section > *`;
const SCROLLS = '.inter-members-scroll, .side-scroll';  // (the column's own boxes that scroll)
function makePanel(renderer, bar) {
  const group = new THREE.Group();
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  // (smaller in the eye than its pixels: its smaller copies, and drawn sharp seen aslant, so that its text reads; its top
  // row the canvas's first, the planes' uvs turned to match, so that a part's place is its place)
  const textureOf = canvas => Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, flipY: false });
  const plane = () => {
    const geometry = new THREE.PlaneGeometry(1, 1), uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    return geometry;
  };
  const page = getComputedStyle(document.body).backgroundColor, ground = transparent(page) ? '#ffffff' : page;
  // The window: the page's ground behind it (where a band is not drawn yet), the bands in it.
  const backing = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(ground), toneMapped: false }));
  group.add(backing);
  const slots = Array.from({ length: SLOTS }, () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: COLUMN[0] * SHARP, height: BAND * SHARP });
    const texture = textureOf(canvas);
    const mesh = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    mesh.visible = false;
    group.add(mesh);
    return { canvas, texture, mesh, band: -1, valid: false };
  });
  // The front: the head and what opens over the page, the rays met here.
  const front = Object.assign(document.createElement('canvas'), { width: FRONT[0] * SHARP, height: FRONT[1] * SHARP });
  const frontTexture = textureOf(front), frontSource = new THREE.Texture(front);
  const mesh = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: frontTexture, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.scale.set(FRONT[0] * PX, FRONT[1] * PX, 1);
  mesh.position.set(FRONT[0] * PX / 2, -FRONT[1] * PX / 2, 0.001);
  group.add(mesh);
  const panel = { group, mesh, slots, front, frontTexture, turning: null, topWas: '', face: null, page: null, heads: [bar], popups: [], head: BAR,
    shift: 0, scroll: 0, content: 0, layout: [], scrolls: new WeakMap(), changed: new Set(), alone: new Set(), dirty: true, frontWhole: true,
    complete: false, uploaded: false, drawn: 0, parts: 0, fronts: 0, scrollers: new Map(), found: -Infinity, cost: { band: 0, worst: 0, frame: 0 } };
  panel.contains = node => Boolean(panel.face?.contains(node) || panel.heads.some(el => el.contains(node)) || panel.popups.some(p => p.el.contains(node)));
  const inFront = node => panel.heads.some(el => el.contains(node)) || panel.popups.some(p => p.el.contains(node));
  panel.change = (node, alone = false) => {  // (an element, or a text's, changed: its part drawn again, and its parent's
    // unless alone: a box scrolled)
    const element = node instanceof Element ? node : node?.parentElement;
    if (!element || element instanceof HTMLCanvasElement) return;
    panel.changed.add(element);
    if (alone) panel.alone.add(element);
    panel.dirty = true;
  };
  // (an icon loaded since: all of it drawn again)
  const again = panel.again = () => {
    for (const slot of slots) slot.valid = false;
    panel.complete = false;
    panel.frontWhole = panel.dirty = true;
  };
  const span = () => COLUMN[1] - panel.head;  // px: the window's height
  // The band being drawn (a few elements a frame): { band, slot, drawing, spent }; begun again where the page changes
  // in it, but drawn to its end, as the page is then, after two such (a part that changes each frame).
  let job = null;
  const restarts = new Map();  // band -> how many times its drawing was begun again
  const drop = () => {
    job?.drawing.stop();
    job = null;
  };
  const invalidate = (from, to = Infinity) => {  // (px of the column)
    for (const slot of slots) if (slot.band >= 0 && (slot.band + 1) * BAND > from && slot.band * BAND < to) slot.valid = false;
    if (job && (job.band + 1) * BAND > from && job.band * BAND < to) {
      if ((restarts.get(job.band) ?? 0) < 2) { restarts.set(job.band, (restarts.get(job.band) ?? 0) + 1); drop(); } else job.stale = true;
    }
    panel.complete = false;
  };
  // The column where the window shows it (its top in the page, so that the page's places are the panel's): moved
  // between bands (a band's drawing is of the page where it was), or at once, where a click needs it (`now`).
  panel.align = (now = false) => {
    if (!panel.turning) return;
    const top = `${panel.head - panel.shift - panel.scroll}px`;
    if (panel.turning.style.top === top) return;
    if (job && !now) return;
    drop();
    panel.turning.style.top = top;
  };
  // The bands' planes in the window, each cut to it; the column moved to it.
  panel.place = () => {
    panel.align();
    if (!panel.turning) return;
    const h = span(), first = Math.floor(panel.scroll / BAND), last = Math.floor((panel.scroll + h - 0.01) / BAND);
    backing.scale.set(COLUMN[0] * PX, h * PX, 1);
    backing.position.set(COLUMN[0] * PX / 2, -(panel.head + h / 2) * PX, 0);
    for (const slot of slots) {
      const b = slot.band;
      slot.mesh.visible = b >= first && b <= last;
      if (!slot.mesh.visible) continue;
      const y0 = Math.max(b * BAND, panel.scroll), y1 = Math.min((b + 1) * BAND, panel.scroll + h);
      slot.mesh.scale.set(COLUMN[0] * PX, Math.max(1e-6, (y1 - y0) * PX), 1);
      slot.mesh.position.set(COLUMN[0] * PX / 2, -(panel.head + (y0 + y1) / 2 - panel.scroll) * PX, 0.0005);
      const uv = slot.mesh.geometry.attributes.uv, v0 = (y0 - b * BAND) / BAND, v1 = (y1 - b * BAND) / BAND;
      if (uv.getY(0) !== v0 || uv.getY(2) !== v1) {
        uv.setY(0, v0);
        uv.setY(1, v0);
        uv.setY(2, v1);
        uv.setY(3, v1);
        uv.needsUpdate = true;
      }
    }
  };
  // The window moved to y (px of the column), within it (a column longer than it was told, as it grows: `content`).
  panel.setScroll = (y, content = panel.content) => {
    const most = Math.max(0, content - span());
    const next = Math.round(Math.min(most, Math.max(0, y)) * SHARP) / SHARP;
    if (next === panel.scroll) return false;
    panel.scroll = next;
    panel.complete = false;
    panel.place();
    return true;
  };
  // An element of the column scrolled into view (the page's own scrollIntoView, while a session runs): the window
  // moved to it, as the browser would scroll a pane.
  panel.reveal = (el, options) => {
    if (!panel.face?.contains(el) || inFront(el)) return false;
    const box = el.getBoundingClientRect(), column = panel.face.getBoundingClientRect();
    if (!box.width && !box.height) return true;
    const [y0, y1, h] = [box.top - column.top, box.bottom - column.top, span()];
    const block = options && typeof options === 'object' ? options.block ?? 'start' : options === false ? 'end' : 'start';
    const y = block === 'center' ? (y0 + y1 - h) / 2 : block === 'end' ? y1 - h
      : block === 'nearest' ? (y0 < panel.scroll ? y0 : y1 > panel.scroll + h ? y1 - h : panel.scroll) : y0;
    panel.setScroll(y, Math.max(panel.content, column.height));
    panel.align(true);  // (the page may place something by it at once: a card, a list)
    return true;
  };
  // The topmost of the panel's elements at a point of the page (client px): the browser's own answer within the window;
  // beyond it, the boxes' own (popups over the head over the column). The column moved to the window first (`now`), or
  // else none while it is not there (for the status alone).
  panel.hit = (x, y, now = true) => {
    if (now) panel.align(true);
    else if (panel.turning?.style.top !== `${panel.head - panel.shift - panel.scroll}px`) return null;
    if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) return document.elementsFromPoint(x, y).find(panel.contains) ?? null;
    for (let i = panel.popups.length - 1; i >= 0; i--) { const found = deepest(panel.popups[i].el, x, y); if (found) return found; }
    for (let i = panel.heads.length - 1; i >= 0; i--) { const found = deepest(panel.heads[i], x, y); if (found) return found; }
    return panel.face ? deepest(panel.face, x, y) : null;
  };
  // Whether a point of the panel (px from its corner) is on it: the column, or what opens over it.
  panel.covers = (px, py) => (px >= 0 && px <= COLUMN[0] && py >= 0 && py <= COLUMN[1])
    || panel.popups.some(({ box }) => px >= box.left && px <= box.right && py - panel.shift >= box.top && py - panel.shift <= box.bottom);
  // (the head's places, as custom properties of the page's body)
  const vars = {};
  const setVar = (name, px) => {
    const text = `${Math.round(px)}px`;
    if (vars[name] === text) return;
    vars[name] = text;
    document.body.style.setProperty(name, text);
  };
  const key = box => `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)}`;
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  // The page looked at again, as it has changed: the head, what opens over the page, the face's page shown, the
  // column's layout and what changed in it; the front drawn again where it changed, the bands marked to be.
  const survey = now => {
    const turning = document.querySelector('.turning'), face = turning?.querySelector(':scope > .face.shown');
    if (!face) return false;
    if (!panel.turning) { panel.turning = turning; panel.topWas = turning.style.top; }
    // (the head where the window has room for it: a window shorter than the panel puts the panel's top above its own)
    const shift = Math.max(0, COLUMN[1] - innerHeight);
    const tabs = face.querySelector(':scope > .viewer-side > .side-tabs:not(.sheet-only)');
    const player = face.querySelector(':scope > .viewer-stage > .viewer-player:not([hidden])');
    setVar('--xr-top', -shift);
    setVar('--xr-tabs', BAR - shift);
    setVar('--xr-player', BAR + (tabs?.offsetHeight ?? 0) - shift);
    const heads = [bar, tabs, player].filter(el => el && el.offsetHeight > 0);
    const head = Math.round(Math.max(...heads.map(el => el.getBoundingClientRect().bottom)) + shift);
    let moved = head !== panel.head || shift !== panel.shift;
    const whole = panel.frontWhole || moved || !same(heads, panel.heads);
    Object.assign(panel, { heads, head, shift });
    // (a card or a menu: placed over the page, and smaller than half the window, not a cover over all of it)
    const popups = [];
    for (const el of document.body.children) {
      if (el === bar || el.hidden || el.contains(turning) || ['MAIN', 'NAV', 'SCRIPT', 'STYLE'].includes(el.tagName)) continue;
      const style = getComputedStyle(el), box = el.getBoundingClientRect();
      if (/fixed|absolute/.test(style.position) && style.display !== 'none' && style.visibility !== 'hidden'
        && box.width > 0 && box.height > 0 && box.width * box.height < innerWidth * innerHeight / 2) popups.push({ el, box, key: key(box) });
    }
    const region = [];
    for (const old of panel.popups) { const now_ = popups.find(p => p.el === old.el); if (!now_ || now_.key !== old.key) region.push(old.box); }
    for (const now_ of popups) { const old = panel.popups.find(p => p.el === now_.el); if (!old || now_.key !== old.key) region.push(now_.box); }
    panel.popups = popups;
    // The face's page: each its own place in the column, kept as another is turned to; a page turned to drawn anew.
    const page = face.querySelector(':scope > .viewer-side > .side-page:not([hidden])') ?? face;
    if (page !== panel.page) {
      if (panel.page) panel.scrolls.set(panel.page, panel.scroll);
      Object.assign(panel, { face, page, scroll: panel.scrolls.get(page) ?? 0, layout: [] });
      drop();
      for (const slot of slots) { slot.band = -1; slot.valid = false; }
      panel.complete = false;
      panel.drawn++;
      moved = true;
    }
    // The column's layout: moved, all from where it moved down drawn again.
    const column = face.getBoundingClientRect(), top = column.top, content = Math.ceil(column.height);
    const layout = [];
    for (const el of face.querySelectorAll(LAYOUT)) {
      const box = el.getBoundingClientRect();
      if (box.width || box.height) layout.push(Math.round(box.top - top), Math.round(box.height), Math.round(box.left), Math.round(box.width));
    }
    let from = content !== panel.content ? Math.min(content, panel.content) : Infinity;
    for (let i = 0; i < Math.max(layout.length, panel.layout.length); i++) {
      if (layout[i] === panel.layout[i]) continue;
      const g = i - (i % 4);
      from = Math.min(from, layout[g] ?? Infinity, panel.layout[g] ?? Infinity);
      break;
    }
    if (from < Infinity) invalidate(from - 4);
    panel.layout = layout;
    if (content !== panel.content) { panel.content = content; moved = true; }
    // What changed: its box (or, gone from view, the nearest box around it), and its parent's unless alone (a box
    // scrolled) or as tall as a page (what moved in it is the layout's); in the front, or the bands it is in.
    const route = (el, box) => {
      if (inFront(el)) region.push(box);
      else if (face.contains(el) && !el.closest('.viewer-stage')) invalidate(box.top - top - 4, box.bottom - top + 4);
    };
    for (const el of panel.changed) {
      forget(el);
      if (!el.isConnected) continue;
      let each = el, box = el.getBoundingClientRect();
      while (each.parentElement && !box.width && !box.height) { each = each.parentElement; box = each.getBoundingClientRect(); }
      route(each, box);
      const up = panel.alone.has(el) ? null : each.parentElement;
      if (up) { const upBox = up.getBoundingClientRect(); if (upBox.height <= 400) route(up, upBox); }
    }
    panel.changed.clear();
    panel.alone.clear();
    if (whole || region.length) drawFront(whole ? null : region);
    panel.frontWhole = false;
    if (moved && !panel.setScroll(panel.scroll)) panel.place();
    // (the boxes that scroll, found again as the layout moves: their places watched each frame, so that a scroll by
    // any hand, the page's own, is drawn though a page not drawn tells none)
    if ((from < Infinity || region.length) && now - panel.found > 500) {
      panel.found = now;
      panel.scrollers.clear();
      const boxes = [...face.querySelectorAll(SCROLLS)];
      for (const { el } of popups) boxes.push(el, ...el.querySelectorAll('*'));
      for (const el of boxes) {
        if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) panel.scrollers.set(el, [el.scrollLeft, el.scrollTop]);
      }
    }
    return true;
  };
  // The front drawn again, in `boxes` (client px) or whole, and sent to the headset: that part alone, or whole.
  const drawFront = boxes => {
    const roots = [...panel.heads, ...panel.popups.map(p => p.el)];
    const rect = { left: 0, top: -panel.shift, width: FRONT[0], height: FRONT[1] };
    let area = null;
    if (boxes) {
      const x0 = Math.max(0, Math.min(...boxes.map(b => b.left)) - 4), y0 = Math.max(rect.top, Math.min(...boxes.map(b => b.top)) - 4);
      const x1 = Math.min(FRONT[0], Math.max(...boxes.map(b => b.right)) + 4), y1 = Math.min(rect.top + FRONT[1], Math.max(...boxes.map(b => b.bottom)) + 4);
      if (x1 <= x0 || y1 <= y0) return;
      // (in whole pixels of the canvas, so that the copy and the drawing agree)
      const [a, b, c, d] = [Math.floor(x0 * SHARP), Math.floor((y0 - rect.top) * SHARP), Math.ceil(x1 * SHARP), Math.ceil((y1 - rect.top) * SHARP)];
      area = { left: a / SHARP, top: rect.top + b / SHARP, width: (c - a) / SHARP, height: (d - b) / SHARP, pixels: [a, b, c, d] };
    }
    const t0 = performance.now();
    drawPage(front, roots, rect, SHARP, again, area);
    panel.cost.front = Math.max(panel.cost.front ?? 0, performance.now() - t0);
    if (area && panel.uploaded) {
      const [a, b, c, d] = area.pixels;
      renderer.copyTextureToTexture(frontSource, frontTexture, new THREE.Box2(new THREE.Vector2(a, b), new THREE.Vector2(c, d)), new THREE.Vector2(a, b));
    } else {
      frontTexture.needsUpdate = true;
      panel.uploaded = true;
    }
    panel.fronts++;
  };
  panel.watchScrolls = () => {
    for (const [el, [left, top]] of panel.scrollers) {
      if (el.scrollLeft === left && el.scrollTop === top) continue;
      panel.scrollers.set(el, [el.scrollLeft, el.scrollTop]);
      panel.change(el, true);
    }
  };
  // The next band to draw: those in the window first, from its top, then those about it, nearest first; -1, none.
  const nextBand = () => {
    const h = span(), first = Math.floor(panel.scroll / BAND), last = Math.floor((panel.scroll + h - 0.01) / BAND);
    const end = Math.ceil(panel.content / BAND) - 1, spare = Math.floor((SLOTS - (last - first + 1)) / 2);
    for (let b = first; b <= last; b++) { const slot = slots[b % SLOTS]; if (slot.band !== b || !slot.valid) return b; }
    for (let k = 1; k <= spare; k++) {
      for (const b of [last + k, first - k]) {
        if (b < 0 || b > end) continue;
        const slot = slots[b % SLOTS];
        if (slot.band !== b || !slot.valid) return b;
      }
    }
    return -1;
  };
  // Each frame: the page looked at again if it changed, then bands drawn for BUDGET ms, each sent to the headset as it
  // is done.
  panel.update = now => {
    const started = performance.now();
    try { work(now); } finally {
      const spent = performance.now() - started;  // (the panel's part of a frame, ms: for the tests)
      panel.cost.frame = Math.max(panel.cost.frame, spent);
    }
  };
  const work = now => {
    if (panel.dirty) {
      panel.dirty = false;
      const t0 = performance.now();
      const ok = survey(now);
      panel.cost.survey = Math.max(panel.cost.survey ?? 0, performance.now() - t0);
      if (!ok) return;
    }
    if (!panel.face || (panel.complete && !job)) return;
    const deadline = performance.now() + BUDGET;
    let drew = 0;
    for (;;) {
      if (!job) {
        const b = nextBand();
        if (b < 0) { panel.complete = true; break; }
        if (performance.now() > deadline) break;
        panel.align();
        const top = panel.face.getBoundingClientRect().top, slot = slots[b % SLOTS];
        job = { band: b, slot, spent: 0, stale: false, drawing: startDrawing(slot.canvas, b * BAND < panel.content ? [panel.face] : [],
          { left: 0, top: top + b * BAND, width: COLUMN[0], height: BAND }, SHARP, again, null, { skip: panel.heads, ground }) };
      }
      const began = performance.now(), done = job.drawing.step(deadline);
      job.spent += performance.now() - began;
      if (!done) break;
      const { band: b, slot, spent, stale } = job;
      job = null;
      slot.band = b;
      slot.valid = !stale;
      slot.texture.needsUpdate = true;
      restarts.delete(b);
      panel.parts++;
      drew++;
      // (a band's cost, ms, all its frames' together: for the tests)
      panel.cost.band = panel.cost.band ? 0.8 * panel.cost.band + 0.2 * spent : spent;
      panel.cost.worst = Math.max(panel.cost.worst, spent);
    }
    if (drew) panel.place();
    else panel.align();
  };
  // (for the tests: a band drawn afresh, as it would be now)
  panel.fresh = b => {
    const canvas = Object.assign(document.createElement('canvas'), { width: COLUMN[0] * SHARP, height: BAND * SHARP });
    const top = panel.face.getBoundingClientRect().top;
    drawPage(canvas, b * BAND < panel.content ? [panel.face] : [], { left: 0, top: top + b * BAND, width: COLUMN[0], height: BAND }, SHARP, () => {},
      null, { skip: panel.heads, ground });
    return canvas;
  };
  panel.freshFront = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: front.width, height: front.height });
    drawPage(canvas, [...panel.heads, ...panel.popups.map(p => p.el)], { left: 0, top: -panel.shift, width: FRONT[0], height: FRONT[1] }, SHARP, () => {});
    return canvas;
  };
  panel.frontSource = frontSource;
  panel.dispose = () => {
    for (const slot of slots) { slot.texture.dispose(); slot.mesh.geometry.dispose(); slot.mesh.material.dispose(); }
    frontTexture.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
    backing.geometry.dispose();
    backing.material.dispose();
    for (const name of Object.keys(vars)) document.body.style.removeProperty(name);
    if (panel.turning) panel.turning.style.top = panel.topWas;
  };
  return panel;
}

// The view's card (an atom's, a bond's, an element's: vista's own, in its stage out of sight) on a small plane beside
// the ray's point in the crystal, turned to the eyes, 1.1 mm to the px.
const CARD_PX = 0.0011;  // m to the px at 60 cm: farther, larger (the user's: shrunk or far, it could not be read)
const CARD_AWAY = 0.6;
function makeCard() {
  const canvas = document.createElement('canvas');
  const material = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.renderOrder = 30;  // (over the crystal it is beside)
  mesh.visible = false;
  const card = { mesh, canvas, texture: null, html: null, rect: null };
  card.draw = tip => {
    const box = tip.getBoundingClientRect();
    const rect = { left: box.left, top: box.top, width: Math.max(1, box.width), height: Math.max(1, box.height) };
    const [w, h] = [Math.round(rect.width * SHARP), Math.round(rect.height * SHARP)];
    if (canvas.width !== w || canvas.height !== h || !card.texture) {
      canvas.width = w;
      canvas.height = h;
      card.texture?.dispose();
      card.texture = new THREE.CanvasTexture(canvas);
      card.texture.colorSpace = THREE.SRGBColorSpace;
      card.texture.minFilter = THREE.LinearFilter;
      card.texture.generateMipmaps = false;
      material.map = card.texture;
      material.needsUpdate = true;
    }
    drawPage(canvas, [tip], rect, SHARP, () => { card.html = null; });
    card.texture.needsUpdate = true;
    card.html = tip.innerHTML;
    card.rect = rect;
    mesh.scale.set(rect.width * CARD_PX, rect.height * CARD_PX, 1);
  };
  return card;
}

// The session's state, on a little plane of its own under the panel: the frame rate (to stay, the user's: "good to see
// at any time, even in production"), whether the page's frames and timers run on the session's; what the ray is on and
// the last click, and the first error in red (these while the headset is new to it, so that what it does can be told).
const STATUS = [270, 30];  // px
function makeRate() {
  const canvas = Object.assign(document.createElement('canvas'), { width: STATUS[0] * 2, height: STATUS[1] * 2 });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(STATUS[0] * PX, STATUS[1] * PX), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
  const context = canvas.getContext('2d');
  const state = { fps: 0, ray: '', click: '', error: '' };
  const draw = () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.font = '22px "STIX Two Text", serif';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.fillStyle = '#6b6b6b';
    context.fillText(`${state.fps} fps · frames ${routed ? 'held' : 'free'} · timers ${timed ? 'held' : 'free'} · ${innerWidth}×${innerHeight}`.slice(0, 64), canvas.width - 6, 16);
    context.fillStyle = state.error ? '#c62828' : '#6b6b6b';
    context.fillText((state.error || `ray ${state.ray || '–'} · click ${state.click || '–'}`).slice(0, 60), canvas.width - 6, 44);
    texture.needsUpdate = true;
  };
  return {
    mesh, state,
    show(fps) { state.fps = fps; draw(); },
    note(key, text) { if (state[key] !== text && !(key === 'error' && state.error)) { state[key] = text; draw(); } },
    dispose() { texture.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
// An element named shortly, for the status: its tag and its first words.
const named = el => (el ? `${el.tagName.toLowerCase()} ${(el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 18)}`.trim() : '');

// The view's labels (its sites', its measurements' distances and angles, an operation's marks: HTML laid over the 2D
// view, which a headset does not draw: the user's, "Labels doesn't do anything… I don't see any distances or angles")
// as sprites in the room at their places, turned to the eyes, one size to the eye (TAG of their distance), over the
// crystal as over the view; shown as the view shows them (their objects' own visibility, their opacity).
function makeTags(world) {
  const tags = new Map();  // the view's label (a CSS2DObject) -> its sprite
  const looks = new Map();  // text and style -> { texture, aspect }
  let labels = [];
  const look = element => {
    const inner = element.firstElementChild ?? element, style = getComputedStyle(inner);
    const text = element.textContent.trim();
    const key = `${text}|${style.color}|${style.fontWeight}|${style.fontStyle}`;
    let found = looks.get(key);
    if (!found) {
      const size = 48, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
      const font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
      context.font = font;
      const width = Math.ceil(context.measureText(text).width) + 16;
      canvas.width = width;
      canvas.height = size + 16;
      context.font = font;
      context.textBaseline = 'middle';
      context.lineJoin = 'round';
      context.lineWidth = 8;
      context.strokeStyle = 'rgba(255, 255, 255, 0.9)';  // (the view's halo)
      context.strokeText(text, 8, canvas.height / 2);
      context.fillStyle = style.color;
      context.fillText(text, 8, canvas.height / 2);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      found = { texture, aspect: canvas.width / canvas.height, height: canvas.height / size };
      looks.set(key, found);
    }
    return found;
  };
  const shownIn = (object, scene) => { for (let node = object; node; node = node.parent) { if (!node.visible) return false; if (node === scene) return true; } return false; };
  return {
    // (the labels looked for again now and then: the view makes them anew as it rebuilds)
    find(scene) {
      labels = [];
      scene.traverse(object => { if (object.isCSS2DObject && object.element) labels.push(object); });
      for (const [label, sprite] of tags) {
        if (labels.includes(label)) continue;
        world.remove(sprite);
        sprite.material.dispose();
        tags.delete(label);
      }
    },
    update(scene, head, active = true) {
      for (const label of labels) {
        if (!active) { const sprite = tags.get(label); if (sprite) sprite.visible = false; continue; }
        const opacity = Number(label.element.style.opacity || 1);
        const shown = shownIn(label, scene) && opacity > 0.02 && label.element.textContent.trim();
        let sprite = tags.get(label);
        if (!shown) { if (sprite) sprite.visible = false; continue; }
        const { texture, aspect, height } = look(label.element);
        if (!sprite) {
          sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
          sprite.renderOrder = 40;
          world.add(sprite);
          tags.set(label, sprite);
        } else if (sprite.material.map !== texture) {
          sprite.material.map = texture;
          sprite.material.needsUpdate = true;
        }
        sprite.visible = true;
        sprite.material.opacity = opacity;
        label.getWorldPosition(sprite.position);
        const tall = TAG * Math.max(0.2, head.distanceTo(sprite.position)) * height;
        sprite.scale.set(tall * aspect, tall, 1);
      }
    },
    dispose() {
      for (const sprite of tags.values()) { world.remove(sprite); sprite.material.dispose(); }
      for (const { texture } of looks.values()) texture.dispose();
      tags.clear();
      looks.clear();
    },
  };
}

// X3: the zone's marks (its points of symmetry, corners and Q's, each with its letters: HTML over its 2D view). The
// zone and its stars made again by vista's own modules as the page made them, their places in the order the view made
// its marks; each paired with the view's own three elements (the point, its letters, its Q's), so that what the view
// shows or hides is shown or hidden here. Should the pairing not hold (its letters not the zone's), no marks, rather
// than wrong ones.
function zoneMarks() {
  try {
    const { symmetry, structure } = window.vista ?? {};
    const basis = symmetry?.reciprocalBasis, overlay = document.querySelector('.viewer.bz .bz-labels');
    if (!basis || !overlay) return null;
    const zone = brillouinZone({ lattice: basis.conventional, centrings: basis.centrings, number: symmetry.number, rotations: basis.rotations });
    let stars = [];
    if (structure?.magnetic) try { stars = propagationVectors(structure, zone, basis.transformation, basis.centrings)?.stars ?? []; } catch { stars = []; }
    const places = new Map();
    const add = (at, name = null) => {
      const key = at.map(x => x.toFixed(5)).join(',');
      if (!places.has(key)) places.set(key, { at, names: [] });
      if (name) places.get(key).names.push(name);
    };
    for (const p of zone.points) add(p.at, p.label);
    for (const corner of zone.corners) add(corner.at);
    for (const star of stars) for (const arm of star) arm.images.forEach(at => add(at));
    const kids = overlay.children, list = [...places.values()];
    if (kids.length < 3 * list.length) return null;
    const marks = list.map((place, i) => ({ at: new THREE.Vector3(...place.at), point: kids[3 * i], letters: kids[3 * i + 1], vector: kids[3 * i + 2],
      names: [...new Set(place.names)].join(' ') }));
    if (!marks.every(m => m.point.classList.contains('bz-point') && m.letters.classList.contains('bz-label') && m.letters.textContent === m.names)) return null;
    // (the zones across its faces, their centres in the order the view has them)
    const across = new Map();
    for (const edge of zone.edges) for (const g of edge.slice(2)) across.set(g.map(v => v.toFixed(5)).join(), g);
    return { marks, zone, overlay, neighbours: [...across.values()], reach: Math.max(...zone.edges.flatMap(edge => edge.slice(0, 2).map(p => Math.hypot(...p)))) };
  } catch (error) {
    console.error(error);
    return null;
  }
}
// The view's other marks over the zone (its "extras": the chosen points' rings and their distances and angles, a
// star's rings, the lines' names, the axes' names, the neighbouring zones' centres), each at its place in the zone,
// worked out as the view works it out: a ring where the point it rings is on the view's screen; a distance midway
// between two chosen points, an angle inside its corner; a line's name at its middle, an axis's beyond its arrow's tip.
// Those it cannot place, left out.
function zoneExtras(found) {
  const { marks, zone, overlay, neighbours, reach } = found;
  const kids = [...overlay.children].slice(3 * marks.length);
  const ringed = el => marks.find(m => m.point.style.left === el.style.left && m.point.style.top === el.style.top);
  const rings = kids.filter(el => el.classList.contains('bz-ring')), chosen = rings.filter(el => !el.classList.contains('star')).map(ringed);
  const points = chosen.every(Boolean) ? chosen.map(mark => mark.at) : [];
  const count = { distance: 0, angle: 0, axis: 0, line: 0, lattice: 0 };
  const out = [];
  for (const el of kids) {
    const has = name => el.classList.contains(name), text = el.textContent.trim();
    let at = null, kind = 'text', along = null;
    if (has('bz-ring')) { at = ringed(el)?.at.clone() ?? null; kind = 'ring'; }
    else if (has('bz-measure') && text.endsWith('Å⁻¹')) {
      const n = count.distance++;
      if (points[n + 1]) { at = points[n].clone().add(points[n + 1]).multiplyScalar(0.5); along = [points[n], points[n + 1]]; }
    } else if (has('bz-measure') && text.endsWith('°')) {
      const n = count.angle++, [p, vertex, q] = points.slice(n, n + 3);
      if (q) {
        const u = p.clone().sub(vertex).normalize(), v = q.clone().sub(vertex).normalize();
        const radius = Math.min(0.1 * reach, 0.3 * Math.min(p.distanceTo(vertex), q.distanceTo(vertex))), bisector = u.add(v);
        at = bisector.lengthSq() > 1e-10 ? bisector.normalize().multiplyScalar(1.7 * radius).add(vertex) : vertex.clone();
      }
    } else if (has('bz-axis')) {
      const n = count.axis++, row = has('miller') ? zone.cartesian(zone.primitive[n] ?? [0, 0, 0]) : zone.reciprocal[n];
      if (row) { const vector = new THREE.Vector3(...row), length = vector.length(); if (length > 0) at = vector.multiplyScalar(1 + 0.08 * reach / length); }
    } else if (has('bz-line-name')) {
      const line = zone.lines[count.line++];
      if (line && line.label === text) { at = new THREE.Vector3(...line.ends[0]).add(new THREE.Vector3(...line.ends[1])).multiplyScalar(0.5); along = line.ends.map(end => new THREE.Vector3(...end)); }
    } else if (has('bz-point') && has('lattice')) {
      const g = neighbours[count.lattice++];
      if (g) { at = new THREE.Vector3(...g); kind = 'dot'; }
    }
    if (at) out.push({ el, at, kind, along });
  }
  return out;
}

// Their sprites: a point as a disc in its colours (a Q red, a point of symmetry black, a corner grey: the view's own,
// as the page styles them), its letters above it, its Q's below, one size to the eye, over the zone as over the view.
function makeZoneMarks(world, found, model) {
  const { marks } = found;
  const looks = new Map();
  const clear_ = colour => !colour || colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour);
  const lookOf = (el, dot) => {
    const style = getComputedStyle(el);
    const text = dot ? '' : el.textContent.trim();
    const key = dot === 'ring' ? `ring|${style.boxShadow}` : dot ? `dot|${style.backgroundColor}|${style.borderTopColor}|${style.borderTopWidth}|${style.width}`
      : `${text}|${style.color}|${style.fontWeight}|${style.fontStyle}`;
    let look = looks.get(key);
    if (look) return look;
    const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
    if (dot === 'ring') {  // (a ring: its line the colour of its shadow, as the page draws it)
      canvas.width = canvas.height = 64;
      context.beginPath();
      context.arc(32, 32, 28, 0, 2 * Math.PI);
      context.lineWidth = 5;
      context.strokeStyle = style.boxShadow.match(/rgba?\([^)]*\)/)?.[0] ?? '#111111';
      context.stroke();
      look = { texture: new THREE.CanvasTexture(canvas), aspect: 1, height: 1 };
    } else if (dot) {
      canvas.width = canvas.height = 64;
      const edge = Math.min(10, (parseFloat(style.borderTopWidth) || 0) * 4);
      context.beginPath();
      context.arc(32, 32, 30 - edge / 2, 0, 2 * Math.PI);
      if (!clear_(style.backgroundColor)) { context.fillStyle = style.backgroundColor; context.fill(); }
      if (edge && !clear_(style.borderTopColor)) { context.lineWidth = edge; context.strokeStyle = style.borderTopColor; context.stroke(); }
      look = { texture: new THREE.CanvasTexture(canvas), aspect: 1, height: Math.max(0.35, Math.min(1, (parseFloat(style.width) || 10) / 16)) };
    } else {
      const size = 48, font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
      context.font = font;
      canvas.width = Math.ceil(context.measureText(text).width) + 16;
      canvas.height = size + 16;
      context.font = font;
      context.textBaseline = 'middle';
      context.lineJoin = 'round';
      context.lineWidth = 8;
      context.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      context.strokeText(text, 8, canvas.height / 2);
      context.fillStyle = style.color;
      context.fillText(text, 8, canvas.height / 2);
      look = { texture: new THREE.CanvasTexture(canvas), aspect: canvas.width / canvas.height, height: 1 };
    }
    look.texture.colorSpace = THREE.SRGBColorSpace;
    looks.set(key, look);
    return look;
  };
  const sprite = () => {
    const made = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    made.renderOrder = 41;
    made.visible = false;
    world.add(made);
    return made;
  };
  const items = marks.map(mark => ({ mark, dot: sprite(), letters: sprite(), vector: sprite() }));
  const at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3();
  let frames = 0, extras = [], seen = '';
  // (the extras looked for again now and then, as the view adds and takes them away: a choice, a setting)
  const refresh = () => {
    const kids = [...found.overlay.children].slice(3 * marks.length);
    const now = kids.map(el => `${el.className}:${el.textContent}:${el.style.left},${el.style.top}`).join('|');
    if (now === seen) return;
    seen = now;
    for (const { made } of extras) { world.remove(made); made.material.dispose(); }
    const small = parseFloat(getComputedStyle(marks[0]?.letters ?? found.overlay).fontSize) || 14;
    extras = zoneExtras(found).map(extra => {
      const made = sprite();
      const look = lookOf(extra.el, extra.kind === 'text' ? false : extra.kind);
      made.material.map = look.texture;
      made.userData.look = look;
      // (its size against a point's letters', or a ring's against its point's)
      const size = extra.kind === 'text' ? (parseFloat(getComputedStyle(extra.el).fontSize) || small) / small
        : extra.kind === 'ring' ? 0.55 * (extra.el.offsetWidth || 16) / 16 : 0.3;
      return { ...extra, made, size };
    });
  };
  return {
    marks,
    shown: () => extras.filter(({ made }) => made.visible).map(({ kind, el }) => (kind === 'text' ? el.textContent.trim() : kind)),
    // (a mark's place in the room)
    place: (mark, target) => model.localToWorld(target.copy(mark.at)),
    update(head, active) {
      const restyle = frames++ % 30 === 0;  // (their looks read again now and then: the key turns a star's Q off and on)
      if (frames % 15 === 1) refresh();
      for (const { made, at: place, along, size, el } of extras) {
        made.visible = active && el.isConnected && !el.hidden;
        if (!made.visible) continue;
        model.localToWorld(at.copy(place));
        const tall = TAG * Math.max(0.2, head.distanceTo(at)) * size;
        made.scale.set(tall * made.userData.look.aspect, tall, 1);
        made.position.copy(at);
        if (along) {  // (beside its line, not over it: across the line and the eye's way, upward)
          model.localToWorld(a.copy(along[0]));
          model.localToWorld(b.copy(along[1]));
          side.copy(b).sub(a).cross(a.copy(head).sub(at)).normalize();
          if (side.y < 0) side.negate();
          made.position.addScaledVector(side, 0.8 * tall);
        }
      }
      for (const { mark, dot, letters, vector } of items) {
        model.localToWorld(at.copy(mark.at));
        const tall = TAG * Math.max(0.2, head.distanceTo(at));
        for (const [made, el, isDot, shift] of [[dot, mark.point, true, 0], [letters, mark.letters, false, 0.85], [vector, mark.vector, false, -0.85]]) {
          made.visible = active && !el.hidden && (isDot || el.textContent.trim() !== '');
          if (!made.visible) continue;
          if (restyle || !made.material.map) {
            const look = lookOf(el, isDot);
            if (made.material.map !== look.texture) { made.material.map = look.texture; made.material.needsUpdate = true; }
            made.userData.look = look;
          }
          const { aspect, height } = made.userData.look;
          const h = tall * (isDot ? 0.55 * height : 1);
          made.scale.set(h * aspect, h, 1);
          made.position.copy(at);
          made.position.y += shift * tall;
        }
      }
    },
    dispose() {
      for (const { dot, letters, vector } of items) for (const made of [dot, letters, vector]) { world.remove(made); made.material.dispose(); }
      for (const { made } of extras) { world.remove(made); made.material.dispose(); }
      for (const { texture } of looks.values()) texture.dispose();
    },
  };
}

// The page's scrollIntoView while a session runs: an element of the column brings the panel's window to it (the column
// does not scroll); any other scrolled as the browser would.
const ownScrollIntoView = Element.prototype.scrollIntoView;
function revealing(on) {
  Element.prototype.scrollIntoView = !on ? ownScrollIntoView : function (options) {
    if (!room?.panel.reveal(this, options)) ownScrollIntoView.call(this, options);
  };
}

const controllerModels = new XRControllerModelFactory();
const rayGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
const rayMaterial = new THREE.LineBasicMaterial({ color: 0x6b6b6b, transparent: true, opacity: 0.7 });
const cursorGeometry = new THREE.SphereGeometry(0.004, 12, 8);
const cursorMaterial = new THREE.MeshBasicMaterial({ color: 0x111111 });
const raycaster = new THREE.Raycaster();
raycaster.params.Line.threshold = raycaster.params.Points.threshold = 0.003;  // m (the room's: a line met within 3 mm)

// A pointer captured while a session runs: a made-up pointer has none to capture, which the browser takes for a fault
// (and the zone's view, capturing first, would stop at); kept quiet for it.
const captures = [Element.prototype.setPointerCapture, Element.prototype.releasePointerCapture];
function capturing(quiet) {
  if (!quiet) {
    [Element.prototype.setPointerCapture, Element.prototype.releasePointerCapture] = captures;
    return;
  }
  const quietly = own => function (id) { try { return own.call(this, id); } catch (error) { if (error?.name !== 'NotFoundError') throw error; return undefined; } };
  Element.prototype.setPointerCapture = quietly(captures[0]);
  Element.prototype.releasePointerCapture = quietly(captures[1]);
}

// The session: in VR (the room, its backdrop and its floor's grid), or in AR, passthrough (the user's: "so we can see it
// in AR instead of just VR… on top of the pass-through video"): the room's own backdrop and floor left out, the crystal,
// the panel and the hands over the headset's view of the real room (the drawing's clear, where nothing is drawn, shows
// it). (AR was declined on 25 October; asked for, 26 October.)
async function enter(mode = 'immersive-vr') {
  const viewer = document.querySelector(VIEWER);
  if (room || !viewer) return;
  const passthrough = mode === 'immersive-ar';
  // A headset has no orthographic view: Perspective, as the viewer's own button sets it (and back after). Its click
  // draws the view again, and so the view is seen here at the latest: one drawn before this module had come (the
  // viewer's libraries come with the page, 10 November, and a view may be drawn first) had not been, and Enter VR
  // did nothing.
  const projection = viewer.querySelector('[data-projection].active')?.dataset.projection ?? 'orthographic';
  viewer.querySelector('[data-projection="perspective"]')?.click();
  if (!seen?.renderer.domElement.isConnected) {
    viewer.querySelector(`[data-projection="${projection}"]`)?.click();
    return;
  }
  // (asked for at once, within the click: a session needs the user's gesture)
  const asked = navigator.xr.requestSession(mode, { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  let session;
  try {
    session = await asked;
  } catch (error) {
    console.error(error);
    viewer.querySelector(`[data-projection="${projection}"]`)?.click();
    return;
  }
  const { renderer, scene, camera } = seen;
  const world = new THREE.Scene();
  world.background = passthrough ? null : new THREE.Color(0xffffff);
  // The floor, a grey grid where it is (the user's: "not just in a completely white void"), and the background's
  // colour chosen on the bar (white, grey, black: "white… is very bright"), remembered.
  const floor = new THREE.Group();
  world.add(floor);
  const ground = name => {
    const [, sky, lines] = GROUNDS.find(([key]) => key === name) ?? GROUNDS[0];
    world.background.set(sky);
    for (const child of floor.children) { child.geometry.dispose(); child.material.dispose(); }
    floor.clear();
    const grid = new THREE.GridHelper(12, 48, lines, lines);
    grid.material.transparent = true;
    grid.material.opacity = 0.6;
    floor.add(grid);
    try { localStorage.setItem(GROUND_KEY, name); } catch { /* (private browsing: not kept) */ }
    document.querySelectorAll('.xr-bar [data-ground]').forEach(button => button.classList.toggle('active', button.dataset.ground === name));
  };
  // The view's scene in a holder: scaled from Å to the room, its middle where the crystal stands.
  const box = extent(scene), middle = box.getCenter(new THREE.Vector3()), span = box.getSize(new THREE.Vector3());
  const scale = SIZE / Math.max(span.x, span.y, span.z, 1e-6);
  const holder = new THREE.Group();
  holder.scale.setScalar(scale);
  holder.position.copy(PLACE).addScaledVector(middle, -scale);
  holder.add(scene);
  world.add(holder);
  // The page as one column, drawn on the panel.
  const style = Object.assign(document.createElement('style'), { textContent: SESSION_STYLE });
  document.head.append(style);
  document.body.classList.add('xr-session');
  const bar = Object.assign(document.createElement('div'), { className: 'xr-bar' });
  bar.innerHTML = `<span class="viewer-tools"><button type="button" data-xr-exit>Exit ${passthrough ? 'AR' : 'VR'}</button></span>`
    + '<span class="viewer-tools" hidden><button type="button" data-xr-zone>Brillouin Zone</button></span>'
    + `<span class="viewer-tools" role="group" aria-label="Background"${passthrough ? ' hidden' : ''}>${GROUNDS.map(([name]) => `<button type="button" data-ground="${name}">${name}</button>`).join('')}</span>`;
  bar.querySelector('[data-xr-exit]').addEventListener('click', () => room?.session.end());
  // (the zone and back, as the view's head's button and the zone's own turn to them: X3)
  const zoneButton = bar.querySelector('[data-xr-zone]');
  zoneButton.parentElement.hidden = !viewer.querySelector('[data-turn]');
  zoneButton.addEventListener('click', () => {
    const onZone = Boolean(document.querySelector('.turning > .face.bz.shown'));
    document.querySelector(onZone ? '.viewer.bz [data-turn]' : `${VIEWER} [data-turn]`)?.click();
  });
  bar.querySelectorAll('[data-ground]').forEach(button => button.addEventListener('click', () => ground(button.dataset.ground)));
  document.body.append(bar);
  let remembered = null;
  try { remembered = localStorage.getItem(GROUND_KEY); } catch { /* (private browsing) */ }
  if (!passthrough) ground(remembered ?? GROUNDS[0][0]);  // (in AR, no backdrop and no grid: the real room)
  const panel = makePanel(renderer, bar);
  world.add(panel.group);
  // The frame rate, at the panel's top right: a little plane of its own (the panel is not drawn again for it).
  const rate = makeRate();
  rate.mesh.position.set((COLUMN[0] - STATUS[0] / 2) * PX, -(COLUMN[1] + STATUS[1] / 2 + 4) * PX, 0);  // (under the panel)
  panel.group.add(rate.mesh);
  lighten(scene);
  // (only what the panel shows: not the 3D stage, out of sight, nor its card, which is drawn apart, but the player in
  // it; nor the column's place and the head's, which the panel sets)
  const watcher = new MutationObserver(records => {
    for (const record of records) {
      if (record.attributeName === 'style' && (record.target === document.body || record.target === panel.turning)) continue;
      const element = record.target instanceof Element ? record.target : record.target.parentElement;
      if (element && (!element.closest('.viewer-stage') || element.closest('.viewer-player'))) panel.change(element);
    }
  });
  watcher.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  const scrolled = event => panel.change(event.target === document ? document.documentElement : event.target, true);
  document.addEventListener('scroll', scrolled, true);
  // The controllers: their models, a ray from each and its cursor; the grip takes hold of the panel where the ray is on
  // it, else of the crystal; the trigger is the mouse's button, where the ray is on the panel.
  const hands = [0, 1].map(i => {
    const controller = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
    if (!grip.userData.model) grip.add(grip.userData.model = controllerModels.createControllerModel(grip));
    if (!controller.userData.ray) controller.add(controller.userData.ray = new THREE.Line(rayGeometry, rayMaterial));
    const hand = { controller, grip, ray: controller.userData.ray, cursor: new THREE.Mesh(cursorGeometry, cursorMaterial), source: null, at: null };
    hand.cursor.visible = false;
    hand.events = {
      connected: event => { hand.source = event.data; },
      disconnected: () => { hand.source = null; },
      // The grip: on the panel, the panel held; else the crystal. The crystal held by the other hand already: both
      // hands on it, its scale theirs (the user's: "pull in and out"), as far apart as they are against as far as
      // they were, about the point between them, which follows them; one let go, the other holds it again.
      squeezestart: () => {
        if (room.holding.has(controller)) return;
        // (the crystal held by the other hand: this grip joins it, wherever this ray is, the panel at the left often
        // under the left hand's: the user's, the two hands' scale "doesn't work anymore")
        const held = room.view.holder;  // (the crystal's, or the zone's: what is shown)
        const crystalHeld = [...room.holding.values()].includes(held);
        const thing = crystalHeld ? held : hand.at ? panel.group : held;
        const other = [...room.holding].find(([, each]) => each === thing)?.[0];
        if (other) {
          if (thing !== held) return;
          world.attach(held);
          room.holding.set(controller, held);
          const a = other.getWorldPosition(new THREE.Vector3()), b = controller.getWorldPosition(new THREE.Vector3());
          const between = a.clone().add(b).multiplyScalar(0.5);
          room.stretch = { a: other, b: controller, apart: Math.max(a.distanceTo(b), 0.02), scale: held.scale.x, holder: held, base: room.view.base,
            anchor: held.worldToLocal(between.clone()) };
          return;
        }
        room.holding.set(controller, thing);
        controller.attach(thing);
      },
      squeezeend: () => {
        const thing = room.holding.get(controller);
        if (!thing) return;
        room.holding.delete(controller);
        if (room.stretch && thing === room.stretch.holder) {
          room.stretch = null;
          const other = [...room.holding].find(([, held]) => held === thing)?.[0];
          if (other) other.attach(thing);
          return;
        }
        world.attach(thing);
      },
      // The trigger (the user's: pointing does nothing; the trigger acts where the ray is): on the panel, a click
      // there (held, a drag); on the crystal, a tap on the view where the ray meets it, which chooses an atom and shows
      // its card.
      selectstart: () => {
        room.primary = hand;
        const at = hand.at && { ...hand.at, target: panel.hit(hand.at.x, hand.at.y) };
        room.rate.note('click', at ? named(at.target) : 'the crystal');
        if (at) { point(at); press(); } else tap(hand, true);
      },
      selectend: () => {
        if (room.primary !== hand) return;
        if (pointer.down) { release(); point(null); } else if (room.tapping) tap(hand, false);
      },
    };
    for (const [type, listener] of Object.entries(hand.events)) controller.addEventListener(type, listener);
    world.add(controller, grip, hand.cursor);
    return hand;
  });
  // X2: a tap on the view, the viewer's camera along the ray for it (and given back as it was at the end), at the
  // middle of its canvas, so that vista's own picking finds what the ray meets; as a finger's (a tap shows the card
  // at once). The card beside where the ray met the crystal, with it as it moves.
  function tap(hand, down) {
    const view = room.view, { camera: eyeOf, canvas: on } = view;
    const snapped = view.marks ? nearestMark(view, hand.controller) : null;
    if (view.marks) {
      // (on the zone: its point nearest the ray, within a few degrees, looked at straight, from where the hand is, in
      // the zone's own frame (it places its points on its screen as if nothing held it), and those places made again
      // (a wheel of nothing redraws it): it chooses by them)
      view.scene.updateMatrixWorld(true);
      view.scene.worldToLocal(hand.controller.getWorldPosition(eyeOf.position));
      raycaster.setFromXRController(hand.controller);
      eyeOf.lookAt(view.scene.worldToLocal((snapped ?? raycaster.ray.at(1, new THREE.Vector3())).clone()));
    } else {
      hand.controller.getWorldPosition(eyeOf.position);
      hand.controller.getWorldQuaternion(eyeOf.quaternion);
    }
    eyeOf.updateMatrixWorld(true);
    const box = on.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (view.marks) on.dispatchEvent(new WheelEvent('wheel', { deltaY: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    room.tapping = down;
    fire(down ? 'pointerdown' : 'pointerup', on, x, y, null, 'touch', down ? 1 : 0);
    if (down) return;
    if (view.marks) {
      // (the zone draws itself again as it chooses, which puts its card away: a mouse resting there brings it back)
      if (snapped) fire('pointermove', on, x, y, null, 'mouse', 0);
      room.cardAt = snapped ? view.holder.worldToLocal(snapped.clone()) : null;
      return;
    }
    raycaster.setFromXRController(hand.controller);
    raycaster.camera = renderer.xr.getCamera();  // (a sprite, a centre's ring, is met as the eye sees it)
    const hit = raycaster.intersectObject(view.scene, true).find(found => found.object.visible && found.object.isMesh);
    room.cardAt = hit ? view.holder.worldToLocal(hit.point.clone()) : null;
  }
  // (the zone's point shown nearest a ray, within SNAP of its direction: its place in the room, or null)
  const SNAP = 4 * Math.PI / 180;
  function nearestMark(view, controller) {
    raycaster.setFromXRController(controller);
    const { origin, direction } = raycaster.ray, place = new THREE.Vector3(), toward = new THREE.Vector3();
    let best = null, least = SNAP;
    for (const mark of view.marks.marks) {
      if (mark.point.hidden) continue;
      view.marks.place(mark, place);
      const angle = toward.copy(place).sub(origin).angleTo(direction);
      if (angle < least) { least = angle; best = place.clone(); }
    }
    return best;
  }
  const cameraWas = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), up: camera.up.clone() };
  const canvas = renderer.domElement;
  const card = makeCard();
  world.add(card.mesh);
  const tags = makeTags(world);
  tags.find(scene);
  // The viewer's light, here fixed to the crystal (the user's: in the headset, "crystal for 'turns with'"): where the page
  // last aimed it, a child of the crystal's scene, so that turning the crystal in the room turns its light with it.
  // (It followed the headset before.)
  const sun = scene.children.find(object => object.isDirectionalLight) ?? null;
  const sunAt = sun?.position.clone();
  if (sun) sun.castShadow = false;  // (no shadows in the headset: its frame rate; the viewer casts them again once back)
  floorsShown(scene, false);  // (the page's floor left out: the room has its own, a grid where the floor is)
  const eye = new THREE.PerspectiveCamera(50, 1, 0.01, 50);  // (the headset's own, through three.js)
  // (what is shown in the room: the crystal, or the zone once turned to (X3), each with its holder, scene, camera, canvas
  // and view)
  const views = { structure: { kind: 'structure', holder, scene, camera, cameraWas, canvas, viewer, base: scale, marks: null } };
  room = { session, passthrough, renderer, scene, camera, cameraWas, card, tags, world, holder, panel, bar, rate, hands, projection, viewer, sun, sunAt, style, watcher,
    scrolled, holding: new Map(), primary: hands[1], frames: 0, time: null, counted: 0, since: null, views, view: views.structure, zoneButton };
  // (a pointer captured: made-up pointers have none to capture, which the zone's view would take for a failure)
  capturing(true);
  revealing(true);
  session.addEventListener('end', leave);
  pageBeat = performance.now();
  sinceBeat = 0;
  pageFrame(heartbeat);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFramebufferScaleFactor(FRAMEBUFFER);
  renderer.xr.setFoveation(1);
  await renderer.xr.setSession(session);
  // (the frame's vectors, made once: a frame makes nothing to be thrown away, so that the page's collections of what
  // is thrown away come seldom; the user's, a stutter "every 10 or 20 seconds")
  const head = new THREE.Vector3();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), mid = new THREE.Vector3();
  const facing = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), upward = new THREE.Vector3(0, 1, 0);
  const turned = new THREE.Quaternion();
  room.cost = { work: 0, draw: 0 };
  // (a light of the room's own, for the hands and the zone while the crystal, and its lights, are not shown)
  room.roomLight = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2);
  room.roomLight.visible = false;
  world.add(room.roomLight);
  renderer.setAnimationLoop(now => {
    const start = performance.now();
    try { frame(now); } catch (error) { console.error(error); room.error = String(error?.stack ?? error); }
    const middle_ = performance.now();
    drawing = true;
    try { renders.get(renderer).call(renderer, world, eye); } finally { drawing = false; }
    // (the frame's own costs, ms, smoothed: its work, and the drawing's calls; for the tests)
    room.cost.work = 0.9 * room.cost.work + 0.1 * (middle_ - start);
    room.cost.draw = 0.9 * room.cost.draw + 0.1 * (performance.now() - middle_);
    room.frames++;
  });
  function frame(now) {
    const seconds = room.time === null ? 0 : Math.min(0.1, (now - room.time) / 1000);
    room.time = now;
    if (!routed && ++sinceBeat >= 20 && performance.now() - pageBeat > 300) routeFrames(true);  // (the page's frames stopped)
    if (routed) runFrames(now);
    if (timed) runTimers();
    // Placed once the headset is seen (its second frame): the crystal ahead of the eyes, a little below them, facing
    // them; the panel to its left, as high as the eyes, turned to them.
    if (room.frames === 2) {
      const camera = renderer.xr.getCamera(), ahead = new THREE.Vector3();
      camera.getWorldPosition(head);
      camera.getWorldDirection(ahead).setY(0);
      if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
      ahead.normalize();
      if (!room.holding.size) {
        const spot = head.clone().addScaledVector(ahead, AHEAD).setY(head.y - BELOW);
        holder.rotation.set(0, Math.atan2(-ahead.x, -ahead.z), 0);
        holder.position.copy(spot).sub(middle.clone().multiplyScalar(scale).applyEuler(holder.rotation));
      }
      const side = ahead.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), PANEL_TURN);
      const spot = head.clone().addScaledVector(side, PANEL_AWAY).setY(head.y - 0.1);
      panel.group.rotation.set(0, Math.atan2(head.x - spot.x, head.z - spot.z), 0);
      panel.group.position.copy(spot).sub(new THREE.Vector3(COLUMN[0] * PX / 2, -COLUMN[1] * PX / 2, 0).applyEuler(panel.group.rotation));
    }
    guard('zone', zoneSwitch);
    guard('scale', stretching);
    guard('panel', () => panel.update(now));
    guard('second', () => {
      room.counted++;
      if (room.since === null) room.since = now;
      if (now - room.since >= 1000) {  // (the frame rate, each second; the materials looked at again, the view may have
        // rebuilt; the page's timers tried)
        rate.show(Math.round(room.counted * 1000 / (now - room.since)));
        room.counted = 0;
        room.since = now;
        if (Math.max(0, COLUMN[1] - innerHeight) !== panel.shift) panel.dirty = panel.frontWhole = true;  // (the window resized)
        lighten(scene);
        floorsShown(scene, false);
        probeTimers();
      }
    });
    guard('rays', () => rays(seconds));
    guard('crystal', crystal);
    guard('labels', () => {
      if (room.frames % 36 === 0) tags.find(scene);
      renderer.xr.getCamera().getWorldPosition(head);
      tags.update(scene, head, room.view.kind === 'structure');
      room.views.zone?.marks?.update(head, room.view.kind === 'zone');
    });
    guard('scrolled', () => panel.watchScrolls());
  }
  // (each part of the frame on its own: one failing, the others go on, its error on the status)
  function guard(name, part) {
    try { part(); } catch (error) {
      console.error(error);
      room.error ??= `${name}: ${error?.message ?? error}`;
      rate.note('error', room.error);
    }
  }
  function stretching() {
    if (room.stretch) {  // (both hands on the crystal: its scale and place theirs)
      const { a, b, apart, scale: was, anchor, holder: held, base } = room.stretch;
      a.getWorldPosition(pa);
      b.getWorldPosition(pb);
      const wanted = was * pa.distanceTo(pb) / apart;
      held.scale.setScalar(Math.min(base * STRETCH, Math.max(base / STRETCH, wanted)));
      held.updateMatrixWorld(true);
      held.position.add(pa.add(pb).multiplyScalar(0.5).sub(held.localToWorld(mid.copy(anchor))));
    }
  }
  // X3: the zone shown in the room while the panel shows its face (turned to on the bar, or by the panel's own), in the
  // crystal's place, Γ where the crystal's middle is, turned as it is; its scene, from the zone's own renders, scaled
  // so that it is SIZE across (twice its reach). What one hand held is let go as they change places.
  function zoneSwitch() {
    const onZone = Boolean(document.querySelector('.turning > .face.bz.shown'));
    if (onZone && !room.views.zone) buildZone();
    const view = onZone && room.views.zone ? room.views.zone : room.views.structure;
    if (view !== room.view) {
      for (const [controller, thing] of [...room.holding]) if (thing === room.view.holder) { room.holding.delete(controller); world.attach(thing); }
      room.stretch = null;
      room.cardAt = null;
      if (view.kind === 'zone') {
        holder.updateMatrixWorld(true);
        view.holder.position.copy(holder.localToWorld(mid.copy(middle)));
        view.holder.quaternion.copy(holder.getWorldQuaternion(turned));
      }
      room.view = view;
      room.zoneButton.textContent = view.kind === 'zone' ? 'Structure' : 'Brillouin Zone';
    }
    for (const each of Object.values(room.views)) each.holder.visible = each === view;
    room.roomLight.visible = view.kind !== 'structure';  // (the crystal's lights are its scene's: hidden with it)
  }
  function buildZone() {
    if (!seenZone?.renderer.domElement.isConnected) return;
    const { renderer: drawer, scene: zoneScene, camera: zoneCamera } = seenZone;
    const model = zoneScene.children.find(child => child.isGroup) ?? zoneScene;
    const found = zoneMarks();
    const reach = found?.reach ?? Math.max(0.05, extent(zoneScene).getSize(new THREE.Vector3()).length() / 3);
    const zoneHolder = new THREE.Group();
    zoneHolder.scale.setScalar(SIZE / (2 * reach));
    zoneHolder.add(zoneScene);
    world.add(zoneHolder);
    room.zoneRenderer = drawer;  // (its own renders skipped from now on, as the viewer's are)
    room.views.zone = { kind: 'zone', holder: zoneHolder, scene: zoneScene, camera: zoneCamera, model,
      cameraWas: { position: zoneCamera.position.clone(), quaternion: zoneCamera.quaternion.clone(), up: zoneCamera.up.clone() },
      canvas: drawer.domElement, viewer: document.querySelector('.viewer.bz'), base: zoneHolder.scale.x,
      marks: found ? makeZoneMarks(world, found, model) : null };
  }
  function rays(seconds) {
    // Each ray: where it meets the panel (the column, or what opens over it), its length and cursor there; the primary
    // hand's the mouse; the thumbstick moving the window (or a box that scrolls under the ray: a menu's list), as the
    // square of its push. What is under the ray is asked for only as it is needed (a press, a drag, a scroll's start).
    panel.group.updateMatrixWorld(true);
    for (const hand of hands) hand.controller.updateMatrixWorld(true);
    for (const hand of hands) {
      hand.at = null;
      raycaster.setFromXRController(hand.controller);
      const hit = panel.face && raycaster.intersectObject(panel.mesh, false)[0];
      if (hit?.uv) {
        const px = hit.uv.x * FRONT[0], py = hit.uv.y * FRONT[1];  // (its uv's y down, as the canvas's)
        if (panel.covers(px, py)) hand.at = { x: px, y: py - panel.shift, point: hit.point, distance: hit.distance };
      }
      // (the primary ray off the panel keeps its dot on the crystal, placed now and then below)
      if (hand.at) {
        hand.ray.scale.z = hand.at.distance;
        hand.cursor.visible = true;
        hand.cursor.position.copy(hand.at.point);
        hand.onPanel = true;
      } else if (hand !== room.primary || hand.onPanel) {
        hand.ray.scale.z = 1.5;
        hand.cursor.visible = false;
        hand.onPanel = false;
      }
      const stick = hand.source?.gamepad?.axes;
      const dy = stick ? (stick[3] ?? stick[1] ?? 0) : 0;
      if (hand.at && Math.abs(dy) > 0.15) {
        if (!hand.scrolling) {
          hand.scrolling = { box: scroller(panel.hit(hand.at.x, hand.at.y), panel.contains) };
          // (the page told that it scrolled, as a pane's scroll tells it: a menu's list open from where it was closes)
          if (!hand.scrolling.box && panel.popups.length) panel.face.querySelector('.viewer-side')?.dispatchEvent(new Event('scroll'));
        }
        const push = (Math.abs(dy) - 0.15) / 0.85, by = Math.sign(dy) * push * push * SCROLL * seconds;
        if (hand.scrolling.box) {
          hand.scrolling.box.scrollTop += by;
          panel.change(hand.scrolling.box, true);
        } else panel.setScroll(panel.scroll + by);
      } else hand.scrolling = null;
    }
    if (room.frames % 30 === 0) rate.note('ray', named(room.primary.at && panel.hit(room.primary.at.x, room.primary.at.y, false)));
    // A drag on the panel: the pointer follows the ray while the trigger is held.
    if (pointer.down) point(room.primary.at && { ...room.primary.at, target: panel.hit(room.primary.at.x, room.primary.at.y) });
  }
  function crystal() {
    // The dot where the primary ray meets the crystal (off the panel), now and then: only a dot, nothing told the page.
    const primary = room.primary, view = room.view;
    if (view.marks) {  // (the zone: the dot on its point the trigger would choose)
      if (!primary.at && room.frames % 3 === 0) {
        const snapped = nearestMark(view, primary.controller);
        primary.cursor.visible = Boolean(snapped);
        if (snapped) { primary.cursor.position.copy(snapped); primary.ray.scale.z = snapped.distanceTo(primary.controller.getWorldPosition(pa)); }
        else primary.ray.scale.z = 1.5;
      }
    } else if (!primary.at && room.frames % POINTING === 0) {
      primary.controller.getWorldPosition(pa);
      primary.controller.getWorldQuaternion(turned);
    }
    const moved = !primary.cursorFrom || primary.cursorFrom.position.distanceTo(pa) >= 0.003 || primary.cursorFrom.quaternion.angleTo(turned) >= 0.009;
    if (!view.marks && !primary.at && room.frames % POINTING === 0 && moved) {
      primary.cursorFrom ??= { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
      primary.cursorFrom.position.copy(pa);
      primary.cursorFrom.quaternion.copy(turned);
      raycaster.setFromXRController(primary.controller);
      raycaster.camera = renderer.xr.getCamera();
      const hit = raycaster.intersectObject(view.scene, true).find(found => found.object.visible && found.object.isMesh);
      primary.ray.scale.z = hit ? hit.distance : 1.5;
      primary.cursor.visible = Boolean(hit);
      if (hit) primary.cursor.position.copy(hit.point);
    }
    // The card, while the view shows one (a tap's), beside where the tap met the crystal.
    const tip = view.tip ??= view.viewer.querySelector('.viewer-stage > .viewer-tip');  // (the view's own; its canvas may be elsewhere, an emulator's)
    card.mesh.visible = Boolean(tip && !tip.hidden && room.cardAt);
    if (card.mesh.visible) {
      if (tip.innerHTML !== card.html) card.draw(tip);
      renderer.xr.getCamera().getWorldPosition(head);
      const at = view.holder.localToWorld(mid.copy(room.cardAt));
      facing.copy(head).sub(at).normalize();
      right.copy(upward).cross(facing).normalize();
      up.copy(facing).cross(right);
      const size = CARD_PX * Math.max(0.3, head.distanceTo(at)) / CARD_AWAY;
      card.mesh.scale.set(card.rect.width * size, card.rect.height * size, 1);
      const [w, h] = [card.rect.width * size, card.rect.height * size];
      card.mesh.position.copy(at).addScaledVector(facing, 0.03).addScaledVector(right, 0.02 + w / 2).addScaledVector(up, 0.02 - h / 2);
      card.mesh.lookAt(head);
    }
  }
}

// The session ended (the headset's exit, or the page's): the scene and the page back as they were, the view drawn again.
function leave() {
  if (!room) return;
  const { renderer, scene, camera, cameraWas, card, world, holder, panel, hands, projection, viewer, sun, sunAt, style, watcher, scrolled } = room;
  renderer.setAnimationLoop(null);
  renderer.xr.enabled = false;
  point(null);
  if (pointer.down) release();
  for (const hand of hands) {
    for (const [type, listener] of Object.entries(hand.events)) hand.controller.removeEventListener(type, listener);
    world.remove(hand.controller, hand.grip, hand.cursor);
  }
  unlighten(scene);
  room.bar.remove();
  room.rate.dispose();
  const zone = room.views.zone;
  if (zone) {  // (the zone's scene, camera and marks given back; its view drawn again as it is next shown)
    zone.holder.remove(zone.scene);
    world.remove(zone.holder);
    zone.scene.updateMatrixWorld(true);
    zone.camera.position.copy(zone.cameraWas.position);
    zone.camera.quaternion.copy(zone.cameraWas.quaternion);
    zone.camera.up.copy(zone.cameraWas.up);
    zone.camera.updateMatrixWorld(true);
    zone.marks?.dispose();
  }
  capturing(false);
  holder.remove(scene);
  scene.updateMatrixWorld(true);
  camera.position.copy(cameraWas.position);
  camera.quaternion.copy(cameraWas.quaternion);
  camera.up.copy(cameraWas.up);
  camera.updateMatrixWorld(true);
  room.tags.dispose();
  world.remove(card.mesh);
  card.texture?.dispose();
  card.mesh.geometry.dispose();
  card.mesh.material.dispose();
  if (sun && sunAt) sun.position.copy(sunAt);
  floorsShown(scene, true);
  watcher.disconnect();
  document.removeEventListener('scroll', scrolled, true);
  panel.dispose();
  revealing(false);
  style.remove();
  document.body.classList.remove('xr-session');
  routeFrames(false);
  routeTimers(false);
  room = null;
  // (its projection as it was, which draws it again)
  viewer.querySelector(`[data-projection="${projection}"]`)?.click();
}

// Enter VR, in the page's bar (the user's: in the view's head it was missed), first of its tools, which show while a
// structure does; wherever the browser has WebXR (a check of the headset may say no for a while). Where no session can
// start, it says so for a moment. Enter AR beside it, where the browser says it can (a Quest's passthrough).
function offer() {
  const tools = document.getElementById('tools');
  if (!tools || !navigator.xr || tools.querySelector('[data-xr]')) return;
  const make = (text, title, mode, none) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'top-button', textContent: text, title });
    button.addEventListener('click', async () => {
      await enter(mode);
      if (room) return;
      button.textContent = none;
      setTimeout(() => { button.textContent = text; }, 2500);
    });
    return button;
  };
  const button = make('Enter VR', 'See it in a headset', 'immersive-vr', 'No Headset');
  button.dataset.xr = '';
  tools.prepend(button);
  navigator.xr.isSessionSupported?.('immersive-ar').then(can => {
    if (!can || !button.isConnected || tools.querySelector('[data-xr-ar]')) return;
    const ar = make('Enter AR', 'See it in the room around you, through the headset\u2019s cameras', 'immersive-ar', 'No Passthrough');
    ar.dataset.xrAr = '';
    button.after(ar);
  }, () => {});
}
offer();
new MutationObserver(offer).observe(document.body, { childList: true, subtree: true });

// A texture of the session's as the headset has it (read back from its renderer), for the tests.
function readTexture(texture, w, h) {
  const { renderer } = room, gl = renderer.getContext(), framebuffer = gl.createFramebuffer();
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture, 0);
  const pixels = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(framebuffer);
  return pixels;
}

// For the tests (tests/xr.test.js): what the session is doing, where a point of the page is in the room, and where a
// controller's ray starts and points.
window.vistaXR = {
  state: () => (room ? { presenting: room.renderer.xr.isPresenting, frames: room.frames, scale: room.holder.scale.x,
    light: room.sun ? room.sun.position.clone().sub(room.sun.target.position).normalize().toArray() : null,  // (in the crystal's frame)
    floors: (n => { room.scene.traverse(object => { if (object.userData.floor && object.visible) n++; }); return n; })(0),
    position: room.holder.getWorldPosition(new THREE.Vector3()).toArray(), holding: room.holding.size > 0, error: room.error ?? null,
    shown: { position: room.view.holder.getWorldPosition(new THREE.Vector3()).toArray(), scale: room.view.holder.scale.x },  // (the crystal's, or the zone's)
    panel: (({ head, scroll, content, shift, drawn, parts, fronts, heads, popups, slots, cost }) => ({ head, scroll, content, shift, drawn, parts, fronts, cost,
      heads: heads.map(el => `${el.tagName}.${el.className}`), popups: popups.length, bands: slots.filter(slot => slot.valid).map(slot => slot.band).sort((a, b) => a - b) }))(room.panel),
    hands: room.hands.map(hand => ({ handedness: hand.source?.handedness ?? null, at: hand.at && !hand.at.crystal ? [hand.at.x, hand.at.y] : null,
      crystal: hand.cursor.visible && !hand.at })),
    cost: room.cost, drawCalls: room.renderer.info.render.calls, timed,
    labels: (() => { const shown = []; room.world.traverse(o => { if (o.isSprite && o.visible && o.renderOrder === 40) shown.push(o.scale.y); }); return shown; })(),
    background: room.world.background?.getHexString() ?? null, passthrough: room.passthrough,
    view: room.view.kind, zoneMarks: room.views.zone?.marks?.marks.length ?? null,
    zoneExtras: room.views.zone?.marks?.shown() ?? null,
    zoneShown: (() => { let n = 0; room.world.traverse(o => { if (o.isSprite && o.visible && o.renderOrder === 41) n++; }); return n; })(),
    heavy: (() => { let n = 0; room.scene.traverse(o => { if (o.material?.isMeshPhysicalMaterial) n++; }); return n; })(),
    card: room.card.mesh.visible ? room.card.html?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : null } : null),
  scenePoint: xyz => (room ? room.scene.localToWorld(new THREE.Vector3(...xyz)).toArray() : null),
  pagePoint: (x, y) => (room ? room.panel.group.localToWorld(new THREE.Vector3(x * PX, -(y + room.panel.shift) * PX, 0)).toArray() : null),
  ray: i => {
    if (!room) return null;
    const controller = room.hands[i].controller;
    return { origin: controller.getWorldPosition(new THREE.Vector3()).toArray(), quaternion: controller.getWorldQuaternion(new THREE.Quaternion()).toArray() };
  },
  exit: () => room?.session.end(),
  unseen: () => { seen = null; },  // (as where the view was drawn before this module came: Enter VR draws it again)
  routed: () => routed,  // (the page's frames on the session's)
  // (a zone's point, by its letters, in the room)
  zonePoint: letters => {
    const zone = room?.views.zone, mark = zone?.marks?.marks.find(each => each.letters.textContent === letters);
    return mark ? zone.marks.place(mark, new THREE.Vector3()).toArray() : null;
  },
  timers: on => routeTimers(on),  // (as a headset holding the page's timers back would have them)
  zero: () => { if (room) Object.assign(room.panel.cost, { band: 0, worst: 0, frame: 0, survey: 0, front: 0 }); },  // (its costs counted afresh)
  redraw: () => { room?.panel.again(); if (room) Object.assign(room.panel.cost, { worst: 0, frame: 0, survey: 0, front: 0 }); },  // (all of it drawn again: its cost, state().panel.cost)
  // The panel as the headset has it (its textures, read back) against their canvases, and these against the page drawn
  // afresh: the bands in the window, and the front; how many pixels differ (by more than 8 in a channel).
  panelCheck: () => {
    if (!room?.panel.face) return null;
    const { panel } = room;
    const differ = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (q[i + 3] > 8 && [0, 1, 2, 3].some(k => Math.abs(p[i + k] - q[i + k]) > 8)) n++; return n; };
    const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const first = Math.floor(panel.scroll / BAND), last = Math.floor((panel.scroll + COLUMN[1] - panel.head - 0.01) / BAND);
    let texture = 0, canvas = 0, missing = 0;
    for (let b = first; b <= last; b++) {
      const slot = panel.slots[b % SLOTS];
      if (slot.band !== b || !slot.valid) { missing++; continue; }
      texture += differ(readTexture(slot.texture, slot.canvas.width, slot.canvas.height), pixels(slot.canvas));
      canvas += differ(pixels(slot.canvas), pixels(panel.fresh(b)));
    }
    const front = { texture: differ(readTexture(panel.frontTexture, panel.front.width, panel.front.height), pixels(panel.front)),
      canvas: differ(pixels(panel.front), pixels(panel.freshFront())) };
    return { texture, canvas, missing, front, parts: panel.parts, drawn: panel.drawn };
  },
  // The panel as the headset shows it (the bands in the window under the head, what opens over it), as an image.
  picture: () => {
    if (!room?.panel.face) return null;
    const { panel } = room;
    const out = Object.assign(document.createElement('canvas'), { width: FRONT[0] * SHARP, height: FRONT[1] * SHARP });
    const context = out.getContext('2d');
    context.fillStyle = '#9a9a9a';
    context.fillRect(0, 0, out.width, out.height);
    const h = COLUMN[1] - panel.head;
    context.save();
    context.beginPath();
    context.rect(0, panel.head * SHARP, COLUMN[0] * SHARP, h * SHARP);
    context.clip();
    context.fillStyle = '#ffffff';
    context.fillRect(0, panel.head * SHARP, COLUMN[0] * SHARP, h * SHARP);
    for (const slot of panel.slots) if (slot.band >= 0) context.drawImage(slot.canvas, 0, (panel.head + slot.band * BAND - panel.scroll) * SHARP);
    context.restore();
    context.drawImage(panel.front, 0, 0);
    return out.toDataURL();
  },
};
