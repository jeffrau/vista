// The 230's page (230/index.html): a crystal for each space group (230/index.json, 230/cif), inspired by Frank Hoffmann's
// Space Group List Project, in one list; each a card as the start page's examples are (its thumbnail, made by
// tools/thumbnails-230.mjs, and on its strip the group, its number first, then the compound), opening its crystal in
// Vista (../#230/<file>). Filtered as Find Γ's MAGNDATA page is (the user's): a search (a group's number; else its
// symbol, P21/c as P2_1/c, or a piece of a compound's name or formula, the poster's too: applied by Enter or Search) and
// the crystal system's pills; both kept in the address (?q=rutile, ?system=cubic), so that Back finds them.
// Under the pointer (after 180 ms, then following at once, as every card of the page's), a card of its facts: the
// formula, the reference and the source, then, where another crystal stands for the poster's compound, a note of what the
// poster shows and why (its file in another group, unsound, or not openly available; or a better-known compound in its
// place, the user's audit of 15 November 2026).
import { escapeHtml, math, nameHtml, spaceGroupTex } from './ui/format.js';
import { searcher } from './ui/space-group-search.js';

const DELAY = 180;  // ms
const SYSTEMS = [['Triclinic', 1, 2], ['Monoclinic', 3, 15], ['Orthorhombic', 16, 74], ['Tetragonal', 75, 142],
  ['Trigonal', 143, 167], ['Hexagonal', 168, 194], ['Cubic', 195, 230]];

const katexLoading = import('katex').then(module => module.default ?? module, () => null);
const list = document.getElementById('list');
const systems = document.getElementById('systems');
const searchBox = document.getElementById('search');
const none = document.getElementById('none');

// A formula, or a name holding one (β-NbO2, AlPO4-5): each count after an element or a bracket set below, as 3, 0.5,
// 1-x, 3+z (none after a hyphen, a space or a bracket's opening: PCN-6, Ice XII, (1R,2R)-1,2-…).
export const formulaHtml = nameHtml;  // (src/ui/format.js's: spaces kept)
const compoundOf = e => formulaHtml(e.name || e.formula);
const thumbOf = e => `thumbs/${e.file.replace(/^cif\//, '').replace(/\.cif$/, '')}.webp`;
const systemOf = n => SYSTEMS.find(([, first, last]) => n >= first && n <= last)[0].toLowerCase();

function cardOf(e) {
  const card = document.createElement('div');
  card.className = 'start-card';
  card.dataset.system = systemOf(e.number);
  card.innerHTML = `<a class="start-open" href="../#230/${encodeURIComponent(e.file.replace(/^cif\//, ''))}" data-number="${e.number}">`
    + `<span class="start-thumb"><img src="${thumbOf(e)}" alt="" loading="lazy" onerror="this.remove()"></span>`
    + `<span class="start-label"><span class="start-title"><span class="list-number">#${e.number}</span>`
    + `<span class="start-group" data-group="${escapeHtml(spaceGroupTex(e.symbol))}">${escapeHtml(e.symbol)}</span></span>`
    + `<span class="start-facts"><span class="list-compound">${compoundOf(e)}</span></span></span></a>`;
  return card;
}

// Where another crystal stands for the poster's compound, the card's last row (the user's: "Poster shows X", then why;
// "Hoffmann's poster" since the page links the user's own poster, The 230 Space Groups, which shows the crystals here).
function noteOf(e, symbol) {
  const shows = [e.poster.name && formulaHtml(e.poster.name), e.poster.formula && `<span class="list-tip-formula">${formulaHtml(e.poster.formula).replaceAll('<wbr>', '')}</span>`]
    .filter(Boolean).join(', ');
  if (e.relation === 'isotype') return `Hoffmann's poster shows its isotype ${shows}.`;
  if (e.relation === 'parent') return `Hoffmann's poster shows its doped form, ${shows}.`;
  if (e.relation === 'famous') return `Hoffmann's poster shows ${shows}, but this one is better known.`;
  const why = e.poster.found ? `its file is in ${symbol(e.poster.found)} (#${e.poster.found})`
    : e.poster.flaw ? escapeHtml(e.poster.flaw) : 'its file is not openly available';
  return `Hoffmann's poster shows ${shows}, but ${why}.`;
}

function tipOf(e, entries, katex) {
  const symbol = n => math(katex, spaceGroupTex(entries[n - 1].symbol));
  const rows = [];
  if (e.name) rows.push(['Formula', formulaHtml(e.formula)]);
  rows.push(['Reference', e.doi ? `<a href="https://doi.org/${escapeHtml(e.doi)}" rel="noopener" target="_blank">${escapeHtml(e.reference)}</a>` : escapeHtml(e.reference)]);
  rows.push(['Source', `${escapeHtml(e.source.database)} ${escapeHtml(e.source.id)}`]);
  if (e.poster) rows.push(['Note', noteOf(e, symbol)]);
  return `<div class="side-card-head"><span class="list-tip-name">${compoundOf(e)}</span><span class="muted">#${e.number}&nbsp;&nbsp;${symbol(e.number)}</span></div>`
    + `<table class="side-kv">${rows.map(([th, td]) => `<tr><th>${th}</th><td>${td}</td></tr>`).join('')}</table>`;
}

const { entries } = await (await fetch('index.json')).json();
list.append(...entries.map(cardOf));
systems.innerHTML = [['All', ''], ...SYSTEMS.map(([name]) => [name, name.toLowerCase()])]
  .map(([name, value]) => `<label class="pill"><input type="radio" name="system" value="${value}"><span>${name}</span></label>`).join('');

// The filters: the cards the search finds (src/ui/space-group-search.js) and of the system chosen; the address kept.
const found = searcher(entries);
// The cards shown for a search and a system, as Find Γ's MAGNDATA list (the user's): the search applied by Enter or
// Search, not as it is typed; a system's pill at once; each a step of the history, so that Back and Forward step through
// the searches (the address holding them, ?q=rutile, ?system=cubic).
function filter({ push = false } = {}) {
  const query = searchBox.value.trim(), system = systems.querySelector('input:checked')?.value ?? '';
  let shown = 0;
  for (const card of list.children) {
    const e = entries[Number(card.firstElementChild.dataset.number) - 1];
    card.hidden = !((!query || found(e, query)) && (!system || card.dataset.system === system));
    if (!card.hidden) shown++;
  }
  none.hidden = shown > 0;
  searchBox.setAttribute('aria-invalid', String(/^\d+$/.test(query) && !(Number(query) >= 1 && Number(query) <= 230)));
  const address = new URLSearchParams();
  if (query) address.set('q', query);
  if (system) address.set('system', system);
  const url = `${location.pathname}${address.size ? `?${address}` : ''}`;
  if (push && url !== `${location.pathname}${location.search}`) history.pushState(null, '', url);
}
// The boxes as an address has them (the page's first, or Back's and Forward's).
function fromAddress() {
  const asked = new URLSearchParams(location.search);
  searchBox.value = asked.get('q') ?? asked.get('n') ?? '';
  (systems.querySelector(`input[value="${CSS.escape(asked.get('system') ?? '')}"]`) ?? systems.querySelector('input')).checked = true;
  filter();
}
fromAddress();
systems.addEventListener('change', () => filter({ push: true }));
document.getElementById('filters').addEventListener('submit', event => {
  event.preventDefault();
  filter({ push: true });
});
window.addEventListener('popstate', fromAddress);
window.addEventListener('pageshow', fromAddress);  // (back from Vista: the boxes as the address has them)

const katex = await katexLoading;
list.querySelectorAll('.start-group[data-group]').forEach(span => { span.innerHTML = math(katex, span.dataset.group); });

// The facts' card: a mouse's alone (a touch opens the crystal).
let tip = null, shown = null, timer = 0;
function show(link) {
  if (shown === link) return;
  hide();
  tip = document.createElement('div');
  tip.className = 'viewer-tip list-tip';
  tip.innerHTML = tipOf(entries[Number(link.dataset.number) - 1], entries, katex);
  document.body.append(tip);
  // Under the card, or over it where the window has no room below; moved in from the window's sides.
  const box = link.getBoundingClientRect(), width = document.documentElement.clientWidth;
  const left = Math.max(4, Math.min(box.left, width - tip.offsetWidth - 4));
  const below = box.bottom + 4 + tip.offsetHeight <= window.innerHeight || box.top - 4 - tip.offsetHeight < 0;
  tip.style.left = `${left + window.scrollX}px`;
  tip.style.top = `${(below ? box.bottom + 4 : box.top - 4 - tip.offsetHeight) + window.scrollY}px`;
  shown = link;
}
function hide() {
  tip?.remove();
  tip = shown = null;
}
list.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse') return;
  const link = event.target.closest('.start-open');
  if (!link) return;
  clearTimeout(timer);
  if (tip) show(link);  // (from card to card at once)
  else timer = setTimeout(() => show(link), DELAY);
});
list.addEventListener('pointerout', event => {
  const to = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.start-open') : null;
  if (to && to === event.target.closest('.start-open')) return;  // (within the card)
  clearTimeout(timer);
  if (!to) hide();
});
window.addEventListener('scroll', hide, { passive: true });
