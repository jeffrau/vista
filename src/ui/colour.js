// A colour chosen (the user's: "a full palette", "an HTML input", "an RGB input", each one text field to type or paste
// the whole colour in; and the automatic choices kept, "gray or by species", so that no colour need be set): a swatch
// that opens a card under it, with the automatic choices where there are any, a palette (saturation across and value
// down a square, the hue along a strip under it), and the colour as HTML writes it (#rrggbb) and as RGB (r, g, b), each
// taken whole as it is typed or pasted. One card open at a time; it closes on a click elsewhere, Escape, or a scroll.
//   colourPicker({ value, autos, preview, onChange, label }): the swatch (a button), with .set(value) to show a value
//   without telling. value: '#rrggbb', or an automatic choice's key; autos: [[key, label]]; preview(value): the CSS
//   background the swatch shows for a value (an automatic choice's colour, or colours); onChange(value).

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const toHex = rgb => `#${rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
const fromHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

// A colour as typed or pasted: #rrggbb, #rgb or rrggbb; or three numbers 0 to 255, by commas or spaces, or rgb(r, g, b).
export function readColour(text) {
  const t = text.trim();
  const hex = t.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (hex) return `#${hex[1].length === 3 ? [...hex[1]].map(c => c + c).join('') : hex[1]}`.toLowerCase();
  const parts = t.replace(/^rgba?\(|\)$/gi, '').split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 3 && parts.every(p => /^\d+(\.\d+)?$/.test(p) && Number(p) <= 255)) return toHex(parts.map(Number));
  return null;
}

// Hue (0 to 360), saturation and value (0 to 1), and back.
function toHsv([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255], max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
  let h = 0;
  if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function fromHsv([h, s, v]) {
  const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return [f(5), f(3), f(1)];
}

let opened = null;  // the card open, and how to close it

export function colourPicker({ value, autos = [], preview = v => v, onChange, label = 'Colour' }) {
  let current = value;
  const fill = Object.assign(document.createElement('span'), { className: 'colour-swatch-fill' });
  const swatch = Object.assign(document.createElement('button'), { type: 'button', className: 'colour-swatch' });
  swatch.setAttribute('aria-label', label);
  swatch.setAttribute('aria-haspopup', 'dialog');
  swatch.append(fill);
  const paint = () => { fill.style.background = isColour(current) ? current : preview(current) ?? '#c6c6c6'; };
  paint();
  swatch.set = v => { current = v; paint(); };
  swatch.addEventListener('click', () => (opened?.swatch === swatch ? opened.close() : open()));

  function open() {
    opened?.close();
    // The colour the palette starts from: the value's, or an automatic choice's as the swatch shows it (one colour).
    const shown = isColour(current) ? current : readColour(preview(current) ?? '') ?? '#c6c6c6';
    let hsv = toHsv(fromHex(shown));
    const card = Object.assign(document.createElement('div'), { className: 'colour-picker side-card' });
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', label);
    const choices = Object.assign(document.createElement('span'), { className: 'viewer-tools colour-autos' });
    for (const [key, text] of autos) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
      button.dataset.auto = key;
      button.addEventListener('click', () => choose(key));
      choices.append(button);
    }
    const field = Object.assign(document.createElement('canvas'), { className: 'colour-field', width: 200, height: 120 });
    const hue = Object.assign(document.createElement('canvas'), { className: 'colour-hue', width: 200, height: 12 });
    field.setAttribute('aria-label', 'Saturation and value');
    hue.setAttribute('aria-label', 'Hue');
    const text = (name, aria) => {
      const input = Object.assign(document.createElement('input'), { type: 'text', className: 'colour-text', spellcheck: false });
      input.setAttribute('aria-label', aria);
      const row = Object.assign(document.createElement('div'), { className: 'side-row' });
      row.append(Object.assign(document.createElement('span'), { className: 'side-label', textContent: name }), input);
      return [row, input];
    };
    const [htmlRow, html] = text('HTML', 'HTML colour, #rrggbb');
    const [rgbRow, rgb] = text('RGB', 'RGB colour, r, g, b');
    if (autos.length) card.append(choices);
    card.append(field, hue, htmlRow, rgbRow);

    const draw = () => {
      const c = field.getContext('2d'), [h, s, v] = hsv;
      c.fillStyle = `hsl(${h}, 100%, 50%)`;
      c.fillRect(0, 0, field.width, field.height);
      const white = c.createLinearGradient(0, 0, field.width, 0);
      white.addColorStop(0, '#fff');
      white.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = white;
      c.fillRect(0, 0, field.width, field.height);
      const black = c.createLinearGradient(0, 0, 0, field.height);
      black.addColorStop(0, 'rgba(0, 0, 0, 0)');
      black.addColorStop(1, '#000');
      c.fillStyle = black;
      c.fillRect(0, 0, field.width, field.height);
      c.lineWidth = 2;
      c.strokeStyle = v > 0.6 && s < 0.5 ? '#000' : '#fff';
      c.beginPath();
      c.arc(s * field.width, (1 - v) * field.height, 5, 0, 2 * Math.PI);
      c.stroke();
      const k = hue.getContext('2d'), strip = k.createLinearGradient(0, 0, hue.width, 0);
      for (let d = 0; d <= 360; d += 60) strip.addColorStop(d / 360, `hsl(${d}, 100%, 50%)`);
      k.fillStyle = strip;
      k.fillRect(0, 0, hue.width, hue.height);
      k.fillStyle = '#fff';
      k.strokeStyle = '#000';
      k.lineWidth = 1;
      k.beginPath();
      k.rect(h / 360 * hue.width - 2, 0.5, 4, hue.height - 1);
      k.fill();
      k.stroke();
    };
    const showText = hex => { html.value = hex; rgb.value = fromHex(hex).join(', '); };
    const showAutos = () => choices.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.auto === current));
    function choose(next) {  // (an automatic choice, or a colour)
      current = next;
      paint();
      showAutos();
      if (isColour(next)) showText(next);
      onChange(next);
    }
    const pick = hex => { draw(); showText(hex); choose(hex); };
    const drag = (element, at) => element.addEventListener('pointerdown', event => {
      event.preventDefault();
      element.setPointerCapture?.(event.pointerId);
      const move = e => { const box = element.getBoundingClientRect(); at(clamp((e.clientX - box.left) / box.width, 0, 1), clamp((e.clientY - box.top) / box.height, 0, 1)); };
      move(event);
      const up = () => { element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', up); element.removeEventListener('pointercancel', up); };
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', up);
      element.addEventListener('pointercancel', up);
    });
    drag(field, (x, y) => { hsv = [hsv[0], x, 1 - y]; pick(toHex(fromHsv(hsv))); });
    drag(hue, x => { hsv = [x * 360, hsv[1], hsv[2]]; pick(toHex(fromHsv(hsv))); });
    // (each field taken whole, as typed or pasted: at once where it reads as a colour; as it was where it does not)
    for (const input of [html, rgb]) {
      input.addEventListener('input', () => {
        const hex = readColour(input.value);
        if (!hex) return;
        hsv = toHsv(fromHex(hex));
        draw();
        (input === html ? rgb : html).value = input === html ? fromHex(hex).join(', ') : hex;
        choose(hex);
      });
      input.addEventListener('change', () => { if (!readColour(input.value)) showText(isColour(current) ? current : shown); });
      input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
    }
    showText(shown);
    showAutos();
    draw();
    document.body.append(card);
    // Under the swatch, or over it where there is no room below; within the window.
    const box = swatch.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    const below = box.bottom + 4 + h <= innerHeight || box.top - 4 - h < 0;
    card.style.left = `${clamp(box.right - w, 4, innerWidth - w - 4)}px`;
    card.style.top = `${below ? box.bottom + 4 : box.top - 4 - h}px`;
    const away = event => { if (!card.contains(event.target) && !swatch.contains(event.target)) close(); };
    const key = event => { if (event.key === 'Escape') { event.preventDefault(); close(); } };  // (used: nothing else lets go on it)
    const scrolled = event => { if (!card.contains(event.target)) close(); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    swatch.setAttribute('aria-expanded', 'true');
    function close() {
      card.remove();
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
      swatch.setAttribute('aria-expanded', 'false');
      if (opened?.card === card) opened = null;
    }
    opened = { swatch, card, close };
  }
  return swatch;
}
