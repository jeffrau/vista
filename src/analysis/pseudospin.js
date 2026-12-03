// Pseudo-spins on the Interactions page (N26): a site's doublets (src/groups/spinors.js), the g-tensor each allows, and
// the exchange a bond allows between its ends, each end a spin or a doublet's pseudo-spin τ, by the same principle as
// the spins' (Neumann's, src/analysis/interactions.js): each operation keeping the bond a linear map on the coupling,
// the allowed couplings the image of their mean.
//   Each orbit's doublets are its first site's (its site group in its local axes, src/groups/site.js), carried to every
//   other site of the orbit by the operation that carries the first there (the Interactions page's, model.carrier):
//   site a's τ is the first's carried, in the first's local axes carried (F_a = F Cₐᵀ). An operation (its proper part P,
//   in the crystal's ideal frame) taking site a to site b then turns a's τ into b's by the rotation of the first site's
//   operation k = C_bᵀ P Cₐ: its doublet's R(k) (the doublet's own matrices, src/groups/spinors.js; the inversion acts on
//   a spin, and so on its doublets, as 1); a spin's, the proper part itself, in the local axes. On a bond (i, j),
//   H = τ_iᵀ 𝗝 τ_j (τ, or S, in each end's local axes), each operation keeping it maps 𝗝 to M_i 𝗝 M_jᵀ, or to
//   M_j 𝗝ᵀ M_iᵀ where it swaps the ends (M: each end's rotation into the other's), and only components of one parity
//   under time reversal are coupled (the Hamiltonian is even): the mask of those entries.
import * as d from '../math/dense.js';
import { exactRotation } from './interactions.js';

const SPIN_PARITY = [-1, -1, -1];
// The entries of a 3 × 3 coupling in the order their names are taken in: the diagonal, the upper triangle, the lower.
const ENTRIES = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2], [1, 0], [2, 0], [2, 1]];
const AXES = 'xyz';
const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
  + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const proper = W => (det3(W) < 0 ? d.scale(W, -1) : W);

// The image of a projector (a mean of maps that is one), as a basis in reduced row echelon form on ENTRIES.
function imageOf(mean, mask) {
  const P = mean.map((row, r) => row.map((x, c) => (mask[r] && mask[c] ? x : 0)));
  const rank = Math.round(P.reduce((s, row, i) => s + row[i], 0));
  if (rank <= 0) return [];
  const { vectors } = d.eigh(d.multiply(P, d.transpose(P)));  // (ascending)
  const reordered = vectors.slice(vectors.length - rank).map(v => ENTRIES.map(([i, j]) => v[3 * i + j]));
  return d.echelon(reordered, 1e-6).map(row => row.map(x => (Math.abs(x) < 1e-9 ? 0 : Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x)));
}
// The basis rows (on ENTRIES) as matrices, each named by its pivot's entry: J_{xz} (or g_{xz}).
function named(rows, letter) {
  return rows.map(row => {
    const matrix = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    ENTRIES.forEach(([i, j], n) => { matrix[i][j] = row[n]; });
    const [pi, pj] = ENTRIES[row.findIndex(x => Math.abs(x) > 1e-9)];
    return { name: `${letter}_{${AXES[pi]}${AXES[pj]}}`, matrix };
  });
}

// model: the Interactions page's (src/analysis/interactions.js); site: index → its representations (src/groups/site.js:
// pointGroup and axes, of an orbit's first site, and doublets()).
export function pseudoSpins(model, site) {
  const doubletsOf = index => { try { return site(model.orbitOf(index))?.doublets() ?? []; } catch (error) { console.error(error); return []; } };
  // A site's local axes for τ (rows, the crystal's ideal frame): its orbit's first site's, carried.
  const axesOf = index => {
    const first = site(model.orbitOf(index));
    return first ? d.multiply(first.axes, d.transpose(model.carrier(index))) : null;
  };
  // The rotation of a's spin (doublet null) or τ into b's by an operation of proper part P (the crystal's ideal frame):
  // a spin in the crystal's axes, global (the user's: Generic always global; spins in local axes are the j = 1/2
  // doublet's τ), P itself; τ in its site's local axes.
  function rotation(a, b, P, doublet) {
    if (!doublet) return P;
    const first = site(model.orbitOf(a));
    const k = d.multiply(d.multiply(d.transpose(model.carrier(b)), P), model.carrier(a));
    const local = exactRotation(d.multiply(d.multiply(first.axes, k), d.transpose(first.axes)));
    const g = first.pointGroup.elements.findIndex(e => d.close(proper(e.cartesian), local, 1e-4));
    if (g < 0) throw new Error('an operation not of the site’s group');
    return doublet.rotations[g];
  }

  // The g-tensor a doublet allows (μ_B Bᵀ g τ, B and τ in the site's local axes): g = R_B g R_τᵀ for each operation of
  // the site (R_B its proper part: B is axial), only τ's time-odd components coupled (B is odd). [{ name, matrix }].
  function gTensor(index, doublet) {
    const first = site(model.orbitOf(index));
    const elements = first.pointGroup.elements;
    const mean = d.zeros(9);
    elements.forEach((e, g) => {
      const B = proper(e.cartesian), T = doublet.rotations[g];
      for (let n = 0; n < 9; n++) {
        const E = d.zeros(3);
        E[Math.floor(n / 3)][n % 3] = 1;
        const image = d.multiply(d.multiply(B, E), d.transpose(T));
        for (let m = 0; m < 9; m++) mean[m][n] += image[Math.floor(m / 3)][m % 3] / elements.length;
      }
    });
    const mask = Array.from({ length: 9 }, (_, n) => doublet.parity[n % 3] < 0);
    return named(imageOf(mean, mask), 'g');
  }

  // The exchange a bond allows between its ends (doublets[0] at i, doublets[1] at j; null for a spin): [{ name, matrix }].
  // analysis: the Interactions page's (its stabilizer: each operation's proper part R and whether it swaps the ends).
  function exchange(bond, analysis, [atI, atJ]) {
    const mean = d.zeros(9);
    for (const { R, swapped } of analysis.stabilizer) {
      const Mi = rotation(bond.i, swapped ? bond.j : bond.i, R, atI), Mj = rotation(bond.j, swapped ? bond.i : bond.j, R, atJ);
      for (let n = 0; n < 9; n++) {
        const E = d.zeros(3);
        E[Math.floor(n / 3)][n % 3] = 1;
        const image = swapped ? d.multiply(d.multiply(Mj, d.transpose(E)), d.transpose(Mi)) : d.multiply(d.multiply(Mi, E), d.transpose(Mj));
        for (let m = 0; m < 9; m++) mean[m][n] += image[Math.floor(m / 3)][m % 3] / analysis.stabilizer.length;
      }
    }
    const [pi, pj] = [atI?.parity ?? SPIN_PARITY, atJ?.parity ?? SPIN_PARITY];
    const mask = Array.from({ length: 9 }, (_, n) => pi[Math.floor(n / 3)] === pj[n % 3]);
    return named(imageOf(mean, mask), 'J');
  }
  // The exchange carried from an orbit's reference bond to another (R: the operation's proper part taking the one to the
  // other, i → i', j → j'): each matrix M_i 𝗝 M_jᵀ, its name kept.
  function carried(bond, member, R, couplings, ends) {
    const to = carry(bond, member, R, ends);
    return couplings.map(({ name, matrix }) => ({ name, matrix: to(matrix) }));
  }
  // The map that carries a matrix of the reference bond to another: X → M_i X M_jᵀ.
  function carry(bond, member, R, [atI, atJ]) {
    const Mi = rotation(bond.i, member.i, R, atI), Mj = rotation(bond.j, member.j, R, atJ);
    return X => d.multiply(d.multiply(Mi, X), d.transpose(Mj));
  }

  return { doubletsOf, axesOf, gTensor, exchange, carried, carry };
}
