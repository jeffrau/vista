// Space groups by symbol and number, from moyo's tables (moyo is handed in: src/symmetry/moyo.js).

// A flat 3×3 matrix as moyo stores it (column-major) as rows.
export const rows = flat => [0, 1, 2].map(i => [0, 1, 2].map(j => flat[i + 3 * j]));

const plain = symbol => symbol.replace(/[\s_]/g, '').toLowerCase();

// The Hall setting a CIF's own symbols name: its Hall symbol, else its Hermann–Mauguin symbol (short or full, as any
// setting writes it), else its number's standard setting. Null if it names none.
export function hallNumber(moyo, { hall, symbol, number }) {
  const entries = [];
  for (let n = 1; n <= 230; n++) entries.push(...moyo.hall_symbol_entries_from_number(n));
  if (hall) {
    const found = entries.find(e => plain(e.hall_symbol) === plain(hall));
    if (found) return found.hall_number;
  }
  if (symbol) {
    const wanted = plain(symbol.replace(/:([12HR])$/i, '').replace(/\s+S$/, ''));  // "P 4/n m m :2", COD's "P 32 2 1 S"
    const choice = symbol.match(/:([12HR])$/i)?.[1]?.toUpperCase();
    const matches = entries.filter(e => plain(e.hm_short) === wanted || plain(e.hm_full) === wanted);
    const found = matches.find(e => !choice || e.setting.toUpperCase().includes(choice)) ?? matches[0];
    if (found) return found.hall_number;
  }
  const n = Number(number);
  if (Number.isInteger(n) && n >= 1 && n <= 230) return moyo.space_group_type(n).hall_number;
  return null;
}

// The operations of a CIF that gives its space group only by name or number: { name, operations } or null.
export function operationsFromSymbol(moyo, block) {
  const symbols = {
    hall: block.value('_space_group_name_hall', '_symmetry_space_group_name_hall'),
    symbol: block.value('_space_group_name_h-m_alt', '_symmetry_space_group_name_h-m'),
    number: block.value('_space_group_it_number', '_symmetry_int_tables_number'),
  };
  for (const key of Object.keys(symbols)) if (symbols[key] === '?' || symbols[key] === '.') symbols[key] = undefined;
  const hall = hallNumber(moyo, symbols);
  if (!hall) return null;
  const entry = moyo.hall_symbol_entry(hall);
  const operations = moyo.operations_from_number(entry.number, { type: 'HallNumber', value: hall }, false)
    .map(op => ({ R: rows(op.rotation), t: op.translation, theta: 1 }));
  return { name: entry.hm_short, operations };
}
