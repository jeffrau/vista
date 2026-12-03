// Choices remembered in the browser (BRAINSTORMING's U11): each under its name, as JSON, in localStorage. Every read
// and write may fail (a private window, storage blocked) and then the page goes on with its defaults.
const PREFIX = 'vista:';

export function remembered(name) {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + name));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

// null forgets it.
export function remember(name, value) {
  try {
    if (value == null) localStorage.removeItem(PREFIX + name);
    else localStorage.setItem(PREFIX + name, JSON.stringify(value));
  } catch { /* (not to be had: the choice holds for this visit only) */ }
}
