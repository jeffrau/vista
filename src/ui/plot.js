// A small line chart (the zone's Scattering page, the user's: the form factors against Q): curves y(x), each in its own
// colour (its element's, as the structure's key has it, darkened where it is too light to see), 2 px, in a full frame
// with major and minor ticks inward on all four sides, the majors numbered and a dashed light grey grid at them (the
// user's); the axes named with their units; a key under it (each name beside a short line of its colour, the names in
// ink); under the pointer, a line across at its x and a card of each curve's value there, with the units. One axis,
// always.
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attributes = {}) => {
  const made = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  return made;
};
// A round step for about `count` major ticks over `span`: 1, 2, 2.5 or 5 times a power of ten; and its minor step
// (fifths of 1, 2.5 and 5, quarters of 2).
function step(span, count = 4) {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= raw) ?? 10 * power;
}
const minorOf = major => {
  const mantissa = Math.round(major / 10 ** Math.floor(Math.log10(major)) * 10) / 10;
  return major / (mantissa === 2 ? 4 : 5);
};
const written = (x, s) => String(Number(x.toFixed(Math.max(0, -Math.floor(Math.log10(s)) + 1)))).replace('-', '−');
// A colour as legible lines: one too light (its luminance over 0.7) darkened to two thirds.
function legible(hex) {
  const [r, g, b] = [16, 8, 0].map(shift => (hex >> shift) & 255);
  const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.7;
  const k = light ? 0.66 : 1;
  return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`;
}

// series: [{ label (HTML), colour (a number, 0xrrggbb), f: x => y }]; xMax; xName, xUnit, yName and yUnit (HTML; a unit
// may be ''); value (y as text).
export function lineChart({ series, xMax, xName, xUnit = '', yName, yUnit = '', value = y => y.toFixed(3), width = 300, height = 168 }) {
  const box = document.createElement('div');
  box.className = 'line-chart';
  const left = 36, right = 8, top = 6, bottom = 20, w = width - left - right, h = height - top - bottom;
  const samples = 120;
  const curves = series.map(each => ({ ...each, stroke: legible(each.colour), points: Array.from({ length: samples + 1 }, (_, n) => { const x = xMax * n / samples; return [x, each.f(x)]; }) }));
  const ys = curves.flatMap(curve => curve.points.map(([, y]) => y));
  const yMin = Math.min(0, ...ys), yTop = Math.max(...ys, 1e-9);
  const yStep = step(yTop - yMin), xStep = step(xMax);
  const yMax = Math.ceil(yTop / yStep - 1e-9) * yStep;
  const X = x => left + (x / xMax) * w, Y = y => top + h - ((y - yMin) / (yMax - yMin)) * h;
  const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'line-chart-plot', role: 'img' });
  chart.setAttribute('aria-label', series.map(each => each.label.replace(/<[^>]+>/g, '')).join(', '));
  // The ticks, inward from each side (majors 5 px, minors 2.5 px), the majors numbered left and below.
  const ticks = (from, to, every, place) => {
    for (let n = Math.ceil(from / every - 1e-9); n * every <= to + 1e-9 * Math.max(1, Math.abs(to)); n++) place(n * every);
  };
  const tick = (x1, y1, x2, y2) => chart.append(svg('line', { x1, y1, x2, y2, class: 'chart-tick-mark' }));
  // A dashed light grey grid at the major ticks, inside the frame (the user's).
  const grid = (x1, y1, x2, y2) => chart.append(svg('line', { x1, y1, x2, y2, class: 'chart-grid' }));
  ticks(0, xMax, xStep, x => { if (x > 1e-9 && x < xMax - 1e-9) grid(X(x), top, X(x), top + h); });
  ticks(yMin, yMax, yStep, y => { if (y > yMin + 1e-9 && y < yMax - 1e-9) grid(left, Y(y), left + w, Y(y)); });
  for (const [every, length] of [[minorOf(xStep), 2.5], [xStep, 5]]) {
    ticks(0, xMax, every, x => { tick(X(x), top + h, X(x), top + h - length); tick(X(x), top, X(x), top + length); });
  }
  for (const [every, length] of [[minorOf(yStep), 2.5], [yStep, 5]]) {
    ticks(yMin, yMax, every, y => { tick(left, Y(y), left + length, Y(y)); tick(left + w, Y(y), left + w - length, Y(y)); });
  }
  ticks(yMin, yMax, yStep, y => {
    const label = svg('text', { x: left - 4, y: Y(y), class: 'chart-tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    label.textContent = written(y, yStep);
    chart.append(label);
  });
  ticks(0, xMax, xStep, x => {
    const label = svg('text', { x: X(x), y: top + h + 12, class: 'chart-tick', 'text-anchor': 'middle' });
    label.textContent = written(x, xStep);
    chart.append(label);
  });
  for (const curve of curves) {
    chart.append(svg('polyline', { points: curve.points.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' '), fill: 'none', stroke: curve.stroke, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  chart.append(svg('rect', { x: left, y: top, width: w, height: h, class: 'chart-frame' }));
  const cross = svg('line', { y1: top, y2: top + h, class: 'chart-cross', visibility: 'hidden' });
  chart.append(cross);
  const named = (name, unit) => (unit ? `${name} (${unit})` : name);
  const names = document.createElement('div');
  names.className = 'line-chart-axes';
  names.innerHTML = `<span>${named(yName, yUnit)}</span><span>${named(xName, xUnit)}</span>`;
  box.append(chart, names);
  if (curves.length) {
    const key = document.createElement('div');
    key.className = 'line-chart-key';
    key.innerHTML = curves.map(curve => `<span><svg viewBox="0 0 16 4" aria-hidden="true"><line x1="1" y1="2" x2="15" y2="2" stroke="${curve.stroke}" stroke-width="2.5" stroke-linecap="round"/></svg>${curve.label}</span>`).join('');
    box.append(key);
  }
  // Under the pointer: the line across, and each curve's value at its x (in the key's order), with the units.
  const card = document.createElement('div');
  card.className = 'viewer-tip line-chart-tip';
  card.hidden = true;
  box.append(card);
  const unit = text => (text ? ` ${text}` : '');
  chart.addEventListener('pointermove', event => {
    const r = chart.getBoundingClientRect(), x = ((event.clientX - r.left) / r.width * width - left) / w * xMax;
    if (x < 0 || x > xMax) { cross.setAttribute('visibility', 'hidden'); card.hidden = true; return; }
    cross.setAttribute('x1', X(x));
    cross.setAttribute('x2', X(x));
    cross.setAttribute('visibility', 'visible');
    card.innerHTML = `<div class="side-card-head"><span>${xName} = ${written(x, xStep / 10)}${unit(xUnit)}</span></div>`
      + `<table class="side-kv">${curves.map(curve => `<tr><th>${curve.label}</th><td>${value(curve.f(x))}${unit(yUnit)}</td></tr>`).join('')}</table>`;
    card.hidden = false;
    const inside = event.clientX - box.getBoundingClientRect().left;
    card.style.left = `${Math.min(inside + 12, box.clientWidth - card.offsetWidth)}px`;
  });
  chart.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); card.hidden = true; });
  return box;
}
