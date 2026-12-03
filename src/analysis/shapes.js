// How far a coordination polyhedron is from ideal ones (BRAINSTORMING's A11): continuous shape measures (Pinsky and
// Avnir, 1998; the SHAPE program's), S = 100 · min Σ|qᵢ − pᵢ|² / Σ|qᵢ − q₀|² over the ideal shape's scale, turn
// (reflections too: the ideal shapes are achiral) and labelling, q the ligands about their centroid q₀. 0 is the ideal
// shape; below about 1 a small distortion; above about 3 a large one. For a labelling the best scale and turn are in
// closed form: S = 100 (1 − (σ₁ + σ₂ + σ₃)² / (Σ|p|² Σ|q|²)), σ the singular values of Σ pᵢ qᵢᵀ; every labelling is
// tried (8! = 40,320 for eight ligands). Shapes for 3 to 8 ligands.
const r3 = Math.sqrt(3), ring = (n, z = 0, phase = 0) => Array.from({ length: n }, (_, k) => [Math.cos(phase + 2 * Math.PI * k / n), Math.sin(phase + 2 * Math.PI * k / n), z]);
const OCTAHEDRON = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const prism = (h = r3 / 2) => [...ring(3, h), ...ring(3, -h)];  // equal edges
const antiprism = () => { const h = Math.sqrt(Math.SQRT1_2 / 2); return [...ring(4, h), ...ring(4, -h, Math.PI / 4)]; };
const dodecahedron = () => {  // D2d, Hoard and Silverton's hard-sphere angles
  const [a, b] = [36.85, 69.46].map(x => x * Math.PI / 180);
  return [[Math.sin(a), 0, Math.cos(a)], [-Math.sin(a), 0, Math.cos(a)], [0, Math.sin(a), -Math.cos(a)], [0, -Math.sin(a), -Math.cos(a)],
          [0, Math.sin(b), Math.cos(b)], [0, -Math.sin(b), Math.cos(b)], [Math.sin(b), 0, -Math.cos(b)], [-Math.sin(b), 0, -Math.cos(b)]];
};
// The ideal shapes, by number of vertices: [name, point group (Schoenflies), vertices].
export const SHAPES = {
  3: [['Trigonal Plane', 'D3h', ring(3)], ['Trigonal Pyramid', 'C3v', [[1, 1, 1], [1, -1, -1], [-1, 1, -1]]], ['T-Shape', 'C2v', [[1, 0, 0], [-1, 0, 0], [0, 1, 0]]]],
  4: [['Tetrahedron', 'Td', [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]], ['Square', 'D4h', ring(4)], ['Seesaw', 'C2v', [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, r3 / 2, 0]]]],
  5: [['Trigonal Bipyramid', 'D3h', [[0, 0, 1], [0, 0, -1], ...ring(3)]], ['Square Pyramid', 'C4v', [[0, 0, 1], ...ring(4)]], ['Pentagon', 'D5h', ring(5)]],
  6: [['Octahedron', 'Oh', OCTAHEDRON], ['Trigonal Prism', 'D3h', prism()], ['Pentagonal Pyramid', 'C5v', [[0, 0, 1], ...ring(5)]], ['Hexagon', 'D6h', ring(6)]],
  7: [['Pentagonal Bipyramid', 'D5h', [[0, 0, 1], [0, 0, -1], ...ring(5)]], ['Capped Octahedron', 'C3v', [...OCTAHEDRON, [1 / r3, 1 / r3, 1 / r3]]],
      ['Capped Trigonal Prism', 'C2v', [...prism(), [0.5, r3 / 2, 0]]]],
  8: [['Cube', 'Oh', [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]]],
      ['Square Antiprism', 'D4d', antiprism()], ['Triangular Dodecahedron', 'D2d', dodecahedron()], ['Hexagonal Bipyramid', 'D6h', [[0, 0, 1], [0, 0, -1], ...ring(6)]]],
};

const centred = points => {
  const middle = [0, 1, 2].map(k => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  return points.map(p => p.map((x, k) => x - middle[k]));
};
const squares = points => points.reduce((sum, p) => sum + p[0] * p[0] + p[1] * p[1] + p[2] * p[2], 0);

// The eigenvalues of a symmetric 3×3 matrix (the trigonometric solution of its cubic).
function eigenvalues3([[a, b, c], [, d, e], [, , f]]) {
  const p1 = b * b + c * c + e * e;
  const q = (a + d + f) / 3;
  if (p1 < 1e-18) return [a, d, f];
  const p2 = (a - q) ** 2 + (d - q) ** 2 + (f - q) ** 2 + 2 * p1, p = Math.sqrt(p2 / 6);
  const [A, D, F] = [(a - q) / p, (d - q) / p, (f - q) / p], [B, C, E] = [b / p, c / p, e / p];
  const r = Math.max(-1, Math.min(1, (A * (D * F - E * E) - B * (B * F - E * C) + C * (B * E - D * C)) / 2));
  const phi = Math.acos(r) / 3;
  const one = q + 2 * p * Math.cos(phi), three = q + 2 * p * Math.cos(phi + 2 * Math.PI / 3);
  return [one, 3 * q - one - three, three];
}

// The best agreement Σσ of q with p over every labelling (p's vertices in each order against q's).
function bestOverlap(P, Q) {
  const n = P.length, order = P.map((_, i) => i), counts = new Array(n).fill(0);
  let best = 0;
  const score = () => {
    const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];  // Σ p qᵀ
    for (let i = 0; i < n; i++) { const p = P[order[i]], q = Q[i]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) H[r][c] += p[r] * q[c]; }
    const M = [0, 1, 2].map(r => [0, 1, 2].map(c => H[0][r] * H[0][c] + H[1][r] * H[1][c] + H[2][r] * H[2][c]));  // HᵀH
    const sigma = eigenvalues3(M).reduce((sum, x) => sum + Math.sqrt(Math.max(0, x)), 0);
    if (sigma > best) best = sigma;
  };
  score();
  for (let i = 1; i < n;) {  // Heap's algorithm
    if (counts[i] < i) {
      const j = i % 2 ? counts[i] : 0;
      [order[j], order[i]] = [order[i], order[j]];
      score();
      counts[i]++;
      i = 1;
    } else counts[i++] = 0;
  }
  return best;
}

// The shape measures of ligands at `vectors` (from their centre, Å): [{ name, group, S }], nearest shape first; null
// for a number of ligands with no shapes here.
export function shapeMeasures(vectors) {
  const shapes = SHAPES[vectors.length];
  if (!shapes) return null;
  const Q = centred(vectors), q2 = squares(Q);
  if (q2 < 1e-12) return null;
  return shapes.map(([name, group, ideal]) => {
    const P = centred(ideal), p2 = squares(P);
    const overlap = bestOverlap(P, Q);
    return { name, group, S: Math.max(0, 100 * (1 - overlap * overlap / (p2 * q2))) };
  }).sort((p, q) => p.S - q.S);
}
