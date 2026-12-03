// The crystal's own symmetry, found by moyo from the atoms alone (moments left out): its space group in the ITA
// standard setting, every operation of it as it acts in the file's cell, each site's Wyckoff position, site symmetry
// and orbit, the crystal's cell where it is finer than the file's, and its point operations. What find-gamma's viewer
// was given from spglib (web/viewer3d.py: _site_info, _site_groups, _crystal_cell, _crystal_rotations).
//
// Settings: moyo's std_linear Q and std_origin_shift s take the file's fractional coordinates x to the standard
// setting's, x_s = Q⁻¹ (x − s) (spglib's x_s = P x + p with P = Q⁻¹, p = −Q⁻¹ s), and the conventional cell's edges are
// the columns of A Q (A: the file's edges as columns).
import * as la from '../math/linalg.js';
import { rows } from './groups.js';
import { pointGroup } from './pointgroups.js';
import { nearestTurn } from './setting.js';
import { earliestLetters, normalizerTranslations, parseTriplet, wyckoffOf } from './wyckoff.js';

export const SYMPREC = 1e-2;  // Å, find-gamma's

const near = (x, tol) => Math.abs(x - Math.round(x)) < tol;

// options.rule, for the setting (below; SETTINGS.md): 'file', vista's (the standard setting nearest the file's own
// cell: its axes where they are standard, its origin where it is one of the setting's, else the earliest letters);
// 'earliest' (the same axes, the earliest letters always); 'moyo' (moyo's own basis, origin and letters).
export function crystalSymmetry(moyo, structure, symprec = SYMPREC, { rule = 'file' } = {}) {
  const species = [...new Set(structure.sites.map(site => site.species))];
  const cell = {
    lattice: { basis: structure.lattice.flat() },
    positions: structure.sites.map(site => site.position),
    numbers: structure.sites.map(site => species.indexOf(site.species) + 1),
  };
  let dataset;
  try {
    dataset = moyo.analyze_cell(JSON.stringify(cell), symprec, 'Standard');
  } catch {
    return null;  // atoms too close for moyo, or the like: the file's own orbits serve
  }
  const type = moyo.space_group_type(dataset.number);
  const entry = moyo.hall_symbol_entry(dataset.hall_number);
  const standard = moyo.operations_from_number(dataset.number, { type: 'HallNumber', value: dataset.hall_number }, false)
    .map(op => ({ R: rows(op.rotation), t: op.translation }));
  const A = la.transpose(structure.lattice);  // columns a, b, c
  const isIdentity = R => R.every((row, i) => row.every((x, j) => x === (i === j ? 1 : 0)));
  const centrings = standard.filter(op => isIdentity(op.R)).map(op => op.t);
  const table = moyo.wyckoff_positions(dataset.hall_number).map(w => ({ ...w, triplet: parseTriplet(w.coordinates) }));
  const positions = new Map(table.map(w => [w.letter, w]));
  const translations = normalizerTranslations(standard, centrings);  // (in the standard setting: the same in each basis)

  // The setting everything of the crystal is written in (SETTINGS.md; the user's, 11 November 2026: one setting, chosen
  // once, where its operations, its Wyckoff letters, its zone and its point group's labels each had their own): of the
  // group's standard descriptions, the one nearest the file's own cell.
  //   - Its axes: the file's own (or whole fractions of them: a magnetic supercell's), where they are a standard setting
  //     of the group (Pmmm's however its file orders a, b and c; P-1's whatever its cell); else the standard cell
  //     whose edges lie nearest the file's (setting.js), one of moyo's cell's changed by an element of the group's
  //     affine normalizer: a rotation of the lattice, an orthorhombic cell's axes relabelled, a monoclinic group's
  //     other cell.
  //   - Its origin: the file's own, where that basis allows it (one of the normalizer's translations away: the
  //     structure as its authors describe it); else the one that gives the earliest Wyckoff letters (wyckoff.js).
  // So a file already in a standard setting is written in its own cell, origin and all (0.1181, P6_3/mmc: its own 2a,
  // 2d, 6h, where moyo's basis, turned by 60°, gave 2c for 2d).
  // moyo's own description is x = Q0 x_s + s0. Another, x_s = R (y + u), is standard where the group's operations,
  // written in y about u, are the tables' again: each R⁻¹ W R a rotation of the group, and R⁻¹ t − t' − (1 − W') u a
  // centring, t' the tables' translation for W' = R⁻¹ W R. Then x = Q y + s with Q = Q0 R and s = s0 + Q u.
  const Q0 = rows(dataset.std_linear), s0 = dataset.std_origin_shift;
  // An origin s (the file's fractions) of a description on the basis Qr, as its image nearest the file's own origin, in
  // the description's fractions: to within the crystal's own translations (whole cells of the description and its
  // centrings: an origin a translation of the crystal away is the same one, in a magnetic supercell too), and at the
  // file's own along the directions the group leaves free (a polar axis, a mirror's plane, any direction in P1: an
  // origin may lie anywhere along them, no operation or letter changing; Pna2₁'s along c).
  const originIn = Qr => {
    const Qi = la.inverse(Qr), length = v => la.norm(la.apply(A, la.apply(Qr, v)));
    return s => {
      const sigma = la.apply(Qi, s).map((x, k) => (free[k] ? 0 : x));
      return centrings.map(c => sigma.map((x, k) => { const w = x - c[k] - Math.round(x - c[k]); return Math.abs(w) < 1e-9 ? 0 : w; }))
        .reduce((best, v) => (length(v) < length(best) - 1e-9 ? v : best));
    };
  };
  // How far an origin, s − Q t, is from the file's own (Å), so reckoned.
  const awayFor = (Qr, s) => { const nearest = originIn(Qr); return t => la.norm(la.apply(A, la.apply(Qr, nearest(la.sub(s, la.apply(Qr, t)))))); };
  const pointOps = [...new Map(standard.map(({ R }) => [R.flat().join(), R])).values()];
  // (the standard axes every rotation of the group keeps: the origin is free along them)
  const free = [0, 1, 2].map(k => pointOps.every(R => [0, 1, 2].every(i => Math.round(R[i][k]) === (i === k ? 1 : 0))));
  const ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // The turn { R, u } to the standard setting nearest the file's own cell (setting.js: the file's own axes where they
  // are standard; else the nearest of the cells reached from moyo's or the file's by small whole-number changes of axes
  // that keep the description standard, an orthorhombic group's axes relabelled and a monoclinic group's other cells
  // among them).
  const turn = rule !== 'moyo' ? nearestTurn(standard, Q0, structure.lattice) : null;
  // The description, its origin and its letters: the turn's; moyo's own should a turned one's letters not be found.
  const representatives = [...new Set(dataset.orbits)];  // (each orbit's first site: the file's order)
  const describe = ({ R, u }, own) => {
    const Q_ = la.mul(Q0, R), Qinv_ = la.inverse(Q_);
    let shift_ = la.add(s0, la.apply(Q_, u));
    const conventional_ = la.transpose(la.mul(A, Q_));  // rows: the conventional cell's edges, Cartesian, the file's frame
    let letters = own ? new Map(representatives.map(i => [i, dataset.wyckoffs[i]])) : null;
    if (rule === 'earliest' || rule === 'file') {
      const xs = representatives.map(i => ({
        xs: la.apply(Qinv_, la.sub(structure.sites[i].position, shift_)),
        multiplicity: positions.get(dataset.wyckoffs[i]).multiplicity,
      }));
      const away = awayFor(Q_, shift_);
      // (the file's own origin, where it is one the normalizer allows from here)
      const origins = rule === 'file' ? translations.filter(t => away(t) < 1e-3) : [];
      const best = earliestLetters(xs, standard, table, conventional_, origins.length ? origins : translations, symprec, away);
      if (best && !best.letters.includes('~')) {
        shift_ = la.sub(shift_, la.apply(Q_, best.shift));  // x_s + t = Q⁻¹ (x − (s − Q t))
        letters = new Map(representatives.map((i, n) => [i, best.letters[n]]));
      }
    }
    // (the origin its image nearest the file's own, a translation of the crystal being no matter, and the file's own
    // along a direction the group leaves free; moyo's own kept as it is under its rule)
    if (rule !== 'moyo') shift_ = la.apply(Q_, originIn(Q_)(shift_)).map(x => (Math.abs(x) < 1e-12 ? 0 : x));
    return letters ? { Q: Q_, Qinv: Qinv_, shift: shift_, conventional: conventional_, letterOf: letters } : null;
  };
  const { Q, Qinv, shift, conventional, letterOf } = (turn && describe(turn, false)) ?? describe({ R: ONE, u: [0, 0, 0] }, true);

  // The reciprocal space's basis: the setting's own (the zone's points lie where the file's axes put them: moyo hands
  // MnF2's basis back turned by its 4-fold, a cubic cell's with its axes cycled, and 1.91's (P3_121) turned by 180°
  // about c, which is no rotation of 32: H would sit at the corners of the zone where −H is in the file's setting).
  // Made ideal: its metric averaged over the point group, G' = (1/n) Σ Rᵀ G R, and the cell given that metric with
  // the least turn, L' = G'^½ G^-½ L; and the rotations taken in it (C R C⁻¹, C its edges as columns), exactly
  // orthogonal. A file's cell is off the group's ideal by up to the tolerance (2.117's, P4/mbm, by 4e-6: a sliver of a
  // face where a* + c* nearly ties a* − c*; 1.799's, R-3m, rotations 1.2e-3 from orthogonal: stars of 10 arms).
  const reciprocalBasis = (() => {
    const metric = la.mul(conventional, la.transpose(conventional));
    const ideal = pointOps.reduce((sum, R) => sum.map((row, i) => row.map((x, j) => x + la.mul(la.mul(la.transpose(R), metric), R)[i][j] / pointOps.length)),
      [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    const cell = la.mul(la.mul(la.symmetricPower(ideal, 0.5), la.symmetricPower(metric, -0.5)), conventional);
    const C = la.transpose(cell), Cinv = la.inverse(C);
    return {
      conventional: cell,
      centrings: centrings.map(c => c.map(x => x - Math.floor(x + 1e-9) + 0)),
      rotations: pointOps.map(R => la.mul(la.mul(C, R), Cinv)),
      transformation: Q,  // the file's fractional coordinates of its edges (x_file = P x + s): the setting's own
      integer: pointOps,  // the point operations in its basis
    };
  })();

  const toStandard = x => la.apply(Qinv, la.sub(x, shift));

  // Every operation of the group (its centrings included), as it acts in the file's cell: x' = Q R Q⁻¹ x + Q t + s −
  // Q R Q⁻¹ s. From moyo's own description (Q0, s0), in moyo's order: the same operations whatever setting they are
  // written in, and listed alike whatever that is (what is found among them, the spin group's and its symbol's choice
  // where two settings are as near, does not follow the setting's turn).
  const Q0inv = la.inverse(Q0);
  const inFile = standard.map(({ R, t }) => {
    const r = la.mul(la.mul(Q0, R), Q0inv);
    return { R: r, t: la.sub(la.add(la.apply(Q0, t), s0), la.apply(r, s0)) };
  });

  // Each site's Wyckoff position (multiplicity in the conventional cell, and letter) and site group: the operations
  // that fix its place, to within twice the tolerance (find-gamma's _site_groups).
  const groupAt = x => {
    const xs = toStandard(x);
    const fixed = new Map();
    for (const { R, t } of standard) {
      const d = la.sub(la.add(la.apply(R, xs), t), xs).map(v => v - Math.round(v));
      if (la.norm(la.apply(la.transpose(conventional), d)) < 2 * symprec) fixed.set(R.flat().join(), R);
    }
    return pointGroup([...fixed.values()]);
  };
  const groups = new Map();
  for (const orbit of new Set(dataset.orbits)) groups.set(orbit, groupAt(structure.sites[orbit].position));
  const sites = structure.sites.map((site, i) => {
    const letter = letterOf.get(dataset.orbits[i]);
    return {
      orbit: dataset.orbits[i],
      wyckoff: `${positions.get(letter)?.multiplicity ?? ''}${letter}`,
      letter,
      oriented: positions.get(letter)?.site_symmetry ?? dataset.site_symmetry_symbols[i],
      group: groups.get(dataset.orbits[i]),
      standard: toStandard(site.position).map(x => x - Math.floor(x + 1e-9) + 0),
    };
  });

  // The crystal's cell in the file's, where the crystal's lattice is finer (a magnetic supercell): each edge divided
  // by the largest n that leaves a translation of the crystal (find-gamma's _crystal_cell).
  const toConventional = la.inverse(la.transpose(conventional));
  const translation = v => {
    const x = la.apply(toConventional, v);
    return centrings.some(c => x.every((value, k) => near(value - c[k], 1e-3)));
  };
  const divisors = structure.lattice.map(v => [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].find(n => translation(la.scale(v, 1 / n))) ?? 1);
  const crystalCell = divisors.every(n => n === 1) ? null : structure.lattice.map((v, i) => la.scale(v, 1 / divisors[i]));

  // The point operations, each once, Cartesian (for the symmetry directions): R in the file's cell, then A R A⁻¹.
  const Ainv = la.inverse(A);
  const unique = new Map(standard.map(({ R }) => [R.flat().join(), R]));
  const rotations = [...unique.values()].map(R => la.mul(la.mul(A, la.mul(la.mul(Q, R), Qinv)), Ainv));

  // The Wyckoff position of any point (the file's fractions; a bond's midpoint, the user's): of those that reach it, the
  // one of least multiplicity, with its oriented site symmetry (the table's) and its site group; or null.
  const wyckoffAt = x => {
    const found = wyckoffOf(toStandard(x), standard, table, conventional, symprec);
    return found ? { wyckoff: `${found.multiplicity}${found.letter}`, oriented: found.site_symmetry, group: groupAt(x) } : null;
  };

  return {
    wyckoffAt,
    dataset, number: dataset.number, hallNumber: dataset.hall_number, symbol: type.hm_short, full: type.hm_full,
    setting: entry.setting, pointGroup: pointGroup([...unique.values()]), crystalSystem: type.crystal_system,
    lattice: type.bravais_class, Q, shift, conventional, standard, inFile, centrings, sites, crystalCell, rotations, reciprocalBasis,
    moyoSetting: { Q: Q0, s: s0 },  // (moyo's own description, which inFile is listed from)
    orbits: dataset.orbits,
  };
}
