// The spin group's names (src/symmetry/spin-symbol.js, SPIN-PLAN.md) against FINDSPINGROUP's on the examples
// (tests/reference/spin-names.json, tools/oracle/spin-names.py): the numbers of G₀ and L₀ and i_k (its index but its
// serial), its type, its international symbol (but two, each with its reason), and its spin point group's for collinear order (for the rest FINDSPINGROUP
// names the point group's spin axes in another frame than its space group's; vista keeps one). Then the tables (every
// generator in moyo's standard setting) and the naming of a point operation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import * as la from '../src/math/linalg.js';
import { readStructure } from '../src/io/structure.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { symmetryGroups } from '../src/symmetry/operations.js';
import { describeOperation } from '../src/symmetry/spin-symbol.js';
import { KNOWN_OPERATIONS, SG_GENERATORS, SG_TOKENS } from '../src/symmetry/spin-symbol-tables.js';
import { rows } from '../src/symmetry/groups.js';
import { moyo } from './helpers/moyo.js';
import { missing } from './helpers/reference.js';

const examples = new URL('../examples/', import.meta.url);
const reference = missing ? {} : JSON.parse(readFileSync(new URL('./reference/spin-names.json', import.meta.url), 'utf8')).files;

// (La₂CuO₄'s moments are canted by 0.0012 μB, under both programs' tolerance: FINDSPINGROUP's axis is tilted by it and
// so named by alpha, beta; vista's is a line of the cell, the one the moments fit. And vista writes its L₀, Pbam, with
// the cell's a and b exchanged from FINDSPINGROUP's: its b on the file's b, a cell as short and nearer the file's
// (SETTINGS.md), so that the axis is 010 for 100 and the translation (1/2,0,1/2) for (0,1/2,1/2).)
const TILTED = '15_La2CuO4_weak_ferromagnet.mcif';
// (the Gd₃ helix: along its standard cell's a the moments turn by −120° a cell (read from the moments themselves:
// atan2 of m(x) and m(x + a) about +a), a turn of 240°: 3^{2}, and 6^{5} for the centring's half cell. In an
// orthorhombic cell FINDSPINGROUP tells a turn's sense only against the group's other turns, and writes 3^{1}, 6^{1}
// for either hand; vista writes the turn itself.)
const HELIX = '08_Gd3_Ru095Rh005_4_Al12_circular_helix.mcif';

for (const [file, theirs] of Object.entries(reference)) {
  test(`${file}: its spin group named as FINDSPINGROUP names it (${theirs.index})`, async () => {
    const m = await moyo();
    const structure = readStructure(readFileSync(new URL(file, examples), 'utf8'));
    const ours = symmetryGroups(m, structure, crystalSymmetry(m, structure)).spin.symbols;  // (as the page names it)
    assert.ok(ours, 'a symbol');
    // (written in a cell of the file's own hand, every generator of the tables found among the group's operations)
    for (const which of ['G', 'L']) assert.ok(la.det(ours.settings[which].Q) > 0, `${which}'s standard cell right-handed`);
    assert.ok(!ours.linear.includes('?') && !ours.point.linear.includes('?'), 'no part unresolved');
    assert.equal(`${ours.parent.number}.${ours.unitary.number}.${ours.ik}`, theirs.index.split('.').slice(0, 3).join('.'), 'G₀, L₀ and i_k');
    assert.equal(ours.it, theirs.L0.t_index, 'i_t');
    assert.equal(ours.type, theirs.L0.k_index === 1 ? 't' : theirs.L0.t_index === 1 ? 'k' : 'g');
    if (file === TILTED) {
      assert.equal(ours.linear, 'P 1|b 1|a 1|m : -1|(1/2,0,1/2) ∞_{010}m|1');
      assert.equal(theirs.ossg.symbol_linear, 'P 1|b 1|a 1|m : -1|(0,1/2,1/2) ∞_{alpha,beta,0}m|1');
    } else if (file === HELIX) {
      assert.equal(ours.linear, 'C 2_{001}|m 1|c 1|m : (3^{2}_{100},1,1;6^{5}_{100}) m_{100}|1');
      assert.equal(theirs.ossg.symbol_linear, 'C 2_{001}|m 1|c 1|m : (3^{1}_{100},1,1;6^{1}_{100}) m_{100}|1');
      // (the helix's own sense, from two moments a standard cell apart along a)
      const Q = ours.settings.G.Q, a = la.apply(Q, [1, 0, 0]), n = la.apply(la.transpose(structure.lattice), a);
      const magnetic = structure.sites.filter(site => site.moment && la.norm(site.moment) > 0.1);
      const first = magnetic[0], next = magnetic.find(site => la.sub(site.position, la.add(first.position, a)).every(x => Math.abs(x - Math.round(x)) < 1e-3));
      const off = v => la.sub(v, la.scale(n, la.dot(v, n) / la.dot(n, n)));
      const turn = Math.atan2(la.dot(n, la.cross(off(first.moment), off(next.moment))) / la.norm(n), la.dot(off(first.moment), off(next.moment))) * 180 / Math.PI;
      assert.ok(Math.abs(turn + 120) < 0.5, `the moments turn by −120° a cell along a (${turn.toFixed(1)}°)`);
    } else assert.equal(ours.linear, theirs.ossg.symbol_linear);
    if (theirs.conf === 'Collinear' && file !== TILTED) assert.equal(ours.point.linear, theirs.gspg.symbol_linear);
    assert.ok(!ours.linear.includes('?') && !ours.point.linear.includes('?'), 'every spin part named');
    assert.ok(ours.tex && ours.point.tex);
  });
}

test('the tables: each space group\'s tokens moyo\'s symbol, its generators operations of moyo\'s standard setting', async () => {
  const m = await moyo();
  const fraction = text => { const [a, b] = text.split('/').map(Number); return b ? a / b : a; };
  const wrap = x => { const w = x - Math.floor(x + 1e-9); return Math.round(w * 24) % 24; };
  for (let n = 1; n <= 230; n++) {
    assert.equal(SG_TOKENS[n].join('').replace(/[{}_]/g, ''), m.space_group_type(n).hm_short.replace(/[\s_]/g, ''), `#${n}'s symbol`);
    const ours = new Set(m.operations_from_number(n, { type: 'Standard' }, false).map(op => `${rows(op.rotation).flat().join()}|${op.translation.map(wrap).join()}`));
    for (const [R, t] of SG_GENERATORS[n]) assert.ok(ours.has(`${R.join()}|${t.map(fraction).map(wrap).join()}`), `#${n}: ${R} | ${t}`);
  }
});

test('a point operation named: the tables\' own, an axis turned positive, a frame that is not orthogonal (its sense from the frame)', () => {
  const name = M => { const d = describeOperation(M); return `${d.hm}${d.power === null ? '' : `^${d.power}`}${d.axis ? `_${d.axis.kind === 'direction' ? d.axis.direction.join('') : d.axis.kind}` : ''}`; };
  const byRows = flat => [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
  // (each of the tables' operations by its own name, its axis turned so that its first component is positive: 3^1 about
  // [-11-1] is 3^2 about [1-11])
  for (const [flat, token] of [...KNOWN_OPERATIONS.cubic, ...KNOWN_OPERATIONS.hexagonal]) {
    const [, hm, power, axis] = token.match(/^(-?\d+|m)(?:\^(-?\d+))?(?:_\{([^}]+)\})?$/);
    const direction = axis ? axis.match(/-?\d/g).map(Number) : null, flipped = direction && direction.find(Boolean) < 0;
    const fold = Math.abs(Number(hm)) || 0;
    const expected = `${hm}${power === undefined ? '' : `^${flipped && fold > 2 ? fold - Number(power) : power}`}${direction ? `_${(flipped ? direction.map(x => -x) : direction).join('')}` : ''}`;
    assert.equal(name(byRows(flat)), expected, token);
  }
  assert.equal(name([[0, -1, 0], [1, 0, 0], [0, 0, 1]]), '4^1_001');
  assert.equal(name([[0, 1, 0], [-1, 0, 0], [0, 0, 1]]), '4^3_001');
  assert.equal(name([[-1, 0, 0], [0, -1, 0], [0, 0, -1]]), '-1');
  // (an axis that is no lattice direction but simple, and one that is neither)
  const about = (n, angle) => { const [x, y, z] = n, c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
    return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]; };
  assert.equal(name(about([0.5, Math.sqrt(3) / 2, 0], Math.PI)), '2_symbolic');
  const odd = [0.3, 0.5, Math.sqrt(1 - 0.09 - 0.25)];
  assert.equal(name(about(odd, 2 * Math.PI / 3)), '3^1_parameter');
  assert.equal(name(about(odd, 4 * Math.PI / 3)), '3^2_parameter');
  // (written in a lattice's frame that is not orthogonal, and not one of the tables': which way it turns is told by the
  // frame, an orthorhombic cell's here (4^1 and 4^3 about c apart, as MAGNDATA 1.528's are); with no frame given, the
  // lesser turn. A left-handed frame names the turn by its own hand.)
  const A = [[1, 0, 0], [0, 1.3, 0], [0, 0, 2.1]], Ainv = [[1, 0, 0], [0, 1 / 1.3, 0], [0, 0, 1 / 2.1]];
  const mul = (P, Q) => P.map(row => Q[0].map((_, j) => row.reduce((sum, x, k) => sum + x * Q[k][j], 0)));
  const named = (M, frame) => { const d = describeOperation(M, frame); return `${d.hm}^${d.power}_${d.axis.direction.join('')}`; };
  const inFrame = (U, frame) => mul(mul(la.inverse(frame), U), frame);
  assert.equal(name(mul(mul(Ainv, about([0, 0, 1], 4 * Math.PI / 3)), A)), '3^1_001');
  assert.equal(named(inFrame(about([0, 0, 1], Math.PI / 2), A), A), '4^1_001');
  assert.equal(named(inFrame(about([0, 0, 1], 3 * Math.PI / 2), A), A), '4^3_001');
  assert.equal(named(inFrame(about([0, 0, 1], 4 * Math.PI / 3), A), A), '3^2_001');
  assert.equal(named(inFrame(about([1, 0, 0], 3 * Math.PI / 2), A), A), '4^3_100');
  const left = [[1, 0, 0], [0, -1.3, 0], [0, 0, 2.1]];
  assert.equal(named(inFrame(about([0, 0, 1], Math.PI / 2), left), left), '4^3_001');
  // (a monoclinic cell: a turn about b, its a and c at 100°)
  const mono = [[1, 0, 1.7 * Math.cos(100 * Math.PI / 180)], [0, 1.2, 0], [0, 0, 1.7 * Math.sin(100 * Math.PI / 180)]];
  assert.equal(named(inFrame(about([0, 1, 0], 2 * Math.PI / 3), mono), mono), '3^1_010');
  assert.equal(named(inFrame(about([0, 1, 0], 4 * Math.PI / 3), mono), mono), '3^2_010');
});
