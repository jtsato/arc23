// What a level shows: its boxes, the outer ones linked to them and the arrows between them.
(Arc23 => {
  function buildView(model, level) {
    const lift = id => {
      if (!level) return [id.split('.')[0], 0];
      if (id === level || level.startsWith(id + '.')) return null;
      const p = id.split('.'),
        q = level.split('.');
      let k = 0;
      while (k < q.length && p[k] === q[k]) k++;
      return [p.slice(0, k + 1).join('.'), k < q.length ? 1 : 0];
    };
    const nodes = new Map(),
      edges = new Map(),
      whole = [];
    let lost = 0;
    // loose box: outside any system, but not a person, a system or external. What connects to it also shows
    const isTop = level && !level.includes('.'),
      isLoose = i =>
        isTop && !i.includes('.') && i !== level && !['person', 'system', 'external'].includes(model.nodes.get(i).kind),
      looseLinks = [];
    for (const n of model.nodes.values()) {
      const parent = n.id.includes('.') ? n.id.slice(0, n.id.lastIndexOf('.')) : '';
      if (parent === level) nodes.set(n.id, { ...n, ext: 0 });
    }
    const merge = (r, a, b, edges) => {
      const k = a[0] + '>' + b[0] + r.dash,
        e = edges.get(k) || { a: a[0], b: b[0], dash: r.dash, labels: [], techs: [], rels: [] };
      if (r.label && !e.labels.includes(r.label)) e.labels.push(r.label);
      if (r.tech && !e.techs.includes(r.tech)) e.techs.push(r.tech);
      e.rels.push(r);
      edges.set(k, e);
    };
    for (const r of model.rels) {
      const a = lift(r.a),
        b = lift(r.b);
      if (!a || !b) {
        const o = a || b,
          isWhole = r.a === level || r.b === level;
        if (level && isWhole && o?.[1]) whole.push([r, o[0]]);
        else if (isWhole || (o && !o[1])) lost++;
        continue;
      }
      if (a[0] === b[0]) continue;
      if (a[1] && b[1]) {
        if (isLoose(a[0]) || isLoose(b[0])) looseLinks.push([r, a, b]);
        continue;
      }
      for (const x of [a, b]) if (!nodes.has(x[0])) nodes.set(x[0], { ...model.nodes.get(x[0]), ext: 1 });
      merge(r, a, b, edges);
    }
    // linked to the whole block: the arrow stops at the border of the frame. wholeOnly has the boxes with no link to an inner one
    const wholeOnly = new Map(),
      wholeEdges = new Map();
    for (const [r, o] of whole) {
      if (!nodes.has(o)) {
        nodes.set(o, { ...model.nodes.get(o), ext: 1 });
        wholeOnly.set(o, { id: o, rels: [] });
      }
      wholeOnly.get(o)?.rels.push(r);
    }
    for (let m = true; m;) {
      m = false;
      for (const [, a, b] of looseLinks)
        for (const [p, q] of [
          [a[0], b[0]],
          [b[0], a[0]],
        ])
          if (nodes.has(p) && isLoose(p) && !nodes.has(q)) {
            nodes.set(q, { ...model.nodes.get(q), ext: nodes.get(p).ext + 1 });
            m = true;
          }
    }
    for (const [r, a, b] of looseLinks) if (nodes.has(a[0]) && nodes.has(b[0])) merge(r, a, b, edges);
    for (const [r, o] of whole) merge(r, [r.a === level ? level : o], [r.b === level ? level : o], wholeEdges);
    return {
      nodes: [...nodes.values()],
      edges: [...edges.values()],
      wholeEdges: [...wholeEdges.values()],
      lost,
      wholeOnly: [...wholeOnly.values()],
    };
  }

  Object.assign(Arc23, { buildView });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
