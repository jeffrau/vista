// Ions' open shells: whether an element can carry a moment (the Interactions page's sites), and an ion's ground term by
// Hund's rules (N25's Levels).
//   The d count is the element's group less the charge; the f count, its place in its row (La 0, Ce 1, … Lu 14; Ac 0,
// … Cm 7) plus 3 less it.
export const D_GROUP = { Sc: 3, Ti: 4, V: 5, Cr: 6, Mn: 7, Fe: 8, Co: 9, Ni: 10, Cu: 11, Zn: 12, Y: 3, Zr: 4, Nb: 5, Mo: 6, Tc: 7, Ru: 8,
  Rh: 9, Pd: 10, Ag: 11, Cd: 12, Hf: 4, Ta: 5, W: 6, Re: 7, Os: 8, Ir: 9, Pt: 10, Au: 11, Hg: 12 };
export const F_PLACE = { La: 0, Ce: 1, Pr: 2, Nd: 3, Pm: 4, Sm: 5, Eu: 6, Gd: 7, Tb: 8, Dy: 9, Ho: 10, Er: 11, Tm: 12, Yb: 13, Lu: 14,
  Ac: 0, Th: 1, Pa: 2, U: 3, Np: 4, Pu: 5, Am: 6, Cm: 7 };
const CLOSED_SHELL = new Set(['Sc', 'Y', 'La', 'Lu', 'Zn', 'Cd', 'Hg']);

// Whether an element can carry a moment, as an ion of the charge the file gives it (or any, where it gives none): the d
// and f elements, less those whose ions are always closed-shell (Sc, Y, La, Lu as 3+; Zn, Cd, Hg as 2+), and less an
// ion whose charge closes its shell: d⁰ or d¹⁰ (Ti⁴⁺, Zr⁴⁺, Cu⁺, Ag⁺), f⁰ or f¹⁴ (Ce⁴⁺, Yb²⁺).
export function canCarry(element, charge) {
  if (CLOSED_SHELL.has(element) || !(element in D_GROUP || element in F_PLACE)) return false;
  if (!(charge > 0)) return true;  // (no charge given: it may)
  const count = element in D_GROUP ? D_GROUP[element] - charge : F_PLACE[element] + 3 - charge;
  return count > 0 && count < (element in D_GROUP ? 10 : 14);
}

// An f ion's ground term by Hund's rules, from its element and charge: { n (f electrons), S, L, J (numbers, J possibly
// half-integer), tex (²ˢ⁺¹L_J, as ⁴I_{15/2}) }, or null (not an f element, no charge, or a closed shell).
const LETTERS = 'SPDFGHIKLMNOQ';  // (J skipped)
export function groundTerm(element, charge) {
  if (!(element in F_PLACE) || !(charge > 0)) return null;
  const n = F_PLACE[element] + 3 - charge, ell = 3, orbitals = 2 * ell + 1;
  if (n <= 0 || n >= 2 * orbitals) return null;
  const up = Math.min(n, orbitals), down = n - up;  // (the shell's first half filled first, m from ℓ down)
  const S = (up - down) / 2;
  const sum = k => Array.from({ length: k }, (_, i) => ell - i).reduce((a, b) => a + b, 0);
  const L = Math.abs(sum(up) + sum(down));
  const J = n < orbitals ? Math.abs(L - S) : L + S;
  const half = x => (Number.isInteger(x) ? `${x}` : `${2 * x}/2`);
  return { n, S, L, J, tex: `{}^{${2 * S + 1}}\\mathrm{${LETTERS[L]}}_{${half(J)}}` };
}
