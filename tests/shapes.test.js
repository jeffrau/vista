// Continuous shape measures (src/analysis/shapes.js, A11), against SHAPE's values between ideal shapes: the octahedron
// from the trigonal prism 16.737, the tetrahedron from the square 33.333, the cube from the square antiprism 10.989;
// and blind to scale, turn and labelling.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SHAPES, shapeMeasures } from '../src/analysis/shapes.js';

const ideal = (n, name) => SHAPES[n].find(([shape]) => shape === name)[2];
const measure = (vectors, name) => shapeMeasures(vectors).find(shape => shape.name === name).S;

test('ideal shapes measured from one another as SHAPE measures them', () => {
  assert.ok(Math.abs(measure(ideal(6, 'Octahedron'), 'Trigonal Prism') - 16.737) < 0.001);
  assert.ok(Math.abs(measure(ideal(4, 'Tetrahedron'), 'Square') - 33.333) < 0.001);
  assert.ok(Math.abs(measure(ideal(8, 'Cube'), 'Square Antiprism') - 10.989) < 0.001);
});

test('an octahedron turned, scaled and relabelled is still one; seven and eight ligands named', () => {
  const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
  const turned = [...ideal(6, 'Octahedron')].reverse().map(([x, y, z]) => [2.1 * (c * x - s * y), 2.1 * (s * x + c * y), 2.1 * z]);
  const [nearest] = shapeMeasures(turned);
  assert.equal(nearest.name, 'Octahedron');
  assert.ok(nearest.S < 1e-9);
  assert.equal(shapeMeasures(ideal(7, 'Pentagonal Bipyramid'))[0].name, 'Pentagonal Bipyramid');
  assert.equal(shapeMeasures(ideal(8, 'Square Antiprism'))[0].name, 'Square Antiprism');
  assert.equal(shapeMeasures([[1, 0, 0], [-1, 0, 0]]), null);  // (no shapes for two)
});
