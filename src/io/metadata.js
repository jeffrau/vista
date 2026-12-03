// What a CIF says about its structure beyond the atoms: formula, names, space group, magnetic space group, parent
// group, temperatures, citations, database entry and propagation vectors. Values are cleaned as find-gamma cleans them
// (spinrep/io/mcif.py, read_metadata): quotes within quotes and curly quotes removed (MAGNDATA 1.23: "'P_A c c n'"),
// invisible characters removed (0.1183's U+2062), white space collapsed, "?" and "." taken as absent.
const QUOTES = { "'": "'", '"': '"', '“': '”', '‘': '’' };

export function clean(value) {
  if (value === undefined) return undefined;
  let v = value.trim();
  while (v.length > 1 && QUOTES[v[0]] === v.at(-1)) v = v.slice(1, -1).trim();
  v = v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\p{Cf}/gu, '').split(/\s+/).join(' ');
  return v === '' || v === '?' || v === '.' ? undefined : v;
}

// A BNS symbol made regular: curly primes as ', the newer notation's ".1" for a type-I group dropped (Pnma.1), and a
// screw axis written without its underscore (P 21/c) written with it (P 2_1/c) where the space group's standard symbol
// has that screw axis: never P 31m (157) or R_I 32 (155), whose 3 and 1 are separate axes.
export function bnsSymbol(symbol, number, spaceGroupSymbol) {
  let s = symbol.replace(/[’′‘]/g, "'").replace(/\s*\.\s*1\s*$/, '').trim();
  const match = (number ?? '').match(/^\s*(\d+)\./);
  const standard = match && spaceGroupSymbol ? spaceGroupSymbol(Number(match[1])) ?? '' : '';
  s = s.replace(/(?<![\d_\-])([2346])([1-5])(?!\d)/g, (all, n, m) =>
    Number(m) < Number(n) && standard.includes(`${n}_${m}`) ? `${n}_${m}` : all);
  return s;
}

function citations(block) {
  const fields = {
    journal: ['_citation_journal_abbrev', '_citation_journal_full', '_journal_name_full', '_journal_coden_astm'],
    volume: ['_citation_journal_volume', '_journal_volume'],
    page: ['_citation_page_first', '_citation_article_id', '_journal_page_first', '_journal_article_reference'],
    year: ['_citation_year', '_journal_year'],
    doi: ['_citation_doi', '_journal_paper_doi'],
    title: ['_citation_title', '_publ_section_title'],
  };
  const table = block.table('_citation_id') ?? block.table('_citation_journal_abbrev') ?? block.table('_citation_year');
  const read = get => {
    const out = {};
    for (const [key, tags] of Object.entries(fields)) {
      const value = clean(get(...tags));
      if (value !== undefined) out[key] = value;
    }
    if (out.doi) out.doi = out.doi.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
    return out;
  };
  const found = table ? table.rows.map(row => read((...tags) => table.get(row, ...tags))) : [read((...tags) => block.value(...tags))];
  return found.filter(c => c.journal || c.doi || c.year);
}

export function readMetadata(block, text, options = {}) {
  const value = (...tags) => clean(block.value(...tags));
  const meta = {
    formula: value('_chemical_formula_sum'),
    name: value('_chemical_name_mineral', '_chemical_name_common', '_chemical_name_systematic', '_chemical_name_structure_type'),
    spaceGroup: {
      symbol: value('_space_group_name_h-m_alt', '_symmetry_space_group_name_h-m', '_space_group_name_h-m'),
      hall: value('_space_group_name_hall', '_symmetry_space_group_name_hall'),
      number: value('_space_group_it_number', '_symmetry_int_tables_number'),
    },
    magneticGroup: {
      bns: value('_space_group_magn.name_bns', '_space_group.magn_name_bns'),
      bnsNumber: value('_space_group_magn.number_bns', '_space_group.magn_number_bns')?.replace(/^No\.?\s*/i, ''),
      og: value('_space_group_magn.name_og', '_space_group.magn_name_og'),
      ogNumber: value('_space_group_magn.number_og', '_space_group.magn_number_og'),
      pointGroup: value('_space_group_magn.point_group_name', '_space_group.magn_point_group_name'),
    },
    transformBNS: value('_space_group_magn.transform_bns_pp_abc', '_magnetic_space_group.transform_to_standard_pp_abc'),
    parent: {
      symbol: value('_parent_space_group.name_h-m_alt', '_parent_space_group.name_h-m'),
      number: value('_parent_space_group.it_number'),
      transform: value('_parent_space_group.transform_pp_abc'),
      childTransform: value('_parent_space_group.child_transform_pp_abc'),
    },
    transitionTemperature: value('_transition_temperature'),
    experimentTemperature: value('_experiment_temperature', '_cell_measurement_temperature', '_diffrn_ambient_temperature'),
    citations: citations(block),
    propagationVectors: (block.column('_parent_propagation_vector.kxkykz') ?? [])
      .map(k => clean(k)?.replace(/^\[|\]$/g, '').trim().split(/\s+/).join(' ')).filter(Boolean),
  };
  if (meta.magneticGroup.bns) {
    meta.magneticGroup.bns = bnsSymbol(meta.magneticGroup.bns, meta.magneticGroup.bnsNumber, options.spaceGroupSymbol);
  }
  // MAGNDATA's files say what entry they are in their header: "# Database entry: 0.15 MnF2".
  const entry = text.match(/^#\s*Database entry:\s*(\d+(?:\.\d+)+)\s+(\S+)/m);
  const cod = value('_cod_database_code');
  meta.database = entry ? { name: 'MAGNDATA', id: entry[1], title: entry[2] } : cod ? { name: 'COD', id: cod } : undefined;
  return meta;
}
