// What changed between two models, and the level that shows it.
(Arc23 => {
  const { buildView, holds, levelOf, wayTo } = Arc23;

  // the block that has a box in the text
  const parentOf = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : ''),
    detailsOf = n => JSON.stringify([n.title, n.kind, n.tech, n.description, n.metadata]),
    isInside = (id, other) => (id + '.').startsWith(other + '.');

  // The name in the second model of each box of the first, or null without one. In each block, a box is the one with the same
  // name and the same details, or else with the same details, since another name in the code changes nothing in the drawing,
  // or else with the same name
  function matchBoxes(before, after) {
    const insideOf = ({ nodes }) => {
        const inside = new Map();
        for (const n of nodes.values()) {
          const parent = parentOf(n.id);
          if (!inside.has(parent)) inside.set(parent, []);
          inside.get(parent).push(n);
        }
        return inside;
      },
      [olds, news] = [insideOf(before), insideOf(after)],
      match = new Map(),
      nameOf = n => n.id.slice(n.id.lastIndexOf('.') + 1),
      visit = (old, level) => {
        const left = new Map(((level !== null && news.get(level)) || []).map(n => [nameOf(n), n])),
          mine = olds.get(old) ?? [],
          take = (n, other) => {
            match.set(n.id, other.id);
            left.delete(nameOf(other));
          };
        for (const n of mine) {
          const other = left.get(nameOf(n));
          if (other && detailsOf(n) === detailsOf(other)) take(n, other);
        }
        const alike = new Map();
        for (const n of left.values()) alike.set(detailsOf(n), [...(alike.get(detailsOf(n)) ?? []), n]);
        for (const n of mine) {
          const other = !match.has(n.id) && alike.get(detailsOf(n))?.shift();
          if (other) take(n, other);
        }
        for (const n of mine) {
          const other = !match.has(n.id) && left.get(nameOf(n));
          if (other) take(n, other);
          if (!match.has(n.id)) match.set(n.id, null);
          visit(n.id, match.get(n.id));
        }
      };
    visit('', '');
    return match;
  }

  // the items of a list that are not in the other one, where the same one may be more than once
  const missingFrom = (others, list) => {
    const left = new Map();
    for (const [key] of others) left.set(key, (left.get(key) ?? 0) + 1);
    return list.filter(([key]) => {
      const n = left.get(key) ?? 0;
      left.set(key, n - 1);
      return n < 1;
    });
  };

  // What is not the same in two models, without what the drawing does not have, as a comment or a space, and without the
  // title of the drawing, which the bar always shows. Each change is one of:
  // - a box, with title and type when that is what is another, the type with its technology
  // - a position: its box and its level
  // - a domain with other systems, and each system that is now in another level, with that level
  // - a connection, in link
  // - with maybe, what may change nothing in the drawing: the direction of a level, the order of its boxes, or the place of a
  //   connection among the others
  // gone: it is only in the first model, and its names are the ones of there. Any other name is of the second one
  function modelChanges(before, after, match = matchBoxes(before, after)) {
    const kept = new Set(match.values()),
      // no box has this name: one that is gone is never another one that took its name
      named = id => (id ? (match.get(id) ?? '- ' + id) : ''),
      same = id => id,
      changes = [];
    for (const n of after.nodes.values()) if (!kept.has(n.id)) changes.push({ box: n.id });
    for (const [old, id] of match) {
      if (id === null) {
        changes.push({ box: old, gone: true });
        continue;
      }
      const [a, b] = [before.nodes.get(old), after.nodes.get(id)];
      if (detailsOf(a) !== detailsOf(b)) changes.push({ box: id, title: a.title !== b.title, type: a.kind !== b.kind || a.tech !== b.tech });
      else if (a.kind === 'domain' && String(a.ids.map(named).sort()) !== String([...b.ids].sort())) changes.push({ box: id });
      if (!id.includes('.') && named(levelOf(before, old)) !== levelOf(after, id)) changes.push({ box: id, level: levelOf(after, id) });
    }
    // without the positions that no level draws (dsl/parse.js)
    const hintsOf = ({ hints }, name) => hints.filter(d => d.scope !== '-').map(d => [[name(d.scope), name(d.x), d.side, d.own, ...[d.y, ...d.ys].map(name)].join(), { box: d.x, level: d.scope }]),
      directionsOf = ({ directions }, name) => [...directions].map(([level, way]) => [name(level) + ' ' + way, { level, way: true, maybe: true }]),
      linksOf = ({ rels }, name) => rels.map(r => [JSON.stringify([name(r.a), name(r.b), r.dash, r.label, r.tech]), { link: r }]),
      // what is only in the second model, and what is only in the first one
      compare = listOf => {
        const [a, b] = [listOf(before, named), listOf(after, same)];
        return [missingFrom(a, b), missingFrom(b, a)].map(list => list.map(x => x[1]));
      };
    // a box that lost its position, or a level that lost its direction, is where it is now
    for (const listOf of [hintsOf, directionsOf]) {
      const [fresh, lost] = compare(listOf);
      changes.push(...fresh);
      for (const c of lost) {
        const now = { ...c, level: c.level && match.get(c.level), ...(c.box && { box: match.get(c.box) }) };
        changes.push(Object.values(now).includes(null) ? { ...c, gone: true } : now);
      }
    }
    const [links, oldLinks] = compare(linksOf);
    changes.push(...links, ...oldLinks.map(c => ({ ...c, gone: true })));
    // what is in both, in the order of each one
    const inBoth = (a, b) => {
        const [onlyA, onlyB] = [new Set(missingFrom(b, a)), new Set(missingFrom(a, b))];
        return [a.filter(x => !onlyA.has(x)), b.filter(x => !onlyB.has(x))];
      },
      // from the first one in another place to the last one
      moved = ([a, b]) => {
        let from = 0,
          to = b.length;
        while (from < to && a[from][0] === b[from][0]) from++;
        while (to > from && a[to - 1][0] === b[to - 1][0]) to--;
        return b.slice(from, to).map(x => x[1]);
      },
      boxesOf = ({ nodes }, name) => [...nodes.keys()].map(id => [name(id), { level: parentOf(id) }]);
    const levels = new Set(moved(inBoth(boxesOf(before, named), boxesOf(after, same))).map(c => c.level));
    for (const level of levels) changes.push({ level, maybe: true });
    for (const { link } of moved(inBoth(linksOf(before, named), linksOf(after, same)))) changes.push({ link, maybe: true });
    return changes;
  }

  // The drawing of a level, to know if a change shows in it: without the names of the code, and whatever comes first in it
  const drawingOf = (model, level) => Arc23.paint(Arc23.compose(model, level), model, level, false),
    partsOf = svg => svg.replace(/ data-[\w-]+="[^"]*"/g, '').split(/(?=<g class="[a-z]+ ?)/).sort().join('');

  // The level to look at after a change, and what of it shows there, as modelChanges says it, but with the arrows that the
  // level draws in the place of the connections: several may be joined in one, which shows the text of a single one, the first of its rels. It
  // is the open level when some part shows in it, or else the highest one. null when nothing drawn changed. open is the level with its
  // name of now. canOpen says if a box can be open, and draw gives the drawing of a level
  function whereChanged(before, after, open, { canOpen = n => !!n, draw = drawingOf } = {}) {
    const match = matchBoxes(before, after),
      back = new Map([...match].map(([old, id]) => [id, old])),
      changes = modelChanges(before, after, match),
      named = id => match.get(id) ?? '- ' + id,
      same = id => id,
      views = new Map(),
      viewOf = (model, level) => {
        if (level === undefined || (level && !model.nodes.has(level))) return null;
        const key = (model === before) + level;
        if (!views.has(key)) views.set(key, buildView(model, level));
        return views.get(key);
      },
      // of a level with its name of now, before and after
      bothOf = level => [viewOf(before, level ? back.get(level) : ''), viewOf(after, level)],
      edgesOf = view => (view ? [...view.edges, ...view.wholeEdges, ...view.innerEdges, ...view.outerEdges] : []),
      arrowsOf = (view, name) =>
        edgesOf(view).map(({ a, b, dash, labels, techs, rels }) => [JSON.stringify([name(a), name(b), dash, labels, techs]), { a, b, rels }]),
      has = (view, id) => !!view?.nodes.some(n => n.id === id),
      shown = new Map(),
      shownAt = level => {
        if (!shown.has(level)) shown.set(level, findAt(level));
        return shown.get(level);
      };

    function findAt(level) {
      const [was, is] = bothOf(level),
        found = changes.filter(c => {
          if (c.maybe || c.link) return false;
          if (c.level !== undefined) return c.level === (c.gone && level ? back.get(level) : level);
          if (c.gone) return has(was, c.box);
          return has(is, c.box) || (c.box === level && c.title);
        }),
        [a, b] = [arrowsOf(was, named), arrowsOf(is, same)],
        fresh = missingFrom(a, b).map(x => x[1]);
      found.push(...fresh.map(arrow => ({ arrow })));
      // an arrow with another text or another end is where it is now
      for (const [, arrow] of missingFrom(b, a))
        if (!fresh.some(e => [e.a, e.b].some(id => id === named(arrow.a) || id === named(arrow.b)))) found.push({ arrow, gone: true });
      if (found.length || !was || !is) return found;
      // only the drawing says if the style writes in the frame the type of the open box, and if the rest changes anything
      const retyped = changes.find(c => c.box === level && c.type),
        orderOf = (view, arrows, name) => [view.nodes.map(n => name(n.id)), arrows.map(x => x[0])].join(),
        isOther = retyped || changes.some(c => c.maybe && c.level === level) || orderOf(was, a, named) !== orderOf(is, b, same);
      if (!isOther || partsOf(draw(before, level && back.get(level))) === partsOf(draw(after, level))) return [];
      return [retyped ?? { level }];
    }

    if (!changes.length) return null;
    const here = shownAt(open);
    if (here.length) return { level: open, changes: here };

    // every level that may show each change, with its name of now. certain: the level where it was is not there any more, or
    // can not be open, and this is the closest one
    const places = new Map(),
      add = (level, { gone, maybe }) => {
        let at = level,
          certain = false;
        const up = model => {
          at = levelOf(model, at);
          certain = !maybe;
        };
        if (gone) {
          while (at && match.get(at) === null) up(before);
          at = at && match.get(at);
        }
        while (at && !canOpen(after.nodes.get(at))) up(after);
        places.set(at, certain || places.get(at));
      };
    for (const change of changes) {
      const { box, link, level } = change,
        model = change.gone ? before : after;
      if (!link) {
        add(level ?? levelOf(model, box), change);
        continue;
      }
      const { a, b } = link;
      if (a === b) continue;
      // between a box and what is inside it, only the level of that box draws it
      if (isInside(a, b) || isInside(b, a)) {
        add(isInside(a, b) ? b : a, change);
        continue;
      }
      for (const [id, other] of [[a, b], [b, a]])
        for (let at = levelOf(model, id); ; at = levelOf(model, at)) {
          add(at, change);
          if (!at || holds(model, at, other)) break;
        }
    }
    const depth = level => wayTo(after, level).length,
      levels = [...places.keys()].sort((a, b) => depth(a) - depth(b)),
      level = levels.find(l => places.get(l) || shownAt(l).length);
    if (level !== undefined) return { level, changes: shownAt(level) };
    // the direction of the open level, which was already the one on the screen: it is a change of this level anyway
    if (changes.some(c => c.way && c.level === open)) return { level: open, changes: [{ level: open }] };
    // the text of a connection that no level writes: the arrow that has it
    const links = changes.filter(c => c.link && !c.maybe),
      holdersAt = level => {
        const [was, is] = bothOf(level);
        return links.flatMap(({ link, gone }) =>
          edgesOf(gone ? was : is).filter(e => e.rels.includes(link)).map(({ a, b, rels }) => ({ arrow: { a, b, rels }, ...(gone && { gone }) })),
        );
      },
      holder = [open, ...levels].find(l => holdersAt(l).length);
    return holder === undefined ? null : { level: holder, changes: holdersAt(holder) };
  }

  Object.assign(Arc23, { matchBoxes, modelChanges, whereChanged });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
