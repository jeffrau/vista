// The group tables' face (the user's: a face of the structure's panel, as the Brillouin zone's is, not a layer over the
// view): one group at a time, its character table, its product table, its correlation table or its multipoles at the
// panel's full width (src/ui/charactertables.js), chosen in its head, every table in one grid, outlined, its row and
// column lit under the pointer; in its sidebar the groups to choose from (the crystal's point group, each Wyckoff
// orbit's site group but C1, each of the zone's points' and lines' little co-groups) and, as its selection, the card
// of an irrep clicked in a table. The crystal's correlation table is its compatibility table: its irreps as every
// subgroup's, one column each, the Wyckoff sites', the high-symmetry points' and lines' each under its heading
// (Koster's Table 80, turned). The multipoles: those even under the inversion and those odd, every rank in each
// (src/groups/site.js, multipoleRanks: as a site's cards have them), each part's functions on a card.
import { escapeHtml, math, spaceGroupTex } from './format.js';
import { bottomSheet } from './sheet.js';
import { functionLines, functionTips } from './multipoles.js';
import { both, pointGroupHtml, schoenfliesTex } from './symmetry.js';
import { characterTableHtml, compatibilityHtml, correlationTablesHtml, irrepCardHtml, productTableHtml, tableEvents } from './charactertables.js';
import { restriction } from '../groups/charactertables.js';
import { MULTIPOLES, multipoleRanks } from '../groups/site.js';

const BACK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
const TABS = [['character', 'Character Table', 'Characters'], ['product', 'Product Table', 'Products'], ['correlation', 'Correlation Table', 'Correlations'],
  ['multipoles', 'Multipoles', 'Multipoles']];
const HINT = '<p class="side-hint">Click an irrep.</p>';

// A group's multipoles (multipoleRanks' ranks), in two tables, every rank k = 0 to 6 in each: those even under the
// inversion, Γ_k^+, and those odd, Γ_k^− (the user's). Their functions as a site's cards write them, but for the even
// ones of even rank, in x, y, z. One line a cell; each part a [data-part] (its rank and its parity).
const NAMES = ['Scalar', ...MULTIPOLES];
function multipolesHtml(ranks, katex) {
  const parts = (side, k, parity) => side.parts.map(({ label, count, symmetric }) => {
    const tex = `${count > 1 ? count : ''}${label}`;
    return `<span class="part" data-part="${label}" data-k="${k}" data-parity="${parity}">${math(katex, symmetric ? `\\boldsymbol{${tex}}` : tex)}</span>`;
  }).join(math(katex, '{}\\oplus{}'));
  const table = (title, parity) => `<div><div class="tv-caption">${title}</div><table class="pt-table tv-multipoles"><thead><tr><th>${math(katex, 'k')}</th><th>Multipole</th>`
    + `<th></th><th data-j="0">Irreps</th></tr></thead><tbody>`
    + ranks.map(rank => {
      const name = rank.k === 0 && parity === '-' ? 'Pseudoscalar' : NAMES[rank.k];
      return `<tr><th>${math(katex, `${rank.k}`)}</th><th>${name}</th><th>${math(katex, `\\Gamma_${rank.k}^${parity}`)}</th>`
        + `<td data-j="0">${parts(rank[parity === '+' ? 'plus' : 'minus'], rank.k, parity)}</td></tr>`;
    }).join('') + '</tbody></table></div>';
  return `<div class="tv-pair">${table('Inversion Even', '+')}${table('Inversion Odd', '-')}</div>`;
}

// The face, on a panel of its own appended to container. entries: the groups, the crystal's first, each { key
// ('crystal', 'site-3', 'k-X'), kind ('crystal', 'site', 'point', 'line'), label (HTML), sub (HTML, a site's Wyckoff
// position), names ({ schoenflies, international }), signature (a wavevector's: its little co-group's rotations, as
// keyOf has them), load: () => { table (tableFor's), axes (the frame taking the crystal's to the group's: rows) } }.
// options: katex, onBack (the arrow), extra(detail): an entry for a wavevector the list has not (a point clicked on the
// zone), onChange (a table or a group chosen here). Returns { panel, show, open({ group, tab, signature }), state() → { group, tab }, dispose }.
export function createTablesView(container, { entries }, { katex = null, onBack = null, extra = null, onChange = null } = {}) {
  const disposal = new AbortController();
  const panel = document.createElement('section');
  panel.className = 'panel viewer app tv';
  panel.setAttribute('aria-label', 'Group tables');
  const crystal = entries[0];
  const groupHtml = g => (g ? both(math(katex, schoenfliesTex(g.schoenflies)), math(katex, spaceGroupTex(g.international))) : '');
  const box = (title, head, list) => (list.length ? `<fieldset class="side-group"><legend>${title}</legend><table class="side-table rows-table tv-list">`
    + (head ? `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>` : '') + `<tbody>${list.join('')}</tbody></table></fieldset>` : '');
  const row = (e, cells) => `<tr data-group="${escapeHtml(e.key)}">${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const of = kind => entries.filter(e => e.kind === kind);
  panel.innerHTML = `
    <div class="viewer-head">
      <span class="viewer-tools"><button type="button" data-back title="Back" aria-label="Back">${BACK}</button></span>
      <span class="viewer-tools" role="group" aria-label="Table">${TABS.map(([tab, long, short]) => `<button type="button" data-tv-tab="${tab}"><span class="label-long">${long}</span><span class="label-short">${short}</span></button>`).join('')}</span>
    </div>
    <div class="viewer-stage tv-stage"><div class="tv-title"></div><div class="tv-body"></div></div>
    <aside class="viewer-side tv-side" aria-label="Group tables">
      <div class="side-page" data-page="tables">
        <details class="side-section tv-selection" open><summary>Selection</summary><div class="side-selection">${HINT}</div></details>
        <details class="side-section tv-groups" open><summary>Groups</summary>
          ${box('Crystal', null, [row(crystal, [groupHtml(crystal.names)])])}
          ${box('Sites', ['Site', 'Wyckoff', 'Group'], of('site').map(e => row(e, [e.label, e.sub, groupHtml(e.names)])))}
          ${box('Points', ['Point', 'Group'], of('point').map(e => row(e, [e.label, groupHtml(e.names)])))}
          ${box('Lines', ['Line', 'Group'], of('line').map(e => row(e, [e.label, groupHtml(e.names)])))}
        </details>
      </div>
    </aside>`;
  container.append(panel);
  const body = panel.querySelector('.tv-body'), title = panel.querySelector('.tv-title'), selection = panel.querySelector('.tv-selection .side-selection');
  const loaded = new Map();
  const load = e => {
    if (!loaded.has(e.key)) {
      try { loaded.set(e.key, e.load()); } catch (error) { console.error(error); loaded.set(e.key, null); }
    }
    return loaded.get(e.key);
  };
  const byKey = key => entries.find(e => e.key === key) ?? null;
  let current = { group: 'crystal', tab: 'character' }, drawn = null;
  let events = null, multipoleTips = null;
  const ranksOf = new Map();  // (each group's multipoles, made when first shown: a cubic group's take about 0.2 s)
  function render() {
    multipoleTips?.hide();
    events?.hide();
    const e = byKey(current.group) ?? crystal, got = load(e), G = load(crystal);
    panel.querySelectorAll('[data-tv-tab]').forEach(b => b.classList.toggle('active', b.dataset.tvTab === current.tab));
    panel.querySelectorAll('.tv-list tr[data-group]').forEach(tr => tr.classList.toggle('active', tr.dataset.group === e.key));
    const what = e.kind === 'crystal' ? '' : `<span class="tv-what">${e.label}${e.sub ? ` ${e.sub}` : ''}</span> `;
    if (!got?.table || !G?.table) { title.innerHTML = what; body.innerHTML = ''; return; }
    const names = e.names, H = got.table;
    try {
      if (current.tab === 'character') {
        title.innerHTML = `${what}<span class="sym-whose">${pointGroupHtml(katex, names)}</span>`;
        body.innerHTML = characterTableHtml(H, { katex, group: names, bare: true });
      } else if (current.tab === 'product') {
        title.innerHTML = `${what}<span class="sym-whose">${pointGroupHtml(katex, names)}</span>`;
        body.innerHTML = productTableHtml(H, { katex, group: names });
      } else if (current.tab === 'multipoles') {
        title.innerHTML = `${what}<span class="sym-whose">${pointGroupHtml(katex, names)}</span>`;
        if (!ranksOf.has(e.key)) ranksOf.set(e.key, multipoleRanks(H.group));
        body.innerHTML = multipolesHtml(ranksOf.get(e.key), katex);
      } else if (e === crystal) {  // (the crystal's: its compatibility table, every subgroup's column)
        title.innerHTML = `<span class="sym-whose">${pointGroupHtml(katex, names)}</span>`;
        const columns = entries.filter(x => x !== crystal).map(x => {
          const h = load(x), rows = h?.table ? restriction(G.table, h.table, h.axes) : null;
          return rows ? { kind: x.kind, label: `${x.label}${x.sub ? ` ${x.sub}` : ''}`, names: x.names, H: h.table, rows } : null;
        }).filter(Boolean);
        body.innerHTML = compatibilityHtml(G.table, columns, { katex, names: crystal.names });
      } else {
        title.innerHTML = `${what}<span class="sym-whose">${pointGroupHtml(katex, crystal.names)} ${math(katex, '\\to')} ${pointGroupHtml(katex, names)}</span>`;
        const rows = restriction(G.table, H, got.axes);
        body.innerHTML = rows ? correlationTablesHtml(rows, { katex, G: G.table, H, crystal: crystal.names, site: names, grid: true }) : '';
      }
    } catch (error) {
      console.error(error);
      body.innerHTML = '';
    }
    drawn = `${current.group}/${current.tab}`;
  }
  events = tableEvents(body, { katex, onIrrep: ({ t, irrep, group }) => { selection.innerHTML = irrepCardHtml(t, irrep, { katex, group }); } });
  multipoleTips = functionTips(body, {  // (a multipole's part: its functions; a click copies them)
    selector: '.tv-multipoles .part',
    katex,
    content: part => {
      const k = Number(part.dataset.k), parity = part.dataset.parity, e = byKey(current.group) ?? crystal;
      const side = ranksOf.get(e.key)?.[k]?.[parity === '+' ? 'plus' : 'minus'];
      const copies = (parity === '+' && k % 2 === 0 ? side?.xyz : side?.functions)?.[part.dataset.part];  // (Γ_k^+ of even k in x, y, z)
      const name = k === 0 && parity === '-' ? 'Pseudoscalar' : NAMES[k];
      return copies ? { irrep: part.dataset.part, about: [name, `\\Gamma_${k}^${parity}`], copies: functionLines(copies, k) } : null;
    },
  });
  const choose = ({ group = current.group, tab = current.tab } = {}) => {
    if (group !== current.group) selection.innerHTML = HINT;
    current = { group: byKey(group) ? group : 'crystal', tab: TABS.some(([t]) => t === tab) ? tab : 'character' };
    if (!panel.inert || drawn) render();
  };
  // Two fingers pinching the tables (the user's, on a phone, where the browser zooms no further out than the page): the
  // tables scaled whole (CSS zoom), from what fits the stage's width to twice their own size; one finger scrolls.
  const stage = panel.querySelector('.tv-stage'), fingers = new Map();
  let spread = null, scale = 1;
  const apart = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.size === 2) spread = apart();
  }, { signal: disposal.signal });
  stage.addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.size !== 2 || !spread) return;
    const padding = parseFloat(getComputedStyle(stage).paddingLeft) + parseFloat(getComputedStyle(stage).paddingRight);
    const natural = (stage.scrollWidth - padding) / scale, room = stage.clientWidth - padding;  // (the stage itself unscaled)
    const now = apart();
    scale = Math.min(2, Math.max(Math.min(1, room / natural), scale * now / spread));
    spread = now;
    body.style.zoom = String(scale);
  }, { signal: disposal.signal });
  const lift = event => { fingers.delete(event.pointerId); if (fingers.size < 2) spread = null; };
  stage.addEventListener('pointerup', lift, { signal: disposal.signal });
  stage.addEventListener('pointercancel', lift, { signal: disposal.signal });
  bottomSheet(panel.querySelector('.tv-side'), { signal: disposal.signal });  // (on a phone: the Selection and the Groups in a sheet)
  panel.querySelector('[data-back]').addEventListener('click', () => onBack?.());
  panel.querySelectorAll('[data-tv-tab]').forEach(b => b.addEventListener('click', () => { choose({ tab: b.dataset.tvTab }); onChange?.(); }));
  panel.querySelector('.tv-groups').addEventListener('click', event => {
    const tr = event.target instanceof Element ? event.target.closest('tr[data-group]') : null;
    if (tr) { choose({ group: tr.dataset.group }); onChange?.(); }
  });
  return {
    panel,
    show() { if (drawn !== `${current.group}/${current.tab}`) render(); },
    // (a group by its key, or a wavevector's by its co-group's rotations: the list's, else one added for it)
    open({ group = 'crystal', tab = 'character', signature = null, ...detail } = {}) {
      let key = group;
      if (signature) {
        const known = entries.find(e => e.signature === signature);
        if (known) key = known.key;
        else if (extra) {
          const added = extra({ signature, ...detail });
          if (added) { entries.push(added); key = added.key; }
        }
      }
      choose({ group: key, tab });
      render();
    },
    state: () => ({ ...current }),
    dispose() { disposal.abort(); panel.remove(); },
  };
}
