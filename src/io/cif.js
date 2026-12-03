// CIF 1.1 (and magnetic CIF) read into data blocks: the tokens, the single items and the loops.
//
// Tags are looked up without regard to case or to "." against "_" (_space_group_symop_magn_operation.xyz,
// _space_group_symop.magn_operation_xyz and _space_group_symop_magn_operation_xyz are one tag), as files from before
// and after the magCIF and DDLm conventions write them. Text is kept as it is (Unicode included). Files met in the wild
// that break the syntax are read as their authors meant where that is clear, with a warning:
//   - a loop whose values do not fill its rows, written one row per line: each short row padded with "?"
//     (MAGNDATA 1.858, rows that lack their occupancy);
//   - a loop followed by a text field that lost its tag: the text field left out of the loop (0.220);
//   - a text field never closed: closed before the next line that starts a tag or a loop (1.666).

export const MISSING = new Set(['?', '.']);

// The tag as looked up: lower case, "." as "_".
export const normal = tag => tag.toLowerCase().replace(/\./g, '_');

const RESERVED = /^(data_|loop_$|save_|global_$|stop_$)/i;

function words(line, lineNumber, tokens) {
  let i = 0;
  const n = line.length;
  while (i < n) {
    const c = line[i];
    if (/\s/.test(c)) { i++; continue; }  // any white space, Unicode's too (MAGNDATA 0.1141 has U+2000 after a number)
    if (c === '#') return;  // a comment, to the end of the line
    if (c === "'" || c === '"') {
      // A quoted value ends at its quote followed by white space or the end of the line, so quotes inside it are
      // its own ("P4_2'/mnm'" and 'P 4'/n b m'' are single values).
      let j = i + 1;
      while (j < n && !(line[j] === c && (j + 1 === n || /\s/.test(line[j + 1])))) j++;
      tokens.push({ kind: 'value', text: line.slice(i + 1, j), line: lineNumber, quoted: true });
      i = j + 1;
      continue;
    }
    if (c === '[') {
      // A list (CIF 2, as magnetic CIFs write propagation vectors: [1/2 0 0]): one value, brackets and all.
      let depth = 0, j = i;
      for (; j < n; j++) {
        if (line[j] === '[') depth++;
        else if (line[j] === ']' && --depth === 0) break;
      }
      if (j < n) {
        tokens.push({ kind: 'value', text: line.slice(i, j + 1), line: lineNumber });
        i = j + 1;
        continue;
      }
    }
    let j = i;
    while (j < n && !/\s/.test(line[j])) j++;
    const word = line.slice(i, j);
    const reserved = word.match(RESERVED);
    if (reserved) tokens.push({ kind: reserved[1].toLowerCase(), text: word, line: lineNumber });
    else if (word[0] === '_') tokens.push({ kind: 'tag', text: word, line: lineNumber });
    else tokens.push({ kind: 'value', text: word, line: lineNumber });
    i = j;
  }
}

export function tokenize(text, warnings = []) {
  const lines = text.replace(/^﻿/, '').split(/\r\n?|\n/);
  const tokens = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith(';')) {
      words(lines[i], i + 1, tokens);
      continue;
    }
    // A text field: from a line that starts with ";" to the next one.
    let end = i + 1;
    while (end < lines.length && !lines[end].startsWith(';')) end++;
    let closed = end < lines.length;
    if (!closed) {
      end = i + 1;
      while (end < lines.length && !/^\s*(_|loop_)/i.test(lines[end])) end++;
      warnings.push(`line ${i + 1}: a text field that is never closed, ended at line ${end + 1}`);
    }
    const body = [lines[i].slice(1), ...lines.slice(i + 1, end)].join('\n').trim();
    tokens.push({ kind: 'value', text: body, line: i + 1, textField: true });
    if (closed) {
      words(lines[end].slice(1), end + 1, tokens);  // anything after the closing ";"
      i = end;
    } else {
      i = end - 1;
    }
  }
  return tokens;
}

// The values of a loop as rows of its tags' width.
function rows(tags, values, warnings, where) {
  const n = tags.length;
  // Rows of the tags' width, each starting a line (or several to a line, or one over several lines): the loop as it
  // should be. A count that divides evenly with rows starting mid-line is short rows that happen to add up (1.858).
  const startsLine = i => i === 0 || values[i - 1].line !== values[i].line;
  // A row may start a line, or follow a whole row on its line.
  const aligned = values.every((_, i) => i % n !== 0 || startsLine(i) || values[i - n].line === values[i].line);
  if (values.length % n === 0 && aligned) return chunk(values, n);
  // A text field after the loop whose tag was lost: not a value of the loop.
  const trimmed = values.slice();
  while (trimmed.length && trimmed.at(-1).textField) trimmed.pop();
  if (trimmed.length < values.length && trimmed.length % n === 0) {
    warnings.push(`${where}: a text field after the loop is left out of it (its tag is missing)`);
    return chunk(trimmed, n);
  }
  // One row per line, some rows short: pad them.
  const byLine = new Map();
  for (const value of values) byLine.set(value.line, [...(byLine.get(value.line) ?? []), value]);
  const lines = [...byLine.values()];
  if (lines.every(line => line.length <= n) && lines.some(line => line.length === n)) {
    const short = lines.filter(line => line.length < n);
    warnings.push(`${where}: ${short.length} row${short.length > 1 ? 's' : ''} with fewer values than tags, ` +
      `padded with "?" (line${short.length > 1 ? 's' : ''} ${short.map(line => line[0].line).join(', ')})`);
    return lines.map(line => [...line, ...Array.from({ length: n - line.length }, () => ({ text: '?' }))]);
  }
  warnings.push(`${where}: ${values.length} values for ${n} tags; the last ${values.length % n} left out`);
  return chunk(values.slice(0, values.length - (values.length % n)), n);
}

function chunk(values, n) {
  const out = [];
  for (let i = 0; i < values.length; i += n) out.push(values.slice(i, i + n));
  return out;
}

class Block {
  constructor(name) {
    this.name = name;
    this.items = new Map();  // normal tag -> { tag, value }
    this.loops = [];  // { tags: [as written], keys: [normal], rows: [[string]] }
  }

  // The first of these tags present, as a single value (a loop of one row counts), or undefined; "?" and "." are
  // values here: the callers decide what they mean.
  value(...tags) {
    for (const tag of tags) {
      const key = normal(tag);
      if (this.items.has(key)) return this.items.get(key).value;
      const loop = this.loopWith(key);
      if (loop && loop.rows.length) return loop.rows[0][loop.keys.indexOf(key)];
    }
    return undefined;
  }

  // The first of these tags present, as a column of values (a single item counts as a column of one).
  column(...tags) {
    for (const tag of tags) {
      const key = normal(tag);
      const loop = this.loopWith(key);
      if (loop) return loop.rows.map(row => row[loop.keys.indexOf(key)]);
      if (this.items.has(key)) return [this.items.get(key).value];
    }
    return undefined;
  }

  has(...tags) {
    return tags.some(tag => this.items.has(normal(tag)) || this.loopWith(normal(tag)));
  }

  loopWith(key) {
    return this.loops.find(loop => loop.keys.includes(normal(key)));
  }

  // A loop as a table: rows read by any spelling of a tag ("" where the loop lacks it).
  table(tag) {
    const loop = this.loopWith(tag);
    if (!loop) return null;
    const at = new Map(loop.keys.map((key, i) => [key, i]));
    return {
      rows: loop.rows,
      has: name => at.has(normal(name)),
      get: (row, ...names) => {
        for (const name of names) if (at.has(normal(name))) return row[at.get(normal(name))];
        return undefined;
      },
    };
  }
}

export function parseCif(text) {
  const warnings = [];
  const tokens = tokenize(text, warnings);
  const blocks = [];
  let block = null;
  const current = () => block ?? (blocks.push(block = new Block('')), block);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind === 'data_') {
      blocks.push(block = new Block(token.text.slice(5)));
    } else if (token.kind === 'tag') {
      const next = tokens[i + 1];
      if (next && next.kind === 'value') {
        current().items.set(normal(token.text), { tag: token.text, value: next.text });
        i++;
      } else {
        current().items.set(normal(token.text), { tag: token.text, value: '?' });
        warnings.push(`line ${token.line}: ${token.text} has no value`);
      }
    } else if (token.kind === 'loop_') {
      const tags = [];
      while (tokens[i + 1]?.kind === 'tag') tags.push(tokens[++i].text);
      const values = [];
      while (tokens[i + 1]?.kind === 'value') values.push(tokens[++i]);
      if (!tags.length) {
        warnings.push(`line ${token.line}: a loop without tags`);
        continue;
      }
      const where = `the loop of ${tags[0]} (line ${token.line})`;
      current().loops.push({
        tags, keys: tags.map(normal), rows: rows(tags, values, warnings, where).map(row => row.map(v => v.text)),
      });
    } else if (token.kind === 'value') {
      warnings.push(`line ${token.line}: a value without a tag (${token.text.slice(0, 30)})`);
    }
    // save_, global_ and stop_ frames are not used by crystal-structure files: their contents are read as the block's.
  }
  return { blocks, warnings };
}

// A number as CIF writes it: an uncertainty in parentheses dropped, even if never closed ("3.84(15"), a typographic
// minus read as one. Undefined for "?", "." and anything that is not a number.
export function number(text) {
  if (text === undefined || MISSING.has(text)) return undefined;
  const cleaned = text.trim().replace(/[‐-—−]/g, '-').replace(/\(.*$/, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) return undefined;
  return Number(cleaned);
}

// A number's standard uncertainty as CIF writes it, in units of its last digit: 3.8418(2) is 0.0002, 0.30(15) 0.15,
// 1234(5) 5, 1.5e-3(2) 0.2e-3 (its mantissa's last digit); "3.84(15" read as closed. 0 where none is written;
// undefined where the number cannot be read.
export function uncertainty(text) {
  if (number(text) === undefined) return undefined;
  const m = text.trim().replace(/[‐-—−]/g, '-').match(/^[+-]?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?\((\d+)\)?\s*$/);
  if (!m) return 0;
  const [, , decimals = '', exponent = '0', digits] = m;
  return Number(digits) * 10 ** (Number(exponent) - decimals.length);
}
