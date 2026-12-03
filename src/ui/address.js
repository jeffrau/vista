// The page's address (the user's: Back to the structure before, then to the start page; a link or a reload back to
// the same place): the structure shown, by its example's file (#09_Er2Ti2O7_psi2.mcif), as one of the 230's (230/: the
// space groups' crystals, #230/014_VO2.cif) or as a recent file of this browser's (#recent/<its name>); then the side's page where it is not the first (/symmetry), and the zone where it is
// turned to (/zone), with its own page where that is not the first (/zone/scattering); and the group tables where they
// are shown (/tables, after the zone where they were opened from it), with their table where it is not the first
// (/tables/product) and their group where it is not the crystal's (/tables/site-3, /tables/k-X). Nothing for the start
// page.
const PAGES = ['structure', 'symmetry', 'interactions', 'representations', 'display'];
const ZONE_PAGES = ['zone', 'stars', 'scattering', 'display'];
const TABLES = ['character', 'product', 'correlation', 'multipoles'];
const GROUP = /^(site-\d+|k-.+)$/;

// key: { kind: 'example', 'list' (the 230's) or 'recent', name }; the rest as the panels show them.
const PREFIX = { recent: 'recent', list: '230' };
export function addressOf({ key, page = 'structure', zone = false, zonePage = 'zone', tables = false, tablesTab = 'character', tablesGroup = 'crystal' } = {}) {
  if (!key) return '';
  const parts = [...(PREFIX[key.kind] ? [PREFIX[key.kind]] : []), encodeURIComponent(key.name)];
  if (page !== 'structure') parts.push(page);
  if (zone) parts.push('zone', ...(zonePage !== 'zone' ? [zonePage] : []));
  if (tables) parts.push('tables', ...(tablesTab !== 'character' ? [tablesTab] : []), ...(tablesGroup !== 'crystal' ? [encodeURIComponent(tablesGroup)] : []));
  return `#${parts.join('/')}`;
}

// The address read back (null where it names nothing): its parts in that order, any not known passed over.
export function parseAddress(hash) {
  const parts = (hash ?? '').replace(/^#/, '').split('/').filter(Boolean);
  if (!parts.length) return null;
  const kind = Object.keys(PREFIX).find(k => PREFIX[k] === parts[0]) ?? 'example';
  let key;
  try {
    key = { kind, name: decodeURIComponent(parts[kind === 'example' ? 0 : 1] ?? '') };
  } catch { return null; }  // (a malformed escape)
  if (!key.name) return null;
  const out = { key, page: 'structure', zone: false, zonePage: 'zone', tables: false, tablesTab: 'character', tablesGroup: 'crystal' };
  for (const raw of parts.slice(kind === 'example' ? 1 : 2)) {  // (a page before zone the side's, after it the zone's; after tables theirs)
    let part;
    try { part = decodeURIComponent(raw); } catch { continue; }
    if (part === 'tables') out.tables = true;
    else if (out.tables && TABLES.includes(part)) out.tablesTab = part;
    else if (out.tables && GROUP.test(part)) out.tablesGroup = part;
    else if (out.tables) continue;
    else if (part === 'zone') out.zone = true;
    else if (!out.zone && PAGES.includes(part)) out.page = part;
    else if (out.zone && ZONE_PAGES.includes(part)) out.zonePage = part;
  }
  return out;
}

export const sameKey = (p, q) => Boolean(p && q && p.kind === q.kind && p.name === q.name);
