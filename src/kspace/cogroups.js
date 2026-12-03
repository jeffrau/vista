// A wavevector's correlation table: the irreps of the crystal's point group (single- and double-valued, src/groups/
// charactertables.js) as those of its little co-group, the rotations that keep it up to the reciprocal lattice
// (src/kspace/zone.js). The co-group is taken as a site group is (src/groups/site.js): a PointGroup in its local axes,
// on the lattice its operations are integer in. The zone's rotations are in the file's frame, on the conventional cell
// of the zone's setting; the table's in the crystal's standard frame, on a cell that may be another setting's
// (src/groups/permutation.js, crystalPointGroup): each rotation goes to the table's by its integer matrix, the zone's
// cell taken to the table's.
import * as la from '../math/linalg.js';
import { pointGroup as identify } from '../symmetry/pointgroups.js';
import { localPointGroup } from '../groups/site.js';
import { restriction, tableFor } from '../groups/charactertables.js';

const integral = m => m.every(row => row.every(x => Math.abs(x - Math.round(x)) < 1e-4));
const rounded = m => m.map(row => row.map(x => Math.round(x) + 0));

// setting: crystalPointGroup's (its pointGroup, and lattice: the conventional cell it is on, rows, the file's frame);
// basis: the crystal's reciprocalBasis (src/symmetry/crystal.js: the zone's conventional cell, ideal, rows, the file's
// frame, and its edges in the file's fractional coordinates, transformation); lattice: the file's cell (rows); crystal:
// the setting's table (tableFor), else made here. Returns fixed (the zone's rotations keeping a wavevector) → { crystal,
// cogroup (each { schoenflies, international }), axes (the co-group's local axes: rows, in the table's frame), table
// (the co-group's), rows ([{ irrep, parts }]: restriction's) }; it throws where a rotation is not the table's.
export function cogroupCorrelations({ setting, basis, lattice, crystal = null }) {
  const G = crystal ?? tableFor(setting.pointGroup);
  if (!G) throw new Error(`no table for ${setting.pointGroup.schoenflies}`);
  // M: the zone's cell on the table's (rows: L_zone = M L_table, both the file's own cells); N: the table's cell as
  // columns on the zone's ideal one, so that a rotation r of the zone's is N⁻¹ r N on the table's.
  const zoneCell = la.mul(la.transpose(basis.transformation), lattice);
  const M = la.mul(zoneCell, la.inverse(setting.lattice));
  if (!integral(M)) throw new Error('the zone\'s cell not a lattice basis of the table\'s');
  const N = la.mul(la.transpose(basis.conventional), la.inverse(la.transpose(rounded(M))));
  const Ninv = la.inverse(N);
  const group = G.group;
  const crystalGroup = identify(group.cartesian);
  const done = new Map();
  return fixed => {
    const elements = fixed.map(r => {
      const R = la.mul(la.mul(Ninv, r), N);
      const g = integral(R) ? group.index.get(rounded(R).flat().join()) : undefined;
      if (g === undefined) throw new Error('a rotation of the zone\'s not the table\'s');
      return g;
    });
    const key = [...new Set(elements)].sort((p, q) => p - q).join();
    if (!done.has(key)) {
      const { group: cogroup, axes, pointGroup } = localPointGroup(elements.map(g => group.elements[g].cartesian));
      const table = tableFor(pointGroup);
      if (!table) throw new Error(`no table for ${cogroup.schoenflies}`);
      const rows = restriction(G, table, axes);
      if (!rows) throw new Error(`${table.iuc} not in ${G.iuc}`);
      done.set(key, { crystal: crystalGroup, cogroup, axes, table, rows, crystalTable: G });
    }
    return done.get(key);
  };
}
