// The polyhedra's ligands (BRAINSTORMING's B1–B3, B5), found from the sites alone, so that the viewer and the tests
// share one rule. For each centre site, its ligands among:
//   - the atoms of the ligands' elements (O, F, N, …: the Polyhedra panel's Ligands) that are no centre's; a carbon
//     closer to a metal centre than their covalent radii summed (a cyanide's, a carbonyl's, a carbide's: #132's
//     Ni(CN)₄ NiC₄ at 1.92 Å, not the NiN₄ at 3.05 behind it); a hydrogen bonded to no non-metal (a hydride's);
//   - each no farther than Cutoff, or for a large ion and an anion, PAIR_REACH times their ionic radii summed where
//     that is farther (in proportion to Cutoff; about as VESTA's own list has them: its Cs–O 3.54 Å, Ba–O 3.15);
//   - by bond valence (B1), where the centre's valence is known (the file's, else the one whose bond-valence sum comes
//     nearest it, as the atom card infers it) and Brown's parameters give the bond valence of every anion the distance
//     rule would take: those whose bond carries at least SHARE of that valence. VESTA's list is this rule with
//     0.58 V/N, N each element's largest coordination (848 of its 890 pairs that Brown's table has); one share for
//     every element gives VESTA's count at 635 of the 230's and the examples' 696 centre sites, against 616 by
//     distance (the Jahn–Teller Cu²⁺'s long bonds, the -yl ions', a lone pair's);
//   - else by distance: within NEIGHBOURS times the nearest one's distance (a larger anion's, S beside O, that distance
//     and their radii's difference: #8 gerstleyite's Na, its water's O at 2.30 Å, its S at 2.88 to 3.26).
// Two atoms, one at least partly there, closer than 0.75 times their covalent radii summed are a disordered site's
// alternatives, never ligands (B5: #226 zeolite A's Na and its water at 1.16 Å).
import { LIGANDS, REACH, bondParameters, bondValenceSum } from './polyhedra.js';
import { COVALENT_RADII, NON_METALS } from './bonding.js';
import { ELECTRONEGATIVITY } from '../io/elements.js';

export const NEIGHBOURS = 1.25;
export const PAIR_REACH = 1.15;
export const SHARE = 0.04;
export const ALTERNATIVES = 0.75;  // of the covalent radii summed
// Ionic radii (Å): Shannon's (1976), six-fold, one per element for its common oxidation state (the anion's for N, O, F,
// S, Cl, Se, Br, Te, I), so only roughly right for any one compound; the sidebar's Ionic Radii too.
export const IONIC = {
  H: 0.3, Li: 0.76, Be: 0.45, B: 0.27, C: 0.16, N: 1.46, O: 1.4, F: 1.33, Na: 1.02, Mg: 0.72, Al: 0.535, Si: 0.4,
  P: 0.38, S: 1.84, Cl: 1.81, K: 1.38, Ca: 1.0, Sc: 0.745, Ti: 0.605, V: 0.64, Cr: 0.615, Mn: 0.83, Fe: 0.645,
  Co: 0.745, Ni: 0.69, Cu: 0.73, Zn: 0.74, Ga: 0.62, Ge: 0.53, As: 0.46, Se: 1.98, Br: 1.96, Rb: 1.52, Sr: 1.18,
  Y: 0.9, Zr: 0.72, Nb: 0.64, Mo: 0.59, Tc: 0.645, Ru: 0.62, Rh: 0.665, Pd: 0.86, Ag: 1.15, Cd: 0.95, In: 0.8,
  Sn: 0.69, Sb: 0.6, Te: 2.21, I: 2.2, Cs: 1.67, Ba: 1.35, La: 1.032, Ce: 1.01, Pr: 0.99, Nd: 0.983, Pm: 0.97,
  Sm: 0.958, Eu: 0.947, Gd: 0.938, Tb: 0.923, Dy: 0.912, Ho: 0.901, Er: 0.89, Tm: 0.88, Yb: 0.868, Lu: 0.861,
  Hf: 0.71, Ta: 0.64, W: 0.6, Re: 0.63, Os: 0.63, Ir: 0.625, Pt: 0.625, Au: 0.85, Hg: 1.02, Tl: 1.5, Pb: 1.19,
  Bi: 1.03, Th: 0.94, U: 0.89, Np: 0.87, Pu: 0.86, Am: 0.85,
};
// The anions' radii: Shannon's (as IONIC has them), and Pauling's P³⁻ and As³⁻ (The Nature of the Chemical Bond, 1960),
// which Shannon's lacks.
export const ANIONS = { N: 1.46, O: 1.4, F: 1.33, P: 2.12, S: 1.84, Cl: 1.81, As: 2.22, Se: 1.98, Br: 1.96, Te: 2.21, I: 2.2 };

const elementsOf = name => [...String(name).matchAll(/([A-Z][a-z]?)/g)].map(([, element]) => (element === 'D' ? 'H' : element));
const single = name => { const elements = elementsOf(name); return elements.length === 1 ? elements[0] : null; };
const negativity = name => {
  const values = elementsOf(name).map(element => ELECTRONEGATIVITY[element]).filter(Number.isFinite);
  return values.length ? values.reduce((sum, x) => sum + x, 0) / values.length : NaN;
};
const isMetal = name => elementsOf(name).some(element => !NON_METALS.has(element));
const covalent = name => {
  const radii = elementsOf(name).map(element => COVALENT_RADII[element]);
  return radii.length && radii.every(Number.isFinite) ? radii.reduce((sum, r) => sum + r, 0) / radii.length : 1.5;
};

// The species that may be the centres of polyhedra (the user's): metals; the non-metals of the oxo-anions and their
// like, B, C, Si, N, P, As, S, Se, Te, Cl, Br and I (the user's: VESTA draws #1 gilmarite's AsO₄), only where every
// non-metal bonded to each of theirs is a ligand's (O, F, N, …) more electronegative than they, and there are three at
// least (SiO₄, BO₄, CO₃, NO₃, PO₄, AsO₄, SO₄, ClO₄, IO₃; a silicate's Si···Mg, within the bonds' reach, is no matter;
// P₄'s P, grey arsenic's As, among their own kind, none); never hydrogen, nor an organic's carbon or boron. One boolean
// for each species.
const OXO = new Set(['B', 'C', 'Si', 'N', 'P', 'As', 'S', 'Se', 'Te', 'Cl', 'Br', 'I']);
export function centreLike({ sites, species, bonded }) {
  const metal = species.map(isMetal);
  const ligandLike = species.map(name => elementsOf(name).length > 0 && elementsOf(name).every(element => LIGANDS.has(element)));
  return species.map((name, index) => {
    if (metal[index]) return true;
    if (!elementsOf(name).length || !elementsOf(name).every(element => OXO.has(element))) return false;
    const own = sites.map((site, i) => [site, i]).filter(([site]) => site.species === index);
    return own.length > 0 && own.every(([, i]) => {
      const around = bonded.neighbours[i].filter(({ j }) => !metal[sites[j].species]);
      return around.length >= 3 && around.every(({ j }) => ligandLike[sites[j].species] && negativity(species[sites[j].species]) > negativity(name));
    });
  });
}

// The elements beyond O, F, N, … that are ligands somewhere in this structure: C (a carbon closer to a metal than their
// covalent radii summed) and H (a hydrogen bonded to no non-metal). bonded: src/analysis/bonding.js's, of these sites.
export function extraLigands({ sites, species, bonded }) {
  const found = new Set();
  sites.forEach((site, i) => {
    const element = single(species[site.species]);
    const around = bonded.neighbours[i];
    if (element === 'C' && around.some(({ j, distance }) => isMetal(species[sites[j].species]) && distance <= covalent('C') + covalent(species[sites[j].species]))) found.add('C');
    if (element === 'H' && around.length && around.every(({ j }) => isMetal(species[sites[j].species]))) found.add('H');
  });
  return found;
}

// Each site's ligands: null for a site that is no centre, else { neighbours: [{ j, offset, distance }] (offset: from
// the centre to the ligand, Cartesian Å), reached: [{ j, distance }] (every candidate within reach: the bond
// valences'), valence (or null), byValence (whether bond valence chose them) }.
//   lattice: the cell's edges (rows, Cartesian Å); sites: [{ frac, species, oxidation, occupancy }]; species: the
//   species' names; bonded: src/analysis/bonding.js's; centres: the centre species (indices); ligands: the ligands'
//   elements; neighbours, reach, share: the rule's three numbers. rules (a VESTA file's, its look: src/io/vesta.js):
//   [{ centre, ligand, min, max }] by species; a centre with any has for ligands every atom of their species within
//   their lengths, as VESTA's Bonds dialog finds them, and nothing else decides.
export function coordination({ lattice, sites, species, bonded, centres, ligands, neighbours = NEIGHBOURS, reach = REACH, share = SHARE, rules = null }) {
  const cart = f => [0, 1, 2].map(k => f[0] * lattice[0][k] + f[1] * lattice[1][k] + f[2] * lattice[2][k]);
  const name = site => species[site.species];
  const metal = sites.map(site => isMetal(name(site)));
  // A candidate ligand: its elements all ligands', and no centre; carbon and hydrogen as extraLigands has them.
  const kind = sites.map((site, i) => {
    if (centres.has(site.species)) return null;
    const element = single(name(site));
    if (element === 'C') return ligands.has('C') ? 'carbon' : null;
    if (element === 'H') return ligands.has('H') && bonded.neighbours[i].length && bonded.neighbours[i].every(({ j }) => metal[j]) ? 'hydride' : null;
    const elements = elementsOf(name(site));
    return elements.length && elements.every(e => ligands.has(e)) ? 'ligand' : null;
  });
  // An anion: one element's, bonded to no non-metal more electronegative than it (chlorite's Cl, the centre of its
  // two O, is none: #54 AgClO₂); its radius, else null.
  const anion = sites.map((site, i) => {
    const element = single(name(site));
    if (kind[i] !== 'ligand' || !element || ANIONS[element] === undefined) return null;
    const own = negativity(name(site));
    return bonded.neighbours[i].some(({ j }) => !metal[j] && negativity(name(sites[j])) > own) ? null : ANIONS[element];
  });
  const ionic = site => {
    const elements = elementsOf(name(site));
    if (!elements.length || !elements.every(e => IONIC[e] !== undefined)) return null;
    return elements.reduce((sum, e) => sum + IONIC[e], 0) / elements.length;
  };
  const reachOf = (r, a) => (r !== null && a !== null ? reach * Math.max(1, PAIR_REACH * (r + a) / REACH) : reach);
  const candidates = sites.map((_, i) => i).filter(i => kind[i]);
  const centreSites = sites.map((_, i) => i).filter(i => centres.has(sites[i].species));
  const largest = Math.max(0, ...candidates.map(i => anion[i] ?? 0));
  const farthest = Math.max(reach, ...centreSites.map(i => reachOf(ionic(sites[i]), largest)), ...(rules ?? []).map(rule => rule.max));
  // The reciprocal vectors' lengths, for the cells to look through.
  const [a, b, c] = lattice;
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const volume = Math.abs(dot(a, cross(b, c)));
  const spans = [cross(b, c), cross(c, a), cross(a, b)].map(v => Math.max(1, Math.ceil(farthest * Math.hypot(...v) / volume)));
  const shifts = [];  // (Cartesian)
  for (let i = -spans[0]; i <= spans[0]; i++) for (let j = -spans[1]; j <= spans[1]; j++) for (let k = -spans[2]; k <= spans[2]; k++) shifts.push(cart([i, j, k]));
  const at = sites.map(site => cart(site.frac));
  const partial = site => (site.occupancy ?? 1) < 1;

  return sites.map((site, i) => {
    if (!centres.has(site.species)) return null;
    const own = rules?.filter(rule => rule.centre === site.species);
    if (own?.length) {  // (VESTA's rules: every atom of their species within their lengths)
      const found = [];
      for (const rule of own) {
        for (let j = 0; j < sites.length; j++) {
          if (sites[j].species !== rule.ligand) continue;
          const x = at[j][0] - at[i][0], y = at[j][1] - at[i][1], z = at[j][2] - at[i][2];
          for (const [sx, sy, sz] of shifts) {
            const distance = Math.hypot(x + sx, y + sy, z + sz);
            if (distance >= rule.min && distance <= rule.max && distance > 0.3) found.push({ j, offset: [x + sx, y + sy, z + sz], distance });
          }
        }
      }
      return { neighbours: found, reached: found.map(({ j, distance }) => ({ j, distance })), valence: null, byValence: false };
    }
    const r = ionic(site), element = single(name(site));
    const found = [];
    for (const j of candidates) {
      const limit = reachOf(r, anion[j]);
      const close = (partial(site) || partial(sites[j])) ? ALTERNATIVES * (covalent(name(site)) + covalent(name(sites[j]))) : 0;
      const bond = kind[j] === 'carbon' ? (metal[i] ? covalent(name(site)) + covalent('C') : 0) : Infinity;
      const x = at[j][0] - at[i][0], y = at[j][1] - at[i][1], z = at[j][2] - at[i][2];
      for (const [sx, sy, sz] of shifts) {
        const dx = x + sx, dy = y + sy, dz = z + sz;
        if (Math.abs(dx) >= limit || Math.abs(dy) >= limit || Math.abs(dz) >= limit) continue;
        const distance = Math.hypot(dx, dy, dz);
        if (distance < limit && distance > 0.3 && distance >= close && distance <= bond) found.push({ j, offset: [dx, dy, dz], distance, radius: anion[j] });
      }
    }
    const reached = found.map(({ j, distance }) => ({ j, distance }));
    // By distance: within the window of the nearest.
    const nearest = found.length ? found.reduce((p, q) => (q.distance < p.distance ? q : p)) : null;
    const window = ({ distance, radius }) => distance <= neighbours * (nearest.distance
      + (nearest.radius !== null && radius !== null ? Math.max(0, radius - nearest.radius) : 0));
    const byDistance = nearest ? found.filter(window) : [];
    // By bond valence: the centre's valence, and each anion's bond valence.
    let valence = null, byValence = null;
    if (element && found.length) {
      const bonds = found.map(({ j, distance }) => ({ element: single(name(sites[j])), valence: sites[j].oxidation ?? null, distance }));
      valence = site.oxidation ?? (bonds.every(bond => bond.element) ? bondValenceSum(element, null, bonds)?.valence ?? null : null);
    }
    if (valence) {
      const valenceOf = ({ j, distance }) => {
        if (anion[j] === null) return null;
        const ligand = single(name(sites[j]));
        const p = bondParameters(element, valence, ligand, sites[j].oxidation ?? undefined) ?? bondParameters(element, valence, ligand);
        return p ? Math.exp((p.R0 - distance) / p.B) : null;
      };
      const s = found.map(valenceOf);
      if (byDistance.every(candidate => s[found.indexOf(candidate)] !== null)) {
        byValence = found.filter((_, n) => s[n] !== null && s[n] >= share * Math.abs(valence));
      }
    }
    const chosen = byValence ?? byDistance;
    return { neighbours: chosen.map(({ j, offset, distance }) => ({ j, offset, distance })), reached, valence, byValence: Boolean(byValence) };
  });
}
