// Bonds, molecules, hydrogen bonds and short contacts (BRAINSTORMING's A9), found from the sites alone, once.
//   - Bonds: two atoms closer than their covalent radii summed plus 0.4 Å (Cordero's radii, as Mercury and the CSD find
//     connectivity) and farther than 0.4 Å (closer, a disordered site's overlap); never between the alternatives of a
//     disordered part (two disorder groups of one assembly, or a negative group's atoms made by different operations,
//     SHELXL's PART −n), nor between two atoms, one at least partly there, closer than 0.75 times their covalent
//     radii summed, which cannot both be there (BRAINSTORMING's B5: #226 zeolite A's Na and its water at 1.16 Å, its
//     Na and Na at 1.53).
//   - Molecules: the bonds' connected pieces, each followed through its periodic images; a piece that meets itself a
//     lattice vector on (a chain, a layer, a framework) is periodic, not a molecule.
//   - Hydrogen bonds: D–H···A with D N, O or F and H bonded to it; A N, O, F, Cl, Br, I, S or Se, bonded to no
//     non-metal more electronegative than it (an anion's, not a sulfate's S: B4); H···A shorter than their van der
//     Waals radii summed less 0.22 Å (O 2.50, N 2.53, F 2.45, Cl 2.73, S 2.78, Br 2.83, Se 2.88, I 2.96: #228's
//     N–H···Cl at 2.53 and 2.60 Å); the angle at H wider than 120°, and A neither bonded to H nor to D. Only where the
//     file has its hydrogens (the user's: no D···A guesses without them, which every oxide's O···O edges would pass).
//   - Short contacts: two atoms of different molecules, not bonded, closer than their van der Waals radii summed
//     (Bondi's; Mantina's for the main-group elements Bondi left out); none inside one molecule or one periodic piece
//     (the user's: else every oxide's O···O edges), none for an element without a radius (most transition metals),
//     and none that is a hydrogen bond's H···A or D···A (the hydrogen bond shows those).
// A shared site (Cr0.5Mn0.5) takes its elements' radii weighted by their amounts.

import { ELECTRONEGATIVITY } from '../io/elements.js';

// Covalent radii (Å): Cordero et al., Dalton Trans. 2832 (2008), as ASE tabulates them (C sp³; Mn, Fe, Co low spin).
export const COVALENT_RADII = {
  H: 0.31, He: 0.28, Li: 1.28, Be: 0.96, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Ne: 0.58, Na: 1.66, Mg: 1.41,
  Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Ar: 1.06, K: 2.03, Ca: 1.76, Sc: 1.7, Ti: 1.6, V: 1.53, Cr: 1.39,
  Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22, Ga: 1.22, Ge: 1.2, As: 1.19, Se: 1.2, Br: 1.2,
  Kr: 1.16, Rb: 2.2, Sr: 1.95, Y: 1.9, Zr: 1.75, Nb: 1.64, Mo: 1.54, Tc: 1.47, Ru: 1.46, Rh: 1.42, Pd: 1.39,
  Ag: 1.45, Cd: 1.44, In: 1.42, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39, Xe: 1.4, Cs: 2.44, Ba: 2.15, La: 2.07,
  Ce: 2.04, Pr: 2.03, Nd: 2.01, Pm: 1.99, Sm: 1.98, Eu: 1.98, Gd: 1.96, Tb: 1.94, Dy: 1.92, Ho: 1.92, Er: 1.89,
  Tm: 1.9, Yb: 1.87, Lu: 1.87, Hf: 1.75, Ta: 1.7, W: 1.62, Re: 1.51, Os: 1.44, Ir: 1.41, Pt: 1.36, Au: 1.36,
  Hg: 1.32, Tl: 1.45, Pb: 1.46, Bi: 1.48, Po: 1.4, At: 1.5, Rn: 1.5, Fr: 2.6, Ra: 2.21, Ac: 2.15, Th: 2.06, Pa: 2.0,
  U: 1.96, Np: 1.9, Pu: 1.87, Am: 1.8, Cm: 1.69,
};
// Van der Waals radii (Å): Bondi, J. Phys. Chem. 68, 441 (1964); Mantina et al., J. Phys. Chem. A 113, 5806 (2009) for
// Be, B, Al, Ca, Ge, Rb, Sr, Sb, Cs, Ba, Bi, Po, At, Rn, Fr, Ra; as ASE tabulates them. None for the rest.
export const VDW_RADII = {
  H: 1.2, He: 1.4, Li: 1.82, Be: 1.53, B: 1.92, C: 1.7, N: 1.55, O: 1.52, F: 1.47, Ne: 1.54, Na: 2.27, Mg: 1.73,
  Al: 1.84, Si: 2.1, P: 1.8, S: 1.8, Cl: 1.75, Ar: 1.88, K: 2.75, Ca: 2.31, Ni: 1.63, Cu: 1.4, Zn: 1.39, Ga: 1.87,
  Ge: 2.11, As: 1.85, Se: 1.9, Br: 1.85, Kr: 2.02, Rb: 3.03, Sr: 2.49, Pd: 1.63, Ag: 1.72, Cd: 1.58, In: 1.93,
  Sn: 2.17, Sb: 2.06, Te: 2.06, I: 1.98, Xe: 2.16, Cs: 3.43, Ba: 2.49, Pt: 1.75, Au: 1.66, Hg: 1.55, Tl: 1.96,
  Pb: 2.02, Bi: 2.07, Po: 1.97, At: 2.02, Rn: 2.2, Fr: 3.48, Ra: 2.83, U: 1.86,
};
// The elements that are not metals here: the non-metals, the noble gases, and the metalloids that bond as non-metals
// (B, Si, As, Te; Ge, Sb, Bi and Po count as metals: Mn₃Ge's Ge, an antimonate's Sb).
export const NON_METALS = new Set(['H', 'D', 'He', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Si', 'P', 'S', 'Cl', 'Ar', 'As', 'Se', 'Br',
  'Kr', 'Te', 'I', 'Xe', 'At', 'Rn']);
const SLACK = 0.4, CLOSEST = 0.4;  // Å: the bonds' tolerance, and nearer than this no bond
const HBOND_ANGLE = 120, HBOND_SHORTER = 0.22;  // degrees; Å, below the van der Waals radii summed
const DONORS = new Set(['N', 'O', 'F']);
const ACCEPTORS = new Set(['N', 'O', 'F', 'Cl', 'Br', 'I', 'S', 'Se']);
const HBOND = VDW_RADII.H + Math.max(...[...ACCEPTORS].map(element => VDW_RADII[element])) - HBOND_SHORTER;  // the longest
const ALTERNATIVES = 0.75;  // of two atoms' covalent radii summed, closer than which they cannot both be there

// A species' elements and their amounts (Cr0.5Mn0.5: Cr 0.5, Mn 0.5; D as H).
export function partsOf(name) {
  return [...String(name).matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)].map(([, element, amount]) => [element === 'D' ? 'H' : element, amount ? parseFloat(amount) : 1]);
}
const weighted = (parts, table) => {
  if (!parts.length || parts.some(([element]) => table[element] === undefined)) return null;
  const total = parts.reduce((sum, [, x]) => sum + x, 0);
  return parts.reduce((sum, [element, x]) => sum + table[element] * x, 0) / total;
};
export const isMetal = name => partsOf(name).length > 0 && partsOf(name).every(([element]) => !NON_METALS.has(element));

// The sites' bonds, molecules, hydrogen bonds and contacts. lattice: the cell's edges (rows, Cartesian Å); sites:
// [{ frac, name, disorder, occupancy }] (frac: as drawn, the cell's; disorder: { assembly, group, op } or null, op the
// operation that made it). Shifts are in cells: a pair (i, j, shift) is site j at its frac + shift from site i at its own.
//   bonds: [{ i, j, shift, distance }] each pair once; neighbours: per site [{ j, shift, distance }] both ways;
//   pieces: [{ sites, periodic }], pieceOf: each site's, offsetOf: each site's cell within its piece (followed from
//     the piece's first site), so that a molecule's atoms together are frac + offsetOf;
//   hbonds: [{ h, d, a, ha, da, angle }] (d and a: { site, shift } from h);
//   contacts: [{ i, j, shift, distance, sum }].
export function bonding({ lattice, sites }) {
  const n = sites.length;
  const cart = f => [0, 1, 2].map(k => f[0] * lattice[0][k] + f[1] * lattice[1][k] + f[2] * lattice[2][k]);
  const parts = sites.map(site => partsOf(site.name));
  const covalent = parts.map(p => weighted(p, COVALENT_RADII) ?? 1.5);
  const vdw = parts.map(p => weighted(p, VDW_RADII));
  const hydrogen = parts.map(p => p.length > 0 && p.every(([element]) => element === 'H'));
  const donor = parts.map(p => p.length > 0 && p.every(([element]) => DONORS.has(element)));
  const acceptorElement = parts.map(p => (p.length === 1 && ACCEPTORS.has(p[0][0]) ? p[0][0] : null));
  const negativity = parts.map(p => (p.length === 1 ? ELECTRONEGATIVITY[p[0][0]] ?? NaN : NaN));
  const partial = i => (sites[i].occupancy ?? 1) < 1;
  const impossible = (i, j, distance) => (partial(i) || partial(j)) && distance < ALTERNATIVES * (covalent[i] + covalent[j]);
  // Two atoms that are a disordered part's alternatives: never bonded, nor in contact. And two hydrogens either of them
  // partly there (ice Ih's two halves on each O-O line, 0.76 A apart: the user's; no file states their groups).
  const alternatives = (i, j) => {
    if (hydrogen[i] && hydrogen[j] && ((sites[i].occupancy ?? 1) < 1 || (sites[j].occupancy ?? 1) < 1)) return true;
    const [p, q] = [sites[i].disorder, sites[j].disorder];
    if (!p || !q || !p.group || !q.group || p.assembly !== q.assembly) return false;
    if (p.group !== q.group) return true;
    return Number(p.group) < 0 && p.op !== q.op;  // (a negative group: its own symmetry copies are its alternatives)
  };
  // Every pair within reach: the images of each site in a box of cells around the cell, binned on a grid.
  const reach = Math.max(2 * Math.max(...covalent, 0) + SLACK, 2 * Math.max(0, ...vdw.filter(r => r !== null)), HBOND);
  const inverse = invert3(lattice);  // columns: the reciprocal vectors (without 2π)
  const spans = [0, 1, 2].map(k => Math.max(1, Math.ceil(reach * Math.hypot(inverse[0][k], inverse[1][k], inverse[2][k]))));
  const points = [];  // [site, shift, x, y, z]
  sites.forEach((site, j) => {
    for (let a = -spans[0]; a <= spans[0]; a++) for (let b = -spans[1]; b <= spans[1]; b++) for (let c = -spans[2]; c <= spans[2]; c++) {
      const [x, y, z] = cart([site.frac[0] + a, site.frac[1] + b, site.frac[2] + c]);
      points.push([j, [a, b, c], x, y, z]);
    }
  });
  const bin = (x, y, z) => [x, y, z].map(v => Math.floor(v / reach));
  const grid = new Map();
  points.forEach((point, m) => {
    const key = bin(point[2], point[3], point[4]).join();
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(m);
  });
  const bonds = [], neighbours = sites.map(() => []), candidates = [];
  const later = (i, j, shift) => j > i || (j === i && (shift[0] || shift[1] || shift[2]) && (shift[0] > 0 || (shift[0] === 0 && (shift[1] > 0 || (shift[1] === 0 && shift[2] > 0)))));
  sites.forEach((site, i) => {
    const [x, y, z] = cart(site.frac);
    const [bx, by, bz] = bin(x, y, z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const m of grid.get([bx + a, by + b, bz + c].join()) ?? []) {
        const [j, shift, px, py, pz] = points[m];
        if (!later(i, j, shift)) continue;  // (each pair once)
        const vector = [px - x, py - y, pz - z], distance = Math.hypot(...vector);
        if (distance > reach || distance < 1e-6 || alternatives(i, j) || impossible(i, j, distance)) continue;
        if (distance > CLOSEST && distance < covalent[i] + covalent[j] + SLACK) {
          bonds.push({ i, j, shift, distance });
          neighbours[i].push({ j, shift, distance });
          neighbours[j].push({ j: i, shift: shift.map(v => -v), distance });
        } else candidates.push({ i, j, shift, distance, vector });
      }
    }
  });
  // A hydrogen bonded to a non-metal (water's, a hydroxyl's) bonded to no metal as well (the user's: #5 bassanite's water
  // H 2.15 Å from Ca, a long bond from its water): a metal's hydride's hydrogens (NaAlH₄) keep theirs.
  const metallic = parts.map(p => p.length > 0 && p.every(([element]) => !NON_METALS.has(element)));
  const dropped = new Set();
  for (let h = 0; h < n; h++) {
    if (!hydrogen[h] || !neighbours[h].some(({ j }) => !metallic[j])) continue;
    for (const { j, shift } of neighbours[h].filter(({ j }) => metallic[j])) {
      dropped.add(`${h}:${j}:${shift.join()}`);
      dropped.add(`${j}:${h}:${shift.map(v => -v + 0).join()}`);
    }
  }
  if (dropped.size) {
    const gone = ({ i, j, shift }) => dropped.has(`${i}:${j}:${shift.join()}`);
    for (const { i, j, shift, distance } of bonds.filter(gone)) {
      candidates.push({ i, j, shift, distance, vector: cart(sites[j].frac.map((v, k) => v + shift[k] - sites[i].frac[k])) });
    }
    bonds.splice(0, bonds.length, ...bonds.filter(bond => !gone(bond)));
    neighbours.forEach((list, i) => list.splice(0, list.length, ...list.filter(({ j, shift }) => !dropped.has(`${i}:${j}:${shift.join()}`))));
  }
  // Pieces: each followed from its first site, every site with the cell it is reached in; a site reached again in
  // another cell makes the piece periodic.
  const pieceOf = new Array(n).fill(-1), offsetOf = sites.map(() => null), pieces = [];
  for (let start = 0; start < n; start++) {
    if (pieceOf[start] >= 0) continue;
    const piece = { sites: [start], periodic: false };
    pieceOf[start] = pieces.length;
    offsetOf[start] = [0, 0, 0];
    for (let q = 0; q < piece.sites.length; q++) {
      const i = piece.sites[q];
      for (const { j, shift } of neighbours[i]) {
        const at = offsetOf[i].map((v, k) => v + shift[k]);
        if (pieceOf[j] < 0) {
          pieceOf[j] = pieces.length;
          offsetOf[j] = at;
          piece.sites.push(j);
        } else if (offsetOf[j].some((v, k) => v !== at[k])) piece.periodic = true;
      }
    }
    pieces.push(piece);
  }
  const bonded = (i, j, shift) => neighbours[i].some(other => other.j === j && other.shift.every((v, k) => v === shift[k]));
  // Hydrogen bonds: each H with its nearest bonded N, O or F as the donor; the acceptors, anions (bonded to no non-metal
  // more electronegative than they).
  const hbonds = [];
  const acceptor = sites.map((_, a) => acceptorElement[a] !== null
    && !neighbours[a].some(({ j }) => parts[j].length > 0 && parts[j].every(([element]) => NON_METALS.has(element)) && negativity[j] > negativity[a]));
  const hbondReach = a => VDW_RADII.H + VDW_RADII[acceptorElement[a]] - HBOND_SHORTER;
  const donorOf = sites.map((_, h) => (hydrogen[h] ? neighbours[h].filter(({ j }) => donor[j]).sort((p, q) => p.distance - q.distance)[0] ?? null : null));
  for (const { i, j, shift, distance, vector } of candidates) {
    if (distance > HBOND || distance < CLOSEST) continue;
    for (const [h, a, toA, along] of [[i, j, shift, vector], [j, i, shift.map(v => -v), vector.map(v => -v)]]) {
      const d = donorOf[h];
      if (!d || !acceptor[a] || distance >= hbondReach(a) || (a === d.j && toA.every((v, k) => v === d.shift[k]))) continue;
      if (bonded(d.j, a, toA.map((v, k) => v - d.shift[k]))) continue;  // (A bonded to D: not across)
      const toD = cart(sites[d.j].frac.map((v, k) => v + d.shift[k] - sites[h].frac[k]));
      const cos = (toD[0] * along[0] + toD[1] * along[1] + toD[2] * along[2]) / (Math.hypot(...toD) * distance);
      const angle = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
      if (angle <= HBOND_ANGLE) continue;
      const da = Math.hypot(...along.map((v, k) => v - toD[k]));
      hbonds.push({ h, d: { site: d.j, shift: d.shift }, a: { site: a, shift: toA }, ha: distance, da, angle });
    }
  }
  // Short contacts: between different molecules (or a molecule and a periodic piece), within the radii summed, and not
  // a hydrogen bond's own pairs (keyed as the candidates are: each pair once, by later).
  const pairKey = (i, j, shift) => (later(i, j, shift) ? `${i}:${j}:${shift.join()}` : `${j}:${i}:${shift.map(v => -v).join()}`);
  const bonding_ = new Set(hbonds.flatMap(({ h, d, a }) => [pairKey(h, a.site, a.shift), pairKey(d.site, a.site, a.shift.map((v, k) => v - d.shift[k]))]));
  const contacts = [];
  for (const { i, j, shift, distance } of candidates) {
    if (vdw[i] === null || vdw[j] === null || distance >= vdw[i] + vdw[j] || distance < CLOSEST) continue;
    if (bonding_.has(pairKey(i, j, shift))) continue;
    if (pieceOf[i] === pieceOf[j]) {
      if (pieces[pieceOf[i]].periodic) continue;
      if (offsetOf[j].every((v, k) => v - shift[k] === offsetOf[i][k])) continue;  // (the same molecule)
    }
    contacts.push({ i, j, shift, distance, sum: vdw[i] + vdw[j] });
  }
  return { bonds, neighbours, pieces, pieceOf, offsetOf, hbonds, contacts };
}

// The inverse of a 3×3 matrix (rows), for the reciprocal vectors' lengths.
function invert3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map(row => row.map(v => v / det));
}
