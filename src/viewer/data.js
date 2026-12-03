// What the viewer draws, made from a structure read by src/io/structure.js: the shape find-gamma's viewer read from
// its page (web/viewer3d.py's structure-data), less what belongs to Γ.
//   lattice     the cell's edges a, b, c (rows, Cartesian Å)
//   species     species names in order of first appearance ("Mn", or "Cr0.5Mn0.5" for a shared site)
//   labels      each species as HTML (Mn, (Cr<sub>0.5</sub>Mn<sub>0.5</sub>))
//   names       each site's name as HTML: its species and its number among the cell's sites of it, plain (Co1, Ta3):
//               never the file's label (Co_1_00), nor a subscript (Co₁ reads as a formula)
//   sites       [species, fx, fy, fz, mx, my, mz, magnetic, occupancy] per site: fractional coordinates, the moment
//               (Cartesian μB); magnetic: it has a moment, or its orbit has one (a node of the order)
//   spin        { geometry: collinear | coplanar | non-coplanar | nonmagnetic, axis } (axis: the moments' direction,
//               or their plane's normal)
//   site_info   per site [label, Wyckoff position, orbit, site symmetry (oriented), Schoenflies, Γ_perm, place]: the
//               file's label, and from the crystal's symmetry the rest (Γ_perm as HTML, and the site's place in its
//               orbit's list, src/groups/permutation.js)
//   permutations  per orbit (its first site), Γ_perm's parts: label (HTML), dimension, copies and axes
//   magnetic_parts  per orbit, Γ_mag's (N8): as Γ_perm's, each copy a basis on the orbit's moments (rows 3j + x, y, z)
//   displacement_parts  per orbit, Γ_disp's (the user's): as Γ_mag's, on the orbit's displacements
//   rep_axes    the setting's idealized x, y, z in the file's frame (Γ_mag's and Γ_disp's pictures' axes); site_info's
//               8th, Γ_mag, and 9th, Γ_disp
//   crystal     the crystal's cell where it is finer than the file's (rows, Å), or null
//   crystal_rotations  the crystal's point operations, each once, Cartesian
//   oxidations  each site's oxidation state, where the file gives them (else null)
//   displacements  each site's U, where the file gives displacement parameters (else null)
//   disorder    where the file gives disorder groups: each site's { group, assembly, op } (op: the operation that
//               made it), or null; for the bonds (src/analysis/bonding.js); else null
//   uncertainties  where the file writes any (A12): { cell, sigma (the cell's), rows (each row's coordinates' σ),
//               sites ([row, R] per site: R the fractional operation from its row) }, for src/analysis/uncertainty.js;
//               else null
import * as la from '../math/linalg.js';
import { permutationRepresentations } from '../groups/permutation.js';

export const MOMENT_TOLERANCE = 0.01;  // μB: find-gamma's mag_symprec, for the moments' span

// A species name as HTML: an element as it is, a shared site's composition with its amounts as subscripts.
export function speciesLabel(name) {
  const parts = [...name.matchAll(/([A-Z][a-z]?)(\d*\.?\d*)/g)];
  if (parts.length <= 1) return name;
  return `(${parts.map(([, element, amount]) => `${element}${amount ? `<sub>${amount}</sub>` : ''}`).join('')})`;
}

// The moments' span (find-gamma spinrep/representation.py, magnetic_subspace): the directions whose singular value
// exceeds tol √n, from the eigenvectors of MᵀM.
export function spinGeometry(moments, tol = MOMENT_TOLERANCE) {
  const nonzero = moments.filter(m => la.norm(m) > 1e-8);
  if (!nonzero.length) return { geometry: 'nonmagnetic', axis: null };
  const gram = [0, 1, 2].map(i => [0, 1, 2].map(j => nonzero.reduce((s, m) => s + m[i] * m[j], 0)));
  const { values, vectors } = la.symmetricEigen(gram);  // ascending
  const singular = values.map(v => Math.sqrt(Math.max(0, v)));
  const rank = singular.filter(s => s > tol * Math.sqrt(nonzero.length)).length;
  const round = v => v.map(x => Math.round(x * 1e5) / 1e5 + 0);
  if (rank === 1) {
    const axis = vectors[2];
    const sign = Math.sign(la.dot(axis, nonzero[0])) || 1;
    return { geometry: 'collinear', axis: round(la.scale(axis, sign)) };
  }
  if (rank === 2) {
    let normal = vectors[0];
    const largest = normal.reduce((best, x, i) => (Math.abs(x) > Math.abs(normal[best]) ? i : best), 0);
    if (normal[largest] < 0) normal = la.scale(normal, -1);
    return { geometry: 'coplanar', axis: round(normal) };
  }
  return { geometry: rank === 3 ? 'non-coplanar' : 'nonmagnetic', axis: null };
}

// symmetry: the crystal's (src/symmetry/crystal.js), for each site's Wyckoff position, site symmetry and orbit, the
// crystal's cell and its point operations; without it, each site's orbit is the file's own (its row).
export function viewerData(structure, { symmetry = null, orbits = symmetry?.orbits ?? null } = {}) {
  const sites = structure.sites;
  const orbitOf = orbits ?? sites.map(site => sites.findIndex(other => other.row === site.row));
  const species = [...new Set(sites.map(site => site.species))];
  const moving = sites.map(site => la.norm(site.moment) > 1e-8);
  const carrying = new Set(sites.flatMap((site, i) => (moving[i] ? [orbitOf[i]] : [])));
  let permutations = { html: {}, parts: {}, places: sites.map(() => null), magnetic: { html: {}, parts: {} }, displacement: { html: {}, parts: {} }, axes: null };
  if (symmetry) {
    try { permutations = permutationRepresentations(structure, symmetry); } catch (error) { console.error(error); }
  }
  return {
    name: structure.name,
    lattice: structure.lattice,
    species,
    labels: species.map(speciesLabel),
    names: (() => {
      const counted = new Map();
      return sites.map(site => { const n = (counted.get(site.species) ?? 0) + 1; counted.set(site.species, n); return `${speciesLabel(site.species)}${n}`; });
    })(),
    sites: sites.map((site, i) => [species.indexOf(site.species), ...site.position, ...site.moment,
      moving[i] || carrying.has(orbitOf[i]) ? 1 : 0, site.occupancy]),
    spin: spinGeometry(sites.map(site => site.moment)),
    site_info: sites.map((site, i) => {
      const found = symmetry?.sites[i];
      return [site.label, found?.wyckoff ?? '', orbitOf[i], found?.oriented ?? '', found?.group?.schoenflies ?? '',
        permutations.html[orbitOf[i]] ?? '', permutations.places[i], permutations.magnetic?.html[orbitOf[i]] ?? '',
        permutations.displacement?.html[orbitOf[i]] ?? ''];
    }),
    permutations: permutations.parts,
    magnetic_parts: permutations.magnetic?.parts ?? {},
    displacement_parts: permutations.displacement?.parts ?? {},
    rep_axes: permutations.axes ?? null,
    crystal: symmetry?.crystalCell ?? null,
    crystal_rotations: (symmetry?.rotations ?? []).map(r => r.map(row => row.map(x => Math.round(x * 1e6) / 1e6 + 0))),
    magneticFile: structure.magnetic,
    // Where the file gives ADPs: each site's U (Cartesian Å²) as [xx, yy, zz, xy, xz, yz, isotropic], or null.
    oxidations: sites.some(site => site.oxidation) ? sites.map(site => site.oxidation ?? null) : null,  // as the file gives them
    displacements: sites.some(site => site.displacement) ? sites.map(site => {
      const U = site.displacement?.U;
      return U ? [U[0][0], U[1][1], U[2][2], U[0][1], U[0][2], U[1][2], site.displacement.isotropic ? 1 : 0] : null;
    }) : null,
    disorder: sites.some(site => site.disorder) ? sites.map(site => (site.disorder ? { ...site.disorder, op: site.op } : null)) : null,
    uncertainties: (() => {
      const { sigma = {}, ...cell } = structure.parameters ?? {};
      const rows = (structure.rows ?? []).map(row => row.sigma ?? [0, 0, 0]);
      if (!Object.values(sigma).some(x => x > 0) && !rows.flat().some(x => x > 0)) return null;
      return { cell, sigma, rows, sites: sites.map(site => [site.row, site.R ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) };
    })(),
  };
}
