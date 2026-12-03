// The help page (help/index.html): a point and its number on the picture lit together (the user's: red, as the logo's
// ligands), while the pointer is over either, or held by a click or a tap on the point until another or the same; and a
// picture clicked zoomed on the page itself, its numbers with it (the user's: not a page of its own), filling the
// window, then at its own size where that is larger (a click on it again), put away by a click beside it, its × or
// Escape; there a number's point in a card, as the site's hover cards are (the user's).

const number = mark => mark.textContent.trim();

// Each part's points with a number, and the numbers on its pictures; the one under the pointer (or focused) and the one
// held, each { part, n }.
const parts = [...document.querySelectorAll('.help-part')].map(part => ({
  part,
  points: [...part.querySelectorAll('.help-points li')].filter(li => li.querySelector(':scope > .help-mark:first-child')),
  marks: [...part.querySelectorAll('.help-frame .help-mark')],
}));
let over = null, held = null;
const same = (p, q) => Boolean(p && q && p.part === q.part && p.n === q.n);
function paint() {
  for (const { part, points, marks } of parts) {
    for (const element of [...points, ...marks]) {
      const at = { part, n: number(element.matches('.help-mark') ? element : element.firstElementChild) };
      element.classList.toggle('lit', same(at, over) || same(at, held));
    }
  }
}
for (const { part, points, marks } of parts) {
  for (const li of points) {
    const at = { part, n: number(li.firstElementChild) };
    li.tabIndex = 0;
    const on = () => { over = at; paint(); }, off = () => { if (same(over, at)) over = null; paint(); };
    li.addEventListener('pointerenter', on);
    li.addEventListener('pointerleave', off);
    li.addEventListener('focus', on);
    li.addEventListener('blur', off);
    li.addEventListener('click', event => {
      if (event.target.closest('a')) return;  // (a link in it followed, nothing held)
      held = same(held, at) ? null : at;
      paint();
    });
  }
  for (const mark of marks) {
    const at = { part, n: number(mark) };
    mark.addEventListener('pointerenter', () => { over = at; paint(); });
    mark.addEventListener('pointerleave', () => { if (same(over, at)) over = null; paint(); });
  }
}

// The zoomed picture: a veil over the page, the picture's frame (its image and numbers) copied onto it.
const zoom = Object.assign(document.createElement('div'), { className: 'help-zoom', hidden: true });
zoom.setAttribute('role', 'dialog');
zoom.setAttribute('aria-modal', 'true');
const close = Object.assign(document.createElement('button'), { type: 'button', className: 'help-zoom-close', textContent: '×' });
close.setAttribute('aria-label', 'Close');
zoom.append(close);
document.body.append(zoom);
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let shown = null;  // { frame (the copy), from (the picture's frame on the page), full (at its own size) }

// The copy's size: filling the window (less its margins; the user's), or the picture's own size where that is larger
// (its pixels are twice the screen's), a click on it again. Its width and height both set, from the picture's size as
// the page gives it (the copy's own is not known in every browser until it is decoded: it opened at its full pixels).
function fit() {
  const { frame, size: [w, h] } = shown;
  const own = w / 2, ratio = w / h;
  const room = Math.min(innerWidth - 32, (innerHeight - 32) * ratio);
  const width = Math.round(shown.full ? Math.max(own, room) : room);
  frame.style.width = `${width}px`;
  frame.style.height = `${Math.round(width / ratio)}px`;
  frame.classList.toggle('grows', !shown.full && own > room + 1);
  frame.classList.toggle('full', shown.full);
}
function open(from) {
  const frame = from.cloneNode(true);
  frame.querySelectorAll('a').forEach(a => a.replaceWith(...a.childNodes));
  const image = from.querySelector('img'), box = from.getBoundingClientRect();
  const size = [Number(image.getAttribute('width')) || image.naturalWidth || box.width * 2,
    Number(image.getAttribute('height')) || image.naturalHeight || box.height * 2];
  shown = { frame, from, size, full: false };
  zoom.append(frame);
  zoom.hidden = false;
  document.body.classList.add('zooming');
  fit();
  close.focus({ preventScroll: true });
  if (still()) return;
  const [a, b] = [from.getBoundingClientRect(), frame.getBoundingClientRect()];
  frame.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`, transformOrigin: '0 0' },
    { transform: 'none', transformOrigin: '0 0' }], { duration: 220, easing: 'ease-out' });
  zoom.animate([{ backgroundColor: 'transparent' }, {}], { duration: 220, easing: 'ease-out' });
}
function shut() {
  if (!shown) return;
  hideTip();
  const { frame, from } = shown;
  shown = null;
  const done = () => { frame.remove(); zoom.hidden = true; document.body.classList.remove('zooming'); };
  if (still()) { done(); return; }
  const [a, b] = [from.getBoundingClientRect(), frame.getBoundingClientRect()];
  frame.animate([{ transform: 'none', transformOrigin: '0 0' },
    { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`, transformOrigin: '0 0' }], { duration: 180, easing: 'ease-in' });
  zoom.animate([{}, { backgroundColor: 'transparent' }], { duration: 180, easing: 'ease-in' }).finished.then(done);
}
// The zoomed picture's numbers: each its point's words in a card, headed by its part (after 180 ms, at once from number
// to number; a tap at once), the number lit while it shows.
const tip = Object.assign(document.createElement('div'), { className: 'viewer-tip help-tip', hidden: true });
tip.setAttribute('role', 'tooltip');
document.body.append(tip);
let tipTimer = null, tipped = null, tipGone = -Infinity;  // (when the last card was put away: the next at once soon after)
function showTip(mark) {
  clearTimeout(tipTimer);
  const part = shown.from.closest('.help-part');
  const li = [...part.querySelectorAll('.help-points li')].find(each => each.firstElementChild?.matches('.help-mark') && number(each.firstElementChild) === number(mark));
  if (!li) return;
  const words = li.cloneNode(true);
  words.firstElementChild.remove();
  words.querySelectorAll('a').forEach(a => a.replaceWith(...a.childNodes));
  tip.innerHTML = `<span class="side-card-head"><b>${part.querySelector('h2').textContent}</b><span>${number(mark)}</span></span>`;
  tip.append(...words.childNodes);
  tipped?.classList.remove('lit');
  tipped = mark;
  mark.classList.add('lit');
  tip.hidden = false;
  const r = mark.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const left = r.right + 8 + w <= innerWidth - 8 ? r.right + 8 : Math.max(8, r.left - 8 - w);
  const top = r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
  Object.assign(tip.style, { left: `${left}px`, top: `${top}px` });
}
function hideTip() {
  clearTimeout(tipTimer);
  if (!tip.hidden) tipGone = performance.now();
  tip.hidden = true;
  tipped?.classList.remove('lit');
  tipped = null;
}
zoom.addEventListener('pointerover', event => {
  const mark = event.target.closest('.help-mark');
  if (!mark || event.pointerType !== 'mouse') return;
  clearTimeout(tipTimer);
  if (!tip.hidden || performance.now() - tipGone < 400) showTip(mark);
  else tipTimer = setTimeout(() => showTip(mark), 180);
});
zoom.addEventListener('pointerout', event => {
  const mark = event.target.closest('.help-mark');
  if (mark && !mark.contains(event.relatedTarget) && event.pointerType === 'mouse') hideTip();
});
zoom.addEventListener('scroll', hideTip);

for (const frame of document.querySelectorAll('.help-part .help-frame')) {
  frame.addEventListener('click', event => {
    event.preventDefault();
    open(frame);
  });
}
zoom.addEventListener('click', event => {
  const mark = event.target.closest('.help-mark');
  if (shown && mark) { if (tipped === mark) hideTip(); else showTip(mark); return; }  // (a tap: its card at once, again to put it away)
  hideTip();
  if (shown && shown.frame.contains(event.target) && (shown.full || shown.frame.classList.contains('grows'))) {
    shown.full = !shown.full;
    fit();
  } else if (event.target !== close) shut();
});
close.addEventListener('click', shut);
document.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });
window.addEventListener('resize', () => shown && fit());
