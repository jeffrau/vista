// A site's own representations (src/groups/site.js, N25): every one of the 32 point groups as a site group, its
// multipoles' and levels' splits; the textbook ones (d in O_h, D4h, D3d; f in Td), the double groups' corepresentations
// in Koster's notation (src/groups/koster.js, from his tables: spin ½ in −42m is Γ6, as his basis column has φ(1/2, ±1/2),
// the S4 there having the character √2), the dipolar-octupolar doublet of D3d's j = 3/2, and the components a magnetic site group allows (FeF₃'s Fe,
// −3m′: a moment along the three-fold axis alone). And an f ion's ground term by Hund's rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { siteRepresentations } from '../src/groups/site.js';
import { groundTerm } from '../src/analysis/ions.js';
import { DOUBLE } from '../src/groups/koster.js';

const mul = (a, b) => a.map(row => b[0].map((_, j) => row.reduce((s, x, k) => s + x * b[k][j], 0)));
const key = m => m.flat().map(x => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join();
function closure(generators) {  // the group the generators make (Cartesian)
  const one = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const out = new Map([[key(one), one]]);
  for (let grew = true; grew;) {
    grew = false;
    for (const a of [...out.values()]) for (const g of generators) {
      const p = mul(a, g);
      if (!out.has(key(p))) { out.set(key(p), p); grew = true; }
    }
  }
  return [...out.values()];
}
const rot = (axis, angle) => {
  const [x, y, z] = axis.map(v => v / Math.hypot(...axis)), c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]
    .map(r => r.map(v => (Math.abs(v) < 1e-12 ? 0 : v)));
};
const I = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]];
const C = (n, axis = [0, 0, 1]) => rot(axis, 2 * Math.PI / n);
const S = (n, axis = [0, 0, 1]) => mul(I, C(n, axis));  // (an improper n-fold: I times the rotation)
const m = normal => mul(I, rot(normal, Math.PI));
const X = [1, 0, 0], D = [1, 1, 1];
const GENERATORS = {
  C1: [], Ci: [I], C2: [C(2)], Cs: [m([0, 0, 1])], C2h: [C(2), I], D2: [C(2), C(2, X)], C2v: [C(2), m(X)], D2h: [C(2), C(2, X), I],
  C4: [C(4)], S4: [S(4)], C4h: [C(4), I], D4: [C(4), C(2, X)], C4v: [C(4), m(X)], D2d: [S(4), C(2, X)], D4h: [C(4), C(2, X), I],
  C3: [C(3)], S6: [C(3), I], D3: [C(3), C(2, X)], C3v: [C(3), m(X)], D3d: [C(3), C(2, X), I], C6: [C(6)], C3h: [C(3), m([0, 0, 1])],
  C6h: [C(6), I], D6: [C(6), C(2, X)], C6v: [C(6), m(X)], D3h: [C(3), m([0, 0, 1]), C(2, X)], D6h: [C(6), C(2, X), I],
  T: [C(2), C(3, D)], Th: [C(2), C(3, D), I], O: [C(4), C(3, D)], Td: [S(4), C(3, D)], Oh: [C(4), C(3, D), I],
};
const written = parts => parts.map(({ label, count }) => `${count > 1 ? count : ''}${label}`).join(' + ');
const levelOf = (result, key) => written(result.levels.find(l => l.key === key).parts);
const multipoleOf = (result, k) => written(result.multipoles[k - 1].parts);

test('every point group as a site group: its symbol, spin ½ one Kramers doublet, each split the right size', () => {
  assert.equal(Object.keys(DOUBLE).length, 32);
  for (const [name, generators] of Object.entries(GENERATORS)) {
    const result = siteRepresentations(closure(generators));
    assert.equal(result.group.schoenflies, name);
    const half = result.levels.find(l => l.key === 'j0.5').parts;
    assert.equal(half.length, 1, name);
    assert.equal(half[0].count, 1, name);
    assert.equal(DOUBLE[name].find(c => c.label === half[0].label).dimension, 2, name);
    // (the half-integer splits' sizes are checked as they are made; the integer ones' here)
    const size = (parts, table) => parts.reduce((s, { label, count }) => s + count * table(label), 0);
    for (const { k, parts } of result.multipoles) assert.ok(parts.length && parts.every(p => p.count >= 1), `${name} k = ${k}`);
    assert.ok(result.multipoles.every(({ k, parts }) => size(parts, label => ({ A: 1, B: 1, E: 2, T: 3 })[label[0]]) === 2 * k + 1), name);
  }
});

test('the textbook splits: d in O_h, D4h, D3d; f in T_d; the multipoles of O_h', () => {
  const site = name => siteRepresentations(closure(GENERATORS[name]));
  assert.equal(levelOf(site('Oh'), 'd'), 'E_{g} + T_{2g}');
  assert.equal(levelOf(site('Oh'), 'p'), 'T_{1u}');
  assert.equal(levelOf(site('D4h'), 'd'), 'A_{1g} + B_{1g} + B_{2g} + E_{g}');
  assert.equal(levelOf(site('D3d'), 'd'), 'A_{1g} + 2E_{g}');
  assert.equal(levelOf(site('Td'), 'f'), 'A_{1} + T_{1} + T_{2}');
  assert.equal(multipoleOf(site('Oh'), 4), 'A_{1g} + E_{g} + T_{1g} + T_{2g}');
  assert.equal(multipoleOf(site('D3d'), 1), 'A_{2g} + E_{g}');
  assert.deepEqual(site('Oh').multipoles[3].parts.map(p => p.symmetric), [true, false, false, false]);  // (A1g marked)
  // (the even ranks' alone: D3d's k = 3 and 5 have A1g too, time-odd, unmarked; k = 2, 4, 6 as many as the
  // Interactions page's crystal-field terms, 1, 2, 3)
  assert.deepEqual(site('D3d').multipoles.map(m_ => m_.parts.filter(p => p.symmetric).map(p => p.count)), [[], [1], [], [2], [], [3]]);
});

// (Koster's labels, their parity a subscript g or u (the user's); each Bilbao's that vista had before, by its characters:
// O_h's Γ̄6, Γ̄10, Γ̄7 Koster's Γ6g, Γ8g, Γ7g; D3d's Γ̄4Γ̄5, Γ̄8 his Γ5gΓ6g, Γ4g; D6h's Γ̄9, Γ̄8, Γ̄7 his Γ7g, Γ8g, Γ9g; −42m's
// Γ̄7 his Γ6; C3's Γ̄4Γ̄4, Γ̄5Γ̄6 his Γ6Γ6, Γ4Γ5: tools/oracle/koster_double.py.)
test('the double groups\' corepresentations in Koster\'s notation: O_h, D3d (the dipolar-octupolar doublet), D6h, −42m, C3', () => {
  const half = (name, key) => levelOf(siteRepresentations(closure(GENERATORS[name])), key);
  const G = n => `\\Gamma_{${n}}`;
  assert.equal(half('Oh', 'j0.5'), G('6g'));
  assert.equal(half('Oh', 'j1.5'), G('8g'));
  assert.equal(half('Oh', 'j2.5'), `${G('7g')} + ${G('8g')}`);
  assert.equal(half('D3d', 'j1.5'), `${G('4g')} + ${G('5g')}${G('6g')}`);
  assert.equal(half('D6h', 'j0.5'), G('7g'));
  assert.equal(half('D6h', 'j2.5'), `${G('7g')} + ${G('8g')} + ${G('9g')}`);
  assert.equal(half('D2d', 'j0.5'), G(6));
  assert.equal(half('C3', 'j1.5'), `${G(4)}${G(5)} + ${G(6)}${G(6)}`);
  // An f ion's ground J (Nd³⁺, ⁴I₉/₂): three Γ4g and two dipolar-octupolar doublets in D3d; Γ6g and two Γ8g in O_h.
  const nd = name => siteRepresentations(closure(GENERATORS[name]), { ion: { element: 'Nd', charge: 3 } }).levels.at(-1);
  assert.equal(nd('D3d').tex, '{}^{4}\\mathrm{I}_{9/2}');
  assert.equal(written(nd('D3d').parts), `3${G('4g')} + 2${G('5g')}${G('6g')}`);
  assert.equal(written(nd('Oh').parts), `${G('6g')} + 2${G('8g')}`);
});

test('a magnetic site group\'s allowed components: D3d as −3m′ (FeF₃\'s Fe), a moment along z alone', () => {
  const group = closure(GENERATORS.D3d);
  // The two-folds and the mirrors primed (each of them reverses z, or keeps it as a mirror containing it), the rest not.
  const primed = W => Math.abs(W[2][2] * Math.sign(W[0][0] * (W[1][1] * W[2][2] - W[1][2] * W[2][1]) - W[0][1] * (W[1][0] * W[2][2] - W[1][2] * W[2][0]) + W[0][2] * (W[1][0] * W[2][1] - W[1][1] * W[2][0])) + 1) < 1e-9;
  const result = siteRepresentations(group, { magnetic: group.map(W => ({ W, theta: primed(W) ? -1 : 1 })) });
  assert.deepEqual(result.multipoles.map(m_ => m_.allowed.count), [1, 1, 2, 2, 2, 3]);
  assert.deepEqual(result.multipoles[0].allowed.functions, ['J_z']);
  assert.deepEqual(result.multipoles[1].allowed.functions, ['3J_z^2 - J^2']);
  assert.equal(siteRepresentations(group).multipoles[0].allowed, null);  // (no magnetic group: no column)
});

test('Hund\'s rules: the rare earths\' ground terms', () => {
  const terms = [['Ce', 3, '2F5/2'], ['Pr', 3, '3H4'], ['Nd', 3, '4I9/2'], ['Sm', 3, '6H5/2'], ['Eu', 3, '7F0'], ['Gd', 3, '8S7/2'],
    ['Tb', 3, '7F6'], ['Dy', 3, '6H15/2'], ['Ho', 3, '5I8'], ['Er', 3, '4I15/2'], ['Tm', 3, '3H6'], ['Yb', 3, '2F7/2']];
  for (const [element, charge, term] of terms) {
    const t = groundTerm(element, charge);
    assert.equal(`${2 * t.S + 1}${'SPDFGHIKLMN'[t.L]}${Number.isInteger(t.J) ? t.J : `${2 * t.J}/2`}`, term, element);
  }
  assert.equal(groundTerm('Lu', 3), null);  // (f¹⁴)
  assert.equal(groundTerm('Fe', 3), null);  // (not an f ion)
});

test('Γ_k^− of even k: each part a mixed polynomial in x, y, z and J, J·∇ of a rank-k harmonic written out (D3d\'s 3E_u of Γ_4^−, three copies of two), r·J for k = 0', () => {
  const site = siteRepresentations(closure(GENERATORS.D3d));
  for (const k of [0, 2, 4, 6]) {
    const { parts, functions } = site.ranks[k].minus;
    for (const { label, count } of parts) assert.equal(functions[label]?.length, count, `Γ_${k}^−'s ${label}: ${functions[label]?.length} copies of ${count}`);
  }
  const eu = site.ranks[4].minus.functions[Object.keys(site.ranks[4].minus.functions).find(label => label.startsWith('E'))];
  assert.equal(eu.length, 3);
  for (const copy of eu) {
    assert.equal(copy.length, 2);
    for (const f of copy) assert.match(f, /J_[xyz]/);
  }
  // J·∇ of 3z² − r² and of 35z⁴ − 30z²r² + 3r⁴, written out (∂f/∂x = −12x(5z² − r²), ∂f/∂z = 16z(5z² − 3r²)).
  // (each term a group, {…}, so that a long one breaks between its terms)
  const terms = f => f.replace(/[{}]/g, '');
  assert.equal(terms(site.ranks[2].minus.functions['A_{1u}'][0][0]), 'xJ_x + yJ_y - 2zJ_z');
  assert.equal(terms(site.ranks[4].minus.functions['A_{1u}'][0][0]), '3x(5z^2 - r^2)J_x + 3y(5z^2 - r^2)J_y - 4z(5z^2 - 3r^2)J_z');
  assert.deepEqual(Object.values(site.ranks[0].minus.functions), [[['xJ_x + yJ_y + zJ_z']]]);
});
