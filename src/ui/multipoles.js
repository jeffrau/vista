// The Multipoles section of the Symmetry page (find-gamma's Multipoles table and static/harmonics.js): each multipole
// of the crystal's point group, Γ0+ (scalar) to Γ6+, with the axial vector, and its decomposition into irreps. An irrep
// shows, while the pointer is on it (after 180 ms, then following at once), or once tapped, a card of that row's
// functions that transform as it (src/groups/harmonics.js): f_ℓa = …, or f^(n)_ℓa for its n-th copy, a larger irrep's
// partners one under the other, each copy after a gap. A click (a tap once its card shows) copies the card as plain text.
import { math } from './format.js';
import { plain } from './plain.js';
import { crystalPointGroup } from '../groups/permutation.js';
import { harmonicCards } from '../groups/harmonics.js';

const DELAY = 180;  // ms, as every card of the page's
const TICK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

// Each copy's functions as f_ℓa = …, or f^(n)_ℓa for the n-th of several copies (TeX).
export const functionLines = (copies, ell) => copies.map((copy, n) => copy.map((f, a) => `f${copies.length > 1 ? `^{(${n + 1})}` : ''}_{${ell},${a + 1}} = ${f}`));

// The section, its table (each multipole's name, its Γ, its irreps) filled once the page is drawn (a cubic group's cards take about 0.2 s).
export function multipolesSection(structure, symmetry, { katex = null } = {}) {
  const section = document.createElement('details');
  section.className = 'side-section multipoles';
  section.open = true;
  section.innerHTML = '<summary>Multipoles</summary><table class="side-table multipole-table"><thead><tr><th colspan="2">Multipole</th>'
    + '<th>Irreps</th></tr></thead><tbody></tbody></table>';
  const table = section.querySelector('tbody');
  let cards = null;
  setTimeout(() => {
    try {
      cards = harmonicCards(crystalPointGroup(structure, symmetry).pointGroup);
    } catch (error) {
      console.error(error);
      section.remove();
      return;
    }
    table.innerHTML = Object.entries(cards).map(([row, card]) => {
      const parts = card.decomposition.map(({ label, count }) =>
        `<span class="part" data-irrep="${label}">${math(katex, `${count > 1 ? count : ''}${label}`)}</span>`).join(`<wbr>${math(katex, '{}\\oplus{}')}`);  // (a line may break before each ⊕, in any browser)
      return `<tr data-row="${row}" data-name="${card.name}"><td>${card.name}</td><td>${math(katex, row)}</td><td>${parts}</td></tr>`;
    }).join('');
  }, 0);

  const functionsOf = part => cards?.[part.closest('tr')?.dataset.row]?.parts[part.dataset.irrep] ?? null;
  functionTips(section, {
    selector: '.multipoles .part',
    content: part => {
      const copies = functionsOf(part);
      if (!copies) return null;
      const row = part.closest('tr'), ell = row.dataset.row.match(/\\Gamma_(\d)/)?.[1];
      return { irrep: part.dataset.irrep, about: [row.dataset.name, row.dataset.row], copies: functionLines(copies, ell) };
    },
    katex,
  });
  return section;
}

// A card of functions for each part of a table (selector, within root), shown while the pointer is on it (after
// DELAY, then following at once from part to part) or once tapped, under the part; a click (a tap once its card
// shows) copies it as plain text, unless copying is false (a part whose click does something else). content(part) → null or { irrep (TeX), about: [name, TeX…] (the head's muted
// part), copies: [[TeX lines]] }.
export function functionTips(root, { selector, content, katex = null, copying = true }) {
  let tip = null, shown = null, timer = 0, waiting = null, touch = false;
  const hide = () => { tip?.remove(); tip = shown = null; };
  const aboutHtml = about => about.map((x, i) => (i ? math(katex, x) : x)).join(', ');
  const show = part => {
    if (shown === part) return;
    hide();
    const card = content(part);
    if (!card) return;
    tip = document.createElement('div');
    tip.className = 'viewer-tip harmonics-tip';
    tip.setAttribute('role', 'tooltip');
    tip.innerHTML = `<div class="side-card-head"><span>${math(katex, card.irrep)}</span><span class="muted">${aboutHtml(card.about)}<span class="harmonics-tick">${TICK}</span></span></div>`
      + card.copies.map(copy => `<div class="harmonics-copy">${copy.map(f => `<div class="harmonics-line">${math(katex, f)}</div>`).join('')}</div>`).join('');
    tip.style.visibility = 'hidden';
    document.body.appendChild(tip);
    shown = part;
    // Under the part, from its left edge; moved left as far as it must be to stay in the window, and above it where
    // there is no room below.
    const box = part.getBoundingClientRect(), width = document.documentElement.clientWidth;
    const left = Math.max(4, Math.min(box.left, width - tip.offsetWidth - 4));
    const below = box.bottom + 4 + tip.offsetHeight <= window.innerHeight || box.top < tip.offsetHeight + 8;
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${(below ? box.bottom + 4 : box.top - 4 - tip.offsetHeight) + window.scrollY}px`;
    tip.style.visibility = '';
  };
  const later = part => {
    if (waiting === part) return;
    clearTimeout(timer);
    waiting = part;
    timer = setTimeout(() => { timer = 0; waiting = null; show(part); }, DELAY);
  };
  const cancel = () => { clearTimeout(timer); timer = 0; waiting = null; };
  const copy = async part => {  // the card as plain text: its head, then each function, a blank line between copies
    const card = content(part);
    if (!card) return;
    const head = [plain(card.irrep), card.about[0], ...card.about.slice(1).map(plain)].join(', ');
    const text = [head, ...card.copies.map(c => c.map(plain).join('\n'))].join('\n\n').replace(/^([^\n]*)\n\n/, '$1\n') + '\n';
    try { await navigator.clipboard.writeText(text); } catch { return; }
    if (shown !== part || !tip) return;
    const element = tip;
    element.classList.add('copied');
    setTimeout(() => element.classList.remove('copied'), 1500);
  };
  const partOf = target => (target instanceof Element ? target.closest(selector) : null);
  root.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const part = partOf(event.target);
    if (!part) { cancel(); if (shown) hide(); } else if (shown) show(part); else later(part);
  });
  root.addEventListener('pointerout', event => {
    if (event.pointerType === 'touch') return;
    const part = partOf(event.target);
    if (part && !part.contains(event.relatedTarget)) cancel();
    if (shown && !shown.contains(event.relatedTarget)) hide();
  });
  root.addEventListener('pointerdown', event => { touch = event.pointerType === 'touch'; }, true);
  root.addEventListener('click', event => {
    const part = partOf(event.target);
    if (!part) { if (touch) hide(); return; }
    if (touch && shown !== part) { show(part); return; }  // a first tap shows the card, the next copies it
    cancel();
    show(part);
    if (copying) copy(part);
  });
  document.addEventListener('pointerdown', event => { if (shown && !partOf(event.target)) hide(); }, true);
  const scroller = () => root.closest?.('.side-scroll');
  setTimeout(() => scroller()?.addEventListener('scroll', hide, { passive: true }), 0);
  return { hide };
}
