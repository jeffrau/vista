// Staying in the headset's pages (the user's: "if we start in VR, we stay in VR"). On a page under xr/ (the start
// page's, the 230's and the help page's twins, tools/xr-page.mjs), every link and form to one of vista's own pages goes
// to its twin under xr/ instead, the address after it kept (a crystal's #230/…, a search's ?q=…): the links rewritten
// as they come (so a new tab, or a copied link, goes there too), a form's action as it is sent.
const root = new URL('../', import.meta.url), xr = new URL('./', import.meta.url);
const PAGES = ['', 'index.html', '230/', '230/index.html', 'help/', 'help/index.html'];

// The twin of an address under xr/, or null (another site, a file, a page already the headset's).
export function twin(href) {
  let url;
  try { url = new URL(href, document.baseURI); } catch { return null; }
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.pathname.startsWith(xr.pathname)) return null;
  const rest = url.pathname.slice(root.pathname.length);
  if (!PAGES.includes(rest)) return null;
  return new URL(rest.replace(/index\.html$/, '') + url.search + url.hash, xr).href;
}

function keep(node) {
  const links = node instanceof Element ? [...(node.matches('a[href]') ? [node] : []), ...node.querySelectorAll('a[href]')] : [];
  for (const link of links) {
    const to = twin(link.href);
    if (to) link.href = to;
  }
}
keep(document.documentElement);
new MutationObserver(records => { for (const record of records) record.addedNodes.forEach(keep); })
  .observe(document.documentElement, { childList: true, subtree: true });
// (and a link whose address was set after it came, as it is followed)
for (const type of ['click', 'auxclick']) document.addEventListener(type, event => keep(event.target instanceof Element ? event.target.closest('a[href]') : null), true);
document.addEventListener('submit', event => {
  const form = event.target, to = twin(form.action);
  if (to) form.action = to;
}, true);
