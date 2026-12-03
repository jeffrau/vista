// The 230's search, one rule for the start page's box and the 230 page's: a group's number (1–230: that group's alone;
// another, none); else, written alike (case, accents, spaces, brackets, ·, _ and Greek letters by their names set aside),
// its symbol whole, or any piece of a name or formula (the compound's, or the poster's where another stands for it); a
// query of several words, if not so as a whole, then each of its words, as Find Γ's MAGNDATA search takes every word.
const GREEK = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', µ: 'mu', μ: 'mu' };
export const written = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[αβγδµμ]/g, c => GREEK[c]).replace(/[\s_·()[\]{}′'’-]/g, '');

// found(entry, query): whether an entry of 230/index.json answers the query.
export function searcher(entries) {
  const keys = new Map(entries.map(e => [e.number, {
    symbol: written(e.symbol), words: [e.name, e.formula, e.poster?.name, e.poster?.formula].filter(Boolean).map(written),
  }]));
  const one = (e, query) => {
    if (/^\d+$/.test(query)) return e.number === Number(query);
    const key = written(query), k = keys.get(e.number);
    return Boolean(key) && (k.symbol === key || k.words.some(word => word.includes(key)));
  };
  return (e, query) => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    return one(e, query) || (words.length > 1 && words.every(word => one(e, word)));
  };
}
