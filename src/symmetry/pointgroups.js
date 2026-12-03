// The 32 crystallographic point groups, told apart as spglib tells them: by how many operations of each rotation type
// a group has. A rotation's type comes from its determinant and trace (in any basis): 1, 2, 3, 4, 6 and the
// rotoinversions -1, -2 (a mirror), -3, -4, -6.

// In spglib's (and International Tables') order, numbered 1 to 32: Schoenflies, Hermann–Mauguin, and the counts of
// the types -6, -4, -3, -2, -1, 1, 2, 3, 4, 6.
export const POINT_GROUPS = [
  ['C1', '1', [0, 0, 0, 0, 0, 1, 0, 0, 0, 0]],
  ['Ci', '-1', [0, 0, 0, 0, 1, 1, 0, 0, 0, 0]],
  ['C2', '2', [0, 0, 0, 0, 0, 1, 1, 0, 0, 0]],
  ['Cs', 'm', [0, 0, 0, 1, 0, 1, 0, 0, 0, 0]],
  ['C2h', '2/m', [0, 0, 0, 1, 1, 1, 1, 0, 0, 0]],
  ['D2', '222', [0, 0, 0, 0, 0, 1, 3, 0, 0, 0]],
  ['C2v', 'mm2', [0, 0, 0, 2, 0, 1, 1, 0, 0, 0]],
  ['D2h', 'mmm', [0, 0, 0, 3, 1, 1, 3, 0, 0, 0]],
  ['C4', '4', [0, 0, 0, 0, 0, 1, 1, 0, 2, 0]],
  ['S4', '-4', [0, 2, 0, 0, 0, 1, 1, 0, 0, 0]],
  ['C4h', '4/m', [0, 2, 0, 1, 1, 1, 1, 0, 2, 0]],
  ['D4', '422', [0, 0, 0, 0, 0, 1, 5, 0, 2, 0]],
  ['C4v', '4mm', [0, 0, 0, 4, 0, 1, 1, 0, 2, 0]],
  ['D2d', '-42m', [0, 2, 0, 2, 0, 1, 3, 0, 0, 0]],
  ['D4h', '4/mmm', [0, 2, 0, 5, 1, 1, 5, 0, 2, 0]],
  ['C3', '3', [0, 0, 0, 0, 0, 1, 0, 2, 0, 0]],
  ['S6', '-3', [0, 0, 2, 0, 1, 1, 0, 2, 0, 0]],  // (spglib: C3i; find-gamma writes S6)
  ['D3', '32', [0, 0, 0, 0, 0, 1, 3, 2, 0, 0]],
  ['C3v', '3m', [0, 0, 0, 3, 0, 1, 0, 2, 0, 0]],
  ['D3d', '-3m', [0, 0, 2, 3, 1, 1, 3, 2, 0, 0]],
  ['C6', '6', [0, 0, 0, 0, 0, 1, 1, 2, 0, 2]],
  ['C3h', '-6', [2, 0, 0, 1, 0, 1, 0, 2, 0, 0]],
  ['C6h', '6/m', [2, 0, 2, 1, 1, 1, 1, 2, 0, 2]],
  ['D6', '622', [0, 0, 0, 0, 0, 1, 7, 2, 0, 2]],
  ['C6v', '6mm', [0, 0, 0, 6, 0, 1, 1, 2, 0, 2]],
  ['D3h', '-6m2', [2, 0, 0, 4, 0, 1, 3, 2, 0, 0]],
  ['D6h', '6/mmm', [2, 0, 2, 7, 1, 1, 7, 2, 0, 2]],
  ['T', '23', [0, 0, 0, 0, 0, 1, 3, 8, 0, 0]],
  ['Th', 'm-3', [0, 0, 8, 3, 1, 1, 3, 8, 0, 0]],
  ['O', '432', [0, 0, 0, 0, 0, 1, 9, 8, 6, 0]],
  ['Td', '-43m', [0, 6, 0, 6, 0, 1, 3, 8, 0, 0]],
  ['Oh', 'm-3m', [0, 6, 8, 9, 1, 1, 9, 8, 6, 0]],
].map(([schoenflies, international, counts], i) => ({ number: i + 1, schoenflies, international, counts }));

const TYPES = [-6, -4, -3, -2, -1, 1, 2, 3, 4, 6];

// A rotation's type, from its determinant and trace.
export function rotationType(r) {
  const det = r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0])
    + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
  const trace = Math.round(r[0][0] + r[1][1] + r[2][2]);
  const d = Math.round(det);
  const proper = { 3: 1, '-1': 2, 0: 3, 1: 4, 2: 6 }[trace];
  const improper = { '-3': -1, 1: -2, 0: -3, '-1': -4, '-2': -6 }[trace];
  const type = d > 0 ? proper : improper;
  if (type === undefined || Math.abs(d) !== 1) throw new Error(`not a crystallographic rotation (det ${det}, trace ${trace})`);
  return type;
}

// The point group of a set of rotations (each once), or null if the counts are no point group's.
export function pointGroup(rotations) {
  const counts = TYPES.map(() => 0);
  for (const r of rotations) counts[TYPES.indexOf(rotationType(r))]++;
  return POINT_GROUPS.find(group => group.counts.every((n, i) => n === counts[i])) ?? null;
}
