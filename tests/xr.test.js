// The headset's page (xr/, WEBXR-PLAN.md): written from index.html and current with it; and, in headless Chromium with
// Meta's emulated Quest 2 (IWER, loaded by this test only, never by the page):
// X0: Enter VR offered, a session drawing the view's scene at table size, a controller's grip moving it, and the
// session's end leaving the page as it was;
// X1: the page on the floating panel, one column to its whole height seen through a window, the bar, tabs and player
// fixed above it; a controller's ray on it the mouse: the trigger clicks (a tab, an operation, the player, the foot's
// legend and switches), the thumbstick moves the window, nothing drawn again for it;
// X2: the ray into the crystal the mouse on the view: an atom's card beside it, the trigger choosing it;
// X3: the Brillouin zone in the room, its points and letters there, the lines' names, the trigger near one choosing it,
// with its card and ring, a second the distance between them.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { launch } from '../tools/cdp.mjs';
import { serve } from '../tools/serve.mjs';
import { TWINS, xrPage } from '../tools/xr-page.mjs';

const IWER = 'https://cdn.jsdelivr.net/npm/iwer@2.6.0/build/iwer.module.js';
const chromium = (() => { try { execFileSync('which', ['chromium'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const skip = !chromium ? 'no Chromium' : process.env.VISTA_SKIP_BROWSER ? 'VISTA_SKIP_BROWSER' : false;
const pause = ms => new Promise(done => setTimeout(done, ms));
const root = new URL('..', import.meta.url);

test('the headset\'s pages are their pages\' twins, current (node tools/xr-page.mjs)', () => {
  for (const [page, twin, base, scripts] of TWINS) {
    assert.equal(readFileSync(new URL(twin, root), 'utf8'), xrPage(readFileSync(new URL(page, root), 'utf8'), base, scripts), twin);
  }
});

let server, browser;
before(async () => {
  if (skip) return;
  server = await serve({ port: 0 });
  browser = await launch();
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__device = import('${IWER}').then(({ XRDevice, metaQuest2 }) => {
    const device = new XRDevice(metaQuest2);
    device.installRuntime({ forceInstall: true });
    return (window.__device = device);
  });` });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('X0: Enter VR; the scene at table size, drawn every frame; the grip moves it, both grips scale it; the end leaves the page as it was', { skip }, async () => {
  await browser.goto(`${server.url}xr/`);
  await browser.waitFor(`window.__device && !(window.__device instanceof Promise) && document.querySelector('#file')`, { timeout: 30000 });
  await browser.setFiles('#file', [new URL('examples/01_MnF2_collinear.mcif', root).pathname]);
  await browser.waitFor(`window.vista?.viewer && document.querySelector('.viewer.ready') && !document.body.classList.contains('opening')`, { timeout: 60000 });
  await browser.waitFor(`document.querySelector('[data-xr]')`, { timeout: 10000 });
  // (a view drawn before the headset's module had come, as it may be now that the viewer's libraries come with the
  // page: it has not been seen as it rendered, and Enter VR draws it again; it did nothing, one run in four)
  await browser.evaluate('window.vistaXR.unseen(), 1');
  const at = await browser.evaluate(`(() => { const r = document.querySelector('[data-xr]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await browser.waitFor(`window.vistaXR.state()?.frames > 20`, { timeout: 20000 });
  // (a hitch of half a second, as a first frame's shaders may be: here the session's frames run on the page's, which
  // have not stopped, and are left alone; put on the session's, each waited for the other and the session stood still)
  const before = (await browser.evaluate('window.vistaXR.state()')).frames;
  await browser.evaluate('(() => { const t = performance.now(); while (performance.now() - t < 500); return 1; })()');
  await browser.waitFor(`window.vistaXR.state()?.frames > ${before + 20}`, { timeout: 10000 });
  assert.equal(await browser.evaluate('window.vistaXR.routed()'), false, "the page's frames left alone after a hitch");
  const state = await browser.evaluate('window.vistaXR.state()');
  assert.ok(state.presenting, 'presenting');
  // MnF2's drawing, about 9 Å across with its polyhedra, at 60 cm: about 0.07 m to the Å
  assert.ok(state.scale > 0.03 && state.scale < 0.12, `scale ${state.scale}`);
  assert.equal(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-projection].active').dataset.projection`), 'perspective');

  // The right grip held, the controller moved 20 cm to the right and 10 cm up: the crystal goes with it.
  const before_ = state.position;
  await browser.evaluate(`(() => { const c = window.__device.controllers.right; c.updateButtonValue('squeeze', 1); return true; })()`);
  await browser.waitFor(`window.vistaXR.state().holding`, { timeout: 5000 });
  await browser.evaluate(`(() => { const c = window.__device.controllers.right; c.position.set(c.position.x + 0.2, c.position.y + 0.1, c.position.z); return true; })()`);
  await pause(400);
  await browser.evaluate(`(() => { window.__device.controllers.right.updateButtonValue('squeeze', 0); return true; })()`);
  await browser.waitFor(`!window.vistaXR.state().holding`, { timeout: 5000 });
  const moved = (await browser.evaluate('window.vistaXR.state()')).position;
  assert.ok(Math.abs(moved[0] - before_[0] - 0.2) < 0.01 && Math.abs(moved[1] - before_[1] - 0.1) < 0.01, `moved ${moved} from ${before_}`);

  // Both grips on the crystal, the hands pulled apart from 40 to 80 cm: twice its scale; one let go, the other holds it.
  const scale0 = (await browser.evaluate('window.vistaXR.state()')).scale;
  await browser.evaluate(`(() => { const d = window.__device; d.controllers.left.position.set(-0.2, 1.3, -0.4); d.controllers.right.position.set(0.2, 1.3, -0.4);
    d.controllers.left.quaternion.set(0, 0, 0, 1); d.controllers.right.quaternion.set(0, 0, 0, 1); return true; })()`);
  await pause(200);
  await browser.evaluate(`(() => { window.__device.controllers.right.updateButtonValue('squeeze', 1); return true; })()`);
  await pause(150);
  // (the left ray on the panel, at the left, as it often is: the grip joins the crystal all the same)
  const onPanel = await browser.evaluate('window.vistaXR.pagePoint(200, 300)');
  const left = (await browser.evaluate('window.vistaXR.state().hands')).findIndex(hand => hand.handedness === 'left');
  await aimAtWith('left', onPanel, left);
  await browser.waitFor(`window.vistaXR.state().hands[${left}].at`, { timeout: 3000 });
  await browser.evaluate(`(() => { window.__device.controllers.left.updateButtonValue('squeeze', 1); return true; })()`);
  await pause(150);
  const [la, ra] = await browser.evaluate(`[window.__device.controllers.left.position, window.__device.controllers.right.position].map(p => [p.x, p.y, p.z])`);
  const apart0 = Math.hypot(...la.map((x, k) => x - ra[k]));
  // the hands pulled apart along the line between them to twice as far
  const middle = la.map((x, k) => (x + ra[k]) / 2), half = la.map((x, k) => (x - ra[k]));
  await browser.evaluate(`(() => { const d = window.__device; d.controllers.left.position.set(${middle.map((m, k) => m + half[k])}); d.controllers.right.position.set(${middle.map((m, k) => m - half[k])}); return true; })()`);
  await pause(400);
  const stretched = (await browser.evaluate('window.vistaXR.state()')).scale;
  assert.ok(apart0 > 0.05 && Math.abs(stretched / scale0 - 2) < 0.05, `scale ${scale0} to ${stretched}, the hands ${apart0} m apart at first`);
  assert.equal((await browser.evaluate('window.vistaXR.state()')).error, null, 'no error');
  await browser.evaluate(`(() => { window.__device.controllers.left.updateButtonValue('squeeze', 0); return true; })()`);
  await pause(150);
  assert.ok((await browser.evaluate('window.vistaXR.state()')).holding, 'the right hand holds it still');
  await browser.evaluate(`(() => { window.__device.controllers.right.updateButtonValue('squeeze', 0); return true; })()`);
  await pause(150);

  // The end: no session, the scene the viewer's again, the view drawn, its projection as it was.
  await browser.evaluate('window.vistaXR.exit()');
  await browser.waitFor(`window.vistaXR.state() === null`, { timeout: 10000 });
  await pause(300);
  assert.equal(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-projection].active').dataset.projection`), 'orthographic');
  const ink = await browser.evaluate(`(() => { const c = window.vista.viewer.image(0.5); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++; return n; })()`);
  assert.ok(ink > 1000, `drawn again: ${ink} px of ink`);
});

// Quaternions as [x, y, z, w], for aiming the emulated controller.
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const inverse = ([x, y, z, w]) => [-x, -y, -z, w];
function between(u, v) {  // the turn taking unit u to unit v
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const q = [c[0], c[1], c[2], 1 + d], n = Math.hypot(...q);
  return q.map(x => x / n);
}
const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };

// The right controller held 40 cm from a point of the room, toward the eyes, its ray turned onto it (twice: the ray's
// origin is the controller's, a little off its middle).
async function aimAt(target, right) {
  const head = [0, 1.6, 0];
  const from = target.map((t, k) => t + unit(head.map((h, j) => h - target[j]))[k] * 0.4);
  await browser.evaluate(`(() => { const c = window.__device.controllers.right; c.position.set(${from}); c.quaternion.set(0, 0, 0, 1); return true; })()`);
  await pause(150);
  const offset = (await browser.evaluate(`window.vistaXR.ray(${right})`)).quaternion;  // (the ray's turn from the controller's)
  for (let k = 0; k < 2; k++) {
    const ray = await browser.evaluate(`window.vistaXR.ray(${right})`);
    const turn = mul(between([0, 0, -1], unit(target.map((t, j) => t - ray.origin[j]))), inverse(offset));
    await browser.evaluate(`(() => { window.__device.controllers.right.quaternion.set(${turn}); return true; })()`);
    await pause(150);
  }
}
async function aimAtWith(side, target, index) {
  const head = [0, 1.6, 0];
  const from = target.map((t, k) => t + unit(head.map((h, j) => h - target[j]))[k] * 0.4);
  await browser.evaluate(`(() => { const c = window.__device.controllers.${side}; c.position.set(${from}); c.quaternion.set(0, 0, 0, 1); return true; })()`);
  await pause(150);
  const offset = (await browser.evaluate(`window.vistaXR.ray(${index})`)).quaternion;
  for (let k = 0; k < 2; k++) {
    const ray = await browser.evaluate(`window.vistaXR.ray(${index})`);
    const turn = mul(between([0, 0, -1], unit(target.map((t, j) => t - ray.origin[j]))), inverse(offset));
    await browser.evaluate(`(() => { window.__device.controllers.${side}.quaternion.set(${turn}); return true; })()`);
    await pause(150);
  }
}
const trigger = async () => {
  await browser.evaluate(`(() => { window.__device.controllers.right.updateButtonValue('trigger', 1); return true; })()`);
  await pause(150);
  await browser.evaluate(`(() => { window.__device.controllers.right.updateButtonValue('trigger', 0); return true; })()`);
  await pause(300);
};
// A session on an example: the page opened, Enter VR clicked, the session drawing and both controllers known.
async function session(file) {
  await browser.goto(`${server.url}xr/`);
  await browser.waitFor(`window.__device && !(window.__device instanceof Promise) && document.querySelector('#file')`, { timeout: 30000 });
  await browser.setFiles('#file', [new URL(`examples/${file}`, root).pathname]);
  await browser.waitFor(`window.vista?.viewer && document.querySelector('.viewer.ready') && !document.body.classList.contains('opening')`, { timeout: 60000 });
  await browser.waitFor(`document.querySelector('[data-xr]')`, { timeout: 10000 });
  const at = await browser.evaluate(`(() => { const r = document.querySelector('[data-xr]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await browser.waitFor(`window.vistaXR.state()?.frames > 10 && window.vistaXR.state().panel.drawn > 0 && window.vistaXR.state().hands.every(h => h.handedness)`, { timeout: 20000 });
  return (await browser.evaluate('window.vistaXR.state().hands')).findIndex(hand => hand.handedness === 'right');
}

// The light in the headset fixed to the crystal (the user's: "in VR it should be crystal for 'turns with'"): where the
// page aimed it, not following the head; the page's Floor left out (the room has its own), and back once the session
// ends.
test('the light fixed to the crystal in the headset, not following the head; the page\'s floor left out, and back after', { skip }, async () => {
  await browser.goto(`${server.url}xr/`);
  await browser.waitFor(`window.__device && !(window.__device instanceof Promise) && document.querySelector('#file')`, { timeout: 30000 });
  await browser.setFiles('#file', [new URL('examples/01_MnF2_collinear.mcif', root).pathname]);
  await browser.waitFor(`window.vista?.viewer && document.querySelector('.viewer.ready') && !document.body.classList.contains('opening')`, { timeout: 60000 });
  await browser.evaluate(`[...document.querySelectorAll('.viewer:not(.bz, .tv) .side-group')].find(g => g.querySelector('legend')?.textContent === 'Scene')
    .querySelectorAll('.side-row')[1].querySelector('input').click(), true`);
  await pause(300);
  assert.equal((await browser.evaluate('window.vista.viewer.floorPlace()')).shown, true);
  await browser.waitFor(`document.querySelector('[data-xr]')`, { timeout: 10000 });
  const at = await browser.evaluate(`(() => { const r = document.querySelector('[data-xr]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await browser.waitFor(`window.vistaXR.state()?.frames > 10`, { timeout: 20000 });
  const first = await browser.evaluate('window.vistaXR.state()');
  assert.equal(first.floors, 0, 'the page\'s floor left out');
  // (the head moved half a metre to the side and turned: the light where it was)
  await browser.evaluate(`(() => { const d = window.__device; d.position.set(d.position.x + 0.5, d.position.y, d.position.z); d.quaternion.set(0, 0.38, 0, 0.92); return true; })()`);
  await pause(600);
  const after = await browser.evaluate('window.vistaXR.state()');
  assert.ok(after.light.every((x, k) => Math.abs(x - first.light[k]) < 1e-9), `the light ${first.light} then ${after.light}`);
  await browser.evaluate(`document.querySelector('[data-xr-exit]').click(), true`);
  await browser.waitFor(`!window.vistaXR.state()?.presenting`, { timeout: 10000 });
  await pause(300);
  assert.equal((await browser.evaluate('window.vista.viewer.floorPlace()')).shown, true, 'the floor back');
  assert.deepEqual(browser.logs.filter(entry => ['error', 'exception'].includes(entry.type)).map(entry => entry.text), []);
});

// AR (the user's: the Quest's passthrough, "on top of the pass-through video"): Enter AR beside Enter VR where the
// browser can; in it, no backdrop and no floor's grid (the real room seen), the crystal and the panel as in VR, its
// background's buttons hidden, Exit AR; the end leaves the page as it was.
test('AR: Enter AR where the browser can; no backdrop or grid, the crystal and the panel over the room; Exit AR', { skip }, async () => {
  await browser.goto(`${server.url}xr/`);
  await browser.waitFor(`window.__device && !(window.__device instanceof Promise) && document.querySelector('#file')`, { timeout: 30000 });
  await browser.setFiles('#file', [new URL('examples/01_MnF2_collinear.mcif', root).pathname]);
  await browser.waitFor(`window.vista?.viewer && document.querySelector('.viewer.ready') && !document.body.classList.contains('opening')`, { timeout: 60000 });
  await browser.waitFor(`document.querySelector('[data-xr-ar]')`, { timeout: 10000 });
  assert.equal(await browser.evaluate(`document.querySelector('[data-xr]').nextElementSibling.textContent`), 'Enter AR');
  const at = await browser.evaluate(`(() => { const r = document.querySelector('[data-xr-ar]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await browser.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await browser.waitFor(`window.vistaXR.state()?.frames > 10 && window.vistaXR.state().panel.drawn > 0`, { timeout: 20000 });
  const state = await browser.evaluate('window.vistaXR.state()');
  assert.deepEqual([state.presenting, state.passthrough, state.background], [true, true, null]);
  assert.equal(await browser.evaluate(`document.querySelector('.xr-bar [data-xr-exit]').textContent`), 'Exit AR');
  assert.equal(await browser.evaluate(`document.querySelector('.xr-bar [aria-label="Background"]').hidden`), true);
  assert.ok(state.scale > 0.03 && state.scale < 0.12, `scale ${state.scale}`);
  await browser.evaluate(`document.querySelector('[data-xr-exit]').click(), true`);
  await browser.waitFor(`!window.vistaXR.state()?.presenting`, { timeout: 10000 });
  assert.deepEqual(browser.logs.filter(entry => ['error', 'exception'].includes(entry.type)).map(entry => entry.text), []);
});

test('X1: the page on the panel; the trigger clicks (a tab, an operation, the player, the legend, a switch), the thumbstick moves the window, the page\'s timers on the session\'s frames; Exit VR ends it', { skip }, async () => {
  const right = await session('01_MnF2_collinear.mcif');
  await browser.evaluate('window.vistaXR.timers(true)');  // (as on a headset that holds the page's timers back)
  // The head: the bar and the tabs over the window; the column longer than it.
  const first = await browser.evaluate('window.vistaXR.state().panel');
  assert.deepEqual(first.heads, ['DIV.xr-bar', 'DIV.side-tabs'], `the head: ${first.heads}`);
  assert.ok(first.head > 40 && first.content > 640 - first.head, `the head ${first.head} px, the column ${first.content} px`);

  const aim = async selector => {
    const [x, y] = await browser.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await aimAt(await browser.evaluate(`window.vistaXR.pagePoint(${x}, ${y})`), right);
    return [x, y];
  };

  // The trigger on the Symmetry tab: its page shown.
  const [x, y] = await aim('.viewer:not(.bz, .tv) [data-page="symmetry"]');
  const pointed = (await browser.evaluate('window.vistaXR.state().hands'))[right].at;
  assert.ok(pointed && Math.abs(pointed[0] - x) < 6 && Math.abs(pointed[1] - y) < 6, `the ray at ${pointed}, the tab at ${[x, y]}`);
  await trigger();
  assert.ok(await browser.evaluate(`document.querySelector('.viewer:not(.bz, .tv) [data-page="symmetry"]').classList.contains('active')`), 'Symmetry chosen');

  // The trigger on the 2₁ screw along a: it plays, its arc's 180° (pointing alone does nothing: the user's).
  await browser.waitFor(`[...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')].some(b => b.offsetParent && /2_\\{100\\}|2100/.test(b.textContent))`, { timeout: 5000 });
  await browser.evaluate(`(() => { const b = [...document.querySelectorAll('.sym-lists:not([hidden]) .sym-op')].filter(b => b.offsetParent)[5]; b.dataset.aim = '1'; b.scrollIntoView({ block: 'center' }); return true; })()`);
  await pause(300);
  await aim('[data-aim="1"]');
  await pause(500);
  assert.ok(!(await browser.evaluate(`[...document.querySelectorAll('.mark-label')].some(label => label.textContent.includes('180'))`)), 'nothing on pointing alone');
  await trigger();
  await browser.waitFor(`[...document.querySelectorAll('.mark-label')].some(label => label.textContent.includes('180'))`, { timeout: 5000 });
  // The player, in the head while the Symmetry page shows: Stop, with the trigger, stops it.
  assert.ok((await browser.evaluate('window.vistaXR.state().panel.heads')).includes('DIV.viewer-player'), 'the player in the head');
  await browser.waitFor(`!document.querySelector('.viewer:not(.bz, .tv) [data-stop]').disabled`, { timeout: 5000 });
  await aim('.viewer:not(.bz, .tv) [data-stop]');
  await trigger();
  await browser.waitFor(`document.querySelector('.viewer:not(.bz, .tv) [data-stop]').disabled`, { timeout: 5000 });

  // The thumbstick down, the ray on the column: the window moves down it, and nothing is drawn again for it but the
  // bands it comes to.
  await aim('.viewer:not(.bz, .tv) .sym-lists:not([hidden])');
  await pause(600);
  const before_ = await browser.evaluate('window.vistaXR.state().panel');
  await browser.evaluate(`(() => { window.__device.controllers.right.updateAxes('thumbstick', 0, 1); return true; })()`);
  await pause(500);
  await browser.evaluate(`(() => { window.__device.controllers.right.updateAxes('thumbstick', 0, 0); return true; })()`);
  const after_ = await browser.evaluate('window.vistaXR.state().panel');
  assert.ok(after_.scroll > before_.scroll + 20, `the window from ${before_.scroll} to ${after_.scroll} px`);
  assert.equal(after_.drawn, before_.drawn, 'not drawn again whole');
  // The panel as the headset has it: each band in the window its canvas, and each canvas the page drawn afresh.
  await pause(400);
  const check = await browser.evaluate('window.vistaXR.panelCheck()');
  assert.ok(check.missing === 0 && check.texture === 0 && check.canvas < 50 && check.front.texture === 0 && check.front.canvas < 50,
    `the headset's panel as the page: ${JSON.stringify(check)}`);

  // Labels, on the Display page, chosen with the trigger: each atom's label in the room, one size to the eye (2.2 % of
  // its distance: some 1.5 cm at 70 cm), not 0.
  await aim('.viewer:not(.bz, .tv) [data-page="display"]');
  await trigger();
  await browser.evaluate(`(() => { const o = [...document.querySelectorAll('.viewer:not(.bz, .tv) .side-option')].find(o => o.textContent.trim() === 'Labels'); o.dataset.aim = 'labels'; o.scrollIntoView({ block: 'center' }); return true; })()`);
  await pause(400);
  await aim('[data-aim="labels"] input');
  await trigger();
  await browser.waitFor(`window.vistaXR.state().labels.length >= 6`, { timeout: 5000 });
  const tall = await browser.evaluate('window.vistaXR.state().labels');
  assert.ok(tall.every(h => h > 0.008 && h < 0.06), `the labels' heights: ${tall.slice(0, 6)}`);
  // A slider (the browser's own), the trigger three quarters along it: its value three quarters of its range.
  const slider = await browser.evaluate(`(() => { const input = [...document.querySelectorAll('.viewer:not(.bz, .tv) .side-slider input[type=range]')].find(i => i.offsetParent);
    input.scrollIntoView({ block: 'center' }); input.dataset.aim = 'slider'; return { min: Number(input.min), max: Number(input.max), value: Number(input.value) }; })()`);
  await pause(400);
  const [sx, sy] = await browser.evaluate(`(() => { const r = document.querySelector('[data-aim="slider"]').getBoundingClientRect(); return [r.left + 0.75 * r.width, r.top + r.height / 2]; })()`);
  await aimAt(await browser.evaluate(`window.vistaXR.pagePoint(${sx}, ${sy})`), right);
  await trigger();
  const slid = Number(await browser.evaluate(`document.querySelector('[data-aim="slider"]').value`));
  const wanted = slider.min + 0.75 * (slider.max - slider.min);
  assert.ok(Math.abs(slid - wanted) < 0.1 * (slider.max - slider.min), `the slider at ${slid}, ${wanted} wanted (from ${slider.value})`);

  // The foot, at the column's end: a species faded by the trigger on its legend, and the bonds switched on.
  for (const [selector, pressed] of [['.viewer:not(.bz, .tv) .legend-item[data-index="1"]', 'true'], ['.viewer:not(.bz, .tv) [data-bonds]', 'false']]) {
    await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'nearest' }), true`);
    await pause(300);
    assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-pressed')`), pressed, selector);
    await aim(selector);
    await trigger();
    assert.notEqual(await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-pressed')`), pressed, `${selector} pressed`);
  }

  // The background, grey from the bar.
  await aim('.xr-bar [data-ground="Grey"]');
  await trigger();
  assert.equal(await browser.evaluate('window.vistaXR.state().background'), '9a9a9a');
  await aim('.xr-bar [data-ground="White"]');
  await trigger();

  // The polyhedra lighter in the session (no glossy material left); Exit VR, on the panel's bar, ends it, the glossy
  // faces back.
  assert.equal(await browser.evaluate('window.vistaXR.state().heavy'), 0, 'no glossy material in the session');
  await aim('[data-xr-exit]');
  await trigger();
  await browser.waitFor(`window.vistaXR.state() === null && !document.body.classList.contains('xr-session') && !document.querySelector('.xr-bar')`, { timeout: 10000 });
});

test('X2: the trigger on an atom chooses it, its card beside it (pointing alone, nothing); the end gives the viewer its camera back', { skip }, async () => {
  const right = await session('01_MnF2_collinear.mcif');
  // The atom nearest the eyes (nothing of the crystal before it).
  const atoms = await browser.evaluate(`window.vista.viewer.positions().map(p => ({ species: p.species, at: window.vistaXR.scenePoint(p.at) }))`);
  const eyes = [0, 1.6, 0];
  const atom = atoms.reduce((best, a) => (Math.hypot(...a.at.map((x, k) => x - eyes[k])) < Math.hypot(...best.at.map((x, k) => x - eyes[k])) ? a : best));
  await aimAt(atom.at, right);
  await browser.waitFor(`window.vistaXR.state().hands[${right}].crystal`, { timeout: 5000 });
  await pause(500);
  assert.equal(await browser.evaluate('window.vistaXR.state().card'), null, 'no card on pointing alone');
  await trigger();
  await browser.waitFor(`window.vistaXR.state().card && !document.querySelector('.viewer:not(.bz, .tv) .viewer-side').textContent.includes('Click up to three atoms')`, { timeout: 5000 });
  const card = await browser.evaluate('window.vistaXR.state().card');
  assert.ok(card.includes(atom.species), `its card: ${card}`);
  await browser.evaluate('window.vistaXR.exit()');
  await browser.waitFor(`window.vistaXR.state() === null`, { timeout: 10000 });
  await pause(300);
  const ink = await browser.evaluate(`(() => { const c = window.vista.viewer.image(0.5); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++; return n; })()`);
  assert.ok(ink > 1000, `drawn again from its own camera: ${ink} px of ink`);
});

test("staying in VR: from the headset's pages, the links and forms lead to the headset's pages; a 230 crystal opens there", { skip }, async () => {
  const base = new URL('xr/', server.url).href;
  await browser.goto(`${base}`);
  await browser.waitFor(`document.querySelector('#examples [data-file]') && document.querySelector('a.brand')`, { timeout: 30000 });
  const hrefs = await browser.evaluate(`({ brand: document.querySelector('a.brand').href, help: [...document.querySelectorAll('a')].find(a => /help\\/$/.test(a.href))?.href ?? null,
    form: (() => { const f = document.getElementById('list-go'); return f ? new URL(f.getAttribute('action'), document.baseURI).href : null; })() })`);
  assert.equal(hrefs.brand, base);
  assert.equal(hrefs.help, `${base}help/`);
  // The start page's search of the 230, sent: the headset's 230 page.
  await browser.evaluate(`(() => { const f = document.getElementById('list-go'); f.querySelector('input').value = 'rutile'; f.requestSubmit(); return true; })()`);
  await browser.waitFor(`location.pathname.endsWith('/xr/230/') && document.querySelectorAll('.start-open').length === 230`, { timeout: 30000 });
  assert.ok((await browser.evaluate('location.href')).startsWith(`${base}230/`), "the search went to the headset's 230");
  assert.equal(await browser.evaluate(`document.querySelector('a.brand').href`), base, "its logo back to the headset's start page");
  // One of the 230 opened from there: the headset's start page, the crystal shown, Enter VR there.
  const card = await browser.evaluate(`document.querySelector('.start-open[data-number="136"]').href`);
  assert.ok(card.startsWith(`${base}#230/`), `a card: ${card}`);
  await browser.evaluate(`document.querySelector('.start-open[data-number="136"]').click(); true`);
  await browser.waitFor(`location.pathname.endsWith('/xr/') && window.vista?.viewer && document.querySelector('.viewer.ready') && document.querySelector('[data-xr]')`, { timeout: 60000 });
  // The help page: its own links back to the headset's pages.
  await browser.goto(`${base}help/`);
  await browser.waitFor(`document.querySelector('a.brand')`, { timeout: 30000 });
  assert.equal(await browser.evaluate(`document.querySelector('a.brand').href`), base, "the help page's logo");
});

test('X3: the Brillouin zone in the room from the bar, its points and lines\' names there; the trigger near Γ chooses it, its card and ring shown, near X the distance; back to the crystal', { skip }, async () => {
  const right = await session('01_MnF2_collinear.mcif');
  const bar = async selector => {
    const [x, y] = await browser.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await aimAt(await browser.evaluate(`window.vistaXR.pagePoint(${x}, ${y})`), right);
    await trigger();
  };
  await bar('[data-xr-zone]');
  await browser.waitFor(`window.vistaXR.state().view === 'zone' && window.vistaXR.state().zoneMarks > 0 && window.vistaXR.state().zoneShown > 0`, { timeout: 15000 });
  const state = await browser.evaluate('window.vistaXR.state()');
  assert.equal(state.error, null, 'no error');
  // The lines' names (shown by default), at their lines.
  await browser.waitFor(`(window.vistaXR.state().zoneExtras ?? []).includes('Σ')`, { timeout: 5000 });
  // Held by the grip, as the crystal is: moved 10 cm to the right with the hand.
  await browser.evaluate(`(() => { const c = window.__device.controllers.right; c.position.set(0.3, 1.0, -0.3); c.quaternion.set(0, 0, 0, 1); return true; })()`);
  await pause(200);
  const was = (await browser.evaluate('window.vistaXR.state()')).shown.position;
  await browser.evaluate(`window.__device.controllers.right.updateButtonValue('squeeze', 1), 1`);
  await pause(200);
  await browser.evaluate(`(() => { const c = window.__device.controllers.right; c.position.set(0.4, 1.0, -0.3); return true; })()`);
  await pause(300);
  await browser.evaluate(`window.__device.controllers.right.updateButtonValue('squeeze', 0), 1`);
  await pause(200);
  const now = (await browser.evaluate('window.vistaXR.state()')).shown.position;
  assert.ok(Math.abs(now[0] - was[0] - 0.1) < 0.01 && Math.abs(now[1] - was[1]) < 0.01, `the zone from ${was} to ${now}`);
  // Γ, chosen with the trigger near it: the zone's card for it, and its ring.
  const gamma = await browser.evaluate(`window.vistaXR.zonePoint('Γ')`);
  assert.ok(gamma, 'Γ in the room');
  await aimAt(gamma, right);
  await trigger();
  await browser.waitFor(`window.vistaXR.state().card && window.vistaXR.state().card.includes('Γ')`, { timeout: 5000 });
  await browser.waitFor(`window.vistaXR.state().zoneExtras.includes('ring')`, { timeout: 5000 });
  // X besides: the distance between them, in Å⁻¹ with the 2π, as the view gives it.
  await aimAt(await browser.evaluate(`window.vistaXR.zonePoint('X')`), right);
  await trigger();
  await browser.waitFor(`window.vistaXR.state().zoneExtras.some(text => text.endsWith('Å⁻¹'))`, { timeout: 5000 });
  const extras = await browser.evaluate('window.vistaXR.state().zoneExtras');
  assert.equal(extras.filter(text => text === 'ring').length, 2, `two rings: ${extras}`);
  // Back to the crystal from the bar.
  await bar('[data-xr-zone]');
  await browser.waitFor(`window.vistaXR.state().view === 'structure' && window.vistaXR.state().zoneShown === 0`, { timeout: 10000 });
  await browser.evaluate('window.vistaXR.exit()');
  await browser.waitFor(`window.vistaXR.state() === null`, { timeout: 10000 });
});
