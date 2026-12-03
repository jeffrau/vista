// The bar on one line, always (the user's: never two, on a phone a hard rule). As it narrows its tools take their short
// forms one step at a time, each only where the one before is not enough: the groups' words gone (Crystal, Magnetic),
// the notation by a rotation in each (4₀₀₁ | C₄z, as Find Γ's), the groups by Find Γ's magnet and the magnet struck
// through, the logo without the name, Open as a folder; then the structure's name is cut short (…), and shown whole in a
// card, as the site's hover cards are (after 180 ms under the pointer; a tap at once, again to put it away).
const STEPS = ['short-words', 'short-notation', 'short-regime', 'short-brand', 'short-open'];
const ROOM = 150;  // px of the name kept before another step is taken (after the last, it is cut short)
const DELAY = 180;  // ms, as every card of the page's

export function fitBar(bar) {
  const title = bar.querySelector('.file-name');
  let pending = false;
  const crowded = () => bar.scrollWidth > bar.clientWidth + 1
    || Boolean(title?.textContent.trim() && title.clientWidth < Math.min(title.scrollWidth, ROOM));
  function fit() {
    pending = false;
    bar.classList.remove(...STEPS);
    for (const step of STEPS) {
      if (!crowded()) break;
      bar.classList.add(step);
    }
  }
  const later = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(fit);
  };
  new ResizeObserver(later).observe(bar);
  new MutationObserver(later).observe(bar, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  document.fonts?.ready.then(later);
  fit();

  // The name's card, where it is cut short.
  if (!title) return;
  const card = Object.assign(document.createElement('div'), { className: 'viewer-tip bar-tip', hidden: true });
  card.setAttribute('role', 'tooltip');
  document.body.append(card);
  let timer = 0;
  const cut = () => title.scrollWidth > title.clientWidth + 1;
  const show = () => {
    clearTimeout(timer);
    if (!cut()) return;
    card.innerHTML = `<span class="side-card-head"><b>${title.innerHTML}</b></span>`;
    card.hidden = false;
    const r = title.getBoundingClientRect();
    card.style.left = `${Math.max(8, Math.min(r.left, innerWidth - card.offsetWidth - 8))}px`;
    card.style.top = `${r.bottom + 6}px`;
  };
  const hide = () => { clearTimeout(timer); card.hidden = true; };
  title.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') timer = setTimeout(show, DELAY); });
  title.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hide(); });
  title.addEventListener('click', () => (card.hidden ? show() : hide()));
  document.addEventListener('pointerdown', event => { if (!title.contains(event.target)) hide(); }, true);
  window.addEventListener('resize', hide);
}
