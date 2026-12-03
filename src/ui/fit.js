// Tables of class fit (find-gamma's static/fit.js, the user's: its MAGNDATA list's way): a cell of the last column
// longer than its column is cut short, marked clipped for the ellipsis over its end (style.css), and shows its content
// whole, typeset as in the cell, in a card laid over it: after a moment under the pointer, or, on a touch screen, once
// tapped (until the next tap elsewhere). Cells that fit show nothing. The marks are renewed whenever a table changes
// (the bonds' list is made again as its doublets or its shells change) or the window does; the listeners are the
// document's, set once. Any other cell of class fit-cell, in a table of class fits, likewise; or, with its whole content
// given (data-full, as HTML), cut short as it is written and that content its card's (the sites' names: a shared site's
// main element, then …, the user's).
const DELAY = 180;  // ms, as every card of the page's
const CELLS = 'table.fit td:last-child, table.fits td.fit-cell';
const TABLES = 'table.fit, table.fits';

export function fitTables() {
  let tip = null, shown = null;
  const clipped = cell => cell.dataset.full !== undefined || (cell.clientWidth > 0 && cell.scrollWidth > cell.clientWidth + 1);
  const cells = () => [...document.querySelectorAll(CELLS)];

  let pending = false;
  function mark() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const all = cells();
      const cut = all.map(clipped);  // (every width read before any is marked)
      all.forEach((cell, i) => cell.classList.toggle('clipped', cut[i] && cell.dataset.full === undefined));  // (its … its own)
    });
  }
  new MutationObserver(records => {
    // (a table changed, or added, or a page holding one shown: its widths only known then)
    if (records.some(record => record.target.closest?.(TABLES) || record.target.querySelector?.(TABLES)
      || [...record.addedNodes].some(node => node.querySelector?.(TABLES)))) mark();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', mark);
  document.fonts?.ready.then(mark);

  function show(cell) {
    if (shown === cell) return;
    hide();
    if (!clipped(cell)) return;
    tip = document.createElement('div');
    tip.className = 'fit-tip';
    tip.setAttribute('aria-hidden', 'true');  // (the cell holds the content for screen readers)
    const style = getComputedStyle(cell);
    for (const name of ['fontSize', 'color', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'lineHeight']) tip.style[name] = style[name];
    // (in a span of its own: the card a flex box, each piece of the content else an item of it, centred, its subscripts
    // raised: the user's)
    const content = document.createElement('span');
    if (cell.dataset.full !== undefined) content.innerHTML = cell.dataset.full;
    else content.append(...[...cell.childNodes].map(node => node.cloneNode(true)));
    tip.append(content);
    document.body.append(tip);
    // Over the cell, from its left edge, as tall as it; moved left as far as it must be to stay in the window.
    const box = cell.getBoundingClientRect();
    const left = Math.max(4, Math.min(box.left, document.documentElement.clientWidth - tip.offsetWidth - 4));
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${box.top + window.scrollY}px`;
    tip.style.minHeight = `${box.height}px`;
    tip.style.minWidth = `${box.width}px`;
    shown = cell;
  }
  function hide() {
    tip?.remove();
    tip = shown = null;
  }
  const cellOf = target => (target instanceof Element ? target.closest(CELLS) : null);

  let timer = 0, waiting = null;
  const later = cell => {
    if (waiting === cell) return;
    clearTimeout(timer);
    waiting = cell;
    timer = setTimeout(() => { timer = 0; waiting = null; show(cell); }, DELAY);
  };
  const cancel = () => { clearTimeout(timer); timer = 0; waiting = null; };
  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const cell = cellOf(event.target);
    if (!cell) { cancel(); hide(); } else if (shown) show(cell); else later(cell);
  });
  document.addEventListener('pointerout', event => {
    if (event.pointerType === 'touch') return;
    const cell = cellOf(event.target);
    if (cell && !cell.contains(event.relatedTarget)) cancel();
    if (shown && !shown.contains(event.relatedTarget)) hide();
  });
  let touch = false;  // (whether the last press was a finger's)
  document.addEventListener('pointerdown', event => { touch = event.pointerType === 'touch'; }, true);
  document.addEventListener('click', event => {
    if (!touch) return;  // (a mouse's card comes and goes with the pointer)
    const cell = cellOf(event.target);
    if (cell && clipped(cell)) {
      if (shown === cell) hide(); else show(cell);
    } else if (!cell || cell !== shown) hide();
  });
  window.addEventListener('scroll', () => { cancel(); hide(); }, { passive: true, capture: true });
  window.addEventListener('resize', () => { cancel(); hide(); });
  mark();
  return { mark };
}
