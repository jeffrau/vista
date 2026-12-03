// Headless Chromium over the DevTools protocol, with no dependencies (Node's own WebSocket): load a page, run
// JavaScript in it, give a file input its files, read the console, save screenshots.
//
//   import { launch } from './tools/cdp.mjs';
//   const browser = await launch({ phone: false });
//   await browser.goto('http://127.0.0.1:8765/');
//   await browser.evaluate('document.title');
//   await browser.setFiles('#file', ['examples/01_MnF2_collinear.mcif']);
//   await browser.screenshot('/var/tmp/vista/shot.png');
//   await browser.close();
//
// As a command: node tools/cdp.mjs <url> [--eval <expression>] [--shot <file.png>] [--phone] [--wait <ms>]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESKTOP = { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, mobile: true };

export async function launch({ phone = false, viewport, flags = [] } = {}) {  // (flags: more of Chromium's, a GPU's say)
  mkdirSync('/var/tmp/vista', { recursive: true });
  const profile = mkdtempSync('/var/tmp/vista/chromium-');
  const chrome = spawn('chromium', [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--enable-unsafe-swiftshader', ...flags, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((found, fail) => {
    let text = '';
    const timer = setTimeout(() => fail(new Error('Chromium did not start')), 15000);
    chrome.stderr.on('data', chunk => {
      text += chunk;
      const match = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); found(match[1]); }
    });
    chrome.once('exit', code => fail(new Error(`Chromium exited (${code})`)));
  });
  const { host } = new URL(endpoint);
  const targets = await (await fetch(`http://${host}/json/list`)).json();
  const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((open, fail) => { socket.onopen = open; socket.onerror = fail; });

  let id = 0;
  const waiting = new Map();
  const listeners = new Map();
  const logs = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id && waiting.has(message.id)) {
      const { done, fail } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) fail(new Error(`${message.error.message} ${message.error.data ?? ''}`));
      else done(message.result);
    } else if (message.method) {
      if (message.method === 'Runtime.consoleAPICalled') {
        logs.push({ type: message.params.type, text: message.params.args.map(arg => arg.value ?? arg.description).join(' ') });
      } else if (message.method === 'Runtime.exceptionThrown') {
        const details = message.params.exceptionDetails;
        logs.push({ type: 'exception', text: details.exception?.description ?? details.text });
      } else if (message.method === 'Log.entryAdded') {
        logs.push({ type: message.params.entry.level, text: `${message.params.entry.text} ${message.params.entry.url ?? ''}`.trim() });
      }
      for (const listener of listeners.get(message.method) ?? []) listener(message.params);
    }
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    const n = ++id;
    waiting.set(n, { done, fail });
    socket.send(JSON.stringify({ id: n, method, params }));
  });
  const once = method => new Promise(done => {
    const list = listeners.get(method) ?? [];
    const listener = params => { list.splice(list.indexOf(listener), 1); done(params); };
    list.push(listener);
    listeners.set(method, list);
  });

  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable'), send('DOM.enable')]);
  await send('Emulation.setDeviceMetricsOverride', viewport ?? (phone ? PHONE : DESKTOP));
  if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  const browser = {
    logs,
    send,
    // Each event of a method, to listener (a trace's, say), until the browser is closed.
    on(method, listener) { listeners.set(method, [...(listeners.get(method) ?? []), listener]); },
    async goto(url) {
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;
    },
    // The value of an expression (awaited if a promise); an exception in the page is thrown here.
    async evaluate(expression, { timeout = 30000 } = {}) {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      }
      return result.result.value;
    },
    // Wait until an expression is truthy (polled), and return its value; a page still changing to the next (its context
    // gone mid-poll: the publish's headset test, after the one before it) is waited out as not yet.
    async waitFor(expression, { timeout = 15000, every = 50 } = {}) {
      const end = Date.now() + timeout;
      for (;;) {
        const value = await browser.evaluate(expression).catch(error => {
          if (/navigated or closed|context was destroyed|Cannot find context/.test(error.message)) return undefined;
          throw error;
        });
        if (value) return value;
        if (Date.now() > end) throw new Error(`timed out waiting for ${expression}`);
        await new Promise(next => setTimeout(next, every));
      }
    },
    async setFiles(selector, paths) {
      const { root } = await send('DOM.getDocument');
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      if (!nodeId) throw new Error(`no ${selector}`);
      await send('DOM.setFileInputFiles', { nodeId, files: paths.map(path => resolve(path)) });
    },
    // The mouse at (x, y) in CSS px: moved there, or pressed and released there; a finger's tap (touch emulation).
    async hover(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    },
    async click(x, y, modifiers = 0) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, modifiers });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, modifiers });
    },
    async drag(x1, y1, x2, y2, steps = 8) {  // the left button held from one point to the other
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1 });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
      for (let n = 1; n <= steps; n++) {
        const x = x1 + (x2 - x1) * n / steps, y = y1 + (y2 - y1) * n / steps;
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
    },
    async tap(x, y) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async key(key, code = key) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
    },
    // A screenshot of part of the page (CSS px), as a PNG data URL.
    async capture({ x, y, width, height }) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } });
      return `data:image/png;base64,${data}`;
    },
    async screenshot(path) {
      await browser.evaluate('document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))');
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      mkdirSync(dirname(resolve(path)), { recursive: true });
      writeFileSync(path, Buffer.from(data, 'base64'));
      return path;
    },
    async close() {
      socket.close();
      chrome.kill();
      await new Promise(done => chrome.once('exit', done));
      rmSync(profile, { recursive: true, force: true });
    },
  };
  return browser;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const flag = name => { const i = args.indexOf(name); return i >= 0 ? (args.splice(i, 1), true) : false; };
  const expression = option('--eval');
  const shot = option('--shot');
  const wait = Number(option('--wait') ?? 0);
  const phone = flag('--phone');
  const browser = await launch({ phone });
  try {
    await browser.goto(args[0]);
    if (wait) await new Promise(next => setTimeout(next, wait));
    if (expression) console.log(JSON.stringify(await browser.evaluate(expression), null, 1));
    if (shot) console.log('saved', await browser.screenshot(shot));
    for (const entry of browser.logs) console.log(`[${entry.type}] ${entry.text}`);
  } finally {
    await browser.close();
  }
}
