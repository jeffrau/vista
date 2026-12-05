// The ways to save the view. As an image (BRAINSTORMING's U3): the head's save button opens a small card under it, its
// format, resolution (1×, 2×, 4× the stage's), background and the rest, and a Save as for each kind of file (below);
// the choices kept while the page is open, and across visits only by Save as Default (choices(), then
// src/ui/remember.js). As a film of the Symmetry page's animation (A21): the player's Record button opens one over it,
// its format (GIF, and MP4 and WebP where the browser writes them; MP4 at first), its shape (16:9, 4:3, 1:1, 4:5, 9:16;
// 1:1 at first), its resolution (its shorter side: 720 or 1080 pixels, and for an MP4 1440 or 2160; 720 at first)
// whatever the window's, and its frame rate (30 or 60 a second, an MP4's or a WebP's; a GIF's is 25), then Record (the
// next operation played is filmed). As a film of one turn of the view (the user's, 4 November: "record the crystal
// doing a rotation like it does during the 'Auto' setting in one 360 deg turn so it can loop"): the head's Record
// button opens one under it, its format, shape, resolution and frame rate as the player's, and its length (20 s at
// first; Auto's own pace, 40 s), then Record. The films' choices, as the image's, kept while the page is open and
// across visits by Save as Default (the user's, 12 November). Escape, or a click elsewhere, closes any.
import { remembered } from './remember.js';

const SCALES = [[1, '1×'], [2, '2×'], [4, '4×']];
const BACKGROUNDS = [['shown', 'As Shown'], [null, 'None']];  // (the view's own, the Display page's Scene; or none)
const ASPECTS = [[16 / 9, '16:9'], [4 / 3, '4:3'], [1, '1:1'], [4 / 5, '4:5'], [9 / 16, '9:16']];  // (width over height; a phone's last)
// (the film's shorter side, in pixels; 1440 and 2160 an MP4's alone: a GIF's or a WebP's frames that large run to
// hundreds of megabytes)
const mp4 = choices => choices.format === 'mp4';
const HEIGHTS = [[720, '720p'], [1080, '1080p'], [1440, '1440p', mp4], [2160, '2160p', mp4]];
const FRAME_RATES = [[30, '30 fps'], [60, '60 fps']];  // (an MP4's or a WebP's: a GIF's delays are in hundredths, 25 a second)
const LENGTHS = [[10, '10 s'], [20, '20 s'], [40, '40 s']];  // (a turn's, in seconds)

// A card of choices by its button: a row of segmented choices for each [label, options, key, shown] of `choices`, then
// its actions; under the button, or over it (above). An option [value, name, open] is offered only where open(choices)
// (or always, without one), a row only where shown(choices), an action [text, act, shown] too; a choice no longer
// offered becomes the nearest offered before it in its row (2160p, a GIF chosen: 1080p).
// (changed: told each time a choice is changed, with the choices)
function choiceCard(button, { label, rows, actions, choices, checks = null, slider = null, above = false, end = false, changed = null, signal }) {
  let card = null, shows = [];
  const close = () => { card?.remove(); card = null; shows = []; button.setAttribute('aria-expanded', 'false'); };
  const place = () => {
    const box = button.getBoundingClientRect();
    card.style.top = `${(above ? box.top - 6 - card.offsetHeight : box.bottom + 6) + window.scrollY}px`;
    card.style.left = `${Math.max(4, Math.min(box.right - card.offsetWidth, document.documentElement.clientWidth - card.offsetWidth - 4)) + window.scrollX}px`;
  };
  const refresh = () => { shows.forEach(show => show()); if (card) place(); };
  const segmented = ([text, options, key, shown = null]) => {
    const row = Object.assign(document.createElement('div'), { className: 'side-row side-right' });
    row.append(Object.assign(document.createElement('span'), { className: 'side-label', textContent: text }));
    const group = Object.assign(document.createElement('span'), { className: 'viewer-tools' });
    const buttons = options.map(([value, name]) => {
      const option = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
      option.addEventListener('click', () => { choices[key] = value; refresh(); changed?.(choices); });
      return option;
    });
    group.append(...buttons);
    row.append(group);
    shows.push(() => {
      row.hidden = shown !== null && !shown(choices);
      const offered = options.map(([, , open]) => !open || open(choices));
      buttons.forEach((option, n) => { option.hidden = !offered[n]; });
      let at = options.findIndex(([value]) => value === choices[key]);
      if (at >= 0 && !offered[at]) {
        while (at > 0 && !offered[at]) at--;
        choices[key] = options[offered[at] ? at : offered.indexOf(true)][0];
      }
      buttons.forEach((option, n) => option.classList.toggle('active', options[n][0] === choices[key]));
    });
    return row;
  };
  // (a row of checkboxes: [label, [[key, name], ...], shown], each on or off; the row only where shown(choices))
  const checkRow = ([text, options, shown = null]) => {
    const row = Object.assign(document.createElement('div'), { className: 'side-row side-right' });
    row.append(Object.assign(document.createElement('span'), { className: 'side-label', textContent: text }));
    const group = Object.assign(document.createElement('span'), { className: 'save-checks' });
    for (const [key, name] of options) {
      const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: choices[key] });
      input.addEventListener('change', () => { choices[key] = input.checked; changed?.(choices); });
      const box = Object.assign(document.createElement('label'), { className: 'check side-option' });
      box.append(input, Object.assign(document.createElement('span'), { textContent: name }));
      group.append(box);
    }
    row.append(group);
    shows.push(() => { row.hidden = shown !== null && !shown(choices); });
    return row;
  };
  // (a slider: [label, key, least, most, step, format])
  const sliderRow = ([text, key, min, max, step, format]) => {
    const row = Object.assign(document.createElement('div'), { className: 'side-row side-right' });
    row.append(Object.assign(document.createElement('span'), { className: 'side-label', textContent: text }));
    const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: choices[key] });
    const output = Object.assign(document.createElement('output'), { textContent: format(choices[key]) });
    input.addEventListener('input', () => { choices[key] = Number(input.value); output.textContent = format(choices[key]); changed?.(choices); });
    const box = Object.assign(document.createElement('span'), { className: 'side-slider' });
    box.append(input, output);
    row.append(box);
    return row;
  };
  const open = () => {
    card = Object.assign(document.createElement('div'), { className: 'save-card side-card', role: 'dialog' });
    card.setAttribute('aria-label', label);
    const actions_ = Object.assign(document.createElement('div'), { className: end ? 'side-actions side-actions-end' : 'side-actions' });  // (end: its buttons at the card's right)
    actions_.append(...actions.map(([text, act, shown = null]) => {
      const go = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button', textContent: text });
      go.addEventListener('click', () => { close(); act(); });
      if (shown) shows.push(() => { go.hidden = !shown(choices); });
      return go;
    }));
    card.append(...rows.map(segmented), ...(checks ? [checkRow(checks)] : []), ...(slider ? [sliderRow(slider)] : []), actions_);
    document.body.append(card);
    refresh();
    button.setAttribute('aria-expanded', 'true');
    [...actions_.children].find(go => !go.hidden)?.focus();
  };
  button.setAttribute('aria-haspopup', 'dialog');
  document.addEventListener('pointerdown', event => { if (card && !card.contains(event.target) && !button.contains(event.target)) close(); }, { capture: true, signal });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && card) { event.preventDefault(); close(); } }, { signal });
  window.addEventListener('resize', close, { signal });
  return { close, toggle: () => (card ? close() : open()) };
}

// The Save card: Raster (the screen's picture, at a multiple of its size), on the view's background or none; or
// Vector (shapes, sharp at any size; A24), none behind it unless Background is checked (the user's, 5 December: "in
// the show row, put a background checkbox, and by default have it unchecked, and only add the background if it's
// checked. Otherwise, it's usual transparent"), then the view's; or Drawing (drawn as the older literature's plates are, in ink on white:
// src/viewer/drawing.js; the user's, 5 December), which takes none of the other choices but its own. Each saved as
// its kinds of file (the user's, 5 December: "It should probably be raster or vector. And then instead of save, it
// should be save as PDF, save as SVG. And then for the raster, save as PNG, and maybe another option... And then
// drawing should have save as PDF and save as SVG"): a Raster as a PNG or a TIFF (src/viewer/tiff.js), a Vector or a
// Drawing as a PDF (src/viewer/pdf.js) or an SVG; onSave given the choices and `file`, which. A Vector's look (the
// user's, 5 December): its shading, Gradient or Flat (each atom, bond and arrow one colour), and a glint on each atom
// (Highlight; with either, the user's: "the gradient shading could have the highlight box too. Why not?"). A
// Drawing's (the user's, 5 December: "2 little toggles, one which is flat and then gradient... another toggle, which
// is hatching versus stipple"): its shading the same choice, Flat its atoms each filled evenly, and its fill, Hatching
// (lines) or Stipple (dots), the atoms' and the polyhedra's. And its size (the user's, 5 December, of a weight for
// print: "Do #1"): Screen, or a journal's Page or Column, its marks heavier to print at that width
// (src/viewer/vector.js, printWeight()); a Vector's too, the same choice (the user's, 5 December: "the sizing options
// the same way we have for the drawing... It's mainly just for the annotations and things"). At first Gradient, Stipple and Column (the user's, 5 December: "defaults
// should be gradient stipple column"), and Highlight checked (the user's: "Highlight should be on by default"). A Drawing previewed (the user's, 5 December, of "a Preview button on the Save
// card": "Do number 1"): the file Save would write, over the view (`preview`, the viewer's); drawn again as its
// choices change on the card (`changed`, told each change). `formats`, those
// offered (the Brillouin zone's, Raster alone: the row then not shown).
const IMAGE_FORMATS = [['raster', 'Raster'], ['vector', 'Vector'], ['drawing', 'Drawing']];
const SHADINGS = [['gradient', 'Gradient'], ['flat', 'Flat']], FILLS = [['hatching', 'Hatching'], ['stipple', 'Stipple']];
const SIZES = [['screen', 'Screen'], ['page', 'Page'], ['column', 'Column']];
const IMAGE_DEFAULTS = { format: 'raster', scale: 2, background: 'shown', backdrop: false, shading: 'gradient', highlight: true, fill: 'stipple', size: 'column' };
const FILES = { raster: [['png', 'PNG'], ['tiff', 'TIFF']], vector: [['pdf', 'PDF'], ['svg', 'SVG']], drawing: [['pdf', 'PDF'], ['svg', 'SVG']] };
export function savePopover(button, onSave, { signal, preview = null, changed = null, formats = IMAGE_FORMATS.map(([value]) => value) } = {}) {
  const offered = IMAGE_FORMATS.filter(([value]) => formats.includes(value));
  const choices = { ...IMAGE_DEFAULTS, ...remembered('save') };
  choices.format = { png: 'raster', svg: 'vector' }[choices.format] ?? choices.format;  // (kept before Raster and Vector)
  if (!BACKGROUNDS.some(([value]) => value === choices.background)) choices.background = 'shown';  // (White and Gray, before the view had its own)
  if (!offered.some(([value]) => value === choices.format)) choices.format = offered[0][0];
  if (!SHADINGS.some(([value]) => value === choices.shading)) choices.shading = 'gradient';
  if (!FILLS.some(([value]) => value === choices.fill)) choices.fill = IMAGE_DEFAULTS.fill;
  if (!SIZES.some(([value]) => value === choices.size)) choices.size = IMAGE_DEFAULTS.size;
  choices.highlight = typeof choices.highlight === 'boolean' ? choices.highlight : IMAGE_DEFAULTS.highlight;
  choices.backdrop = choices.backdrop === true;
  const is = format => picked => picked.format === format, raster = is('raster'), vector = is('vector'), drawn = is('drawing');
  const card = choiceCard(button, {
    label: 'Save the view as an image', choices, signal, end: true, changed: changed && (picked => changed({ ...picked })),  // (Save at the far right: the user's)
    rows: [...(offered.length > 1 ? [['Format', offered, 'format']] : []), ['Resolution', SCALES, 'scale', raster], ['Background', BACKGROUNDS, 'background', raster],
      ['Shading', SHADINGS, 'shading', picked => !raster(picked)], ['Fill', FILLS, 'fill', drawn], ['Size', SIZES, 'size', picked => !raster(picked)]],
    checks: ['Show', [['highlight', 'Highlight'], ['backdrop', 'Background']], vector],
    actions: [...(preview ? [['Preview', () => preview({ ...choices }), drawn]] : []),
      ...offered.flatMap(([format]) => FILES[format].map(([file, name]) => [`Save as ${name}`, () => onSave({ ...choices, file }), is(format)]))],
  });
  button.addEventListener('click', card.toggle);
  return { close: card.close, choices: () => ({ ...choices }), reset: () => { Object.assign(choices, IMAGE_DEFAULTS); if (!formats.includes(choices.format)) choices.format = offered[0][0]; } };
}

// A film card's choices: its own at first, those Save as Default kept (under name) where this browser offers them, and
// choices() and reset() for Save as Default and Reset All. (A kept MP4, say, in a browser that writes none: its own.)
function filmChoices(name, defaults, offered) {
  const choices = { ...defaults };
  for (const [key, value] of Object.entries(remembered(name))) {
    const options = offered[key];
    if (Array.isArray(options) ? options.some(([v]) => v === value) : options === 'boolean' ? typeof value === 'boolean'
      : options && typeof value === 'number' && value >= options.min && value <= options.max) choices[key] = value;
  }
  return { choices, kept: () => ({ ...choices }), reset: () => { Object.assign(choices, defaults); } };
}
const filmRows = formats => [...(formats.length > 1 ? [['Format', formats, 'format']] : []), ['Aspect', ASPECTS, 'aspect'],
  ['Resolution', HEIGHTS, 'height'], ['Frame Rate', FRAME_RATES, 'rate', choices => choices.format !== 'gif']];
const firstFormat = formats => (formats.some(([f]) => f === 'mp4') ? 'mp4' : formats[0][0]);

// The film's card: Record (onArm: the next operation played filmed). Its button's clicks are the viewer's (the same
// button turns Record off, or stops a film being made).
export function filmPopover(button, onArm, { formats, signal } = {}) {
  // (MP4, 1:1, 720p and 30 a second at first, where the browser writes an MP4: the user's)
  // (and the annotations, each on at first: the operation's card in the upper corner, its symbol in the lower: the
  // user's)
  // (and how strong the structure stays behind the moving copy, the original: as on the screen at first, 16%)
  const { choices, kept, reset } = filmChoices('film',
    { format: firstFormat(formats), aspect: 1, height: 720, rate: 30, card: true, symbol: true, original: 0.16 },
    { format: formats, aspect: ASPECTS, height: HEIGHTS, rate: FRAME_RATES, card: 'boolean', symbol: 'boolean', original: { min: 0, max: 1 } });
  const card = choiceCard(button, {
    label: 'Record the operation', choices, signal, above: true,
    rows: filmRows(formats),
    checks: ['Show', [['card', 'Card'], ['symbol', 'Symbol']]],
    slider: ['Original', 'original', 0, 1, 0.01, v => `${Math.round(100 * v)}%`],
    actions: [['Record', () => onArm({ ...choices })]],
  });
  return { ...card, choices: kept, reset };
}

// The turn's card: Record (onRecord: one turn filmed at once). Its button's clicks are the viewer's (the same button
// stops a film being made).
export function turnPopover(button, onRecord, { formats, signal } = {}) {
  const { choices, kept, reset } = filmChoices('turn', { format: firstFormat(formats), aspect: 1, height: 720, rate: 30, length: 20 },
    { format: formats, aspect: ASPECTS, height: HEIGHTS, rate: FRAME_RATES, length: LENGTHS });
  const card = choiceCard(button, {
    label: 'Record one turn of the view', choices, signal,
    rows: [...filmRows(formats), ['Length', LENGTHS, 'length']],
    actions: [['Record', () => onRecord({ ...choices })]],
  });
  return { ...card, choices: kept, reset };
}
