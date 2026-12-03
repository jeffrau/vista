// The viewer's Interactions page (BRAINSTORMING's N7): what the crystal's symmetry allows between spins
// (src/analysis/interactions.js), as Sunny.jl reports it.
//   - One atom chosen: its site's symmetry and the single-ion anisotropy it allows, Σ B_k^q 𝒪_k^q for k = 2, 4, 6
//     (Stevens operators), each free parameter B_k^q named by the operator it leads, the others it fixes beside it.
//   - Two atoms chosen: their bond, its symmetry, and the exchange it allows, H = S_iᵀ J S_j: the isotropic J, the
//     Dzyaloshinskii–Moriya vector D and the symmetric traceless Γ, and the whole matrix. Show Orbit draws every bond
//     symmetry makes of it (the chosen one dark blue, the rest lighter) over the faded structure; each one's card gives its
//     exchange in the same parameters, carried there by the operation that makes it.
//   - Bonds: the first shells between the spins' sites, each orbit a row (J₁, J₂, … by distance), with its length and
//     how many such bonds each site has; a click shows it and its orbit as above; More, the next shells.
// The viewer hands in what it draws with (hooks: THREE, the scene's group for the bonds, the atoms drawn, names, the
// fading of the rest and a redraw).
import { escapeHtml, math, spaceGroupTex } from '../ui/format.js';
import { plain } from '../ui/plain.js';
import { stevens } from '../analysis/interactions.js';
import * as d from '../math/dense.js';
import { pointGroupHtml } from '../ui/symmetry.js';
import { triads } from './triad.js';

const SHELLS = 6;  // shells listed at first, and added by More
const DELAY = 180;  // ms, before a card shows (as every card of the page's)
// A term's shapes (its angular function drawn at each atom of the orbit, previewed under the pointer, pinned by a click):
// shelved (the user's, 22 October: not useful), the code kept.
const SHAPES = false;
const RED = 0xc62828, BLUE = 0x1f62c9;
const CHOSEN = 0x111111, OTHERS = 0x7a7a7a;  // an orbit's bonds: the reference black, the rest dark grey (the user's)
// The cards' axes, by what is chosen (the user's: no Global and Local switch): a site's in its local axes, where it has
// them; a bond's spins (Generic) in the crystal's ideal frame, global, and a doublet's τ in its site's local axes (the
// j = 1/2 doublet's τ turning as a spin does: spins in local axes are that doublet's).
// A bond's matrix written Cartesian (x, y, z) or spherical (+, −, z) (the user's); Cartesian at first, kept as the axes.
const chosenForm = { bond: 'cartesian' };
// Sites' local axes, a row of the card's (the user's: the table was larger than it need be, its colours distracting):
// Local Axes, then each site's on a line of its own, x̂ [uvw] ŷ [uvw] ẑ [uvw], in ink (a bond's two ends, each after its
// name in grey, which way is which); each direction the cell's [uvw], else its Cartesian components to three places,
// their trailing zeros dropped: (0, 1, 0). An axis and its direction kept together where a line breaks. The ends' lines
// a grid (the user's): their names a column, and each axis a column of its own, x̂ under x̂ whatever the names' lengths.
export function axesTable(rows, { tex, uvw }) {
  const direction = v => {
    const w = uvw?.(v);
    return w ? tex(`[${w.map(x => (x < 0 ? `\\bar{${-x}}` : `${x}`)).join('')}]`) : `(${v.map(x => String(Number(x.toFixed(3))).replace('-', '−')).join(', ')})`;
  };
  const hats = ['x', 'y', 'z'].map(axis => tex(`\\hat{\\boldsymbol{${axis}}}`));
  const cells = F => F.map((axis, n) => `<span class="axes-one">${hats[n]}&thinsp;${direction(axis)}</span>`).join('');
  const body = rows.length === 1 ? `<div class="axes-line">${cells(rows[0].F)}</div>`
    : `<div class="axes-grid">${rows.map(({ name, F }) => `<span class="axes-line"><span class="muted">${name}</span>${cells(F)}</span>`).join('')}</div>`;
  return `<table class="side-kv axes-table"><tr><th>Local Axes</th><td>${body}</td></tr></table>`;
}

const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const MATRIX = '\\textsf{\\textbf{J}}';  // an exchange matrix, bold sans serif (a matrix, not the scalar J)

// A coefficient as TeX: an integer, a fraction, or one with √2, √3 or √6, the root over or under whichever is simpler
// (the user's: 1/√3, not √3/3; √3/2, not 3/(2√3)); else a decimal.
export function coefficientTex(x) {
  const rational = v => {
    for (let q = 1; q <= 24; q++) {
      const p = Math.round(v * q);
      if (Math.abs(p / q - v) < 1e-6) return [p, q];
    }
    return null;
  };
  const write = ([p, q], root = '') => {
    const sign = p < 0 ? '-' : '';
    const n = Math.abs(p);
    if (q === 1) return `${sign}${n === 1 && root ? '' : n}${root}`;
    return `${sign}\\tfrac{${n === 1 && root ? '' : n}${root}}{${q}}`;
  };
  const plain = rational(x);
  if (plain) return write(plain);
  for (const n of [3, 2, 6]) {
    const over = rational(x / Math.sqrt(n)), under = rational(x * Math.sqrt(n));  // (p√n/q, or p/(q√n))
    if (!over && !under) continue;
    const size = f => Math.abs(f[0]) + f[1];
    if (over && (!under || size(over) <= size(under))) return write(over, `\\sqrt{${n}}`);
    const [p, q] = under, sign = p < 0 ? '-' : '';
    return `${sign}\\tfrac{${Math.abs(p)}}{${q === 1 ? '' : q}\\sqrt{${n}}}`;
  }
  return x.toFixed(4).replace(/0+$/, '');
}

// Σ cₖ sₖ as TeX (terms [coefficient, symbol]), 0 when every coefficient is.
export function linearTex(terms) {
  let out = '';
  for (const [c, symbol] of terms) {
    if (Math.abs(c) < 1e-9) continue;
    const written = coefficientTex(c);
    const bare = written === '1' ? '' : written === '-1' ? '-' : written;
    const term = `${bare}${bare && /\d$/.test(bare) && !/^[\\a-zA-Z]/.test(symbol) ? '\\,' : ''}${symbol}`;
    out += out ? (term.startsWith('-') ? ` - ${term.slice(1)}` : ` + ${term}`) : term;
  }
  return out || '0';
}

const named = (letter, count, n) => (count === 1 ? letter : `${letter}_{${n + 1}}`);
const matrixTex = rows => `\\begin{pmatrix}${rows.map(row => row.join(' & ')).join(' \\\\ ')}\\end{pmatrix}`;
const PAIRS = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
const multiply = (a, b) => a.map(row => [0, 1, 2].map(j => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
const transpose = m => [0, 1, 2].map(j => m.map(row => row[j]));
const apply = (m, v) => m.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
const symmetricMatrix = v => { const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; PAIRS.forEach(([i, j], n) => { m[i][j] = v[n]; m[j][i] = v[n]; }); return m; };

// The exchange a bond allows, carried by R (proper, in the frame) to another bond of its orbit (R = 1 for itself), as
// TeX: the parameters, J, D, Γ and the whole matrix.
export function exchangeTex(allowed, R = I3, F = I3) {
  const T = multiply(F, R);  // carried to the bond (R), then written in axes F (rows)
  const dm = allowed.dm.map(v => apply(T, v));
  const gamma = allowed.gamma.map(v => multiply(multiply(T, symmetricMatrix(v)), transpose(T)));
  const dNames = dm.map((_, n) => named('D', dm.length, n)), gNames = gamma.map((_, n) => named('\\Gamma', gamma.length, n));
  const D = [0, 1, 2].map(c => dm.map((v, n) => [v[c], dNames[n]]));  // each component, as terms
  const G = [0, 1, 2].map(i => [0, 1, 2].map(j => gamma.map((m, n) => [m[i][j], gNames[n]])));
  const A = [[[], D[2], D[1].map(([c, s]) => [-c, s])], [D[2].map(([c, s]) => [-c, s]), [], D[0]], [D[1], D[0].map(([c, s]) => [-c, s]), []]];
  const terms = [0, 1, 2].map(i => [0, 1, 2].map(j => [...(i === j ? [[1, 'J']] : []), ...G[i][j], ...A[i][j]]));
  const whole = terms.map(row => row.map(linearTex));
  return {
    terms,
    J: 'J',
    D: dm.length ? `\\boldsymbol{D} = (${D.map(linearTex).join(',\\ ')})` : '\\boldsymbol{D} = 0',
    gamma: gamma.length ? `\\Gamma = ${matrixTex(G.map(row => row.map(linearTex)))}` : '\\Gamma = 0',
    whole: `${MATRIX} = ${matrixTex(whole)}`,
  };
}

// A Stevens operator in Cartesian form, as TeX terms: its classical polynomial (Sunny's) in J_x, J_y, J_z, a product of
// two axes or more barred, as Stevens' operator equivalents write its symmetrized form (the mean over its orderings),
// which for a harmonic polynomial is the operator itself: 𝒪₂⁰ = 2J_z² − J_x² − J_y² = 3J_z² − J(J+1),
// ½(J₊⁴ + J₋⁴) = J_x⁴ − 6 (J_x²J_y² barred) + J_y⁴.
export function stevensCartesianTex(k, q) {
  const powers = [...stevens(k, q)].map(([key, c]) => [key.split(',').map(Number), c])
    .sort(([a], [b]) => b[2] - a[2] || b[0] - a[0] || b[1] - a[1]);  // by z, then x
  const factor = (axis, n) => (n ? `J_${axis}${n > 1 ? `^{${n}}` : ''}` : '');
  return powers.map(([[x, y, z], c], n) => {
    const plain = factor('x', x) + factor('y', y) + factor('z', z);
    const product = [x, y, z].filter(Boolean).length > 1 ? `\\overline{${plain}}` : plain;  // (a product of two axes or more, barred: symmetrized)
    const size = Math.abs(c) === 1 ? '' : String(Math.abs(c));
    return `${c < 0 ? (n ? '{}-{}' : '-') : n ? '{}+{}' : ''}${size}${product}`;  // (a sign between terms binary)
  });
}

// A tensor of rank 2 a site allows (its symmetric and antisymmetric parts' bases), as Sunny writes the g-tensor: a
// matrix of letters, A, B, … for the symmetric part's parameters, then the antisymmetric part's.
export function lettersTex(allowed) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const sym = allowed.symmetric.map(v => symmetricMatrix(v));
  const anti = allowed.dm.map(D => [[0, D[2], -D[1]], [-D[2], 0, D[0]], [D[1], -D[0], 0]]);
  const all = [...sym, ...anti];
  return matrixTex([0, 1, 2].map(i => [0, 1, 2].map(j => linearTex(all.map((m, n) => [m[i][j], letters[n]])))));
}

// Exchange with each spin in its own site's axes, S_iᵀ J S_j = s_iᵀ (F_i J F_jᵀ) s_j: the allowed matrices written so
// (from the crystal's basis: 1, D's and Γ's), reduced to letters A, B, … in Sunny's order of entries (the diagonal, then
// yz, zx, xy, then zy, xz, yx). Returns the letters' matrices there, and each in the crystal's axes (to carry them).
const CROSS = D => [[0, D[2], -D[1]], [-D[2], 0, D[0]], [D[1], -D[0], 0]];
const ENTRIES = [[0, 0], [1, 1], [2, 2], [1, 2], [2, 0], [0, 1], [2, 1], [0, 2], [1, 0]];
export function localExchange(allowed, Fi, Fj) {
  const crystal = [I3, ...allowed.dm.map(CROSS), ...allowed.gamma.map(symmetricMatrix)];
  const written = crystal.map(m => multiply(multiply(Fi, m), transpose(Fj)));
  const rows = d.echelon(written.map(m => ENTRIES.map(([i, j]) => m[i][j])), 1e-7)
    .map(row => row.map(x => (Math.abs(x) < 1e-9 ? 0 : x)));
  const letters = rows.map(row => { const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; ENTRIES.forEach(([i, j], n) => { m[i][j] = row[n]; }); return m; });
  return { letters, crystal: letters.map(m => multiply(multiply(transpose(Fi), m), Fj)) };
}
export function lettersMatrixTex(matrices) {
  const names = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return matrixTex([0, 1, 2].map(i => [0, 1, 2].map(j => linearTex(matrices.map((m, n) => [m[i][j], names[n]])))));
}

// Couplings [{ name, matrix }] as one matrix of their names (N26: a pseudo-spin's g-tensor or exchange).
export function couplingsTex(couplings) {
  return matrixTex([0, 1, 2].map(i => [0, 1, 2].map(j => linearTex(couplings.map(({ name, matrix }) => [matrix[i][j], name])))));
}

// An exchange matrix with its operators written by it (the user's): Cartesian, rows S_i^x, S_i^y, S_i^z (at the right) by
// columns S_j^x, S_j^y, S_j^z (on top); or spherical, rows S_i^+, S_i^−, S_i^z by columns S_j^−, S_j^+, S_j^z, the other
// side daggered (S^− = (S^+)†): H = Σ S_i^μ 𝒥_μν S_j^ν with S^± = S^x ± iS^y, 𝒥 = Aᵀ 𝗝 B (S = A (S^+, S^−, S^z) at i,
// B (S^−, S^+, S^z) at j), so that J (S^x S^x + S^y S^y) is J/2 (S^+ S^− + S^− S^+). A matrix: 3 × 3 lists of terms
// [coefficient, symbol]. A phase all an entry's terms share is taken out as e^{pπi/q} (i for a quarter turn), and a size
// they share; terms of different phases each written with its own. An entry too long for the card breaks between terms.
const A_SPHERICAL = [[[0.5, 0], [0.5, 0], [0, 0]], [[0, -0.5], [0, 0.5], [0, 0]], [[0, 0], [0, 0], [1, 0]]];
const B_SPHERICAL = [[[0.5, 0], [0.5, 0], [0, 0]], [[0, 0.5], [0, -0.5], [0, 0]], [[0, 0], [0, 0], [1, 0]]];
const cmul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
export function sphericalTerms(terms) {  // (real coefficients in; [re, im] out)
  const symbols = [...new Set(terms.flat(2).map(([, symbol]) => symbol))];
  return [0, 1, 2].map(mu => [0, 1, 2].map(nu => symbols.map(symbol => {
    let sum = [0, 0];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const c = terms[a][b].reduce((t, [x, s_]) => (s_ === symbol ? t + x : t), 0);
      if (Math.abs(c) < 1e-12) continue;
      const term = cmul(cmul(A_SPHERICAL[a][mu], [c, 0]), B_SPHERICAL[b][nu]);
      sum = [sum[0] + term[0], sum[1] + term[1]];
    }
    return [sum, symbol];
  })));
}
// The spherical form's own parameters (the user's): the couplings allowed (the same space, renamed) taken in the
// coordinates of the spherical entries, 𝒥_zz, then the real and imaginary parts of 𝒥_{+−}, 𝒥_{++}, 𝒥_{+z} and 𝒥_{z+}
// (the others their conjugates: 𝗝 is real), and reduced to echelon form there, so that each parameter belongs to one
// entry and is named by it: J_zz, J_±, J_±±, J_±z, J_z±, scaled to stand there with modulus 1 (a phase symmetry fixes
// shown as e^{iφ}). Where an entry's real and imaginary parts are both free and alike everywhere else (the second i
// times the first), one complex parameter, its conjugate in the mirrored entries; where they are not, the second primed.
// Returns the entries' terms [[re, im], symbol], as sphericalTerms does.
const NATURAL = [['zz', [2, 2]], ['\\pm', [0, 0]], ['\\pm\\pm', [0, 1]], ['\\pm z', [0, 2]], ['z\\pm', [2, 1]]];
// carry: a map of Cartesian matrices (X → M_i X M_jᵀ), to write another bond of the reference's orbit in the reference's
// own parameters (each parameter's matrix carried), so that a name means one thing on every bond (the user's).
export function naturalSphericalTerms(terms, carry = null) {
  const symbols = [...new Set(terms.flat(2).map(([, symbol]) => symbol))];
  const cartesian = symbols.map(symbol => terms.map(row => row.map(cell => cell.reduce((t, [c, s_]) => (s_ === symbol ? t + c : t), 0))));
  const sphericalOf = C => sphericalTerms(C.map(row => row.map(c => [[c, 'x']]))).map(row => row.map(cell => cell[0]?.[0] ?? [0, 0]));
  const coordinates = M => NATURAL.flatMap(([, [r, c]], n) => (n === 0 ? [M[r][c][0]] : [M[r][c][0], M[r][c][1]]));
  // (each allowed matrix as its coordinates; reduced; each row then a Cartesian matrix again, from the symbols' matrices)
  const rows = cartesian.map(C => coordinates(sphericalOf(C)));
  const reduced = d.echelon(rows, 1e-7);
  // A reduced row's matrix: Σ x_s C_s with the row = Σ x_s rows_s (least squares on the symbols' rows).
  const matrixOf = row => {
    const x = d.leastSquares(d.transpose(rows), row);
    return [0, 1, 2].map(r => [0, 1, 2].map(c => cartesian.reduce((t, C, n) => t + x[n] * C[r][c], 0)));
  };
  const pivotOf = row => row.findIndex(x => Math.abs(x) > 1e-7);
  const entryOf = pivot => (pivot === 0 ? 0 : Math.floor((pivot - 1) / 2) + 1);  // (its entry in NATURAL)
  const parameters = reduced.map(row => {
    const C = matrixOf(row), M = sphericalOf(C), [r, c] = NATURAL[entryOf(pivotOf(row))][1];
    const size = Math.hypot(...M[r][c]);
    return { pivot: pivotOf(row), entry: entryOf(pivotOf(row)), M: M.map(mrow => mrow.map(z => [z[0] / size, z[1] / size])), C: C.map(crow => crow.map(x => x / size)) };
  });
  // (carried: each parameter's matrix where the other bond has it, in its spherical form)
  const there = p => (carry ? sphericalOf(carry(p.C)) : p.M);
  const out = [0, 1, 2].map(() => [0, 1, 2].map(() => []));
  const upper = new Set(NATURAL.slice(1).map(([, [r, c]]) => `${r},${c}`));
  for (const p of parameters) {
    if (p.taken) continue;
    const name = `J_{${NATURAL[p.entry][0]}}`;
    // Its entry's imaginary part free too, by another parameter alike (i times this one in every upper entry): complex.
    const partner = parameters.find(q => q !== p && !q.taken && q.entry === p.entry && q.entry > 0 && q.pivot === p.pivot + 1);
    // (both scaled to modulus 1 at their entry: there the first is 1 and the second i, as their echelon rows make them)
    const alike = partner && Math.hypot(...p.M[2][2]) < 1e-9 && [0, 1, 2].every(r => [0, 1, 2].every(c => {
      const want = r === 2 && c === 2 ? [0, 0] : cmul(upper.has(`${r},${c}`) ? [0, 1] : [0, -1], p.M[r][c]);
      return Math.hypot(partner.M[r][c][0] - want[0], partner.M[r][c][1] - want[1]) < 1e-6;
    }));
    if (alike) {
      partner.taken = true;
      // (J = a + ib, a the first's and b its partner's: each entry (A − iB)/2 of J and (A + iB)/2 of J*, A and B their
      // matrices there; at the reference, J on the upper entries and J* on the mirrored ones)
      const [A, B] = [there(p), there(partner)];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const ofJ = [(A[r][c][0] + B[r][c][1]) / 2, (A[r][c][1] - B[r][c][0]) / 2], ofStar = [(A[r][c][0] - B[r][c][1]) / 2, (A[r][c][1] + B[r][c][0]) / 2];
        if (Math.hypot(...ofJ) > 1e-9) out[r][c].push([ofJ, name]);
        if (Math.hypot(...ofStar) > 1e-9) out[r][c].push([ofStar, `${name}^{*}`]);
      }
    } else {
      const primed = parameters.some(q => q !== p && q.entry === p.entry && q.pivot < p.pivot);
      const A = there(p);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (Math.hypot(...A[r][c]) > 1e-9) out[r][c].push([A[r][c], primed ? `J'_{${NATURAL[p.entry][0]}}` : name]);
    }
  }
  return out;
}

// e^{iφ} as TeX, φ a rational multiple of π (i for φ = π/2); φ in (−π/2, π/2].
function phaseTex(phi) {
  const r = phi / Math.PI;
  for (let q = 1; q <= 24; q++) {
    const p = Math.round(r * q);
    if (Math.abs(p / q - r) > 1e-7) continue;
    if (p * 2 === q) return 'i';
    return `e^{${p < 0 ? '-' : ''}${Math.abs(p) === 1 ? '' : Math.abs(p)}\\pi i/${q}}`;
  }
  return `e^{${phi.toFixed(4)}i}`;
}
// One entry's terms [[re, im], symbol] as TeX.
export function complexEntryTex(terms) {
  const live = terms.filter(([c]) => Math.hypot(c[0], c[1]) > 1e-9);
  if (!live.length) return '0';
  const half = phi => (phi > Math.PI / 2 + 1e-9 ? phi - Math.PI : phi <= -Math.PI / 2 + 1e-9 ? phi + Math.PI : phi);
  const turn = ([c, symbol], phi) => [cmul(c, [Math.cos(-phi), Math.sin(-phi)]), symbol];
  const phi = half(Math.atan2(live[0][0][1], live[0][0][0]));
  const turned = live.map(term => turn(term, phi));
  const one = (r, phase, symbol) => { const w = coefficientTex(r); return `${w === '1' ? '' : w === '-1' ? '-' : w}${phase}${symbol}`; };
  if (turned.every(([c]) => Math.abs(c[1]) < 1e-9)) {  // (one phase for them all; and one size, taken out where they share it)
    const reals = turned.map(([c, symbol]) => [c[0], symbol]);
    const size = Math.abs(reals[0][0]), shared = reals.length > 1 && reals.every(([c]) => Math.abs(Math.abs(c) - size) < 1e-9);
    const phase = Math.abs(phi) < 1e-9 ? '' : phaseTex(phi);
    if (reals.length === 1) return one(reals[0][0], phase, reals[0][1]);
    if (!shared || (!phase && Math.abs(size - 1) < 1e-9)) return phase ? `${phase}(${linearTex(reals)})` : linearTex(reals);  // (no brackets for a size of 1)
    const sign = Math.sign(reals[0][0]), w = coefficientTex(size * sign);
    return `${w === '1' ? '' : w === '-1' ? '-' : w}${phase}(${linearTex(reals.map(([c, symbol]) => [c / (size * sign), symbol]))})`;
  }
  return live.map(([c, symbol], n) => {  // (each its own)
    const own = half(Math.atan2(c[1], c[0]));
    const [[r]] = turn([c, symbol], own);
    const written = one(r, Math.abs(own) < 1e-9 ? '' : phaseTex(own), symbol);
    return n === 0 ? written : written.startsWith('-') ? ` - ${written.slice(1)}` : ` + ${written}`;
  }).join('');
}
// The matrix as HTML: 𝗝 =, its entries in brackets, the columns' components over them (j's) and the rows' at the right
// (i's): x, y, z, or +, −, z (the user's: the components alone).
// A matrix's entries as TeX (the reference bond's terms; carry: to another bond of its orbit, or null): spherical, in
// the reference's own parameters; either, a size an entry's terms share taken out, −√3/2 (J_xx − J_yy).
function carryTerms(terms, carry) {  // each symbol's matrix carried
  const symbols = [...new Set(terms.flat(2).map(([, symbol]) => symbol))];
  const carried = symbols.map(symbol => carry(terms.map(row => row.map(cell => cell.reduce((t, [c, s_]) => (s_ === symbol ? t + c : t), 0)))));
  return [0, 1, 2].map(r => [0, 1, 2].map(c => symbols.map((symbol, n) => [carried[n][r][c], symbol]).filter(([x]) => Math.abs(x) > 1e-12)));
}
const entriesOf = (terms, form, carry = null) => (form === 'spherical' ? naturalSphericalTerms(terms, carry).map(row => row.map(complexEntryTex))
  : (carry ? carryTerms(terms, carry) : terms).map(row => row.map(cell => complexEntryTex(cell.map(([c, symbol]) => [[c, 0], symbol])))));
function matrixHtml(terms, form, tex, [left, right] = ['S_i', 'S_j'], carry = null) {
  const [rows, columns] = form === 'spherical' ? [['+', '-', 'z'], ['-', '+', 'z']] : [['x', 'y', 'z'], ['x', 'y', 'z']];
  const entries = entriesOf(terms, form, carry);
  const at = (html, row, column, kind) => `<span class="${kind}" style="grid-row: ${row}; grid-column: ${column}">${html}</span>`;
  let html = at(tex(`${MATRIX} =`), '2 / 5', 1, 'mx-name') + at('', '2 / 5', 2, 'mx-open') + at('', '2 / 5', 6, 'mx-close');
  columns.forEach((c, n) => { html += at(tex(c), 1, n + 3, 'mx-col'); });  // (the components alone, the user's)
  rows.forEach((c, n) => { html += at(tex(c), n + 2, 7, 'mx-row'); });
  // (each term of an entry set apart, so that a long entry breaks between terms where the card is too narrow)
  const pieces = entry => entry.split(/(?= [+-] )/).map(piece => tex(piece.trim())).join(' ');
  entries.forEach((row, r) => row.forEach((entry, c) => { html += at(pieces(entry), r + 2, c + 3, 'mx-entry'); }));
  return `<span class="inter-matrix">${html}</span>`;
}

// A rank's allowed anisotropy as TeX, term by term (an empty list for none): each free parameter B_k^q times the
// operators its row of the basis holds.
export function anisotropyTex({ k, qs, basis }) {
  return basis.map(row => {
    const lead = row.findIndex(c => Math.abs(c) > 1e-9);
    const terms = row.map((c, n) => [c, `\\mathcal{O}_{${k}}^{${qs[n]}}`]).filter(([c]) => Math.abs(c) > 1e-9);
    const operators = linearTex(terms);
    return `B_{${k}}^{${qs[lead]}}${terms.length > 1 ? `\\left(${operators}\\right)` : `\\,${operators}`}`;
  });
}

// A rank's allowed anisotropy as HTML, each operator a span of its own (data-k, data-q) for its card, each term apart so
// that a long sum wraps between terms.
function anisotropyHtml({ k, qs, basis }, tex) {
  if (!basis.length) return tex('0');
  const operator = (c, q, first) => {
    const written = coefficientTex(Math.abs(c));
    const sign = c < 0 ? (first ? '-' : '{}-{}') : first ? '' : '{}+{}';  // (between terms, binary)
    const coefficient = `${sign}${written === '1' ? '' : written}`;
    return `${coefficient ? tex(coefficient) : ''}<span class="stevens" data-k="${k}" data-q="${q}">${tex(`\\mathcal{O}_{${k}}^{${q}}`)}</span>`;
  };
  return basis.map((row, index) => {
    const lead = row.findIndex(c => Math.abs(c) > 1e-9);
    const terms = row.map((c, n) => [c, qs[n]]).filter(([c]) => Math.abs(c) > 1e-9);
    const inner = terms.map(([c, q], n) => operator(c, q, n === 0)).join(' ');
    return `<span class="inter-term" data-k="${k}" data-row="${index}">${tex(`B_{${k}}^{${qs[lead]}}`)}${terms.length > 1 ? `(${inner})` : inner}</span>`;
  }).join(' + ');
}

export function createInteractionsPage(page, hooks) {
  const { THREE, model, katex, group, spinSites } = hooks;
  const tex = t => math(katex, t);
  let current = null;  // { kind: 'site', index, atoms } or { kind: 'bond', bond, analysis, name, atoms } (atoms: those chosen)
  let orbitShown = false;
  let bondForm = chosenForm.bond;  // a bond's matrix: 'cartesian' or 'spherical'
  let ranks = [];  // the site card's anisotropy, as written (for the terms' shapes)
  let pinned = null, previewed = null;  // a term's shape kept by a click ({ index, axes, k, row }), and one under the pointer
  let showBondButton = null;  // (a chosen bond's Add Bonds or Remove Bonds, as its class is drawn or not)
  let visible = false;  // the page shown (its drawings only then)
  const shapeGroup = new THREE.Group();  // a term's shapes, pinned or under the pointer
  const toView = v => d.apply(d.transpose(model.frame), v);  // from the crystal's ideal frame to the view's
  let pickable = null;  // the orbit's bonds drawn: { mesh, members }
  let shells = [], shellCount = SHELLS;
  // The doublet chosen for each orbit's place of a spin (N26: by the orbit's first site; none, the spin): a site's card
  // lists them, its bonds' cards follow (hooks.pseudo: src/analysis/pseudospin.js).
  const doubletChoice = new Map();
  const doubletAt = index => {
    if (!doubletChoice.size) return null;  // (none chosen: no orbit to look up, the user's: PCN-20's list took seconds)
    const key = hooks.pseudo ? doubletChoice.get(model.orbitOf(index)) : undefined;
    return key === undefined ? null : hooks.pseudo.doubletsOf(index).find(each => each.key === key) ?? null;
  };
  const pseudoBond = bond => Boolean(doubletAt(bond.i) || doubletAt(bond.j));

  const section = (title, body) => {
    const details = Object.assign(document.createElement('details'), { className: 'side-section', open: true });
    details.append(Object.assign(document.createElement('summary'), { textContent: title }), body);
    page.append(details);
    return details;
  };
  const chosenBox = Object.assign(document.createElement('div'), { className: 'side-selection inter-chosen' });
  const bondsBox = Object.assign(document.createElement('div'), { className: 'inter-bonds' });
  // (the bonds' list in a box of its own, the user's: Bond Table)
  const bondsFrame = Object.assign(document.createElement('fieldset'), { className: 'side-group' });
  bondsFrame.append(Object.assign(document.createElement('legend'), { textContent: 'Bond Table' }), bondsBox);
  section('Selection', chosenBox).classList.add('side-selecting');  // (in a pane of its own: src/ui/panes.js)
  // Every bond of the class chosen (the user's), in a box under the Bond Table while its bonds are shown: each from its
  // first atom to its second (Fe1, Fe5: the atoms' names, their sublattices), the translation from the cell to the
  // second's ((0, 0, 0): both in the cell), and its exchange as the bond's card writes it (the user's: its doublets,
  // Cartesian or Spherical), the reference's parameters carried to it, each name one thing on every bond.
  const membersBox = Object.assign(document.createElement('div'), { className: 'inter-members' });
  const membersLegend = document.createElement('legend');
  const membersFrame = Object.assign(document.createElement('fieldset'), { className: 'side-group', hidden: true });
  membersFrame.append(membersLegend, membersBox);
  section('Bonds', bondsFrame).append(membersFrame);

  const card = (head, body, aside = '') => `<div class="side-card"><div class="side-card-head"><span>${head}</span>${aside}</div>${body}</div>`;
  // Rows of a card: [label, value], or [label, value, true] for a value set below its label, the card's whole width.
  const kv = (rows, className = '') => `<table class="side-kv${className ? ` ${className}` : ''}">${rows.map(([key, value, wide]) => (wide
    ? `<tr><th colspan="2">${key}</th></tr><tr><td colspan="2" class="inter-wide">${value}</td></tr>`
    : `<tr><th>${key}</th><td>${value}</td></tr>`)).join('')}</table>`;
  const groupHtml = g => (g ? pointGroupHtml(katex, g) : '');

  // A switch of the card's axes: [[value, label]], the current one pressed, those not to be had disabled.
  const axesSwitch = (options, value, onChange, kind = 'inter-axes') => {
    const span = Object.assign(document.createElement('span'), { className: `viewer-tools ${kind}` });
    for (const [option, label, enabled = true] of options) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, disabled: !enabled });
      button.classList.toggle('active', option === value);
      button.addEventListener('click', () => onChange(option));
      span.append(button);
    }
    return span;
  };
  // Sites' local axes: a site's own row, or a bond's ends' (each by its name).
  const axesHtml = rows => axesTable(rows, { tex, uvw: model.uvw });
  // A card's rows of one kind as a table, its header naming each column (the first's too: k, τ), its cells values alone:
  // [[first, ...cells]].
  const rowsTable = (heads, rows) => `<table class="side-table rows-table"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows.map(([first, ...cells]) => `<tr><th>${first}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

  // A site card's aside: its Wyckoff label (its orbit's switch, the user's: bold while shown), its site symmetry.
  const siteAside = index => {
    const position = hooks.wyckoff?.(index, orbitShown) ?? '';
    return `<span class="muted">${position}${position ? ', ' : ''}${hooks.siteSymmetry(index)}</span>`;
  };
  // The site's axes in use: its local ones, where it has them, else the crystal's (null).
  const siteFrameOf = index => { const f = model.siteFrame(index); return f.natural ? f.F : null; };
  // A site whose spin's place a doublet takes (N26): its kind, what τ's parts transform as (each its irrep and the lowest
  // multipole holding it), τ's local axes and the g-tensor the doublet allows; no single-ion terms (a doublet has none).
  // τ's parts (the user's): a row each, labelled by its components (τˣ; τˣ, τʸ for a part that holds two), its
  // multipole and its irrep the columns.
  const tau = components => components.map(c => `\\tau^${'xyz'[c]}`).join(',\\,');
  const partsTable = parts => rowsTable(['', 'Multipole', 'Irrep'], parts.map(part => [tex(tau(part.components)), part.name ?? '', part.label ? tex(part.label) : '']));
  function doubletCard(index, doublet) {
    ranks = [];
    const rows = [['Doublet', ''], ['Type', doublet.kramers ? 'Kramers' : 'Non-Kramers']];
    const g = kv([['<i>g</i>-tensor', tex(`g = ${couplingsTex(hooks.pseudo.gTensor(index, doublet))}`), true]]);
    // (as the spin's card (the user's): the Doublet and its Type, the g-tensor, τ's parts, then the Local Axes)
    return card(`Site ${hooks.siteName(index)}`, kv(rows, 'inter-doublet') + g + partsTable(doublet.parts) + axesHtml([{ name: hooks.siteName(index, false), F: hooks.pseudo.axesOf(index) }]),
      siteAside(index))
      .replace('<div class="side-card">', '<div class="side-card inter-site">');
  }
  function siteCard(index) {
    const doublet = doubletAt(index);
    if (doublet) return doubletCard(index, doublet);
    const F = siteFrameOf(index);
    ranks = model.anisotropy(index, F);
    // (the terms apart, so that a long sum wraps between them)
    const rows = [];
    // (Flip: every site of the orbit's axes turned by a half turn about its x)
    if (hooks.pseudo?.doubletsOf(index).length) rows.push(['Doublet', '']);  // (its menu put in by describe)
    // (the single-ion terms: each rank's Stevens operators, Stevens' operator equivalents of the crystal field)
    const stevens = ranks.length ? rowsTable([tex('k'), 'CEF Operators'], ranks.map(rank => [tex(`${rank.k}`), anisotropyHtml(rank, tex)])) : '';
    const g = kv([['<i>g</i>-tensor', tex(`g = ${lettersTex(model.gTensor(index, F))}`), true]]);
    // (the g-tensor first, then the crystal field's operators (the user's), then the Local Axes, as a bond's card has them)
    return card(`Site ${hooks.siteName(index)}`, (rows.length ? kv(rows, 'inter-doublet') : '') + g + stevens + (F ? axesHtml([{ name: hooks.siteName(index, false), F }]) : ''),
      siteAside(index))
      .replace('<div class="side-card">', '<div class="side-card inter-site">');
  }
  // A bond card's head: Bond 𝐉₂ (its class's name, where the list has it), its two ends beside it.
  const bondHead = (bond, analysis, name = '') => `Bond${name ? ` ${tex(name)}` : ''}`;
  const bondEnds = bond => `<span class="muted">${hooks.siteName(bond.i, false)} – ${hooks.siteName(bond.j, false)}</span>`;
  // A bond's card, the exchange front and centre (the user's): Distance, Symmetry and Doublets; the Exchange (its
  // Cartesian and Spherical switch at its right) and its matrix; how many real parameters it has, under it; then the
  // ends' Local Axes.
  const termsOfCouplings = couplings => [0, 1, 2].map(r => [0, 1, 2].map(c => couplings.map(({ name: symbol, matrix }) => [matrix[r][c], symbol])));
  const countHtml = n => `<div class="inter-count">${n} <span class="muted">real parameter${n === 1 ? '' : 's'}</span></div>`;
  // A bond whose ends are pseudo-spins (N26: a doublet at either end; a spin at the other, where none): 𝗝 between τ (or
  // S) at each end, each in its own local axes, the reference's couplings carried to an orbit member (R).
  function pseudoBondCard(bond, analysis, name, R = I3, member = null) {
    const ends = [doubletAt(bond.i), doubletAt(bond.j)];
    const couplings = hooks.pseudo.exchange(bond, analysis, ends);
    const carry = member ? hooks.pseudo.carry(bond, member, R, ends) : null;  // (another bond of the orbit: the reference's parameters carried to it)
    const [i, j] = member ? [member.i, member.j] : [bond.i, bond.j];
    // (each end's doublet, or its spin, in the order the head names the ends)
    const which = doublet => (doublet ? tex(doublet.label) : 'Generic');
    const rows = [['Distance', `${analysis.distance.toFixed(3)} Å`], ['Symmetry', groupHtml(analysis.group)], ['Doublets', ends.map(which).join(' – ')]];
    // (the Local Axes of the ends with a doublet alone: a spin's are the crystal's)
    const local = [[i, ends[0]], [j, ends[1]]].filter(([, doublet]) => doublet);
    const endsHtml = axesHtml(local.map(([k]) => ({ name: hooks.siteName(k, false), F: hooks.pseudo.axesOf(k) })));
    const letters = ends.map((doublet, n) => `${doublet ? '\\tau' : 'S'}_${'ij'[n]}`);
    return card(bondHead(member ?? bond, analysis, name), kv(rows) + kv([['Exchange', matrixHtml(termsOfCouplings(couplings), bondForm, tex, letters, carry), true]]) + countHtml(couplings.length) + endsHtml, bondEnds(member ?? bond));
  }
  // A bond's card: the reference's (R = 1), or an orbit member's (its i, j and R); its spins in the crystal's axes.
  function bondCard(bond, analysis, name, R = I3, member = null) {
    if (pseudoBond(bond)) return pseudoBondCard(bond, analysis, name, R, member);
    // (the exchange's real parameters: J always, D's and Γ's allowed components)
    const count = 1 + analysis.allowed.dm.length + analysis.allowed.gamma.length;
    const rows = [['Distance', `${analysis.distance.toFixed(3)} Å`], ['Symmetry', groupHtml(analysis.group)]];  // (the head says Bond)
    // (each end's doublet chosen here too, where either end's site has one: the user's)
    if ([bond.i, bond.j].some(k => hooks.pseudo?.doubletsOf(k)?.length)) rows.push(['Doublets', 'Generic – Generic']);
    const t = exchangeTex(analysis.allowed, R, I3);
    // (the whole matrix, J and the symmetric part in it; then D below it, the user's; another bond of the orbit, the
    // reference's parameters carried to it)
    const carry = member ? X => multiply(multiply(R, X), transpose(R)) : null;
    return card(bondHead(member ?? bond, analysis, name), kv([...rows, ['Exchange', matrixHtml(exchangeTex(analysis.allowed, I3, I3).terms, bondForm, tex, undefined, carry), true], ['DM', tex(t.D)]]) + countHtml(count), bondEnds(member ?? bond));
  }

  function showMembers() {
    const show = current?.kind === 'bond' && orbitShown;
    membersFrame.hidden = !show;
    if (!show) { membersBox.innerHTML = ''; return; }
    const { bond, analysis, name } = current;
    membersLegend.innerHTML = name ? `All ${tex(name)} Bonds` : 'All Bonds';
    const ends = [doubletAt(bond.i), doubletAt(bond.j)];
    // (as the bond's card writes it, Cartesian or Spherical: the reference's terms, each bond's carried to it)
    const couplings = pseudoBond(bond) ? hooks.pseudo.exchange(bond, analysis, ends) : null;
    const reference = couplings ? termsOfCouplings(couplings) : exchangeTex(analysis.allowed, I3, I3).terms;
    const carryOf = member => (couplings ? hooks.pseudo.carry(bond, member, member.R, ends) : X => multiply(multiply(member.R, X), transpose(member.R)));
    const translation = shift => `(${shift.map(x => String(x + 0).replace('-', '−')).join(', ')})`;
    const order = (p, q) => p.i - q.i || p.j - q.j || p.shift.reduce((d, x, k) => d || x - q.shift[k], 0);
    // (a bond's atoms and its translation in one cell, the translation under them in grey: the matrix the room it needs)
    const rows = [...analysis.orbit].sort(order).map(member => `<tr><td>${hooks.siteName(member.i, false)} – ${hooks.siteName(member.j, false)}`
      + `<div class="muted">${translation(member.shift)}</div></td><td>${tex(`\\begin{pmatrix}${entriesOf(reference, bondForm, carryOf(member)).map(row => row.join(' & ')).join(' \\\\ ')}\\end{pmatrix}`)}</td></tr>`);
    membersBox.innerHTML = `<div class="side-scroll inter-members-scroll"><table class="side-table rows-table inter-member-table"><thead><tr><th>Bond <span class="muted">and Translation</span></th><th>Exchange</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function describe() {
    showMembers();
    if (!current) {
      chosenBox.innerHTML = '<p class="side-hint">Click a magnetic atom, or two.</p>';
      pinned = previewed = null;
      draw();
      showShapes();
      return;
    }
    const actions = Object.assign(document.createElement('div'), { className: 'side-actions' });
    const orbit = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button', textContent: orbitShown ? 'Hide Orbit' : 'Show Orbit' });
    orbit.addEventListener('click', () => { orbitShown = !orbitShown; describe(); });
    if (current.kind === 'site') {
      const doublet = doubletAt(current.index);
      chosenBox.innerHTML = siteCard(current.index);
      // The spin, or a doublet in its place (N26): a menu in the card's Doublet row, Generic (the spin itself, the
      // user's word) or each doublet; the choice the orbit's, its bonds' cards and the list's Allowed following.
      const doublets = hooks.pseudo?.doubletsOf(current.index) ?? [];
      const cell = [...chosenBox.querySelectorAll('.side-kv th')].find(th => th.textContent === 'Doublet')?.nextElementSibling;
      if (doublets.length && cell && hooks.dropdown) {
        const menu = hooks.dropdown([['', 'Generic'], ...doublets.map(each => [each.key, plain(each.label), tex(each.label)])], doublet?.key ?? '', 'Doublet');
        menu.addEventListener('change', () => {
          const orbit = model.orbitOf(current.index);
          if (!menu.value) doubletChoice.delete(orbit); else doubletChoice.set(orbit, menu.value);
          if (listed) listBonds();  // (the list's Allowed following the choice)
          describe();
        });
        cell.append(menu);
      }
      if (pinned && pinned.index !== current.index) pinned = null;  // (another site)
      chosenBox.querySelector(`.inter-term[data-k="${pinned?.k}"][data-row="${pinned?.row}"]`)?.classList.add('pinned');
      if (!doublet && siteFrameOf(current.index)) {  // Flip, under the card beside the orbit's button (the user's: off the Doublet's line)
        const flip = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button inter-flip', innerHTML: `Flip ${tex('\\hat{\\boldsymbol{z}}')}`,
          title: 'Turn the axes of every site like this one by a half turn about x' });  // (Flip ẑ, the user's: ẑ, and ŷ with it, turned over)
        flip.addEventListener('click', () => { model.flipAxes(current.index); describe(); });
        actions.append(flip);
      }
    } else {
      pinned = null;
      const { bond, analysis, name } = current;
      chosenBox.innerHTML = bondCard(bond, analysis, name);
      // (Cartesian or Spherical at the Exchange's right, on its line: the user's)
      const exchangeHead = [...chosenBox.querySelectorAll('.side-kv th')].find(th => th.textContent === 'Exchange');
      if (exchangeHead) {
        const line = Object.assign(document.createElement('div'), { className: 'inter-exchange-head' });
        line.append(Object.assign(document.createElement('span'), { textContent: 'Exchange' }), axesSwitch([['cartesian', 'Cartesian'], ['spherical', 'Spherical']], bondForm,
          value => { bondForm = chosenForm.bond = value; describe(); }, 'inter-form'));
        exchangeHead.replaceChildren(line);
        exchangeHead.classList.add('inter-exchange-th');
      }
      // Each end's doublet, chosen from the bond as from its site (the user's: where one plays with it): a menu for each
      // end with doublets, in the head's order; the choice its orbit's, as the site card's.
      const cell = [...chosenBox.querySelectorAll('.side-kv th')].find(th => th.textContent === 'Doublets')?.nextElementSibling;
      if (cell && hooks.dropdown) {
        const menus = [bond.i, bond.j].map(k => {
          const doublets = hooks.pseudo?.doubletsOf(k) ?? [];
          if (!doublets.length) return document.createTextNode('Generic');
          const menu = hooks.dropdown([['', 'Generic'], ...doublets.map(each => [each.key, plain(each.label), tex(each.label)])], doubletAt(k)?.key ?? '', 'Doublet');
          menu.addEventListener('change', () => {
            const orbit = model.orbitOf(k);
            if (!menu.value) doubletChoice.delete(orbit); else doubletChoice.set(orbit, menu.value);
            if (listed) listBonds();  // (the list's Allowed following the choice)
            describe();
          });
          return menu;
        });
        cell.replaceChildren(menus[0], ' – ', menus[1]);
      }
    }
    if (current.kind === 'bond') actions.prepend(orbit);
    else chosenBox.querySelectorAll('.wyckoff-toggle').forEach(button => button.addEventListener('click', () => { orbitShown = !orbitShown; describe(); }));
    showBondButton = null;
    if (current.kind === 'bond') {  // the bond's whole class, as a set of the Display page's Bonds: under its card, beside the orbit's
      // (or Remove Bonds, where its class is drawn already: the user's; as the view is drawn again, the button with it)
      const bond = current.bond, button = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button' });
      showBondButton = () => {
        const drawn = hooks.bondDrawn?.(bond);
        button.textContent = drawn ? '\u2212 Remove Bonds' : '+ Add Bonds';
        button.title = drawn ? 'Stop drawing every bond of this one\u2019s class' : 'Draw every bond of this one\u2019s class';
      };
      button.addEventListener('click', () => (hooks.bondDrawn?.(bond) ? hooks.removeBonds(bond) : hooks.addBonds(bond)));
      showBondButton();
      actions.append(button);
    }
    if (actions.childNodes.length) chosenBox.append(actions);
    if (current.kind !== 'site') pinned = null;
    draw();
    showShapes();
  }

  // The orbit's bonds at the atoms drawn: from each atom of a bond's first site to where its second is, and from each
  // atom of its second site back; an end not drawn gets a small sphere of its own.
  // A triad of axes (rows of F, in the crystal's ideal frame) at a point (src/viewer/triad.js).
  const triadAt = triads(THREE, () => hooks.render());
  const triad = (point, F, length) => group.add(triadAt(point, F.map(toView), length));
  // The axes shown: a site's local ones at its atom chosen (at every atom of its orbit with Show Orbit); a bond's own
  // at its middle, or each end's local ones at its atoms.
  function drawAxes() {
    if (!current) return;
    const atoms = hooks.atoms();
    const lengthAt = atom => Math.max(1.4, 3.2 * (atom.radius ?? 0.4));
    if (current.kind === 'site' && doubletAt(current.index)) {  // (τ's axes, every site of the orbit's with Show Orbit)
      const orbit = model.orbitOf(current.index);
      const at = orbitShown ? atoms.filter(a => model.orbitOf(a.site.index) === orbit) : current.atoms ?? [];
      for (const atom of at) triad(atom.position, hooks.pseudo.axesOf(atom.site.index), lengthAt(atom));
      return;
    }
    if (current.kind === 'bond' && pseudoBond(current.bond)) {  // (a doublet's end its local axes; a spin's none: the crystal's)
      for (const atom of current.atoms ?? []) if (doubletAt(atom.site.index)) triad(atom.position, hooks.pseudo.axesOf(atom.site.index), lengthAt(atom));
      return;
    }
    if (current.kind === 'site') {
      const F = siteFrameOf(current.index);
      if (!F) return;
      if (orbitShown) {
        const orbit = model.orbitOf(current.index);
        for (const atom of atoms.filter(a => model.orbitOf(a.site.index) === orbit)) triad(atom.position, model.siteFrame(atom.site.index).F, lengthAt(atom));
      } else for (const atom of current.atoms ?? []) triad(atom.position, F, lengthAt(atom));
    }
  }
  function clear(parent) {  // (a triad's meshes too; the letters' textures kept, for the next; the shapes' group kept, to add again)
    for (const child of [...parent.children]) {
      child.removeFromParent();
      if (child !== shapeGroup) child.traverse(object => { object.geometry?.dispose?.(); object.material?.dispose?.(); });
    }
  }
  function draw() {
    clear(group);
    pickable = null;
    if (!visible) { hooks.dim(false); hooks.render(); return; }
    group.add(shapeGroup);
    drawAxes();
    const showing = orbitShown && current?.kind === 'bond';
    hooks.dim((orbitShown && Boolean(current)) || shapeGroup.children.length > 0, shapeGroup.children.length > 0);
    if (!showing) { hooks.render(); return; }
    const { analysis, bond } = current;
    const atoms = hooks.atoms();
    const key = p => p.toArray().map(v => v.toFixed(3)).join();
    const drawnAt = new Map(atoms.map(atom => [key(atom.position), atom]));
    const sticks = new Map(), ends = new Map();  // ends: every bond's two atoms, inside the cells drawn or not
    const reference = model.canonical(bond.i, bond.j, bond.shift);
    for (const member of analysis.orbit) {
      const vector = new THREE.Vector3(...hooks.vector(member));  // from its first end to its second
      const red = model.canonical(member.i, member.j, member.shift) === reference;
      for (const atom of atoms) {
        for (const [end, sign] of [[member.i, 1], [member.j, -1]]) {
          if (atom.site.index !== end) continue;
          const other = atom.position.clone().addScaledVector(vector, sign);
          const [from, to] = sign > 0 ? [atom.position, other] : [other, atom.position];
          const k = `${key(from)}|${key(to)}`;
          if (!sticks.has(k)) sticks.set(k, { from: from.clone(), to: to.clone(), member, red });
          ends.set(key(atom.position), { position: atom.position.clone(), site: end });
          ends.set(key(other), { position: other.clone(), site: sign > 0 ? member.j : member.i });
        }
      }
    }
    const list = [...sticks.values()];
    if (!list.length) { hooks.render(); return; }
    const stick = new THREE.CylinderGeometry(1, 1, 1, 12);
    const material = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 30, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    const mesh = new THREE.InstancedMesh(stick, material, list.length);
    const up = new THREE.Vector3(0, 1, 0), matrix = new THREE.Matrix4();
    list.forEach(({ from, to, red }, n) => {
      const along = to.clone().sub(from);
      const turn = new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize());
      mesh.setMatrixAt(n, matrix.compose(from.clone().addScaledVector(along, 0.5), turn, new THREE.Vector3(0.07, along.length(), 0.07)));
      mesh.setColorAt(n, new THREE.Color(red ? CHOSEN : OTHERS));
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    group.add(mesh);
    pickable = { mesh, members: list };
    // Where the bond allows a DM vector, its direction matters (D on i → j is −D on j → i): a head at each one's middle,
    // pointing from its first end to its second, as Sunny's view_crystal draws such bonds as arrows.
    if (analysis.allowed.dm.length) {
      const head = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.42, 16), material.clone(), list.length);
      list.forEach(({ from, to, red }, n) => {
        const along = to.clone().sub(from);
        const turn = new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize());
        head.setMatrixAt(n, matrix.compose(from.clone().addScaledVector(along, 0.5), turn, new THREE.Vector3(1, 1, 1)));
        head.setColorAt(n, new THREE.Color(red ? CHOSEN : OTHERS));
      });
      head.frustumCulled = false;
      head.renderOrder = 4;
      group.add(head);
    }
    // Every bond's two atoms drawn as atoms (each its species' colour and size), at full strength over the faded
    // structure, inside the cells drawn or beyond them alike; a little in front, to win over the faded ones there.
    const bySite = new Map();
    for (const end of ends.values()) {
      if (!bySite.has(end.site)) bySite.set(end.site, []);
      bySite.get(end.site).push(end.position);
    }
    const sphere = new THREE.SphereGeometry(1, 24, 16);
    for (const [site, positions] of bySite) {
      const { color, radius } = hooks.look(site);
      const atomsMesh = new THREE.InstancedMesh(sphere, new THREE.MeshPhongMaterial({ color, shininess: 50, specular: 0x333333, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), positions.length);
      positions.forEach((position, n) => atomsMesh.setMatrixAt(n, matrix.compose(position, new THREE.Quaternion(), new THREE.Vector3().setScalar(radius))));
      atomsMesh.frustumCulled = false;
      atomsMesh.renderOrder = 3;
      group.add(atomsMesh);
    }
    hooks.render();
  }

  // The bonds' list: per shell, its orbits, each named J₁, J₂, … in order.
  function listBonds() {
    try { shells = model.shells(spinSites, shellCount); } catch (error) { console.error(error); shells = []; }
    // Named by shell as Sunny names them: J₁, J₂, …, and J₃ₐ, J₃b, … where a shell holds several orbits.
    const rows = [];
    shells.forEach((shell, s) => shell.orbits.forEach((orbit, n) => {
      orbit.name = `${MATRIX}_{${s + 1}${shell.orbits.length > 1 ? `\\mathrm{${'abcdefghij'[n] ?? n}}` : ''}}`;
      const z = orbit.coordinationJ !== orbit.coordination ? `${orbit.coordination}, ${orbit.coordinationJ}` : `${orbit.coordination}`;
      // What the bond allows: J always, D where a DM vector is, Γ where a symmetric anisotropy is; between pseudo-spins
      // (a doublet chosen at either end, N26), its couplings' names (J_xx, …), each apart so that a line may break.
      const { dm, gamma } = orbit.analysis.allowed;
      let allowed;
      if (pseudoBond(orbit.bond)) {
        let names = [];
        try { names = hooks.pseudo.exchange(orbit.bond, orbit.analysis, [doubletAt(orbit.bond.i), doubletAt(orbit.bond.j)]).map(c => c.name); } catch (error) { console.error(error); }
        allowed = names.length ? names.map(name => tex(name)).join(', ') : tex('0');
      } else allowed = tex(['J', ...(dm.length ? ['\\boldsymbol{D}'] : []), ...(gamma.length ? ['\\Gamma'] : [])].join(',\\,'));
      rows.push(`<tr data-orbit="${rows.length}"><td>${tex(orbit.name)}</td><td class="r">${shell.distance.toFixed(3)} Å</td>`
        + `<td class="r">${z}</td><td>${hooks.siteName(orbit.bond.i, false)}–${hooks.siteName(orbit.bond.j, false)}</td><td>${allowed}</td></tr>`);
    }));
    const orbits = shells.flatMap(shell => shell.orbits);
    bondsBox.innerHTML = rows.length
      ? `<table class="side-table inter-list fit"><thead><tr><th></th><th class="r">Distance</th><th class="r" title="Bonds at each site">Per Site</th><th>Sites</th><th>Allowed</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
      : '<p class="side-hint">No bonds between the spins’ sites.</p>';
    if (rows.length) {
      // Less and More: six shells fewer (not below the first six) or six more.
      const button = (text, enabled, by) => {
        const made = Object.assign(document.createElement('button'), { type: 'button', className: 'side-button', textContent: text, disabled: !enabled });
        made.addEventListener('click', () => { shellCount += by; listBonds(); });
        return made;
      };
      const actions = Object.assign(document.createElement('div'), { className: 'side-actions' });
      actions.append(button('Less', shellCount > SHELLS, -SHELLS), button('More', true, SHELLS));
      bondsBox.append(actions);
    }
    bondsBox.querySelectorAll('tr[data-orbit]').forEach(tr => tr.addEventListener('click', () => {
      const orbit = orbits[Number(tr.dataset.orbit)];
      if (current?.kind === 'bond' && !current.atoms && current.analysis.key === orbit.analysis.key) {  // clicked again: let go
        current = null;
        orbitShown = false;
        mark();
        describe();
        return;
      }
      keep = true;
      hooks.clearSelection();  // (the atoms chosen in the view go; this bond stays)
      keep = false;
      current = { kind: 'bond', bond: orbit.bond, analysis: orbit.analysis, name: orbit.name, atoms: null };
      orbitShown = true;
      mark();
      describe();
    }));
    mark();
  }
  function mark() {  // the list's row of the bond shown
    const orbits = shells.flatMap(shell => shell.orbits);
    bondsBox.querySelectorAll('tr[data-orbit]').forEach(tr => {
      const orbit = orbits[Number(tr.dataset.orbit)];
      tr.classList.toggle('active', current?.kind === 'bond' && orbit.analysis.key === current.analysis.key);
    });
  }

  // A term's shapes (the pinned one's, or the one under the pointer's) at every atom of the chosen site's orbit in the
  // cells drawn: the surface |f(n̂)| of its operators' sum, red where f is positive and blue where it is negative, as
  // orbitals are drawn. At each atom j the chosen site's term carried there by symmetry: in the card's axes F_c,
  // f_j(n̂) = g(F_c R_i R_jᵀ n̂), R the rotations from the orbit's reference site (so each site's own axes, where it has
  // them). Each shape as large as fits between its neighbours (its largest lobe 0.45 of the nearest distance between
  // the orbit's atoms), the atoms a dot at its middle, the rest of the structure faded behind them.
  const termOf = target => (target instanceof Element ? target.closest('.inter-term') : null);
  const specOf = term => ({ k: Number(term.dataset.k), row: Number(term.dataset.row) });
  function showShapes() {
    clear(shapeGroup);
    const spec = previewed ?? pinned;
    const rank = spec && current?.kind === 'site' ? ranks.find(r => r.k === spec.k) : null;
    const row = rank?.basis[spec.row];
    const terms = [];
    row?.forEach((c, n) => {
      if (Math.abs(c) < 1e-9) return;
      for (const [key, a] of stevens(rank.k, rank.qs[n])) terms.push([c * a, ...key.split(',').map(Number)]);
    });
    const orbit = row ? model.orbitOf(current.index) : null;
    const atoms = row ? hooks.atoms().filter(atom => model.orbitOf(atom.site.index) === orbit) : [];
    if (visible && atoms.length && terms.length) {
      let nearest = Infinity;
      for (let a = 0; a < atoms.length; a++) for (let b = a + 1; b < atoms.length; b++) nearest = Math.min(nearest, atoms[a].position.distanceTo(atoms[b].position));
      const reach = Number.isFinite(nearest) ? 0.45 * nearest : 1.5;  // Å, the largest lobe's
      const sphere = new THREE.SphereGeometry(1, 72, 48);
      const position = sphere.getAttribute('position');
      const u = new THREE.Vector3();
      const directions = [];  // each vertex's direction, in the crystal's ideal frame
      for (let v = 0; v < position.count; v++) directions.push(d.apply(model.frame, u.fromBufferAttribute(position, v).normalize().toArray()));
      const toCard = multiply(siteFrameOf(current.index) ?? I3, model.carrier(current.index));
      const [plus, minus] = [new THREE.Color(RED), new THREE.Color(BLUE)];
      const material = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 20, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
      const shapes = new Map();  // one surface for the atoms whose sites are turned alike
      const shapeFor = index => {
        const M = multiply(toCard, transpose(model.carrier(index)));
        const key = M.flat().map(x => x.toFixed(6)).join();
        if (shapes.has(key)) return shapes.get(key);
        const values = directions.map(n => { const [x, y, z] = apply(M, n); return terms.reduce((sum, [c, i, j, k]) => sum + c * x ** i * y ** j * z ** k, 0); });
        const top = Math.max(...values.map(Math.abs)) || 1;
        const geometry = sphere.clone();
        const corners = geometry.getAttribute('position');
        const colours = new Float32Array(3 * corners.count);
        for (let v = 0; v < corners.count; v++) {
          u.fromBufferAttribute(position, v).normalize().multiplyScalar(reach * Math.abs(values[v]) / top);
          corners.setXYZ(v, u.x, u.y, u.z);
          const colour = values[v] >= 0 ? plus : minus;
          colours.set([colour.r, colour.g, colour.b], 3 * v);
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
        geometry.computeVertexNormals();
        shapes.set(key, geometry);
        return geometry;
      };
      const { color, radius } = hooks.look(current.index);
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhongMaterial({ color, shininess: 40 }), atoms.length);
      const matrix = new THREE.Matrix4(), still = new THREE.Quaternion(), scale = new THREE.Vector3().setScalar(Math.max(0.08, 0.25 * radius));
      atoms.forEach((atom, n) => {
        const mesh = new THREE.Mesh(shapeFor(atom.site.index), material);
        mesh.position.copy(atom.position);
        mesh.renderOrder = 5;
        shapeGroup.add(mesh);
        dots.setMatrixAt(n, matrix.compose(atom.position, still, scale));
      });
      dots.frustumCulled = false;
      dots.renderOrder = 6;
      shapeGroup.add(dots);
      sphere.dispose();
    }
    hooks.dim(visible && ((orbitShown && Boolean(current)) || shapeGroup.children.length > 0), shapeGroup.children.length > 0);
    hooks.render();
  }
  // The pointer over a term previews its shapes; a click pins them (a second click, or another term, lets them go).
  // (while SHAPES is on)
  page.addEventListener('pointerover', event => {
    if (!SHAPES) return;
    const term = termOf(event.target);
    const spec = term ? specOf(term) : null;
    if (spec?.k === previewed?.k && spec?.row === previewed?.row) return;
    previewed = spec;
    showShapes();
  });
  page.addEventListener('pointerleave', () => { if (previewed) { previewed = null; showShapes(); } });
  page.addEventListener('click', event => {
    if (!SHAPES) return;
    const term = termOf(event.target);
    if (!term || current?.kind !== 'site') return;
    const spec = specOf(term);
    pinned = pinned?.k === spec.k && pinned?.row === spec.row ? null : { index: current.index, ...spec };
    chosenBox.querySelectorAll('.inter-term').forEach(each => {
      const { k, row } = specOf(each);
      each.classList.toggle('pinned', k === pinned?.k && row === pinned?.row);
    });
    if (event.pointerType && event.pointerType !== 'mouse') previewed = null;  // (a tap: no pointer left over it)
    showShapes();
  });

  // A Stevens operator's card, under the pointer after a moment (at once on a tap): its Cartesian form in J_x, J_y, J_z.
  let tip = null, shown = null, timer = 0, waiting = null, touch = false;
  const hide = () => { tip?.remove(); tip = shown = null; };
  const show = target => {
    if (shown === target) return;
    hide();
    const [k, q] = [Number(target.dataset.k), Number(target.dataset.q)];
    tip = Object.assign(document.createElement('div'), { className: 'viewer-tip harmonics-tip stevens-tip' });
    tip.setAttribute('role', 'tooltip');
    const terms = stevensCartesianTex(k, q);
    tip.innerHTML = `<div class="side-card-head"><span>${tex(`\\mathcal{O}_{${k}}^{${q}}`)}</span></div>`
      + `<div class="stevens-form">${terms.map(t => tex(t)).join(' ')}</div>`;
    tip.style.visibility = 'hidden';
    document.body.appendChild(tip);
    shown = target;
    const box = target.getBoundingClientRect(), width = document.documentElement.clientWidth;
    const left = Math.max(4, Math.min(box.left, width - tip.offsetWidth - 4));
    const below = box.bottom + 4 + tip.offsetHeight <= window.innerHeight || box.top < tip.offsetHeight + 8;
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${(below ? box.bottom + 4 : box.top - 4 - tip.offsetHeight) + window.scrollY}px`;
    tip.style.visibility = '';
  };
  const later = target => {
    if (waiting === target) return;
    clearTimeout(timer);
    waiting = target;
    timer = setTimeout(() => { timer = 0; waiting = null; show(target); }, DELAY);
  };
  const cancel = () => { clearTimeout(timer); timer = 0; waiting = null; };
  const operatorOf = target => (target instanceof Element ? target.closest('.stevens') : null);
  page.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = operatorOf(event.target);
    if (!target) { cancel(); if (shown) hide(); } else if (shown) show(target); else later(target);
  });
  page.addEventListener('pointerout', event => {
    if (event.pointerType === 'touch') return;
    const target = operatorOf(event.target);
    if (target && !target.contains(event.relatedTarget)) cancel();
    if (shown && !shown.contains(event.relatedTarget)) hide();
  });
  page.addEventListener('pointerdown', event => { touch = event.pointerType === 'touch'; }, true);
  page.addEventListener('click', event => {
    const target = operatorOf(event.target);
    if (target && touch) show(target);
  });
  document.addEventListener('pointerdown', event => { if (shown && !operatorOf(event.target)) hide(); }, true);

  let listed = false, keep = false;
  return {
    // The viewer's selection changed: one atom, its site; two, their bond (its orbit hidden until asked for); else
    // nothing. Only the spins' sites (the user's: exchange only between magnetic elements).
    selected(chosen) {
      if (keep) return;
      // (a click off, on nothing: the list's bond let go too, as it was at first: the user's)
      orbitShown = false;
      const spins = new Set(spinSites);
      if (!chosen.every(atom => spins.has(atom.site.index))) current = null;
      else if (chosen.length === 1) current = { kind: 'site', index: chosen[0].site.index, atoms: chosen };
      else if (chosen.length === 2) {
        const bond = hooks.bondOf(chosen[0], chosen[1]);
        const analysis = model.analyse(bond);
        const orbits = shells.flatMap(shell => shell.orbits);
        const name = orbits.find(orbit => orbit.analysis.key === analysis.key)?.name ?? '';
        current = { kind: 'bond', bond, analysis, name, atoms: chosen };
      } else current = null;
      mark();
      describe();
    },
    shown(on) {  // the page shown or left: the list made the first time; the orbit put away on leaving
      visible = on;
      if (on && !listed) { listed = true; listBonds(); }
      if (!on && orbitShown) orbitShown = false;
      if (on && current?.kind === 'bond' && !current.atoms) orbitShown = true;  // (the list's bond, as it was: the user's)
      describe();
    },
    rebuilt() { draw(); showShapes(); showBondButton?.(); },
    // The card of the orbit's bond under the pointer (the raycaster set to it), or null.
    cardAt(raycaster) {
      if (!pickable) return null;
      const hit = raycaster.intersectObject(pickable.mesh, false)[0];
      if (!hit) return null;
      const { member } = pickable.members[hit.instanceId];
      return bondCard(current.bond, current.analysis, current.name, member.R, member).replace(/^<div class="side-card">/, '').replace(/<\/div>$/, '');
    },
    reset() { current = null; orbitShown = false; pinned = previewed = null; doubletChoice.clear(); bondForm = chosenForm.bond = 'cartesian'; model.unflipAxes(); hide(); describe(); },
    describe,
    // A bond's class's name in the list (𝗝₂), or '' (the list not made, or the class beyond it).
    nameFor(bond) {
      if (!listed) { listed = true; listBonds(); }  // (the list made, for its names, if the page has not been shown)
      const key = model.canonical(bond.i, bond.j, bond.shift);
      return shells.flatMap(shell => shell.orbits).find(orbit => orbit.analysis.orbit.some(b => model.canonical(b.i, b.j, b.shift) === key))?.name ?? '';
    },
  };
}

export { spaceGroupTex, escapeHtml };
