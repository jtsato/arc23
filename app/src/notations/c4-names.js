// C4 names: what each box is called, depending on where it is.
(Arc23 => {
  const { isPerson, isLandscape } = Arc23;

  const parentNode = (model, n) => model.nodes.get(n.id.slice(0, Math.max(0, n.id.lastIndexOf('.'))));

  // n may also be what goes around a System Landscape, the architecture of a solution: see frameOwner
  const c4Type = (model, n) => {
    if (!n.id) return 'Solution';
    if (n.kind === 'domain') return 'Domain';
    const p = parentNode(model, n);
    return isPerson(n.kind)
      ? 'Person'
      : n.kind === 'external'
        ? 'External System'
        : n.kind === 'system' || !p
          ? 'Software System'
          : p.kind === 'system'
            ? 'Container'
            : 'Component';
  };

  // what a level shows, by what is open
  const SHOWN = { system: 'Containers', domain: 'Systems' };
  const c4Title = (model, level) =>
    level
      ? `${SHOWN[model.nodes.get(level).kind] ?? 'Components'}: ${model.nodes.get(level).title}`
      : `System ${isLandscape(model) ? 'Landscape' : 'Context'}${model.title ? ': ' + model.title : ''}`;

  Object.assign(Arc23, { c4Type, c4Title });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
