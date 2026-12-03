// The page drawn into a canvas, for the headset's floating panel (WEBXR-PLAN.md's X1). A browser cannot draw a page into
// WebGL, so the page's boxes and text are drawn again, as three.js's HTMLMesh draws them, with what vista's pages use
// besides: rounded corners, opacity, sharp box shadows (vista's outlines), inline SVG icons (each drawn from its own
// markup, its parts' colours as the page computes them), checkboxes, a section's disclosure triangle, ::before and
// ::after placed absolutely (a divider's line, a cut-short cell's …), and clipping by scrolled and clipped boxes.
// Where things are is where the page laid them out: each element's box (getBoundingClientRect), each word of its text
// where the browser put it. Not drawn: blurred shadows, gradients, CSS :hover (no pointer is over the page).
const icons = new Map();  // an icon's markup -> its image (loading, or loaded)
let loaded = () => {};  // called as an icon's image loads: to draw again

// Draw `roots` (and what is inside them) into `canvas`, whose pixels cover `rect` (client px) at `scale` pixels to the
// px; `again` is called when an icon has loaded since. With `region` (client px, within rect), that part alone is
// drawn again, the rest left as it was (what lies wholly outside it not even looked at). `skip`: elements not drawn
// (drawn apart, the panel's head); `ground`: a colour under it all.
export function drawPage(canvas, roots, rect, scale, again, region = null, options = {}) {
  startDrawing(canvas, roots, rect, scale, again, region, options).step(Infinity);
}

// The same, a few elements at a time (the user's: the headset's panel "fast enough that it's not irritating"; a part of
// the page can take longer than a frame): step(deadline) draws on until performance.now() passes `deadline` (false) or
// all is drawn (true); stop() ends it where it is. Between steps the page must not have changed (a drawing cut short
// by a change is begun again).
let grid = { left: 0, top: 0 }, scaled = 1;  // (the drawing under way: its rect's corner and scale, for its formulas)
export function startDrawing(canvas, roots, rect, scale, again, region = null, { skip = null, ground = null } = {}) {
  const context = canvas.getContext('2d');
  lastFont.delete(context);
  lastSpacing.delete(context);
  context.setTransform(scale, 0, 0, scale, -rect.left * scale, -rect.top * scale);
  context.globalAlpha = 1;
  const area = region ?? rect;
  context.save();
  context.beginPath();
  context.rect(area.left, area.top, area.width, area.height);
  context.clip();
  context.clearRect(area.left, area.top, area.width, area.height);
  if (ground) {
    context.fillStyle = ground;
    context.fillRect(area.left, area.top, area.width, area.height);
  }
  const clip = { left: area.left, top: area.top, right: area.left + area.width, bottom: area.top + area.height };
  // (what is left to draw: elements, and elements whose children are being drawn, the last first)
  const tasks = [];
  for (let i = roots.length - 1; i >= 0; i--) tasks.push({ el: roots[i], alpha: 1, clip });
  let depth = 1, done = false;
  // (a clip's end: the context's state as it was, its font and spacing too, which are set again as text needs them)
  const restore = () => {
    context.restore();
    depth--;
    lastFont.delete(context);
    lastSpacing.delete(context);
  };
  const finish = () => {
    while (depth > 0) restore();
    done = true;
  };
  return {
    step(deadline) {
      if (done) return true;
      loaded = again;
      const was = [grid, scaled];
      [grid, scaled] = [rect, scale];
      try {
        let n = 0;
        while (tasks.length) {
          if ((++n & 15) === 0 && performance.now() > deadline) return false;
          const task = tasks[tasks.length - 1];
          if (task.nodes) {
            if (task.i >= task.nodes.length) {
              tasks.pop();
              if (task.clips) restore();
              continue;
            }
            const node = task.nodes[task.i++];
            if (node.nodeType === Node.TEXT_NODE) { if (task.shown) drawText(context, node, task.style, task.alpha, task.inner); }
            else if (node.nodeType === Node.ELEMENT_NODE) tasks.push({ el: node, alpha: task.alpha, clip: task.inner });
            continue;
          }
          tasks.pop();
          const frame = drawElement(context, task.el, task.alpha, task.clip, skip);
          if (frame) {
            if (frame.clips) depth++;
            tasks.push(frame);
          }
        }
        finish();
        return true;
      } finally {
        [grid, scaled] = was;
      }
    },
    stop() {
      if (done) return;
      tasks.length = 0;
      finish();
    },
  };
}

const clear = colour => !colour || colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour);
const outside = (box, clip) => box.right < clip.left || box.left > clip.right || box.bottom < clip.top || box.top > clip.bottom;

// The elements that may have a ::before or ::after: those the page's stylesheets give one (each such rule's selector,
// its pseudo-element cut off), as one selector, so that each element is asked for its pseudo-elements' styles (which
// the browser works out afresh each time) only where there may be one. Made again as stylesheets come.
let hosts = null, sheets = -1;
function pseudoHosts() {
  if (document.styleSheets.length === sheets) return hosts;
  sheets = document.styleSheets.length;
  const found = new Set();
  const walk = rules => {
    for (const rule of rules) {
      if (rule.selectorText) {
        for (const part of rule.selectorText.split(/,(?![^(]*\))/)) {
          const at = part.search(/::?(before|after)\b/);
          if (at < 0) continue;
          const host = part.slice(0, at).trim() || '*';
          try { document.body.matches(host); found.add(host); } catch { /* (not a selector alone) */ }
        }
      }
      if (rule.cssRules) walk(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try { walk(sheet.cssRules); } catch { /* (another site's: not readable) */ }
  }
  hosts = found.size ? [...found].join(', ') : null;
  return hosts;
}
// (the context's font and colour set only where they change: setting a font is not cheap; a font's height measured once)
const fonts = new Map(), lastFont = new WeakMap(), lastSpacing = new WeakMap();  // (the font last set on each context: the browser writes it back
// otherwise than it was given)
function setFont(context, font) {
  if (lastFont.get(context) !== font) { context.font = font; lastFont.set(context, font); }
  let metrics = fonts.get(font);
  if (!metrics) {
    const m = context.measureText('Hg');
    metrics = { ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent };
    fonts.set(font, metrics);
  }
  return metrics;
}

// An element: its box, its pseudo-elements, an icon, an image, an input; then (as what is returned, for its children
// to be drawn) its style and clip, or null where it has none to draw.
function drawElement(context, element, alpha, clip, skip) {
  if (skip?.includes(element)) return null;
  const box = element.getBoundingClientRect();
  // (wholly outside what is drawn: a scrolled list's rows out of view, the page's other parts while a part is drawn;
  // a box of no size is looked into, its contents may spill; its place asked before its style, the cheaper)
  if (outside(box, clip) && (element.children.length === 0 || box.width * box.height > 0)) return null;
  const style = getComputedStyle(element);
  if (style.display === 'none') return null;
  const outer = alpha;
  alpha *= Number(style.opacity);
  if (alpha < 0.01) return null;
  const shown = style.visibility === 'visible';
  if (shown && box.width > 0 && box.height > 0 && !outside(box, clip)) {
    if (element !== typesetting && element.classList.contains('katex') && drawFormula(context, element, box, style, outer)) return null;
    context.globalAlpha = alpha;
    const legend = element.tagName === 'FIELDSET' ? element.querySelector(':scope > legend') : null;
    if (legend) drawFieldset(context, box, style, legend);
    else paintBox(context, box, style);
    if (element instanceof SVGSVGElement) { drawIcon(context, element, box, style); return null; }
    if (element.tagName === 'SUMMARY' && style.display === 'list-item') drawMarker(context, element, box, style);
    const pseudo = pseudoHosts();
    if (pseudo && element.matches(pseudo)) { drawPseudo(context, element, box, '::before', alpha); drawPseudo(context, element, box, '::after', alpha); }
    if (element instanceof HTMLImageElement) { if (element.complete && element.naturalWidth) context.drawImage(element, box.left, box.top, box.width, box.height); }
    else if (element instanceof HTMLCanvasElement) { try { context.drawImage(element, box.left, box.top, box.width, box.height); } catch { /* (an empty canvas) */ } }
    else if (element instanceof HTMLInputElement) drawInput(context, element, box, style);
  }
  if (element instanceof SVGElement) return null;
  const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible';
  let inner = clip;
  if (clips) {
    context.save();
    context.beginPath();
    context.rect(box.left, box.top, box.width, box.height);
    context.clip();
    inner = { left: Math.max(clip.left, box.left), top: Math.max(clip.top, box.top), right: Math.min(clip.right, box.right), bottom: Math.min(clip.bottom, box.bottom) };
  }
  // (a section shut: its summary alone; the browser still gives what it hides a place, not drawn; likewise what is
  // kept from being drawn)
  const nodes = element.tagName === 'DETAILS' && !element.open ? [...element.children].filter(child => child.tagName === 'SUMMARY')
    : style.contentVisibility === 'hidden' ? [] : element.childNodes;
  return { nodes, i: 0, style, alpha, inner, shown, clips };
}

// A formula (KaTeX's: boxes many deep, and as it was typeset once): drawn once into a picture of its own, on the
// drawing's own pixels (its place within a pixel kept), kept while its size and colour stay, and the picture drawn;
// those of formulas gone from the page let go as more come. forget(node): the formula a change is in, drawn afresh.
const formulas = new Map();  // element -> { key, canvas }, the latest drawn last
const MARGIN = 3, FORMULAS = 600;  // px (ink past its box), how many kept
let typesetting = null;
export function forget(node) {
  const formula = node?.closest?.('.katex');
  if (formula) formulas.delete(formula);
}
function drawFormula(context, element, box, style, alpha) {
  if (box.width * box.height > 600 * 240) return false;
  const gx = (box.left - MARGIN - grid.left) * scaled, gy = (box.top - MARGIN - grid.top) * scaled;
  const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
  const rect = { left: box.left - MARGIN - fx / scaled, top: box.top - MARGIN - fy / scaled };
  rect.width = Math.ceil((box.width + 2 * MARGIN) * scaled + fx) / scaled;
  rect.height = Math.ceil((box.height + 2 * MARGIN) * scaled + fy) / scaled;
  const key = `${Math.round(box.width * scaled)},${Math.round(box.height * scaled)},${fx.toFixed(2)},${fy.toFixed(2)},${scaled}|${style.color}`;
  let kept = formulas.get(element);
  if (kept?.key !== key) {
    const canvas = kept?.canvas ?? document.createElement('canvas');
    canvas.width = Math.round(rect.width * scaled);
    canvas.height = Math.round(rect.height * scaled);
    typesetting = element;
    try { drawPage(canvas, [element], rect, scaled, loaded); } finally { typesetting = null; }
    kept = { key, canvas };
  }
  formulas.delete(element);
  formulas.set(element, kept);
  if (formulas.size > FORMULAS) {
    for (const [each] of formulas) {
      if (formulas.size <= FORMULAS * 0.8) break;
      if (!each.isConnected || formulas.size > FORMULAS) formulas.delete(each);
    }
  }
  context.globalAlpha = alpha;
  context.drawImage(kept.canvas, rect.left, rect.top, kept.canvas.width / scaled, kept.canvas.height / scaled);
  return true;
}

// A box's background, sharp shadows and borders, its corners rounded as the page rounds them (its style read no further
// than it needs: most boxes have none of these).
const CORNERS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
function paintBox(context, box, style) {
  if (!(box.width > 0 && box.height > 0)) return;
  const background = style.backgroundColor, shadow = style.boxShadow;
  const filled = !clear(background), shaded = shadow && shadow !== 'none';
  if (!filled && !shaded && style.borderTopWidth === '0px' && style.borderRightWidth === '0px' && style.borderBottomWidth === '0px' && style.borderLeftWidth === '0px') return;
  const radii = CORNERS.map(corner => Math.max(0, Math.min(parseFloat(style[corner]) || 0, box.width / 2, box.height / 2)));
  if (shaded) paintShadows(context, box, style, radii);
  if (filled) {
    context.fillStyle = background;
    context.beginPath();
    context.roundRect(box.left, box.top, box.width, box.height, radii);
    context.fill();
  }
  const sides = ['Top', 'Right', 'Bottom', 'Left'].map(side => ({ width: parseFloat(style[`border${side}Width`]) || 0, colour: style[`border${side}Color`], kind: style[`border${side}Style`] }));
  const drawn = side => side.width > 0 && side.kind !== 'none' && side.kind !== 'hidden' && !clear(side.colour);
  const dash = (side) => context.setLineDash(side.kind === 'dashed' ? [3 * side.width, 2 * side.width] : side.kind === 'dotted' ? [side.width, side.width] : []);
  const [top] = sides;
  if (sides.every(side => side.width === top.width && side.colour === top.colour && side.kind === top.kind)) {
    if (!drawn(top)) return;
    const w = top.width;
    context.strokeStyle = top.colour;
    context.lineWidth = w;
    dash(top);
    context.beginPath();
    context.roundRect(box.left + w / 2, box.top + w / 2, Math.max(0, box.width - w), Math.max(0, box.height - w), radii.map(r => Math.max(0, r - w / 2)));
    context.stroke();
    context.setLineDash([]);
    return;
  }
  const { left, top: y0, right, bottom } = box;
  const edges = [[left, y0, right, y0, 0, 1], [right, y0, right, bottom, -1, 0], [left, bottom, right, bottom, 0, -1], [left, y0, left, bottom, 1, 0]];
  sides.forEach((side, k) => {
    if (!drawn(side)) return;
    const [x1, y1, x2, y2, nx, ny] = edges[k], inset = side.width / 2;
    context.strokeStyle = side.colour;
    context.lineWidth = side.width;
    dash(side);
    context.beginPath();
    context.moveTo(x1 + nx * inset, y1 + ny * inset);
    context.lineTo(x2 + nx * inset, y2 + ny * inset);
    context.stroke();
  });
  context.setLineDash([]);
}

// A fieldset's border as the browser draws it: its top through the middle of its legend, broken behind the legend
// (painted over in the colour of what it stands on).
function drawFieldset(context, box, style, legend) {
  const mark = legend.getBoundingClientRect(), middle = mark.top + mark.height / 2;
  paintBox(context, { left: box.left, top: middle, right: box.right, bottom: box.bottom, width: box.width, height: box.bottom - middle }, style);
  let ground = null;
  for (let node = legend.parentElement; node && !ground; node = node.parentElement) {
    const colour = getComputedStyle(node).backgroundColor;
    if (!clear(colour)) ground = colour;
  }
  context.fillStyle = ground ?? '#ffffff';
  context.fillRect(mark.left, mark.top, mark.width, mark.height);
}

// Box shadows without blur, as vista draws outlines with them (a pinned cell's edge, the chosen tab's ring): an outer
// one a ring of its spread, moved by its offsets; an inset one a line along the edges its offsets and spread point to.
function paintShadows(context, box, style, radii) {
  if (!style.boxShadow || style.boxShadow === 'none') return;
  for (const shadow of style.boxShadow.split(/,(?![^(]*\))/)) {
    const colour = shadow.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i)?.[0];
    const [x = 0, y = 0, blur = 0, spread = 0] = (shadow.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (!colour || clear(colour) || blur > 0.5) continue;
    context.fillStyle = colour;
    if (/inset/.test(shadow)) {
      const lines = [];
      if (y > 0 || spread > 0) lines.push([box.left, box.top, box.width, Math.max(y, spread)]);
      if (y < 0 || spread > 0) lines.push([box.left, box.bottom - Math.max(-y, spread), box.width, Math.max(-y, spread)]);
      if (x > 0 || spread > 0) lines.push([box.left, box.top, Math.max(x, spread), box.height]);
      if (x < 0 || spread > 0) lines.push([box.right - Math.max(-x, spread), box.top, Math.max(-x, spread), box.height]);
      for (const [lx, ly, w, h] of lines) context.fillRect(lx, ly, w, h);
    } else if (spread > 0 || x || y) {
      context.beginPath();
      context.roundRect(box.left + x - spread, box.top + y - spread, box.width + 2 * spread, box.height + 2 * spread, radii.map(r => r + spread));
      context.roundRect(box.left, box.top, box.width, box.height, radii);
      context.fill('evenodd');
    }
  }
}

// A section's disclosure triangle, outside its summary as the browser draws it: down when open, right when shut.
function drawMarker(context, summary, box, style) {
  const size = parseFloat(style.fontSize) * 0.55, open = summary.parentElement?.open;
  // (outside the summary's text, or, where the marker is inside, at its start)
  const x = box.left + (parseFloat(style.paddingLeft) || 0) - (style.listStylePosition === 'inside' ? -1 : parseFloat(style.fontSize) * 0.95);
  const y = box.top + (parseFloat(style.paddingTop) || 0) + parseFloat(style.lineHeight || style.fontSize) / 2;
  context.fillStyle = style.color;
  context.beginPath();
  if (open) { context.moveTo(x, y - size * 0.4); context.lineTo(x + size, y - size * 0.4); context.lineTo(x + size / 2, y + size * 0.5); }
  else { context.moveTo(x + size * 0.1, y - size / 2); context.lineTo(x + size * 0.95, y); context.lineTo(x + size * 0.1, y + size / 2); }
  context.closePath();
  context.fill();
}

// A ::before or ::after placed absolutely (they have no box of their own to ask for): its box from its offsets within
// its element's padding box, its background and borders, and its text where it has some.
function drawPseudo(context, element, box, which, alpha) {
  const style = getComputedStyle(element, which);
  if (!style.content || style.content === 'none' || style.content === 'normal' || style.display === 'none' || style.position !== 'absolute') return;
  if (style.visibility !== 'visible' || Number(style.opacity) < 0.01) return;
  const owner = getComputedStyle(element);
  const inner = { left: box.left + (parseFloat(owner.borderLeftWidth) || 0), top: box.top + (parseFloat(owner.borderTopWidth) || 0) };
  inner.right = box.right - (parseFloat(owner.borderRightWidth) || 0);
  inner.bottom = box.bottom - (parseFloat(owner.borderBottomWidth) || 0);
  const px = value => (value === 'auto' ? null : parseFloat(value));
  const [l, r, t, b, w, h] = ['left', 'right', 'top', 'bottom', 'width', 'height'].map(name => px(style[name]));
  const width = w ?? (l !== null && r !== null ? inner.right - inner.left - l - r : 0);
  const height = h ?? (t !== null && b !== null ? inner.bottom - inner.top - t - b : 0);
  const left = l !== null ? inner.left + l : r !== null ? inner.right - r - width : inner.left;
  const top = t !== null ? inner.top + t : b !== null ? inner.bottom - b - height : inner.top;
  const pseudo = { left, top, width, height, right: left + width, bottom: top + height };
  context.globalAlpha = alpha * Number(style.opacity);
  paintBox(context, pseudo, style);
  const text = style.content.match(/^"(.*)"$/)?.[1];
  if (text) {
    context.fillStyle = style.color;
    setFont(context, `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
    context.textBaseline = 'middle';
    context.fillText(text, left + (parseFloat(style.paddingLeft) || 0), top + (height || parseFloat(style.fontSize)) / 2);
  }
  context.globalAlpha = alpha;
}

// A text node where the browser put it, in its element's font and colour: on one line, at once (its spaces as the
// browser's, one each); across lines, each word at its own place.
const range = document.createRange();
function drawText(context, node, style, alpha, clip) {
  const text = node.textContent;
  if (!text.trim()) return;
  context.globalAlpha = alpha;
  context.fillStyle = style.color;
  const spacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  if (lastSpacing.get(context) !== spacing) { context.letterSpacing = spacing; lastSpacing.set(context, spacing); }
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  const transform = style.textTransform;
  const cased = s => (transform === 'uppercase' ? s.toUpperCase() : transform === 'lowercase' ? s.toLowerCase() : s);
  const { ascent, descent } = setFont(context, `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
  const at = (words, box) => {
    if (outside(box, clip)) return;
    context.fillText(cased(words), box.left, box.top + (box.height - ascent - descent) / 2 + ascent);
  };
  const start = text.search(/\S/), end = text.trimEnd().length;
  range.setStart(node, start);
  range.setEnd(node, end);
  const boxes = range.getClientRects();
  if (boxes.length === 1 && !/^pre|^break/.test(style.whiteSpace) && style.textAlign !== 'justify' && /^(normal|0px)$/.test(style.wordSpacing)) {
    at(text.slice(start, end).replace(/\s+/g, ' '), boxes[0]);
    return;
  }
  for (const word of text.matchAll(/\S+/g)) {
    range.setStart(node, word.index);
    range.setEnd(node, word.index + word[0].length);
    const box = range.getClientRects()[0];
    if (box) at(word[0], box);
  }
}

// An inline SVG icon: its markup with its parts' computed paint (the page's CSS does not reach an image), as an image;
// made again only as its size or its own paint changes (a button's state, by its colour and opacity).
const PAINT = ['fill', 'stroke', 'strokeWidth', 'opacity', 'fillOpacity', 'strokeOpacity', 'strokeLinecap', 'strokeLinejoin', 'strokeDasharray', 'display', 'visibility'];
const css = name => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
const drawnIcons = new WeakMap();  // svg -> { key, image }
function drawIcon(context, svg, box, style) {
  const key = `${box.width},${box.height}|${style.color}|${style.fill}|${style.stroke}|${style.opacity}|${svg.childElementCount}`;
  const known = drawnIcons.get(svg);
  if (known?.key === key) {
    if (known.image.complete && known.image.naturalWidth) context.drawImage(known.image, box.left, box.top, box.width, box.height);
    return;
  }
  const copy = svg.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', box.width);
  copy.setAttribute('height', box.height);
  const parts = [svg, ...svg.querySelectorAll('*')], copies = [copy, ...copy.querySelectorAll('*')];
  parts.forEach((part, i) => {
    const style = getComputedStyle(part);
    copies[i].setAttribute('style', PAINT.map(name => `${css(name)}:${style[name]}`).join(';'));
  });
  const markup = new XMLSerializer().serializeToString(copy);
  let image = icons.get(markup);
  if (!image) {
    image = new Image();
    image.onload = () => loaded();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    icons.set(markup, image);
    if (icons.size > 400) icons.delete(icons.keys().next().value);
  }
  drawnIcons.set(svg, { key, image });
  if (image.complete && image.naturalWidth) context.drawImage(image, box.left, box.top, box.width, box.height);
}

// A checkbox or radio as a small box or ring, ticked or dotted when on; a slider's track, fill and knob; a text box's
// value or placeholder.
function drawInput(context, input, box, style) {
  if (input.type === 'checkbox' || input.type === 'radio') {
    const size = Math.min(box.width, box.height), x = box.left + (box.width - size) / 2, y = box.top + (box.height - size) / 2;
    const ink = clear(style.accentColor) || style.accentColor === 'auto' ? '#111111' : style.accentColor;
    context.beginPath();
    if (input.type === 'radio') context.arc(x + size / 2, y + size / 2, size / 2 - 0.5, 0, 2 * Math.PI);
    else context.roundRect(x + 0.5, y + 0.5, size - 1, size - 1, 2);
    context.fillStyle = input.checked ? ink : '#ffffff';
    context.fill();
    context.strokeStyle = input.checked ? ink : '#767676';
    context.lineWidth = 1;
    context.stroke();
    if (input.checked && input.type === 'checkbox') {
      context.strokeStyle = '#ffffff';
      context.lineWidth = Math.max(1.5, size / 7);
      context.beginPath();
      context.moveTo(x + size * 0.22, y + size * 0.52);
      context.lineTo(x + size * 0.42, y + size * 0.72);
      context.lineTo(x + size * 0.78, y + size * 0.3);
      context.stroke();
    } else if (input.checked) {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x + size / 2, y + size / 2, size / 5, 0, 2 * Math.PI);
      context.fill();
    }
    return;
  }
  if (input.type === 'range') {  // (the browser's own look: a thin track, filled to the value, and a round knob)
    const ink = clear(style.accentColor) || style.accentColor === 'auto' ? '#111111' : style.accentColor;
    const [min, max] = [Number(input.min || 0), Number(input.max || 100)];
    const at = max > min ? (Number(input.value) - min) / (max - min) : 0;
    const knob = Math.min(8, box.height / 2), left = box.left + knob, width = Math.max(0, box.width - 2 * knob), middle = box.top + box.height / 2;
    context.fillStyle = '#d0d0d0';
    context.beginPath();
    context.roundRect(left, middle - 2, width, 4, 2);
    context.fill();
    context.fillStyle = ink;
    context.beginPath();
    context.roundRect(left, middle - 2, width * at, 4, 2);
    context.fill();
    context.beginPath();
    context.arc(left + width * at, middle, knob, 0, 2 * Math.PI);
    context.fill();
    return;
  }
  if (['text', 'search', 'number', ''].includes(input.type)) {
    const shown = input.value || input.placeholder;
    if (!shown) return;
    context.fillStyle = input.value ? style.color : '#8a8a8a';
    setFont(context, `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
    context.textBaseline = 'middle';
    context.fillText(shown, box.left + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.borderLeftWidth) || 0), box.top + box.height / 2);
  }
}
