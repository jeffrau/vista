// Bragg peaks: X-ray and neutron structure factors (nuclear and magnetic) on the examples, against the sums written out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MAGNETIC_LENGTH, braggPeaks, ionCharges, magneticFactor, scatterersOf, xrayFactor } from '../src/analysis/diffraction.js';
import { NEUTRON, XRAY } from '../src/analysis/scattering.js';
import { readStructure } from '../src/io/structure.js';

const example = name => readStructure(readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8'));
const near = (x, y, tol = 1e-6) => assert.ok(Math.abs(x - y) <= tol * Math.max(1, Math.abs(y)), `${x} ≠ ${y}`);
const at = (peaks, hkl) => peaks.find(peak => peak.hkl.join() === hkl.join());

test('the tables: Mn²⁺ has 23 electrons at s = 0, Fe 26; b_c of O, Mn and D; ⟨j0⟩ is 1 at s = 0', () => {
  near(xrayFactor('Mn', 2, 0), 23, 2e-3);
  near(xrayFactor('Fe', null, 0), 26, 2e-3);
  assert.equal(Object.keys(XRAY).length, 211);
  near(NEUTRON.O, 5.8037);
  near(NEUTRON.Mn, -3.75);
  near(NEUTRON.D, 6.6681);
  near(magneticFactor('Mn', 2, 0), 1, 2e-3);
  near(magneticFactor('Gd', null, 0), 1, 2e-3);
  assert.ok(magneticFactor('Mn', 2, 0.3) < 0.7);
  assert.equal(magneticFactor('Og', null, 0.3), 1);
});

test('NaCl by X-rays: F-centred (h, k, l mixed absent); |F(111)| = 4 |f_Na − f_Cl|, |F(200)| = 4 (f_Na + f_Cl)', () => {
  const nacl = example('COD_1000041_NaCl.cif');
  const peaks = braggPeaks(nacl, { radiation: 'xray', smax: 0.4 });
  assert.equal(at(peaks, [1, 0, 0]).nuclear < 1e-12, true);
  assert.equal(at(peaks, [1, 1, 0]).nuclear < 1e-12, true);
  const charge = element => nacl.sites.find(site => site.elements[0].element === element).oxidation;
  for (const [hkl, sign] of [[[1, 1, 1], -1], [[2, 0, 0], 1]]) {
    const peak = at(peaks, hkl);
    const f = element => xrayFactor(element, charge(element), peak.s);
    near(Math.sqrt(peak.nuclear), 4 * Math.abs(f('Na') + sign * f('Cl')));
    assert.equal(peak.magnetic, 0);
  }
  assert.ok(peaks.every(peak => peak.s <= 0.4 + 1e-9));
  near(at(peaks, [2, 0, 0]).d, 5.62 / 2);
});

test('MnF₂ by neutrons: (100) magnetic only, |M⊥|² = (2 p f m)²; (001) none, m along c; magnetic where h + k + l is odd', () => {
  const mnf2 = example('01_MnF2_collinear.mcif');
  const peaks = braggPeaks(mnf2, { radiation: 'neutron', smax: 0.4 });
  const m = Math.hypot(...mnf2.sites.find(site => site.elements[0].element === 'Mn').moment);
  const p100 = at(peaks, [1, 0, 0]);
  assert.ok(p100.nuclear < 1e-12);
  near(p100.magnetic, (2 * MAGNETIC_LENGTH * magneticFactor('Mn', null, p100.s) * m) ** 2);
  assert.ok(at(peaks, [0, 0, 1]).magnetic < 1e-12);
  for (const peak of peaks) {
    const odd = Math.abs(peak.hkl[0] + peak.hkl[1] + peak.hkl[2]) % 2 === 1;
    if (!odd) assert.ok(peak.magnetic < 1e-9, `(${peak.hkl}) has a magnetic part`);
  }
  assert.ok(at(peaks, [1, 1, 1]).magnetic > 1 && at(peaks, [1, 1, 1]).nuclear > 1);
  // By X-rays, no magnetic part anywhere.
  assert.ok(braggPeaks(mnf2, { radiation: 'xray', smax: 0.3 }).every(peak => peak.magnetic === 0));
});

test('a magnetic ion\'s charge where the file gives none: its bond-valence sum\'s (FeF₃\'s Fe³⁺, Cr₂O₃\'s Cr³⁺, MnF₂\'s Mn²⁺); the file\'s where it gives one; X-rays the atom\'s', () => {
  const ions = name => scatterersOf(example(name), 'neutron').magnetic.map(ion => ion.key);
  assert.deepEqual(ions('04_FeF3_pyrochlore_AIAO.mcif'), ['Fe3']);
  assert.deepEqual(ions('06_Cr2O3_collinear.mcif'), ['Cr3']);
  assert.deepEqual(ions('01_MnF2_collinear.mcif'), ['Mn2']);
  const fef3 = example('04_FeF3_pyrochlore_AIAO.mcif');
  const [iron] = scatterersOf(fef3, 'neutron').magnetic;
  assert.equal(iron.label, 'Fe<sup>3+</sup>');
  near(iron.f(0.3), magneticFactor('Fe', 3, 0.3));
  near(iron.f(0.3), 0.499, 2e-3);
  // Its peaks' magnetic parts as with Fe³⁺ written in the file; Fe²⁺ written there, the file's.
  const written = charge => { const made = example('04_FeF3_pyrochlore_AIAO.mcif'); for (const site of made.sites) if (site.elements[0].element === 'Fe') site.oxidation = charge; return made; };
  const magnetic = structure => braggPeaks(structure, { radiation: 'neutron', smax: 0.3 }).map(peak => peak.magnetic);
  const [inferred, three, two] = [fef3, written(3), written(2)].map(magnetic);
  inferred.forEach((x, n) => near(x, three[n]));
  assert.ok(inferred.some((x, n) => Math.abs(x - two[n]) > 1e-3 * Math.max(1, x)), 'Fe²⁺ from the file kept');
  assert.deepEqual(ionCharges(written(2)).filter((_, n) => fef3.sites[n].elements[0].element === 'Fe'), new Array(16).fill(2));
  // X-rays: the atoms' form factors where the file gives no charge.
  assert.deepEqual(scatterersOf(fef3, 'xray').nuclear.map(each => each.key), ['Fe', 'F']);
});

test('the Debye–Waller factor: U = 0.01 Å² isotropic lowers |F|² by exp(−16π² U s²)', () => {
  const nacl = example('COD_1000041_NaCl.cif');
  const cold = at(braggPeaks(nacl, { smax: 0.3 }), [2, 0, 0]);
  const U = 0.01;
  for (const site of nacl.sites) site.displacement = { U: [[U, 0, 0], [0, U, 0], [0, 0, U]], isotropic: true };
  const warm = at(braggPeaks(nacl, { smax: 0.3 }), [2, 0, 0]);
  near(warm.nuclear / cold.nuclear, Math.exp(-16 * Math.PI ** 2 * U * cold.s ** 2));
});
