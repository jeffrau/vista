// The double point groups' corepresentations (N25's Levels: half-integer j) in Koster's notation (G. F. Koster, J. O.
// Dimmock, R. G. Wheeler and H. Statz, The Properties of the Thirty-Two Point Groups, MIT Press, 1963; the user's
// transcription of its tables, reference/koster): for each point group, its double-valued irreps joined as time
// reversal joins them, by the book's column (a: twice, Γ2Γ2; b: with its complex conjugate, Γ5Γ6; c: alone), in its
// order. Koster's Γ_n, its parity (his ±) a subscript g or u (the user's: Γ_{6g}). Each corep's character on the lift of
// an operation whose SU(2) matrix has trace 2 cos(θ/2) ≥ 0 (θ: its proper part's angle; the inversion acts on spinors as
// 1), as a function of the operation's determinant and its proper part's order n: chi['det,n'] (exactly: R2 = √2,
// R3 = √3). Checked against Bilbao's (tests/fixtures/bilbao-double.js), one to one. Made by tools/oracle/koster_double.py;
// not to be edited by hand.
const R2 = Math.SQRT2, R3 = Math.sqrt(3);
export const DOUBLE = {
  C1: [
    { label: "\\Gamma_{2}\\Gamma_{2}", dimension: 2, chi: { '1,1': 2 } },
  ],
  Ci: [
    { label: "\\Gamma_{2g}\\Gamma_{2g}", dimension: 2, chi: { '1,1': 2, '-1,1': 2 } },
    { label: "\\Gamma_{2u}\\Gamma_{2u}", dimension: 2, chi: { '1,1': 2, '-1,1': -2 } },
  ],
  C2: [
    { label: "\\Gamma_{3}\\Gamma_{4}", dimension: 2, chi: { '1,1': 2, '1,2': 0 } },
  ],
  Cs: [
    { label: "\\Gamma_{3}\\Gamma_{4}", dimension: 2, chi: { '1,1': 2, '-1,2': 0 } },
  ],
  C2h: [
    { label: "\\Gamma_{3g}\\Gamma_{4g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '-1,1': 2, '-1,2': 0 } },
    { label: "\\Gamma_{3u}\\Gamma_{4u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '-1,1': -2, '-1,2': 0 } },
  ],
  D2: [
    { label: "\\Gamma_{5}", dimension: 2, chi: { '1,1': 2, '1,2': 0 } },
  ],
  C2v: [
    { label: "\\Gamma_{5}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '-1,2': 0 } },
  ],
  D2h: [
    { label: "\\Gamma_{5g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '-1,1': 2, '-1,2': 0 } },
    { label: "\\Gamma_{5u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '-1,1': -2, '-1,2': 0 } },
  ],
  C4: [
    { label: "\\Gamma_{5}\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0 } },
    { label: "\\Gamma_{7}\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0 } },
  ],
  S4: [
    { label: "\\Gamma_{5}\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '-1,4': R2, '1,2': 0 } },
    { label: "\\Gamma_{7}\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '-1,4': -R2, '1,2': 0 } },
  ],
  C4h: [
    { label: "\\Gamma_{5g}\\Gamma_{6g}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0, '-1,1': 2, '-1,4': R2, '-1,2': 0 } },
    { label: "\\Gamma_{7g}\\Gamma_{8g}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0, '-1,1': 2, '-1,4': -R2, '-1,2': 0 } },
    { label: "\\Gamma_{5u}\\Gamma_{6u}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0, '-1,1': -2, '-1,4': -R2, '-1,2': 0 } },
    { label: "\\Gamma_{7u}\\Gamma_{8u}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0, '-1,1': -2, '-1,4': R2, '-1,2': 0 } },
  ],
  D4: [
    { label: "\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0 } },
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0 } },
  ],
  C4v: [
    { label: "\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0, '-1,2': 0 } },
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0, '-1,2': 0 } },
  ],
  D2d: [
    { label: "\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '-1,4': R2, '1,2': 0, '-1,2': 0 } },
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '-1,4': -R2, '1,2': 0, '-1,2': 0 } },
  ],
  D4h: [
    { label: "\\Gamma_{6g}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0, '-1,1': 2, '-1,4': R2, '-1,2': 0 } },
    { label: "\\Gamma_{7g}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0, '-1,1': 2, '-1,4': -R2, '-1,2': 0 } },
    { label: "\\Gamma_{6u}", dimension: 2, chi: { '1,1': 2, '1,4': R2, '1,2': 0, '-1,1': -2, '-1,4': -R2, '-1,2': 0 } },
    { label: "\\Gamma_{7u}", dimension: 2, chi: { '1,1': 2, '1,4': -R2, '1,2': 0, '-1,1': -2, '-1,4': R2, '-1,2': 0 } },
  ],
  C3: [
    { label: "\\Gamma_{4}\\Gamma_{5}", dimension: 2, chi: { '1,1': 2, '1,3': 1 } },
    { label: "\\Gamma_{6}\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,3': -2 } },
  ],
  S6: [
    { label: "\\Gamma_{4g}\\Gamma_{5g}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '-1,1': 2, '-1,3': 1 } },
    { label: "\\Gamma_{6g}\\Gamma_{6g}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '-1,1': 2, '-1,3': -2 } },
    { label: "\\Gamma_{4u}\\Gamma_{5u}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '-1,1': -2, '-1,3': -1 } },
    { label: "\\Gamma_{6u}\\Gamma_{6u}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '-1,1': -2, '-1,3': 2 } },
  ],
  D3: [
    { label: "\\Gamma_{4}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0 } },
    { label: "\\Gamma_{5}\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '1,2': 0 } },
  ],
  C3v: [
    { label: "\\Gamma_{4}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{5}\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '-1,2': 0 } },
  ],
  D3d: [
    { label: "\\Gamma_{4g}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '-1,1': 2, '-1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{5g}\\Gamma_{6g}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '1,2': 0, '-1,1': 2, '-1,3': -2, '-1,2': 0 } },
    { label: "\\Gamma_{4u}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '-1,1': -2, '-1,3': -1, '-1,2': 0 } },
    { label: "\\Gamma_{5u}\\Gamma_{6u}", dimension: 2, chi: { '1,1': 2, '1,3': -2, '1,2': 0, '-1,1': -2, '-1,3': 2, '-1,2': 0 } },
  ],
  C6: [
    { label: "\\Gamma_{7}\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '1,6': R3, '1,3': 1, '1,2': 0 } },
    { label: "\\Gamma_{9}\\Gamma_{10}", dimension: 2, chi: { '1,1': 2, '1,6': -R3, '1,3': 1, '1,2': 0 } },
    { label: "\\Gamma_{11}\\Gamma_{12}", dimension: 2, chi: { '1,1': 2, '1,6': 0, '1,3': -2, '1,2': 0 } },
  ],
  C3h: [
    { label: "\\Gamma_{7}\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '-1,6': R3, '1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{9}\\Gamma_{10}", dimension: 2, chi: { '1,1': 2, '-1,6': -R3, '1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{11}\\Gamma_{12}", dimension: 2, chi: { '1,1': 2, '-1,6': 0, '1,3': -2, '-1,2': 0 } },
  ],
  C6h: [
    { label: "\\Gamma_{7g}\\Gamma_{8g}", dimension: 2, chi: { '1,1': 2, '1,6': R3, '1,3': 1, '1,2': 0, '-1,1': 2, '-1,6': R3, '-1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{9g}\\Gamma_{10g}", dimension: 2, chi: { '1,1': 2, '1,6': -R3, '1,3': 1, '1,2': 0, '-1,1': 2, '-1,6': -R3, '-1,3': 1, '-1,2': 0 } },
    { label: "\\Gamma_{11g}\\Gamma_{12g}", dimension: 2, chi: { '1,1': 2, '1,6': 0, '1,3': -2, '1,2': 0, '-1,1': 2, '-1,6': 0, '-1,3': -2, '-1,2': 0 } },
    { label: "\\Gamma_{7u}\\Gamma_{8u}", dimension: 2, chi: { '1,1': 2, '1,6': R3, '1,3': 1, '1,2': 0, '-1,1': -2, '-1,6': -R3, '-1,3': -1, '-1,2': 0 } },
    { label: "\\Gamma_{9u}\\Gamma_{10u}", dimension: 2, chi: { '1,1': 2, '1,6': -R3, '1,3': 1, '1,2': 0, '-1,1': -2, '-1,6': R3, '-1,3': -1, '-1,2': 0 } },
    { label: "\\Gamma_{11u}\\Gamma_{12u}", dimension: 2, chi: { '1,1': 2, '1,6': 0, '1,3': -2, '1,2': 0, '-1,1': -2, '-1,6': 0, '-1,3': 2, '-1,2': 0 } },
  ],
  D6: [
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': R3 } },
    { label: "\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': -R3 } },
    { label: "\\Gamma_{9}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': -2, '1,6': 0 } },
  ],
  C6v: [
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': R3, '-1,2': 0 } },
    { label: "\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': -R3, '-1,2': 0 } },
    { label: "\\Gamma_{9}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': -2, '1,6': 0, '-1,2': 0 } },
  ],
  D3h: [
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '-1,2': 0, '1,3': 1, '-1,6': R3, '1,2': 0 } },
    { label: "\\Gamma_{8}", dimension: 2, chi: { '1,1': 2, '-1,2': 0, '1,3': 1, '-1,6': -R3, '1,2': 0 } },
    { label: "\\Gamma_{9}", dimension: 2, chi: { '1,1': 2, '-1,2': 0, '1,3': -2, '-1,6': 0, '1,2': 0 } },
  ],
  D6h: [
    { label: "\\Gamma_{7g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': R3, '-1,1': 2, '-1,2': 0, '-1,3': 1, '-1,6': R3 } },
    { label: "\\Gamma_{8g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': -R3, '-1,1': 2, '-1,2': 0, '-1,3': 1, '-1,6': -R3 } },
    { label: "\\Gamma_{9g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': -2, '1,6': 0, '-1,1': 2, '-1,2': 0, '-1,3': -2, '-1,6': 0 } },
    { label: "\\Gamma_{7u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': R3, '-1,1': -2, '-1,2': 0, '-1,3': -1, '-1,6': -R3 } },
    { label: "\\Gamma_{8u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '1,6': -R3, '-1,1': -2, '-1,2': 0, '-1,3': -1, '-1,6': R3 } },
    { label: "\\Gamma_{9u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': -2, '1,6': 0, '-1,1': -2, '-1,2': 0, '-1,3': 2, '-1,6': 0 } },
  ],
  T: [
    { label: "\\Gamma_{5}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1 } },
    { label: "\\Gamma_{6}\\Gamma_{7}", dimension: 4, chi: { '1,1': 4, '1,2': 0, '1,3': -1 } },
  ],
  Th: [
    { label: "\\Gamma_{5g}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '-1,1': 2, '-1,2': 0, '-1,3': 1 } },
    { label: "\\Gamma_{6g}\\Gamma_{7g}", dimension: 4, chi: { '1,1': 4, '1,2': 0, '1,3': -1, '-1,1': 4, '-1,2': 0, '-1,3': -1 } },
    { label: "\\Gamma_{5u}", dimension: 2, chi: { '1,1': 2, '1,2': 0, '1,3': 1, '-1,1': -2, '-1,2': 0, '-1,3': -1 } },
    { label: "\\Gamma_{6u}\\Gamma_{7u}", dimension: 4, chi: { '1,1': 4, '1,2': 0, '1,3': -1, '-1,1': -4, '-1,2': 0, '-1,3': 1 } },
  ],
  O: [
    { label: "\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': R2 } },
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': -R2 } },
    { label: "\\Gamma_{8}", dimension: 4, chi: { '1,1': 4, '1,3': -1, '1,2': 0, '1,4': 0 } },
  ],
  Td: [
    { label: "\\Gamma_{6}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '-1,4': R2, '-1,2': 0 } },
    { label: "\\Gamma_{7}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '-1,4': -R2, '-1,2': 0 } },
    { label: "\\Gamma_{8}", dimension: 4, chi: { '1,1': 4, '1,3': -1, '1,2': 0, '-1,4': 0, '-1,2': 0 } },
  ],
  Oh: [
    { label: "\\Gamma_{6g}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': R2, '-1,1': 2, '-1,3': 1, '-1,2': 0, '-1,4': R2 } },
    { label: "\\Gamma_{7g}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': -R2, '-1,1': 2, '-1,3': 1, '-1,2': 0, '-1,4': -R2 } },
    { label: "\\Gamma_{8g}", dimension: 4, chi: { '1,1': 4, '1,3': -1, '1,2': 0, '1,4': 0, '-1,1': 4, '-1,3': -1, '-1,2': 0, '-1,4': 0 } },
    { label: "\\Gamma_{6u}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': R2, '-1,1': -2, '-1,3': -1, '-1,2': 0, '-1,4': -R2 } },
    { label: "\\Gamma_{7u}", dimension: 2, chi: { '1,1': 2, '1,3': 1, '1,2': 0, '1,4': -R2, '-1,1': -2, '-1,3': -1, '-1,2': 0, '-1,4': R2 } },
    { label: "\\Gamma_{8u}", dimension: 4, chi: { '1,1': 4, '1,3': -1, '1,2': 0, '1,4': 0, '-1,1': -4, '-1,3': 1, '-1,2': 0, '-1,4': 0 } },
  ],
};
