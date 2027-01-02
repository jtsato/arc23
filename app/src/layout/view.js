// What a level shows: its boxes, the outer ones linked to them and the arrows between them.
(Arc23 => {
  const { isPerson, takesBoxes, domainOf } = Arc23;

  // Two or more systems of ours: the Overview is a System Landscape, with a frame around what belongs to the company
  const isLandscape = model => [...model.nodes.values()].filter(n => n.kind === 'system' && !n.id.includes('.')).length > 1,
    // who stays outside that frame. Staff, and a loose box, such as a queue that the systems share, are of the company
    isOutside = n => n.kind === 'person' || n.kind === 'external';

  // what the frame of a level stands for: its box or, in a landscape, the company, which is in no line of the model and
  // takes the title of the drawing. Without a frame, undefined
  const frameOwner = (model, level) =>
    level ? model.nodes.get(level) : isLandscape(model) ? { id: '', title: model.title, tech: '' } : undefined;

  // The outer boxes of a landscape: ext is 1 for the ones linked to the inside or to nobody, and one more for each step
  // away from it, as in the other levels
  function markOutside(nodes, edges) {
    const outer = nodes.filter(isOutside),
      depth = new Map(nodes.filter(n => !isOutside(n)).map(n => [n.id, 0]));
    for (let more = true, step = 1; more; step++) {
      const next = outer.filter(
        n => !depth.has(n.id) && edges.some(e => (e.a === n.id && depth.has(e.b)) || (e.b === n.id && depth.has(e.a))),
      );
      next.forEach(n => depth.set(n.id, step));
      more = next.length > 0;
    }
    outer.forEach(n => (n.ext = depth.get(n.id) ?? 1));
  }

  // The positions of a landscape. The inner boxes are placed before the outer ones, so no inner box can hang from an
  // outer one: "shop below customer" is read the other way around, and puts the customer above the shop. When the
  // customer already hangs from an inner box, the shop hangs from that one. The text stays as it is
  function landscapeHints(model) {
    const hints = model.hints.filter(d => !d.scope),
      opposite = { below: 'above', above: 'below', right: 'left', left: 'right' },
      isOuter = id => isOutside(model.nodes.get(id)),
      hintOf = new Map(hints.map(d => [d.x, d])),
      // the inner box that an outer one hangs from, or the outer one that hangs from nobody
      anchorOf = id => {
        while (isOuter(id) && hintOf.has(id)) id = hintOf.get(id).y;
        return id;
      },
      hangsFrom = (id, other, seen = new Set()) => {
        if (id === other) return true;
        if (seen.has(id) || !hintOf.has(id)) return false;
        seen.add(id);
        const { y, ys } = hintOf.get(id);
        return [y, ...ys].some(i => hangsFrom(i, other, seen));
      };
    return hints.flatMap(d => {
      if (isOuter(d.x) || ![d.y, ...d.ys].some(isOuter)) return [d];
      hintOf.delete(d.x);
      const anchors = [...new Set([d.y, ...d.ys].map(anchorOf))],
        [y, ...ys] = anchors.filter(i => !isOuter(i) && !hangsFrom(i, d.x)),
        read = anchors.filter(isOuter).map(x => ({ ...d, x, side: opposite[d.side], y: d.x, ys: [] }));
      if (y) read.unshift({ ...d, y, ys });
      read.forEach(q => hintOf.set(q.x, q));
      return read;
    });
  }

  // An arrow that shows a connection, alone or joined with others. rels has every connection of the arrow: first the one
  // that it shows and then the others, in the order of the text
  const arrow = (a, b, shown, others = [], count = '') => ({
    a,
    b,
    dash: shown.dash,
    labels: [(shown.label + count).trim()].filter(Boolean),
    techs: shown.tech ? [shown.tech] : [],
    rels: [shown, ...others],
  });

  // The arrows of each pair of boxes, in one direction. A connection written between those very two boxes has its own arrow.
  // The ones that reach or leave something inside them are joined: to the first of those arrows, which keeps its text, or in
  // an arrow of their own, which shows the first one with a sentence, or else with a protocol, and how many more there are
  const arrowsOf = groups =>
    [...groups].flatMap(([key, rels]) => {
      const [a, b] = key.split('>'),
        written = rels.filter(r => r.a === a && r.b === b),
        inner = rels.filter(r => r.a !== a || r.b !== b);
      if (written.length) return written.map((r, i) => arrow(a, b, r, i ? [] : inner));
      const shown = inner.find(r => r.label) || inner.find(r => r.tech) || inner[0],
        others = inner.filter(r => r !== shown);
      return [arrow(a, b, shown, others, others.length ? ` +${others.length}` : '')];
    });

  // The arrows of each pair where one of the two is a domain, all joined in one: it shows the first connection with a sentence,
  // or else with a protocol, and how many more arrows there are between the systems. What is inside a system does not count,
  // as it does not on the level of the domain
  const arrowsOfDomains = groups =>
    [...groups].map(([key, rels]) => {
      const [a, b] = key.split('>'),
        pairs = new Map();
      for (const r of rels) {
        const pair = r.a.split('.')[0] + '>' + r.b.split('.')[0];
        if (!pairs.has(pair)) pairs.set(pair, []);
        pairs.get(pair).push(r);
      }
      const arrows = arrowsOf(pairs).map(e => e.rels[0]),
        shown = arrows.find(r => r.label) || arrows.find(r => r.tech) || arrows[0];
      return arrow(a, b, shown, rels.filter(r => r !== shown), arrows.length > 1 ? ` +${arrows.length - 1}` : '');
    });

  // The same with none joined. The boxes are placed by these, so that joining arrows moves none of them
  const apartOf = groups =>
    [...groups].flatMap(([key, rels]) => {
      const [a, b] = key.split('>');
      return rels.map(r => arrow(a, b, r));
    });

  // Which connections between two boxes outside the frame a level can show, by the boxes that stand for their ends there.
  // Both have to be on the level: that is for who asks
  function outsideOf(model, level) {
    const isTop = !!level && !level.includes('.'),
      isPersonOrSystem = i => isPerson(model.nodes.get(i).kind) || ['system', 'external'].includes(model.nodes.get(i).kind),
      // loose box: outside any system, but not a person, a system or external. What connects to it also shows
      isLoose = i => isTop && !i.includes('.') && i !== level && !isPersonOrSystem(i);
    return { isLoose, shows: (a, b) => isLoose(a) || isLoose(b) || (isPersonOrSystem(a) && isPersonOrSystem(b)) };
  }

  function buildView(model, level) {
    const inDomain = model.nodes.get(level)?.kind === 'domain',
      // the box that stands for a top one on the Overview: its domain, when it has one
      onTop = id => domainOf(model, id)?.id ?? id;
    const lift = id => {
      const top = id.split('.')[0];
      if (!level) return [onTop(top), 0];
      if (inDomain) return [top, domainOf(model, top)?.id === level ? 0 : 1];
      if (id === level || level.startsWith(id + '.')) return null;
      const p = id.split('.'),
        q = level.split('.');
      let k = 0;
      while (k < q.length && p[k] === q[k]) k++;
      return [p.slice(0, k + 1).join('.'), k < q.length ? 1 : 0];
    };
    const nodes = new Map(),
      edges = new Map(),
      whole = [],
      // the ones between something inside and the whole of the level, by the box here that stands for that end
      innerLinks = [];
    // the outer boxes with an arrow to something inside, and the ones with an arrow from it, each as the ends of the arrow
    // between them and the whole of the level, which would only repeat it
    const detailed = new Set();
    const { isLoose, shows } = outsideOf(model, level),
      looseLinks = [],
      outerLinks = [];
    for (const n of model.nodes.values()) {
      const parent = n.id.includes('.') ? n.id.slice(0, n.id.lastIndexOf('.')) : '',
        isHere = inDomain ? domainOf(model, n.id)?.id === level : parent === level;
      // a domain is in the place of its first system
      if (isHere && !(n.kind === 'domain' && n.ids.length)) {
        const id = level ? n.id : onTop(n.id);
        nodes.set(id, { ...model.nodes.get(id), ext: 0 });
      }
    }
    // The first connection in each direction sets the order of the groups
    const add = (r, [a], [b], groups) => {
      const key = a + '>' + b;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    };
    for (const r of model.rels) {
      const a = lift(r.a),
        b = lift(r.b);
      if (!a || !b) {
        // one between a box and itself is in no level, and the parser says so. One with something around this level shows further up
        const o = a || b;
        if (o && (r.a === level || r.b === level)) (o[1] ? whole : innerLinks).push([r, o[0]]);
        continue;
      }
      if (a[0] === b[0]) continue;
      if (a[1] && b[1]) {
        if (shows(a[0], b[0])) (isLoose(a[0]) || isLoose(b[0]) ? looseLinks : outerLinks).push([r, a, b]);
        continue;
      }
      for (const x of [a, b]) if (!nodes.has(x[0])) nodes.set(x[0], { ...model.nodes.get(x[0]), ext: 1 });
      if (a[1]) detailed.add(a[0] + '>' + level);
      if (b[1]) detailed.add(level + '>' + b[0]);
      add(r, a, b, edges);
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
    for (const [r, a, b] of looseLinks) if (nodes.has(a[0]) && nodes.has(b[0])) add(r, a, b, edges);
    // Between two people or systems outside the frame that are here for another reason: it brings none, and moves none.
    // These arrows are apart from the others, since the boxes are placed without them
    const outerEdges = new Map();
    for (const [r, a, b] of outerLinks) if (nodes.has(a[0]) && nodes.has(b[0])) add(r, a, b, outerEdges);
    for (const [r, o] of whole) add(r, [r.a === level ? level : o], [r.b === level ? level : o], wholeEdges);
    // These come over the finished drawing, as the ones between outer boxes
    const innerEdges = new Map();
    for (const [r, o] of innerLinks) add(r, [r.a === level ? level : o], [r.b === level ? level : o], innerEdges);
    // the arrows of the domains, on the Overview. The boxes are placed by these ones as they are
    const isOfDomain = key => key.split('>').some(id => model.nodes.get(id).kind === 'domain'),
      withDomains = arrows => [...edges].flatMap(g => (isOfDomain(g[0]) ? arrowsOfDomains : arrows)([g])),
      landscape = !level && isLandscape(model),
      visible = withDomains(arrowsOf);
    if (landscape) markOutside([...nodes.values()], visible);
    const found = [...nodes.values()],
      toWhole = arrowsOf(wholeEdges),
      // Not in the drawing, and not lost either: the level above shows them. The boxes are placed with them, so that they
      // move none (layout.js)
      repeated = new Set(toWhole.map(e => e.a + '>' + e.b).filter(key => detailed.has(key))),
      outer = arrowsOf(outerEdges),
      apart = { edges: withDomains(apartOf), wholeEdges: apartOf(wholeEdges) };
    // Nothing inside. A component takes nothing (decision 5): the box itself is in the middle, as it is from outside, and
    // what is linked to it is linked to a box as any other, with no frame. Any other has its frame, as with something inside
    const empty = !!level && found.every(n => n.ext);
    if (empty && !takesBoxes(level))
      return {
        alone: true,
        nodes: [{ ...model.nodes.get(level), ext: 0 }, ...found],
        edges: [...toWhole, ...visible],
        wholeEdges: [],
        allWhole: [],
        repeated,
        outerEdges: outer,
        innerEdges: [],
        apart: { edges: [...apart.wholeEdges, ...apart.edges], wholeEdges: [] },
        wholeOnly: [],
      };
    return {
      empty,
      landscape,
      nodes: found,
      edges: visible,
      wholeEdges: toWhole.filter(e => !repeated.has(e.a + '>' + e.b)),
      allWhole: toWhole,
      repeated,
      outerEdges: outer,
      innerEdges: arrowsOf(innerEdges),
      apart,
      wholeOnly: [...wholeOnly.values()],
    };
  }

  // Opposite directions share the available space on the same two boxes.
  function parallelGroups(edges) {
    const groups = new Map();
    for (const e of edges) {
      const key = e.a < e.b ? e.a + '>' + e.b : e.b + '>' + e.a;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    return [...groups.values()];
  }

  Object.assign(Arc23, { parallelGroups, outsideOf, buildView, isLandscape, landscapeHints, frameOwner });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
