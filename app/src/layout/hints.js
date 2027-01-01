// Position hints: moves the boxes of placeLayers() to where the hints say, and makes the frame around them.
(Arc23 => {
  const { BOX_WIDTH, BOX_HEIGHT, slotBeside, sideKey, targetOf, byTarget, middleOf, nearestShift, placeDomains } = Arc23;

  // Moves the nodes of `placed`. frame is null if the level has none; byId has each node by its id; sides has the groups of
  // outer boxes that share a side, and ways says how to place each one: see sides.js
  function placeHints(view, horizontal, placedLayers, ways, { inner, hasFrame, frameAround, boxRect }) {
    const { verticalGap, wholeOnlyIds, depth, before, needed, lift, nodes, cellOf } = placedLayers,
      // as in placeLayers()
      { edges, wholeEdges } = view.apart;
    let frame = null;
    if (horizontal) nodes.forEach(n => (n.y += lift(n)));
    const base = { horizontal, verticalGap, edges, frame: null },
      byId = new Map(nodes.map(n => [n.id, n])),
      hintOf = new Map(view.hints.map(d => [d.x, d])),
      shift = (nodeById, dx, dy, v = new Set()) => {
        if (v.has(nodeById)) return;
        v.add(nodeById);
        const n = byId.get(nodeById);
        n.x += dx;
        n.y += dy;
        view.hints.forEach(d => d.y === nodeById && !byId.get(d.x).ext === !n.ext && shift(d.x, dx, dy, v));
      };
    const placed = new Set(),
      // outer boxes already in their final place, that no other one pushes
      still = new Set(),
      linked = (a, b) => edges.some(e => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
    // gap between two boxes: larger when there is an arrow with text between them
    const gapTo = (a, b) => (linked(a, b) ? [196, verticalGap] : [84, 60]),
      touching = (a, b, k = 0.7) => {
        const [g, h] = gapTo(a, b),
          x = Math.abs(a.x - b.x),
          y = Math.abs(a.y - b.y);
        return (
          (x < BOX_WIDTH + 40 && y < BOX_HEIGHT + 40) ||
          (x < BOX_WIDTH * 0.6 && y < BOX_HEIGHT + h * k) ||
          (y < BOX_HEIGHT * 0.6 && x < BOX_WIDTH + g * k)
        );
      };
    const makeRoom = (x, side) => {
      const fixed = new Set();
      const climb = i => {
        if (!i || fixed.has(i)) return;
        fixed.add(i);
        const q = hintOf.get(i);
        if (q) [q.y, ...q.ys].forEach(climb);
      };
      climb(x.id);
      const queue = [x];
      for (let t = 0; queue.length && t < 300; t++) {
        const a = queue.shift();
        for (const z of nodes)
          if (
            z !== a &&
            !z.ext === !x.ext &&
            !fixed.has(z.id) &&
            !still.has(z.id) &&
            !(hintOf.has(z.id) && !placed.has(z.id)) &&
            touching(a, z)
          ) {
            const [g, h] = gapTo(a, z),
              options = {
                below: [0, a.y + BOX_HEIGHT + h - z.y],
                above: [0, a.y - BOX_HEIGHT - h - z.y],
                right: [a.x + BOX_WIDTH + g - z.x, 0],
                left: [a.x - BOX_WIDTH - g - z.x, 0],
              },
              opposite = { below: 'above', above: 'below', right: 'left', left: 'right' }[side];
            // pushes along the hint, or sideways when that is much closer
            const [dx, dy] =
              options[
                Object.keys(options)
                  .filter(l => l !== opposite)
                  .sort((p, q) => {
                    const c = l => (Math.abs(options[l][0]) + Math.abs(options[l][1])) * (l === side ? 0.5 : 1);
                    return c(p) - c(q);
                  })[0]
              ];
            shift(z.id, dx, dy);
            queue.push(z);
          }
      }
    };
    const place = nodeById => {
        const d = hintOf.get(nodeById);
        if (!d || placed.has(nodeById)) return;
        placed.add(nodeById);
        place(d.y);
        d.ys.forEach(place);
        const x = byId.get(nodeById),
          [nx, ny] = slotBeside(
            x,
            byId.get(d.y),
            d.side,
            base,
            d.ys.map(i => byId.get(i)),
            d.own,
          );
        shift(nodeById, nx - x.x, ny - x.y);
        if (x.ext || !allHinted) makeRoom(x, d.side);
      },
      allHinted = inner.filter(n => !hintOf.has(n.id)).length < 2;
    // leftover collisions, if any: the lower one goes down
    const separate = list => {
      for (let t = 0; t < 60; t++) {
        let ok = true;
        for (const a of list)
          for (const b of list)
            if (a !== b && collides(a, b) && (a.y < b.y || (a.y === b.y && a.id < b.id))) {
              b.y = a.y + BOX_HEIGHT + gapTo(a, b)[1];
              ok = false;
            }
        if (ok) break;
      }
    };
    const collides = (a, b) => Math.abs(a.x - b.x) < BOX_WIDTH + 20 && Math.abs(a.y - b.y) < BOX_HEIGHT + 20;
    // The frame and the inner boxes do not move anymore. The outer ones settle from the closest to the farthest:
    // one that is over the frame, or over another outer box, goes to the nearest free place, on the side of its hint if possible
    const settleOuter = () => {
      const outer = nodes.filter(n => n.ext),
        settled = [],
        opposite = { below: 'above', above: 'below', right: 'left', left: 'right' },
        distance = n =>
          Math.max(frame[0] - n.x - BOX_WIDTH, n.x - frame[2], frame[1] - n.y - BOX_HEIGHT, n.y - frame[3]),
        isFree = n => distance(n) >= 20 && !settled.some(q => collides(n, q));
      for (const n of outer.sort((a, b) => distance(a) - distance(b) || a.y - b.y || a.x - b.x)) {
        if (!isFree(n)) {
          const reachesFrame = edges.some(e => e.a === n.id || e.b === n.id),
            [g, h] = reachesFrame ? [150, 96] : [84, 60],
            options = [
              { x: frame[0] - g - BOX_WIDTH, y: n.y },
              { x: frame[2] + g, y: n.y },
              { x: n.x, y: frame[1] - h - BOX_HEIGHT },
              { x: n.x, y: frame[3] + h },
            ];
          for (const q of settled) {
            const [gx, gy] = gapTo(q, n),
              hint = [hintOf.get(n.id), hintOf.get(q.id)],
              side = hint[0]?.y === q.id ? hint[0].side : hint[1]?.y === n.id ? opposite[hint[1].side] : '';
            for (const x of [n.x, q.x])
              options.push(
                { x, y: q.y + BOX_HEIGHT + gy, hinted: side === 'below' },
                { x, y: q.y - BOX_HEIGHT - gy, hinted: side === 'above' },
              );
            for (const y of [n.y, q.y])
              options.push(
                { x: q.x + BOX_WIDTH + gx, y, hinted: side === 'right' },
                { x: q.x - BOX_WIDTH - gx, y, hinted: side === 'left' },
              );
          }
          const cost = o => (Math.abs(o.x - n.x) + Math.abs(o.y - n.y)) * (o.hinted ? 0.4 : 1),
            best = options.filter(isFree).sort((a, b) => cost(a) - cost(b))[0];
          if (best) [n.x, n.y] = [best.x, best.y];
        }
        settled.push(n);
      }
    };
    // The groups of outer boxes on each side: the ones with no hint and the ones whose hints lead only to them, which move
    // together. A box whose hints lead to an inner one, or to two groups, keeps in place what it hangs from
    const groupsOf = automatic => {
      const groups = new Map(),
        groupOf = new Map(),
        kept = new Set();
      for (const n of automatic) {
        const key = sideKey(before.get(n.id), depth.get(n.id));
        if (!groups.has(key)) groups.set(key, { key, depth: depth.get(n.id), roots: [], followers: [] });
        groups.get(key).roots.push(n);
        groupOf.set(n.id, key);
      }
      // the groups that the hints of a box lead to, with null for a place that is not of any
      const leadsTo = (id, seen = new Set()) => {
        if (!byId.get(id).ext || seen.has(id)) return [null];
        seen.add(id);
        const d = hintOf.get(id);
        if (!d) return [groupOf.get(id)];
        // in its own row or column: it does not go along the side with the others
        if (d.own && isAcross(d.side)) return [];
        return [d.y, ...d.ys].flatMap(i => {
          const keys = leadsTo(i, new Set(seen));
          return keys.length ? keys : [null];
        });
      };
      for (const n of nodes) {
        if (!n.ext || !hintOf.has(n.id)) continue;
        const keys = [...new Set(leadsTo(n.id))];
        if (keys.length === 1 && keys[0]) groups.get(keys[0]).followers.push(n);
        else keys.forEach(k => kept.add(k));
      }
      return [...groups.values()].filter(g => !kept.has(g.key) && g.roots.length + g.followers.length > 1);
    };
    // whether a hint goes away from the side of the frame, and not along it
    const isAcross = side => (side === 'left' || side === 'right') === horizontal;
    // Each group goes as a whole to the middle of its side or, if a box that does not move is there, as close as it fits
    const placeGroups = groups => {
      const [c, m, size, mainSize, gap] = horizontal
          ? ['y', 'x', BOX_HEIGHT, BOX_WIDTH, 60]
          : ['x', 'y', BOX_WIDTH, BOX_HEIGHT, 84],
        middle = inner.length
          ? middleOf(
              inner.map(n => n[c]),
              size,
            )
          : size / 2,
        moving = new Set(groups.flatMap(g => [...g.roots, ...g.followers])),
        isAlone = n => hintOf.get(n.id)?.own && isAcross(hintOf.get(n.id).side),
        others = nodes.filter(n => n.ext && !moving.has(n)),
        starts = new Map(groups.flatMap(g => g.roots.map(n => [n, n[m]])));
      others.forEach(n => isAlone(n) || place(n.id));
      others.forEach(n => placed.has(n.id) && still.add(n.id));
      for (const g of groups.sort((a, b) => a.depth - b.depth)) {
        const at = i => byId.get(i)[c] + size / 2,
          targetFor = n => targetOf(edges, n.id, depth, at, middle),
          list = g.roots.map(n => ({ n, order: cellOf.get(n.id).i, target: targetFor(n) })).sort(byTarget),
          members = [...g.roots, ...g.followers],
          targets = members.map(targetFor),
          center = ways.get(g.key) === 'side' ? middle : targets.reduce((s, v) => s + v, 0) / targets.length;
        list.forEach(({ n }, i) => {
          n[m] = starts.get(n);
          if (list.length > 1) n[c] = center - size / 2 + (i - (list.length - 1) / 2) * (size + gap);
        });
        g.followers.forEach(n => place(n.id));
        members.forEach(n => still.add(n.id));
        // one that has the others only behind it is alone on its side: it only leaves the place of a box that does not move
        const isSingle = list.length < 2 && !g.followers.some(n => Math.abs(n[m] - list[0].n[m]) < mainSize),
          wanted = isSingle
            ? 0
            : center -
              middleOf(
                members.map(n => n[c]),
                size,
              ),
          intervals = members.flatMap(n =>
            nodes
              .filter(q => still.has(q.id) && !members.includes(q) && Math.abs(q[m] - n[m]) < mainSize + 20)
              .map(q => {
                const room = size + gapTo(n, q)[horizontal ? 1 : 0];
                return [q[c] - n[c] - room, q[c] - n[c] + room];
              }),
          ),
          shift = nearestShift(wanted, intervals);
        members.forEach(n => (n[c] += shift));
      }
      others.forEach(n => place(n.id));
    };
    let groups = [];
    inner.forEach(n => place(n.id));
    if (hasFrame) separate(inner);
    // the last thing for the inner boxes: an outline has only its own, wherever the positions are
    let domains = null;
    if (view.domains) {
      if (!hasFrame) separate(inner);
      domains = placeDomains(view, inner, horizontal, verticalGap);
    }
    if (hasFrame && (inner.length || view.level)) {
      frame = base.frame = frameAround(inner.length ? [...inner.map(boxRect), ...(domains ?? []).map(d => d.rect)] : [[0, 0, BOX_WIDTH, BOX_HEIGHT]]);
      const extraGap = wholeEdges.length ? Math.max(0, needed - (horizontal ? 150 : 96)) : 0;
      for (const below of [true, false]) {
        const l = nodes.filter(n => n.ext && !hintOf.has(n.id) && before.get(n.id) === below),
          c = horizontal ? 'y' : 'x',
          m = horizontal ? 'x' : 'y',
          t = horizontal ? BOX_HEIGHT : BOX_WIDTH,
          g = horizontal ? 60 : 84;
        l.forEach(n => {
          const v = edges
            .filter(e => e.a === n.id || e.b === n.id)
            .map(e => byId.get(e.a === n.id ? e.b : e.a)[c]);
          n.q = v.length
            ? v.reduce((s, x) => s + x, 0) / v.length
            : wholeOnlyIds.has(n.id)
              ? (frame[horizontal ? 1 : 0] + frame[horizontal ? 3 : 2] - t) / 2
              : n[c];
          n[m] =
            (below
              ? frame[horizontal ? 0 : 1] - (horizontal ? 150 : 96) - extraGap - (horizontal ? BOX_WIDTH : BOX_HEIGHT)
              : frame[horizontal ? 2 : 3] + (horizontal ? 150 : 96) + extraGap) +
            (below ? -1 : 1) * (depth.get(n.id) - 1) * (horizontal ? BOX_WIDTH + 196 : BOX_HEIGHT + 132);
        });
        for (const z of new Set(l.map(n => depth.get(n.id)))) {
          const g1 = l.filter(n => depth.get(n.id) === z);
          g1.sort((a, b) => a.q - b.q);
          g1.forEach((n, i) => (n[c] = i ? Math.max(n.q, g1[i - 1][c] + t + g) : n.q));
          const s = g1.reduce((s, n) => s + n.q - n[c], 0) / g1.length;
          g1.forEach(n => (n[c] += s));
        }
      }
      groups = groupsOf(nodes.filter(n => n.ext && !hintOf.has(n.id)));
      const chosen = groups.filter(g => ways.has(g.key));
      if (chosen.length) placeGroups(chosen);
      nodes.forEach(n => {
        if (n.ext) place(n.id);
      });
    }
    if (frame) {
      settleOuter();
      // all that is beyond a side of the frame goes as far, so that none meets another: see layout()
      const [left, top, right, bottom] = view.outward ?? [0, 0, 0, 0];
      for (const n of nodes.filter(n => n.ext)) {
        if (n.x >= frame[2]) n.x += right;
        else if (n.x + BOX_WIDTH <= frame[0]) n.x -= left;
        if (n.y >= frame[3]) n.y += bottom;
        else if (n.y + BOX_HEIGHT <= frame[1]) n.y -= top;
      }
    } else separate(nodes);
    nodes.forEach(n => (n.y -= lift(n)));
    return { frame, byId, domains, sides: groups.map(g => g.key) };
  }

  Object.assign(Arc23, { placeHints });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
