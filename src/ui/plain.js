// Plain text for LaTeX (find-gamma's static/plain.js): Greek and symbols as their characters, an index in Unicode
// where every character of it has one (Γ₂⁺, s₁) and after _ or ^ otherwise (C_μν, s^z), hats as combining accents
// (N̂), a matrix as its rows in brackets, a fraction with a slash; bold is dropped. For the cards' copies.
const GREEK = {alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ',
  Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', ell: 'ℓ'};
const SYMBOLS = {sum: 'Σ', prod: 'Π', cap: '∩', cup: '∪', oplus: '⊕', otimes: '⊗', parallel: '∥', perp: '⊥',
  times: '×', cdot: '·', dots: '…', ldots: '…', cdots: '⋯', pm: '±', mp: '∓', neq: '≠', ne: '≠', le: '≤', leq: '≤',
  ge: '≥', geq: '≥', in: '∈', to: '→', rightarrow: '→', mapsto: '↦', equiv: '≡', approx: '≈', sim: '∼', propto: '∝',
  infty: '∞', partial: '∂', del: '∂', nabla: '∇', grad: '∇', Vert: '‖', '|': '‖', vert: '|', mid: '|', langle: '⟨',
  rangle: '⟩', intercal: 'ᵀ', prime: '′', circ: '∘', wedge: '∧', ast: '∗', star: '⋆', emptyset: '∅', forall: '∀',
  exists: '∃', '{': '{', '}': '}', '%': '%', '&': '&', '#': '#', '_': '_', ',': ' ', ';': ' ', ':': ' ', ' ': ' ',
  '!': '', quad: ' ', qquad: '  ', ot: 'O(3)', otw: 'O(2)', oo: 'O(1)', sot: 'SO(3)', SSG: 'SSG',
  hc: 'h.c.', st: 's'};
const BETWEEN = new Set(['cap', 'cup', 'oplus', 'otimes', 'parallel', 'perp', 'times', 'equiv', 'approx', 'sim',
  'propto', 'in', 'to', 'rightarrow', 'mapsto', 'neq', 'ne', 'le', 'leq', 'ge', 'geq']);  // set with a space either side
const OPERATORS = new Set(['det', 'tr', 'Tr', 'sgn', 'sch', 're', 'im', 'Re', 'Im', 'sin', 'cos', 'tan', 'exp', 'log', 'ln', 'dim', 'ker', 'max', 'min']);
const ACCENTS = {hat: '̂', vhat: '̂', widehat: '̂', bar: '̄', overline: '̄', cb: '̄',
  tilde: '̃', widetilde: '̃', iv: '̃', dot: '̇', ddot: '̈', check: '̌', breve: '̆',
  acute: '́', grave: '̀'};
const KEEP = new Set(['vec', 'mat', 'bm', 'boldsymbol', 'mathbf', 'mathrm', 'mathit', 'mathsf', 'mathbb', 'mathcal', 'mathscr', 'mathfrak', 'operatorname']);
const SKIP = new Set(['big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'left', 'right', 'displaystyle', 'textstyle', 'scriptstyle', 'limits', 'nolimits']);
const SUPERSCRIPT = Object.fromEntries([...'0123456789+-−=()'].map((c, k) => [c, '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾'[k]]).concat([['ᵀ', 'ᵀ'], ['′', '′'], ["'", '′']]));
const SUBSCRIPT = Object.fromEntries([...'0123456789+-−=()'].map((c, k) => [c, '₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎'[k]]));

export function plain(tex) {
  const s = String(tex);
  let i = 0, ascii = false;  // ascii: the last index was written after _ or ^ (C_xy): a letter after it needs a space
  const name = () => {  // a command's name, after its backslash
    if (/[A-Za-z]/.test(s[i] || '')) { let n = ''; while (/[A-Za-z]/.test(s[i] || '')) n += s[i++]; return n; }
    return s[i++] || '';
  };
  const raw = () => {  // a braced argument's source (or one character)
    while (s[i] === ' ') i++;
    if (s[i] !== '{') return s[i++] || '';
    let depth = 0;
    const start = i + 1;
    for (; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '{') depth++;
      else if (s[i] === '}' && --depth === 0) break;
    }
    return s.slice(start, i++);
  };
  const argument = () => plain(raw());
  const script = (text, map, mark) => {
    const t = text.trim();
    ascii = !(t && [...t].every(c => map[c]));
    if (!ascii) return [...t].map(c => map[c]).join('');
    return mark + (/[\s,+=()]/.test(t) || /.-/.test(t) ? `(${t})` : t);
  };
  const atStop = stops => stops.some(stop => s.startsWith(stop, i));
  const atom = () => {  // one item, without its indices
    const c = s[i];
    if (c === '{') return argument();
    if (c === '~') { i++; return ' '; }
    if (c === "'") { i++; return '′'; }
    if (c !== '\\') { i++; return c; }
    i++;
    const n = name();
    if (n in GREEK) return GREEK[n];
    if (BETWEEN.has(n)) return ` ${SYMBOLS[n]} `;
    if (n in SYMBOLS) return SYMBOLS[n];
    if (OPERATORS.has(n)) return n + ' ';
    if (n in ACCENTS) return argument() + ACCENTS[n];
    if (KEEP.has(n)) return n === 'operatorname' ? argument() + ' ' : argument();
    if (SKIP.has(n)) { if (n === 'left' || n === 'right') { while (s[i] === ' ') i++; if (s[i] === '.') { i++; return ''; } } return ''; }
    if (n === 'text' || n === 'textrm' || n === 'textit' || n === 'mbox') return raw().replace(/\\[ ,;:]/g, ' ').replace(/[{}]/g, '');
    if (n === 'color') { raw(); return ''; }
    if (n === 'frac' || n === 'tfrac' || n === 'dfrac') {
      const [a, b] = [argument(), argument()].map(x => (/^√?[\w.′]+$/u.test(x) ? x : `(${x})`));  // √3/2 as it is
      return `${a}/${b}`;
    }
    if (n === 'sqrt') { const x = argument(); return /^[\w.]+$/u.test(x) ? `√${x}` : `√(${x})`; }
    if (n === 'trp') return argument() + 'ᵀ';
    if (n === 'h') return argument() + '†';
    if (n === 'cc') return argument() + '*';
    if (n === 'avg') return `⟨${argument()}⟩`;
    if (n === 'ssop') { const [u, g] = [argument(), argument()]; return `[${u} ‖ ${g}]`; }
    if (n === 'mN') return 'N';
    if (n === 'begin') {  // a matrix: its rows, each in brackets
      const environment = raw(), matrix = [[]];
      while (i < s.length && !s.startsWith('\\end', i)) {
        matrix[matrix.length - 1].push(sequence(['&', '\\\\', '\\end']).trim());
        if (s.startsWith('&', i)) i++;
        else if (s.startsWith('\\\\', i)) { i += 2; matrix.push([]); }
      }
      i += 4; raw();
      const rows = matrix.filter(row => row.some(cell => cell)).map(row => `(${row.join(', ')})`);
      return /matrix/.test(environment) ? `(${rows.join(', ')})` : rows.join(', ');
    }
    return '\\' + n;  // anything else as it is written
  };
  function sequence(stops) {
    let out = '';
    while (i < s.length && !atStop(stops)) {
      if (s[i] === '}') { i++; continue; }
      const spaced = ascii;  // after an index written with _ or ^
      ascii = false;
      let piece = atom();
      for (;;) {  // its indices
        while (s[i] === ' ' && (s[i + 1] === '^' || s[i + 1] === '_')) i++;
        if (s[i] === '^') { i++; piece += script(atomOrGroup(), SUPERSCRIPT, '^'); }
        else if (s[i] === '_') { i++; piece += script(atomOrGroup(), SUBSCRIPT, '_'); }
        else break;
      }
      if (spaced && /^[\p{L}\p{N}]/u.test(piece) && !/\s$/.test(out)) out += ' ';
      out += piece;
    }
    return out;
  }
  function atomOrGroup() {
    while (s[i] === ' ') i++;
    return atom();
  }
  return sequence([]).replace(/,(?=[^\s)])/g, ', ').replace(/\s*=\s*/g, ' = ').replace(/[ \t]+/g, ' ').replace(/\u2003/g, '  ').trim().normalize('NFC');  // ŷ as one character where it has one
}

