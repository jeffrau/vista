// Character tables (src/groups/charactertables.js, src/groups/tables.js): every one of the 37 settings found as itself,
// its single- and double-valued rows orthonormal and complete, every product and square a representation of the right
// size; the textbook products of O_h (T1u ⊗ T1u, spin ½ and 3/2: [Γ6g²] = T1g, {Γ6g²} = A1g); O_h's irreps as D3d's;
// a site group in its local axes turned onto its setting (C2 about z, Bilbao's about y), spin up along its axis in
// Γ3 (Koster's); and on the examples, every site's table found, the spin ½ and 3/2 levels split the same in the site
// group as through the crystal's, and as the site cards have them (Koster's, src/groups/koster.js), the multipoles as
// the site cards have them.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TABLES } from '../src/groups/tables.js';
import { PointGroup } from '../src/groups/pointgroup.js';
import { cubesOf, decompose, irrepsOf, liftOf, product, realityOf, restriction, squaresOf, tableFor } from '../src/groups/charactertables.js';
import { interactionModel } from '../src/analysis/interactions.js';
import { siteRepresentationsOf } from '../src/groups/site.js';
import { crystalSymmetry } from '../src/symmetry/crystal.js';
import { crystalOperations } from '../src/symmetry/operations.js';
import { crystalPointGroup } from '../src/groups/permutation.js';
import { cellTranslations } from '../src/kspace/wavevectors.js';
import { moyo } from './helpers/moyo.js';
import { readExample } from './helpers/examples.js';

const HEXAGONAL = new Set(['C3', 'S6', 'D3', 'C3v', 'D3d', 'C6', 'C3h', 'C6h', 'D6', 'C6v', 'D3h', 'D6h']);
const matrix = key => { const v = key.split(',').map(Number); return [v.slice(0, 3), v.slice(3, 6), v.slice(6)]; };
const groupOf = iuc => {
  const t = TABLES[iuc], hexagonal = HEXAGONAL.has(t.schoenflies);
  const lattice = hexagonal ? [[1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  return new PointGroup(t.ops.map(matrix), lattice, t.schoenflies, { orthogonal: !hexagonal });
};
const written = parts => parts.map(({ irrep, count }) => `${count > 1 ? count : ''}${irrep.label}`).join(' + ');
const size = parts => parts.reduce((s, { irrep, count }) => s + count * irrep.dim, 0);

test('every setting found as itself; its rows orthonormal and complete; every product and square a representation', () => {
  assert.equal(Object.keys(TABLES).length, 37);
  for (const iuc of Object.keys(TABLES)) {
    const t = tableFor(groupOf(iuc));
    assert.equal(t.iuc, iuc);
    for (const kind of ['single', 'double']) {
      const rows = t[kind];
      assert.equal(rows.reduce((s, r) => s + r.dim * r.dim, 0), t.order, `${iuc} ${kind}: Σd²`);
      rows.forEach((a, i) => rows.forEach((b, j) => {
        const re = a.value.reduce((s, x, c) => s + t.sizes[c] * (x[0] * b.value[c][0] + x[1] * b.value[c][1]), 0) / t.order;
        assert.ok(Math.abs(re - (i === j ? 1 : 0)) < 1e-9, `${iuc}: ⟨${a.label}, ${b.label}⟩ = ${re}`);
      }));
    }
    const all = irrepsOf(t);
    for (const a of all) {
      for (const b of all) assert.equal(size(product(t, a, b)), a.dim * b.dim, `${iuc}: ${a.label} ⊗ ${b.label}`);
      const { symmetric, antisymmetric } = squaresOf(t, a);
      assert.equal(size(symmetric), a.dim * (a.dim + 1) / 2, `${iuc}: [${a.label}²]`);
      assert.equal(size(antisymmetric), a.dim * (a.dim - 1) / 2, `${iuc}: {${a.label}²}`);
    }
  }
});

// (vista names the real single-valued irreps itself, PointGroup.label, as the multipoles' cards: Crystalline's names
// differ in five settings, the B₁ and B₂ of 622, 6mm and 6/mmm (vista's B₁ even under the twofold axes along a, b and
// a + b, Bilbao's under those along [1−10], [120], [210]), and −4m2's and −6m2's, where Crystalline's are −42m's and
// −62m's by position: its A₁″ of −6m2 even under m₀₀₁, its B₂ of −4m2 even under −4⁺₀₀₁)
test('the real single-valued irreps named as vista names them: Crystalline\'s differ in five settings', () => {
  const renamed = Object.keys(TABLES).filter(iuc => {
    const t = tableFor(groupOf(iuc));
    return TABLES[iuc].single.some(r => !t.single.some(s => s.label === r.label && s.value === r.value));
  });
  assert.deepEqual(renamed.sort(), ['-4m2', '-6m2', '6/mmm', '622', '6mm'].sort());
});

test('O_h: T1u ⊗ T1u, the squares of T1u and of spin ½ and 3/2, and spin-orbit p', () => {
  const t = tableFor(groupOf('m-3m'));
  const by = label => irrepsOf(t).find(r => r.label === label);
  assert.deepEqual(t.single.map(r => r.label), ['A_{1g}', 'A_{2g}', 'E_{g}', 'T_{1g}', 'T_{2g}', 'A_{1u}', 'A_{2u}', 'E_{u}', 'T_{1u}', 'T_{2u}']);
  assert.deepEqual(t.double.map(r => r.label), ['\\Gamma_{6g}', '\\Gamma_{7g}', '\\Gamma_{8g}', '\\Gamma_{6u}', '\\Gamma_{7u}', '\\Gamma_{8u}']);
  assert.equal(written(product(t, by('T_{1u}'), by('T_{1u}'))), 'A_{1g} + E_{g} + T_{1g} + T_{2g}');
  const square = label => { const { symmetric, antisymmetric } = squaresOf(t, by(label)); return [written(symmetric), written(antisymmetric)]; };
  assert.deepEqual(square('T_{1u}'), ['A_{1g} + E_{g} + T_{2g}', 'T_{1g}']);
  assert.deepEqual(square('\\Gamma_{6g}'), ['T_{1g}', 'A_{1g}']);  // (j = 1 and j = 0)
  assert.deepEqual(square('\\Gamma_{8g}'), ['A_{2g} + 2T_{1g} + T_{2g}', 'A_{1g} + E_{g} + T_{2g}']);  // (j = 1, 3 and j = 0, 2)
  assert.equal(written(product(t, by('\\Gamma_{6g}'), by('T_{1g}'))), '\\Gamma_{6g} + \\Gamma_{8g}');  // (j = ½ and 3/2)
  assert.equal(written(product(t, by('\\Gamma_{6g}'), by('\\Gamma_{6u}'))), 'A_{1u} + T_{1u}');
});

test('an irrep\'s cube, its reality (Frobenius and Schur), and its other names: O_h\'s and C3\'s', () => {
  const t = tableFor(groupOf('m-3m')), by = label => irrepsOf(t).find(r => r.label === label);
  const cube = label => { const { symmetric, antisymmetric } = cubesOf(t, by(label)); return [written(symmetric), written(antisymmetric)]; };
  assert.deepEqual(cube('T_{1u}'), ['A_{2u} + 2T_{1u} + T_{2u}', 'A_{1u}']);  // (ℓ = 3 and 1; x ∧ y ∧ z)
  assert.deepEqual(cube('\\Gamma_{6g}'), ['\\Gamma_{8g}', '']);  // (j = 3/2)
  assert.deepEqual(cube('\\Gamma_{8g}'), ['\\Gamma_{6g} + \\Gamma_{7g} + 4\\Gamma_{8g}', '\\Gamma_{8g}']);  // (j = 9/2, 5/2, 3/2; and 3/2)
  assert.equal(realityOf(t, by('T_{1u}')), 1);
  assert.equal(realityOf(t, by('\\Gamma_{6g}')), -1);  // (pseudoreal: Koster's c)
  assert.deepEqual([by('T_{1u}').bilbao, by('T_{1u}').koster], ['\\Gamma_{4}^{-}', '\\Gamma_{4u}']);
  const c3 = tableFor(groupOf('3'));
  assert.deepEqual(irrepsOf(c3).map(r => `${r.label}:${realityOf(c3, r)}`), ['A:1', '{}^{1}E:0', '{}^{2}E:0', '\\Gamma_{4}:0', '\\Gamma_{5}:0', '\\Gamma_{6}:1']);
  assert.deepEqual(irrepsOf(c3).map(r => r.reality ?? null), [null, null, null, 'b', 'b', 'a']);  // (Koster's, as the indicator says)
});

test('O_h\'s irreps as D3d\'s (the threefold along [111])', () => {
  const G = tableFor(groupOf('m-3m'));
  // D3d about [111]: its local axes z along [111], x along [1−10] (a twofold of O_h, and its mirror m_{1−10}'s normal)
  const s2 = Math.SQRT2, s3 = Math.sqrt(3), s6 = Math.sqrt(6);
  const F = [[1 / s2, -1 / s2, 0], [1 / s6, 1 / s6, -2 / s6], [1 / s3, 1 / s3, 1 / s3]];
  const elements = G.group.elements.filter(e => {  // (those keeping [111])
    const v = e.cartesian.map(row => row[0] + row[1] + row[2]);
    return Math.abs(v[0] - 1) < 1e-9 && Math.abs(v[1] - 1) < 1e-9 && Math.abs(v[2] - 1) < 1e-9
      || Math.abs(v[0] + 1) < 1e-9 && Math.abs(v[1] + 1) < 1e-9 && Math.abs(v[2] + 1) < 1e-9;
  });
  assert.equal(elements.length, 12);
  const lattice = [[1, 0, 0], [-0.5, s3 / 2, 0], [0, 0, 1]], A = [[1, -0.5, 0], [0, s3 / 2, 0], [0, 0, 1]];
  const Ainv = [[1, 1 / s3, 0], [0, 2 / s3, 0], [0, 0, 1]];
  const mul = (a, b) => a.map(row => b[0].map((_, j) => row.reduce((s, x, k) => s + x * b[k][j], 0)));
  const T = m => m[0].map((_, j) => m.map(row => row[j]));
  const local = elements.map(e => mul(mul(Ainv, mul(mul(F, e.cartesian), T(F))), A).map(row => row.map(x => Math.round(x) + 0)));
  const H = tableFor(new PointGroup(local, lattice, 'D3d'));
  assert.equal(H.iuc, '-3m1');
  const rows = restriction(G, H, F);
  const of = label => written(rows.find(r => r.irrep.label === label).parts);
  assert.equal(of('T_{1u}'), 'A_{2u} + E_{u}');
  assert.equal(of('T_{2g}'), 'A_{1g} + E_{g}');
  assert.equal(of('E_{g}'), 'E_{g}');
  assert.equal(of('\\Gamma_{6g}'), '\\Gamma_{4g}');
  assert.equal(of('\\Gamma_{8g}'), '\\Gamma_{4g} + \\Gamma_{5g} + \\Gamma_{6g}');
  assert.equal(of('\\Gamma_{7u}'), '\\Gamma_{4u}');
});

test('a site group turned onto its setting: C2, m and 2/m about z as Bilbao\'s about y, spin up along the axis in Γ3 in both', () => {
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const C2 = [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], m = [[1, 0, 0], [0, 1, 0], [0, 0, -1]], inv = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]];
  const C2y = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], my = [[1, 0, 0], [0, -1, 0], [0, 0, 1]];
  // ⟨↑|U|↑⟩ on Koster's unbarred lift, ↑ along z ((1, 0)) or along y ((1, i)/√2)
  const along = { z: U => U[0][0], y: U => [0, 1].map(p => (U[0][0][p] + U[1][1][p]) / 2 + (p ? U[0][1][0] - U[1][0][0] : U[1][0][1] - U[0][1][1]) / 2) };
  const check = (group, g, axis, label) => {
    const t = tableFor(group), e = group.elements.findIndex(x => x.rotation.flat().join() === g.flat().join());
    const U = liftOf(group.elements[e], group.lattice).map(row => row.map(z => z.map(x => x * t.koster[e])));
    const up = along[axis](U), chi = t.double.find(r => /\\Gamma_\{3g?\}/.test(r.label)).value[t.classOf[e]];
    assert.ok(Math.abs(chi[0] - up[0]) < 1e-9 && Math.abs(chi[1] - up[1]) < 1e-9, `${label}: χ = ${chi}, ⟨↑|U|↑⟩ = ${up}`);
    return t;
  };
  for (const [name, ops, iuc, g, gy] of [['C2', [I, C2], '2', C2, C2y], ['Cs', [I, m], 'm', m, my], ['C2h', [I, C2, m, inv], '2/m', C2, C2y]]) {
    check(groupOf(iuc), gy, 'y', iuc);
    assert.equal(check(new PointGroup(ops, I, name, { orthogonal: true }), g, 'z', name).iuc, iuc);
  }
});

// χ of spin j (parity g) on each class's Koster's unbarred lifts, checked a class function.
function spin(t, j) {
  const value = t.classes.map(() => null);
  t.group.elements.forEach((e, g) => {
    const U = t.lifts[g], c = t.koster[g] * (U[0][0][0] + U[1][1][0]) / 2, psi = 2 * Math.acos(Math.max(-1, Math.min(1, c)));
    const chi = Math.abs(Math.sin(psi / 2)) < 1e-9 ? Math.sign(c) ** (2 * j) * (2 * j + 1) : Math.sin((j + 0.5) * psi) / Math.sin(psi / 2);
    const k = t.classOf[g];
    if (value[k] === null) value[k] = [chi, 0];
    else assert.ok(Math.abs(value[k][0] - chi) < 1e-6, `${t.iuc}: χ_${j} not a class function`);
  });
  return value;
}
// A decomposition as the site cards write it: Koster's pairs joined (Γ5Γ6, Γ2Γ2), Mulliken's complex pairs as E.
const asCards = (t, parts) => {
  const counts = new Map(parts.map(({ irrep, count }) => [irrep.label, count]));
  const out = [];
  for (const r of t.double.length && parts[0]?.irrep.kind === 'double' ? t.double : t.single) {
    let n = counts.get(r.label) ?? 0;
    if (!n) continue;
    const label = r.label.replace(/^\{\}\^\{\d\}/, '');
    out.push([label, n]);
  }
  return out;
};

const EXAMPLES = ['01_MnF2_collinear.mcif', '02_MnTe_collinear.mcif', '03_Mn3Ge_ideal_120deg.mcif', '04_FeF3_pyrochlore_AIAO.mcif',
  '05_CoTa3S6_tetrahedral_tripleQ.mcif', '06_Cr2O3_collinear.mcif', '08_Gd3_Ru095Rh005_4_Al12_circular_helix.mcif', '09_Er2Ti2O7_psi2.mcif',
  '11_RuCl3_zigzag.mcif', '12_Fe3O4_ferrimagnet.mcif', '15_La2CuO4_weak_ferromagnet.mcif', '16_Co3Sn2S2_kagome_ferromagnet.mcif',
  '17_CrI3_ferromagnet.mcif', 'COD_1526860_SiO2_quartz.cif', 'COD_1547350_calcite.cif', 'COD_2100858_BaTiO3.cif'];

test('the examples\' sites: each table found; spin ½ and 3/2, and the multipoles, as through the crystal\'s and as the site cards', async () => {
  const m = await moyo();
  const groups = new Set();
  for (const file of EXAMPLES) {
    const structure = await readExample(file);
    const symmetry = crystalSymmetry(m, structure);
    const operations = crystalOperations(structure, symmetry, '');
    const basis = symmetry.reciprocalBasis;
    const setting = crystalPointGroup(structure, symmetry);
    const G = tableFor(setting.pointGroup);
    assert.ok(G, file);
    const model = interactionModel({
      lattice: structure.lattice, sites: structure.sites,
      operations: operations.order.flat(2).map(i => operations.operations[i]).map(([W, tau]) => ({ W, tau })),
      translations: cellTranslations(basis.transformation, basis.centrings), frame: setting.axes, conventional: setting.pointGroup.lattice,
    });
    const siteOf = siteRepresentationsOf(structure, model), seen = new Set();
    for (let i = 0; i < structure.sites.length; i++) {
      const own = siteOf(i);
      if (!own || seen.has(own)) continue;
      seen.add(own);
      const H = tableFor(own.pointGroup);
      assert.ok(H, `${file}: ${own.group.schoenflies}`);
      groups.add(H.iuc);
      const rows = restriction(G, H, own.axes);
      assert.ok(rows, `${file}: ${H.iuc} not in ${G.iuc}`);
      const through = (value, kind) => {  // (decomposed in G, each part restricted)
        const counts = new Map();
        for (const { irrep, count } of decompose(G, value, kind)) {
          for (const p of rows.find(r => r.irrep === irrep).parts) counts.set(p.irrep, (counts.get(p.irrep) ?? 0) + count * p.count);
        }
        return H[kind].filter(r => counts.has(r)).map(r => ({ irrep: r, count: counts.get(r) }));
      };
      const sorted = list => {  // (each label once, its counts summed: Γ6Γ6 is Γ6 twice)
        const sum = new Map();
        for (const [l, n] of list) sum.set(l, (sum.get(l) ?? 0) + n);
        return [...sum].map(([l, n]) => `${n}${l}`).sort().join(' ');
      };
      for (const j of [0.5, 1.5]) {
        const direct = decompose(H, spin(H, j), 'double');
        assert.equal(written(through(spin(G, j), 'double')), written(direct), `${file}: ${H.iuc}, j = ${j}`);
        const cards = own.levels.find(l => l.key === `j${j}`).parts.flatMap(({ label, count }) => {
          const pair = label.match(/^(\\Gamma_\{\d+[gu]?\})(\\Gamma_\{\d+[gu]?\})$/);
          return pair ? [[pair[1], count], [pair[2], count]] : [[label, count]];
        });
        assert.equal(sorted(asCards(H, direct)), sorted(cards), `${file}: ${H.iuc}, j = ${j}`);
      }
      for (const k of [1, 2, 3, 4]) {
        const value = G.classes.map(c => [setting.pointGroup.multipoleCharacters(k, 1)[c.representative], 0]);
        const merged = new Map();
        for (const [label, n] of asCards(H, through(value, 'single'))) merged.set(label, (merged.get(label) ?? 0) + n);
        // (a complex pair, ¹E and ²E, once: the cards' E)
        const ours = [...merged].map(([l, n]) => [l, /E/.test(l) && H.single.some(r => r.label.startsWith('{}^{1}')) ? n / 2 : n]);
        assert.equal(sorted(ours), sorted(own.multipoles[k - 1].parts.map(p => [p.label, p.count])), `${file}: ${H.iuc}, k = ${k}`);
      }
    }
  }
  assert.ok(groups.size >= 12, [...groups].join(' '));
});
