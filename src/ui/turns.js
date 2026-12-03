// The structure's panel and the others in its place (the Brillouin zone's, the group tables'), one shown at a time
// (find-gamma's static/kspace.js turned one over to the other; the user's: switched at once, no turn); the ones not
// shown hidden and inert. turn(turned): the zone or the structure (as before the tables); show(name): any face by its
// name ('structure', 'zone', 'tables'); add(name, panel, onShow): a face more.
export function turning(box, front, back = null, { onShow } = {}) {
  box.classList.add('turning');
  front.classList.add('face', 'front', 'shown');
  const faces = new Map([['structure', { panel: front, onShow: null }]]);
  let current = 'structure';
  const add = (name, panel, shown = null) => {
    panel.classList.add('face', 'back');
    panel.inert = true;
    panel.setAttribute('aria-hidden', 'true');
    faces.set(name, { panel, onShow: shown });
  };
  if (back) add('zone', back, onShow);
  const show = name => {
    if (!faces.has(name)) return;
    current = name;
    for (const [each, { panel }] of faces) {
      const on = each === name;
      panel.classList.toggle('shown', on);
      panel.inert = !on;
      panel.setAttribute('aria-hidden', String(!on));
    }
    box.classList.toggle('turned', name !== 'structure');
    box.dataset.face = name;
    faces.get(name).onShow?.();
  };
  return {
    turn: turned => show(turned ? 'zone' : 'structure'),
    turned: () => current === 'zone',
    show,
    shown: () => current,
    has: name => faces.has(name),
    add,
    dispose: () => {},
  };
}
