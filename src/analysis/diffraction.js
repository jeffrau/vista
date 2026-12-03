// Bragg peaks: the structure factors of a crystal at the points of its reciprocal lattice, by X-rays or neutrons (the
// moments' too). Every vector here is Cartesian in Å⁻¹ without the 2π (G·a_i = h_i), s = sin θ / λ = |G| / 2.
//   X-rays    F(G) = Σ_j w_j f_j(s) T_j(G) e^{2πi G·r_j}, with f_j the atom's (or ion's, where the file gives its
//             oxidation state) form factor (Waasmaier and Kirfel), in electrons;
//   neutrons  F_N the same with the coherent scattering lengths b_j (fm), and the magnetic structure factor
//             F_M(G) = p Σ_j w_j f_m,j(s) m_j T_j(G) e^{2πi G·r_j}, p = 2.695 fm/μB, f_m the ion's ⟨j0⟩ (its charge
//             the file's, else the valence its bond-valence sum points to, as the atom card infers it); a neutron
//             sees its part normal to G, M⊥ = F_M − Ĝ (Ĝ·F_M), and an unpolarised beam |F_N|² + |M⊥|².
// w_j is the site's share of each element (its occupancy, or a shared site's amounts) and T_j the Debye–Waller factor
// exp(−2π² Gᵀ U_j G) where the file gives U. No Lorentz or polarisation factors, no absorption: these are |F|², the
// reciprocal lattice's own weights, as a precession photograph's spots are.
import * as la from '../math/linalg.js';
import { J0, NEUTRON, XRAY } from './scattering.js';
import { inferredValences } from './polyhedra.js';

export const MAGNETIC_LENGTH = 2.695;  // fm per μB: γ r₀ / 2

const RARE = new Set(['La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf']);

// The X-ray table's entry an element takes: its ion's (Fe3+), where the file gives its charge and the table has it,
// else the atom's.
export function xrayKey(element, charge) {
  const ion = charge ? `${element}${Math.abs(charge)}${charge > 0 ? '+' : '-'}` : null;
  return ion && XRAY[ion] ? ion : element === 'D' ? 'H' : element;
}

// The X-ray form factor of an element (its ion's, where the table has it) at s.
export function xrayFactor(element, charge, s) {
  const c = XRAY[xrayKey(element, charge)];
  if (!c) return 0;
  return c[5] + c[0] * Math.exp(-c[6] * s * s) + c[1] * Math.exp(-c[7] * s * s) + c[2] * Math.exp(-c[8] * s * s)
    + c[3] * Math.exp(-c[9] * s * s) + c[4] * Math.exp(-c[10] * s * s);
}

// The ⟨j0⟩ magnetic form factor of an ion at s: its charge's where it is known (ionCharges), else the 3+ ion's for the
// rare earths and actinides and the 2+ ion's for the rest, else the nearest charge the table has; 1 where it has none.
export function magneticKey(element, charge) {  // (the J0 table's entry: Fe3; null where it has none)
  const usual = RARE.has(element) ? 3 : 2;
  const charges = Object.keys(J0).filter(key => key.replace(/\d+$/, '') === element).map(key => Number(key.slice(element.length)));
  if (!charges.length) return null;
  const want = charge > 0 ? charge : usual;
  return `${element}${charges.reduce((best, q) => (Math.abs(q - want) < Math.abs(best - want) ? q : best))}`;
}
export function magneticFactor(element, charge, s) {
  const key = magneticKey(element, charge);
  if (!key) return 1;
  const [A, a, B, b, C, c, D] = J0[key];
  const s2 = s * s;
  return A * Math.exp(-a * s2) + B * Math.exp(-b * s2) + C * Math.exp(-c * s2) + D;
}

// Each site's charge for its magnetic form factor: the file's oxidation state, else the valence inferred from its
// bond-valence sum (src/analysis/polyhedra.js), else null. X-rays take the file's alone: an atom's form factor where
// it gives none, as is usual. (Kept for each structure: the peaks are found again as their settings change.)
const ions = new WeakMap();
export function ionCharges(structure) {
  if (!ions.has(structure)) {
    const inferred = structure.sites.some(site => !site.oxidation && site.moment) ? inferredValences(structure) : [];
    ions.set(structure, structure.sites.map((site, n) => site.oxidation ?? inferred[n] ?? null));
  }
  return ions.get(structure);
}

// The peaks of `structure` (src/io/structure.js) within sin θ / λ ≤ smax (Å⁻¹): each { hkl (in the file's cell), G,
// s, d, nuclear: |F|² (X-rays, e²; neutrons, fm²), magnetic: |M⊥|² (neutrons, fm²; else 0) }, nearest the origin first.
export function braggPeaks(structure, { radiation = 'xray', smax = 0.5 } = {}) {
  const reciprocal = la.transpose(la.inverse(structure.lattice));  // rows b_j: a_i · b_j = δ_ij
  const span = structure.lattice.map(edge => Math.ceil(2 * smax * la.norm(edge)));
  const neutrons = radiation === 'neutron';
  const charges = neutrons ? ionCharges(structure) : null;
  const sites = structure.sites.map((site, n) => {
    const total = site.elements.reduce((sum, part) => sum + part.amount, 0) || 1;
    return {
      x: site.position,
      parts: site.elements.map(part => ({ element: part.element, weight: part.amount * site.occupancy / total })),
      charge: site.oxidation ?? null,
      ion: charges?.[n] ?? null,  // (⟨j0⟩'s)
      moment: neutrons && site.moment && la.norm(site.moment) > 1e-8 ? site.moment : null,
      U: site.displacement?.U ?? null,
    };
  });
  const peaks = [];
  for (let h = -span[0]; h <= span[0]; h++) for (let k = -span[1]; k <= span[1]; k++) for (let l = -span[2]; l <= span[2]; l++) {
    if (!h && !k && !l) continue;
    const G = la.add(la.add(la.scale(reciprocal[0], h), la.scale(reciprocal[1], k)), la.scale(reciprocal[2], l));
    const g = la.norm(G), s = g / 2;
    if (s > smax + 1e-9) continue;
    let re = 0, im = 0;
    const magnetic = [[0, 0], [0, 0], [0, 0]];  // F_M's x, y, z, each [re, im]
    for (const site of sites) {
      const phase = 2 * Math.PI * (h * site.x[0] + k * site.x[1] + l * site.x[2]);
      const T = site.U ? Math.exp(-2 * Math.PI ** 2 * la.dot(G, la.apply(site.U, G))) : 1;
      const [cos, sin] = [Math.cos(phase) * T, Math.sin(phase) * T];
      for (const { element, weight } of site.parts) {
        const f = weight * (neutrons ? NEUTRON[element] ?? 0 : xrayFactor(element, site.charge, s));
        re += f * cos;
        im += f * sin;
        if (site.moment) {
          const fm = weight * MAGNETIC_LENGTH * magneticFactor(element, site.ion, s);
          for (let i = 0; i < 3; i++) { magnetic[i][0] += fm * site.moment[i] * cos; magnetic[i][1] += fm * site.moment[i] * sin; }
        }
      }
    }
    // M⊥ = F_M − Ĝ (Ĝ·F_M), for the real and imaginary parts alike.
    const unit = la.scale(G, 1 / g);
    let perpendicular = 0;
    for (const part of [0, 1]) {
      const v = magnetic.map(c => c[part]);
      perpendicular += la.norm(la.sub(v, la.scale(unit, la.dot(unit, v)))) ** 2;
    }
    peaks.push({ hkl: [h, k, l], G, s, d: 1 / g, nuclear: re * re + im * im, magnetic: perpendicular });
  }
  return peaks.sort((p, q) => p.s - q.s);
}

// What each radiation sees in a structure (the zone's Scattering page, the user's): for X-rays, each element or ion the
// table gives (its form factor f(s), in electrons); for neutrons, each element (its coherent length b, fm) and each
// magnetic ion (its ⟨j0⟩(s)). Each { key, element, label (HTML: Fe, Fe³⁺), f or b }, in the order the sites have them.
export function scatterersOf(structure, radiation) {
  const ionLabel = (element, charge) => (charge ? `${element}<sup>${Math.abs(charge) === 1 ? '' : Math.abs(charge)}${charge > 0 ? '+' : '−'}</sup>` : element);
  const found = new Map(), magnetic = new Map();
  const charges = radiation === 'xray' ? null : ionCharges(structure);
  for (const [n, site] of structure.sites.entries()) {
    const charge = site.oxidation ?? null, ion = charges?.[n] ?? null;
    for (const { element } of site.elements) {
      if (radiation === 'xray') {
        const key = xrayKey(element, charge);
        if (!found.has(key)) found.set(key, { key, element, label: key === element ? element : ionLabel(element, charge), f: s => xrayFactor(element, charge, s) });
      } else {
        if (!found.has(element)) found.set(element, { key: element, element, label: element, b: NEUTRON[element] ?? null });
        const key = site.moment && la.norm(site.moment) > 1e-8 ? magneticKey(element, ion) : null;
        if (key && !magnetic.has(key)) magnetic.set(key, { key, element, label: ionLabel(element, Number(key.slice(element.length))), f: s => magneticFactor(element, ion, s) });
      }
    }
  }
  return { nuclear: [...found.values()], magnetic: [...magnetic.values()] };
}
