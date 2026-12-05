// The visual audit's guard (VISUAL-AUDIT-PLAN.md, U18): the stylesheet holds to its tokens. Every colour, type size,
// corner, shadow and halo outside :root is a token (or one of the few relative sizes and drawn shapes named here, each
// with its role), every spacing one of the steps the page uses; and the scripts' inline styles place things or carry a
// datum's colour, never a look of their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const root = css.match(/:root \{[\s\S]*?\n\}/)[0];
const body = css.replace(root, '').replace(/\/\*[\s\S]*?\*\//g, '');
const values = property => [...body.matchAll(new RegExp(`(?<![-\\w])${property}: ([^;}]+)`, 'g'))].map(m => m[1].trim());

test('colours: every one a token of :root, none written out in a rule', () => {
  const literals = [...body.replace(/url\("data:[^"]*"\)/g, '').matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bhsla?\(/g)].map(m => m[0]);
  assert.deepEqual(literals, []);
  // Each token used is one :root defines.
  const defined = new Set([...root.matchAll(/(--[\w-]+):/g)].map(m => m[1]));
  const used = new Set([...body.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]));
  const runtime = new Set(['--bz-point-scale', '--bz-label-scale', '--bz-zoom-scale', '--label-zone', '--label-zone-small', '--grown', '--size', '--sheet-room', '--sheet-peek', '--cell', '--mark-x', '--mark-y']);  // (set by the scripts or a rule; a help mark's place by help/index.html)
  assert.deepEqual([...used].filter(name => !defined.has(name) && !runtime.has(name)), []);
});

test('type: every size a token, or one of the relative sizes named here', () => {
  const RELATIVE = {
    '1em': 'KaTeX at its text\'s size',
    '0.92em': 'code in text; dense math (a bond\'s matrix, a frame\'s axes)',
    '0.82em': 'a matrix\'s rows\' and columns\' labels',
    '0.86em': 'a word before a symbol in a switch (Crystal, Magnetic)',
    '1.12em': 'the chosen operation\'s Seitz symbol',
    '0.72em': 'a sub- or superscript in a label over the view',
  };
  const odd = values('font-size').filter(v => !/^var\(--(text|label)[\w-]*\)$/.test(v) && !(v in RELATIVE));
  assert.deepEqual(odd, []);
});

test('corners, shadows, halos: on their tokens', () => {
  const DRAWN = ['0', '50%', '6px 0 0 6px', '0 6px 6px 0', '12px 12px 0 0'];  // (a dot; a matrix's brackets; a phone's sheet)
  const radii = values('border-radius').filter(v => !DRAWN.includes(v) && !/^(var\(--radius[\w-]*\)|0)( (var\(--radius[\w-]*\)|0))*$/.test(v));
  assert.deepEqual(radii, []);
  const shadows = values('box-shadow').filter(v => !/^(none|var\(--shadow[\w-]*\)|(inset )?0 0 0 1(\.5)?px var\(--[\w-]+\))$/.test(v));
  assert.deepEqual(shadows, []);  // (a ring: a point's, the chosen point's)
  assert.deepEqual(values('text-shadow').filter(v => !/^var\(--halo[\w-]*\)$/.test(v)), []);
});

test('spacing: each padding, margin and gap one of the page\'s steps', () => {
  const STEPS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 26, 28, 40, 44]);
  const HALVES = new Set([2.5, 3.5]);  // (the zone's points, centred on where they are)
  const odd = [];
  for (const property of ['padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-block', 'padding-inline',
    'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'gap', 'row-gap', 'column-gap']) {
    for (const value of values(property)) {
      for (const [, n] of value.matchAll(/(-?\d*\.?\d+)px/g)) if (!STEPS.has(Math.abs(Number(n))) && !HALVES.has(Math.abs(Number(n)))) odd.push(`${property}: ${value}`);
    }
  }
  assert.deepEqual(odd, []);
});

test('the scripts\' inline styles place things or carry a datum\'s colour, no look of their own', () => {
  const files = [];
  const walk = dir => readdirSync(dir).forEach(name => { const path = join(dir, name); statSync(path).isDirectory() ? walk(path) : path.endsWith('.js') && files.push(path); });
  walk(new URL('../src', import.meta.url).pathname);
  const odd = [];
  for (const file of files) {
    // (an element's style attribute: not an SVG's font-style, which a vector image writes)
    for (const [, style] of readFileSync(file, 'utf8').matchAll(/(?<![-\w])style="([^"]*)"/g)) {
      for (const declaration of style.split(';').map(d => d.trim()).filter(Boolean)) {
        const [property, value] = declaration.split(':').map(x => x.trim());
        const placing = /^grid-(row|column)$/.test(property);
        const datum = /^background(-color)?$/.test(property) && /\$\{/.test(value);  // (a species' or a class's colour)
        // (a vector image's own: in perspective an outline's width, which its class's rule would be over as an attribute)
        const drawn = property === 'stroke-width' && file.endsWith('/src/viewer/vector.js');
        if (!placing && !datum && !drawn) odd.push(`${file}: ${declaration}`);
      }
    }
  }
  assert.deepEqual(odd, []);
});
