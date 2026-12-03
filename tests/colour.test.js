// vista's colour picker (src/ui/colour.js): a colour typed or pasted whole, as HTML writes it or as RGB.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isColour, readColour } from '../src/ui/colour.js';

test('a colour read whole: #rrggbb, #rgb or rrggbb; r, g, b by commas or spaces, or rgb(r, g, b)', () => {
  assert.equal(readColour('#FF0000'), '#ff0000');
  assert.equal(readColour(' f00 '), '#ff0000');
  assert.equal(readColour('a8089e'), '#a8089e');
  assert.equal(readColour('255, 0, 0'), '#ff0000');
  assert.equal(readColour('255 128 0'), '#ff8000');
  assert.equal(readColour('rgb(0, 128, 255)'), '#0080ff');
  for (const bad of ['300, 0, 0', '#12', 'red', '1, 2', '']) assert.equal(readColour(bad), null, bad);
  assert.ok(isColour('#1b1b1b') && !isColour('half') && !isColour(null));
});
