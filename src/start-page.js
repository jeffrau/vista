// The start page at once (the user's: its thumbnails were slow): the examples' cards, the recent files', the file input
// and the window's drop, made by this module and the few it needs before the rest of the page (the viewer's modules,
// three.js, moyo's WebAssembly) is asked for, so that they and their thumbnails do not wait behind it. index.html loads
// this module alone, and it loads src/main.js once the cards are made. Each card's group is set once KaTeX has come, its
// line kept until then. A card clicked, or a file chosen or dropped, before the page can open it is opened as soon as
// it can be (opening, from src/main.js).
import { EXAMPLES, magnetic } from './examples.js';
import { CARDS } from './example-cards.js';
import { cardElement, forgetRecent, recentFiles, typesetCards } from './ui/start.js';

const examples = document.getElementById('examples');
const recent = document.getElementById('recent');
const recentHead = document.getElementById('recent-head');
const katexLoading = import('katex').then(module => module.default ?? module, () => null);

// What opens a card: main.js's, once it has come; the clicks before it, kept in order.
let open = null;
const waiting = [];
const ask = (...request) => {
  request[2]?.classList.add('loading');  // (a card marked at once: the page may still be coming)
  document.body.classList.add('opening');  // (and the viewer's frame over the page at once: src/main.js's load)
  return open ? open(...request) : waiting.push(request);
};
window.vista ??= {};  // (the state the tests look at, filled by src/main.js)
export function opening(handler) {
  open = handler;
  for (const request of waiting.splice(0)) handler(...request);
}

for (const example of EXAMPLES) {
  const thumb = `thumbs/${example.file.replace(/\.[^.]+$/, '')}.webp`;
  examples.querySelector(`.start-cards[data-magnetic="${magnetic(example)}"]`).append(cardElement({ title: example.name, ...CARDS[example.file], thumb: CARDS[example.file] ? thumb : null },
    { file: example.file, onOpen: card => ask('example', example, card) }));
}
katexLoading.then(katex => typesetCards(examples, katex));

// The footnote's ?: its card of how it is done, as the site's hover cards are (shown after 180 ms, kept while the
// pointer is over it or the card, its links followed; a tap or a click at once, again to put it away; Escape too).
{
  const mark = document.querySelector('.about-mark'), card = document.getElementById('about-card');
  let timer = 0, held = false;
  const show = on => { clearTimeout(timer); card.hidden = !on; mark.setAttribute('aria-expanded', String(on)); if (!on) held = false; };
  const hovering = event => event.pointerType === 'mouse';
  mark?.addEventListener('pointerenter', event => { if (hovering(event) && card.hidden) timer = setTimeout(() => show(true), 180); });
  for (const element of [mark, card]) {
    element?.addEventListener('pointerleave', event => { if (hovering(event) && !held) timer = setTimeout(() => show(false), 250); });
    element?.addEventListener('pointerenter', event => { if (hovering(event) && !card.hidden) clearTimeout(timer); });
  }
  mark?.addEventListener('click', () => { const on = card.hidden || !held; show(on); held = on; });
  document.addEventListener('pointerdown', event => { if (!card.hidden && !card.contains(event.target) && !mark.contains(event.target)) show(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !card.hidden) show(false); });
}

// The recent files (src/ui/start.js keeps them), again after one is kept or forgotten.
export async function showRecent() {
  const files = await recentFiles();
  recent.replaceChildren(...files.map(entry => cardElement(entry, {
    recent: entry.name,
    onOpen: card => ask('recent', entry, card),
    onForget: async () => { await forgetRecent(entry.name); showRecent(); },
  })));
  recent.hidden = recentHead.hidden = !files.length;
  typesetCards(recent, await katexLoading);
}
showRecent();

// A file chosen, or dropped anywhere on the window (the counter keeping the highlight while the pointer crosses the
// page's own elements): asked for from the start, as a card is.
const input = document.getElementById('file');
input.addEventListener('change', () => {
  if (input.files[0]) ask('file', input.files[0]);
  input.value = '';  // the same file chosen again is read again
});
let dragging = 0;
const files = event => [...(event.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragenter', event => {
  if (!files(event)) return;
  event.preventDefault();
  dragging++;
  document.body.classList.add('dragging');
});
window.addEventListener('dragover', event => files(event) && event.preventDefault());
window.addEventListener('dragleave', event => {
  if (!files(event)) return;
  dragging = Math.max(0, dragging - 1);
  if (!dragging) document.body.classList.remove('dragging');
});
window.addEventListener('drop', event => {
  if (!files(event)) return;
  event.preventDefault();
  dragging = 0;
  document.body.classList.remove('dragging');
  const file = event.dataTransfer.files[0];
  if (file) ask('file', file);
});

// Vista as an app (the user's: "a little install to home screen button when possible"): the service worker (sw.js: the
// network first, its copies offline) on the site itself, and an Install button in the bar while the browser offers to
// install Vista (Chrome's beforeinstallprompt), gone once it is.
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
{
  const install = document.getElementById('install');
  let offer = null;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();  // (this button in place of the browser's own bar)
    offer = event;
    install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!offer) return;
    offer.prompt();
    await offer.userChoice.catch(() => null);
    offer = null;
    install.hidden = true;
  });
  window.addEventListener('appinstalled', () => { offer = null; install.hidden = true; });
}

// The rest of the page, now that the cards (and their thumbnails' requests) are made.
import('./main.js').catch(error => console.error(error));
