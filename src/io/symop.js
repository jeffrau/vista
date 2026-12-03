// Symmetry operations written as CIF writes them: "x,y,z", "-x+y,y,-z+1/2", "1/2+x, -y, z", "x,y,z,+1" (the fourth
// part, in magnetic CIFs, is time reversal: +1 or -1). An operation is { R, t, theta }: x' = R x + t on fractional
// coordinates, and theta = -1 where time reversal goes with it.

const DASHES = /[‐-—−]/g;

function fraction(text) {
  if (text.includes('/')) {
    const [p, q] = text.split('/').map(Number);
    return p / q;
  }
  return Number(text);
}

// One coordinate: a sum of terms, each a constant or a multiple of x, y or z.
function component(text, where) {
  const row = [0, 0, 0];
  let shift = 0;
  const source = text.toLowerCase().replace(DASHES, '-').replace(/\s+/g, '');
  if (!source) throw new Error(`empty part in ${where}`);
  const term = /([+-]?)(\d+(?:\.\d*)?(?:\/\d+)?|\.\d+)?\*?([xyz])?/y;
  let i = 0;
  while (i < source.length) {
    term.lastIndex = i;
    const m = term.exec(source);
    if (!m || m[0] === '' || (!m[2] && !m[3])) throw new Error(`cannot read "${text}" in ${where}`);
    const sign = m[1] === '-' ? -1 : 1;
    if (m[3]) row['xyz'.indexOf(m[3])] += sign * (m[2] ? fraction(m[2]) : 1);
    else shift += sign * fraction(m[2]);
    i = term.lastIndex;
  }
  return { row, shift };
}

export function parseOperation(text) {
  const parts = text.split(',');
  if (parts.length < 3 || parts.length > 4) throw new Error(`not an operation: "${text}"`);
  const R = [];
  const t = [];
  for (const part of parts.slice(0, 3)) {
    const { row, shift } = component(part, `"${text}"`);
    R.push(row);
    t.push(shift);
  }
  let theta = 1;
  if (parts.length === 4) {
    const value = Number(parts[3].replace(DASHES, '-').trim());
    if (value !== 1 && value !== -1) throw new Error(`time reversal must be +1 or -1: "${text}"`);
    theta = value;
  }
  return { R, t, theta };
}

// (R1, t1, θ1)(R2, t2, θ2) = (R1 R2, R1 t2 + t1, θ1 θ2), translations taken modulo 1.
export function compose(a, b) {
  const R = a.R.map(row => [0, 1, 2].map(j => row[0] * b.R[0][j] + row[1] * b.R[1][j] + row[2] * b.R[2][j]));
  const t = a.R.map((row, i) => wrap(row[0] * b.t[0] + row[1] * b.t[1] + row[2] * b.t[2] + a.t[i]));
  return { R, t, theta: a.theta * b.theta };
}

export const wrap = value => {
  const w = value - Math.floor(value);
  return w > 1 - 1e-12 ? 0 : w;
};

// The image of a fractional position.
export const apply = (op, x) => op.R.map((row, i) => row[0] * x[0] + row[1] * x[1] + row[2] * x[2] + op.t[i]);
